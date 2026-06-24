#!/usr/bin/env node
import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
const dbPassword = process.env.SUPABASE_DB_PASSWORD;
const projectRef = new URL(url).hostname.split(".")[0];
const conn =
  process.env.SUPABASE_DB_URL ||
  `postgresql://postgres:${encodeURIComponent(dbPassword)}@db.${projectRef}.supabase.co:5432/postgres`;

if (!dbPassword && !process.env.SUPABASE_DB_URL) {
  console.error("Set SUPABASE_DB_PASSWORD in .env");
  process.exit(1);
}

const sql = fs.readFileSync(path.join(__dirname, "mindful-muse-v2-fixes.sql"), "utf8");
const client = new pg.Client({ connectionString: conn, ssl: { rejectUnauthorized: false } });

try {
  await client.connect();
  console.log("Applying Mindful Muse v2 fixes…");
  await client.query(sql);
  console.log("✓ v2 fixes applied");
} catch (e) {
  console.error("Failed:", e.message);
  process.exit(1);
} finally {
  await client.end();
}
