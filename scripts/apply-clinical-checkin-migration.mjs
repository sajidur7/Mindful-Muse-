#!/usr/bin/env node
/**
 * Applies clinical daily check-in migration via direct Postgres connection.
 * Usage: npm run apply:clinical-checkin
 */
import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationPath = path.join(
  __dirname,
  "../supabase/migrations/20260628000000_clinical_daily_checkin.sql",
);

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
  console.error("Set SUPABASE_DB_PASSWORD (or SUPABASE_DB_URL) and SUPABASE_URL in .env");
  console.error("Or paste supabase/migrations/20260628000000_clinical_daily_checkin.sql into Supabase SQL Editor.");
  process.exit(1);
}

const sql = fs.readFileSync(migrationPath, "utf8");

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
  console.log("Applying clinical daily check-in migration…");
  await client.query(sql);

  const { rows } = await client.query(
    `SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'mood_entries' AND column_name = 'clinical_responses'
    ) AS exists`,
  );

  if (!rows[0]?.exists) {
    console.error("Migration ran but clinical_responses column was not found.");
    process.exit(1);
  }

  console.log("✓ Migration applied — clinical check-in columns ready.");
} catch (e) {
  console.error("Failed:", e.message);
  process.exit(1);
} finally {
  await client.end();
}
