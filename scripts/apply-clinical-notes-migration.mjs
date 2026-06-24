#!/usr/bin/env node
/**
 * Applies clinical_notes.visible_to_patient migration via direct Postgres connection.
 * Requires SUPABASE_DB_PASSWORD or SUPABASE_DB_URL in .env (Dashboard → Settings → Database).
 *
 * Usage: npm run apply:clinical-notes
 */
import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationPath = path.join(
  __dirname,
  "../supabase/migrations/20260624000000_clinical_notes_patient_visible.sql",
);

const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
const dbPassword = process.env.SUPABASE_DB_PASSWORD;
const conn =
  process.env.SUPABASE_DB_URL ||
  process.env.DATABASE_URL ||
  (url && dbPassword
    ? `postgresql://postgres:${encodeURIComponent(dbPassword)}@db.${new URL(url).hostname.split(".")[0]}.supabase.co:5432/postgres`
    : null);

if (!conn) {
  console.error(
    "Set SUPABASE_DB_PASSWORD (or SUPABASE_DB_URL / DATABASE_URL) and SUPABASE_URL in .env",
  );
  console.error(
    "Or paste supabase/migrations/20260624000000_clinical_notes_patient_visible.sql into Supabase SQL Editor.",
  );
  process.exit(1);
}

const sql = fs.readFileSync(migrationPath, "utf8");
const client = new pg.Client({ connectionString: conn, ssl: { rejectUnauthorized: false } });

try {
  await client.connect();
  console.log("Applying clinical_notes.visible_to_patient migration…");
  await client.query(sql);
  console.log("✓ Migration applied — doctor/patient messages should work after server reload.");
} catch (e) {
  console.error("Failed:", e.message);
  process.exit(1);
} finally {
  await client.end();
}
