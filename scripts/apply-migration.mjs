#!/usr/bin/env node
/**
 * Apply a single Supabase migration file via direct Postgres (pooler fallback).
 *
 * Usage: node scripts/apply-migration.mjs supabase/migrations/20260629000000_early_warnings.sql
 */
import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationArg = process.argv[2];

if (!migrationArg) {
  console.error("Usage: node scripts/apply-migration.mjs <migration-file.sql>");
  process.exit(1);
}

const migrationPath = path.isAbsolute(migrationArg)
  ? migrationArg
  : path.join(process.cwd(), migrationArg);

if (!fs.existsSync(migrationPath)) {
  console.error(`Migration file not found: ${migrationPath}`);
  process.exit(1);
}

const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
const dbPassword = process.env.SUPABASE_DB_PASSWORD;
const projectRef = url ? new URL(url).hostname.split(".")[0] : null;

function buildConnectionCandidates() {
  const candidates = [];
  if (process.env.SUPABASE_DB_URL) candidates.push(process.env.SUPABASE_DB_URL);
  if (process.env.DATABASE_URL) candidates.push(process.env.DATABASE_URL);
  if (projectRef && dbPassword) {
    candidates.push(
      `postgresql://postgres:${encodeURIComponent(dbPassword)}@db.${projectRef}.supabase.co:5432/postgres`,
    );
    const poolerRegion = process.env.SUPABASE_DB_POOLER_REGION || "aws-1-ap-northeast-2";
    candidates.push(
      `postgresql://postgres.${projectRef}:${encodeURIComponent(dbPassword)}@${poolerRegion}.pooler.supabase.com:6543/postgres`,
    );
  }
  return [...new Set(candidates)];
}

const candidates = buildConnectionCandidates();

if (!candidates.length) {
  console.error(
    "Set SUPABASE_DB_PASSWORD (or SUPABASE_DB_URL / DATABASE_URL) and SUPABASE_URL in .env",
  );
  console.error(`Or paste ${migrationArg} into Supabase SQL Editor.`);
  process.exit(1);
}

const sql = fs.readFileSync(migrationPath, "utf8");
const label = path.basename(migrationPath);

async function connectWithFallback() {
  let lastError;
  for (const connectionString of candidates) {
    const client = new pg.Client({ connectionString, ssl: { rejectUnauthorized: false } });
    try {
      await client.connect();
      return client;
    } catch (e) {
      lastError = e;
      await client.end().catch(() => {});
    }
  }
  throw lastError ?? new Error("Could not connect to Supabase Postgres");
}

const client = await connectWithFallback();

try {
  console.log(`Applying ${label}…`);
  await client.query(sql);
  console.log(`✓ ${label} applied`);
} catch (e) {
  console.error("Failed:", e.message);
  if (e.code === "ENOTFOUND" || e.code === "ETIMEDOUT") {
    console.error("Could not reach Supabase Postgres. Paste the SQL file into Supabase SQL Editor instead.");
  }
  process.exit(1);
} finally {
  await client.end();
}
