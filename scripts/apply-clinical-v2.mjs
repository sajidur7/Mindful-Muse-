#!/usr/bin/env node
/** Apply clinical-platform-v2.sql via Supabase pooler */
import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import pg from "pg";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
const dbPassword = process.env.SUPABASE_DB_PASSWORD;
const projectRef = new URL(url).hostname.split(".")[0];

const cs =
  process.env.SUPABASE_DB_URL ||
  `postgresql://postgres.${projectRef}:${encodeURIComponent(dbPassword)}@aws-1-ap-northeast-2.pooler.supabase.com:6543/postgres`;

const sql = fs.readFileSync(path.join(__dirname, "clinical-platform-v2.sql"), "utf8");

const client = new pg.Client({ connectionString: cs, ssl: { rejectUnauthorized: false } });
await client.connect();
try {
  await client.query(sql);
  console.log("✓ Applied clinical-platform-v2.sql");
} catch (e) {
  console.error("✗ Migration failed:", e.message);
  process.exit(1);
} finally {
  await client.end();
}
