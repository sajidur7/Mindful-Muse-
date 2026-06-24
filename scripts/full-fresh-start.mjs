#!/usr/bin/env node
/**
 * Full fresh start: apply schema SQL, wipe all data, seed Super Admin.
 *
 * Requires in .env:
 *   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_ANON_KEY (or VITE_* equivalents)
 *   SUPABASE_DB_PASSWORD — from Dashboard → Settings → Database → Database password
 *
 * Usage: npm run fresh:start
 */
import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { createClient } from "@supabase/supabase-js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
const dbPassword = process.env.SUPABASE_DB_PASSWORD;
const projectRef = (() => {
  try {
    return new URL(url).hostname.split(".")[0];
  } catch {
    return process.env.VITE_SUPABASE_PROJECT_ID || "";
  }
})();

function fail(msg, hints = []) {
  console.error("\n✗ " + msg);
  hints.forEach((h) => console.error("  → " + h));
  process.exit(1);
}

if (!url || !service) {
  fail("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env");
}

if (!dbPassword) {
  fail("Missing SUPABASE_DB_PASSWORD in .env", [
    "Supabase Dashboard → Project Settings → Database",
    "Copy the database password (set at project creation; use Reset if forgotten)",
    "Add to .env: SUPABASE_DB_PASSWORD=your-password",
    "Then run: npm run fresh:start",
  ]);
}

function pgConnectionString() {
  return (
    process.env.SUPABASE_DB_URL ||
    `postgresql://postgres:${encodeURIComponent(dbPassword)}@db.${projectRef}.supabase.co:5432/postgres`
  );
}

async function runSqlFile(client, relativePath) {
  const filePath = path.join(ROOT, relativePath);
  if (!fs.existsSync(filePath)) fail(`SQL file not found: ${relativePath}`);
  const sql = fs.readFileSync(filePath, "utf8");
  console.log(`Running ${relativePath}…`);
  await client.query(sql);
  console.log(`  ✓ ${relativePath}`);
}

async function purgeAuthViaApi() {
  const admin = createClient(url, service, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  let page = 1;
  let total = 0;
  while (true) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 100 });
    if (error) throw new Error(error.message);
    const users = data?.users ?? [];
    if (!users.length) break;
    for (const u of users) {
      const { error: delErr } = await admin.auth.admin.deleteUser(u.id);
      if (delErr) throw new Error(`deleteUser ${u.email}: ${delErr.message}`);
      total++;
    }
    if (users.length < 100) break;
    page++;
  }
  console.log(`  ✓ Removed ${total} auth user(s) via Admin API`);
}

function runNpm(script) {
  const r = spawnSync("npm", ["run", script], {
    stdio: "inherit",
    cwd: ROOT,
    env: process.env,
  });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

console.log("Mindful Muse — full fresh start\n");
console.log("Project:", projectRef);

const client = new pg.Client({ connectionString: pgConnectionString(), ssl: { rejectUnauthorized: false } });

try {
  await client.connect();
  console.log("Connected to Postgres.\n");

  await runSqlFile(client, "scripts/FRESH_SUPABASE_SETUP.sql");
  await runSqlFile(client, "scripts/clinical-platform-v2.sql");
  await runSqlFile(client, "scripts/reset-all-users.sql");

  console.log("\nPurging any remaining auth users (API fallback)…");
  try {
    await purgeAuthViaApi();
  } catch (e) {
    const remaining = await client.query("SELECT count(*)::int AS n FROM auth.users");
    if (remaining.rows[0]?.n > 0) {
      throw e;
    }
    console.log("  ✓ Auth already empty after SQL reset");
  }

  console.log("\nSeeding Super Admin…");
  runNpm("seed:admin");

  console.log("\nVerifying login…");
  runNpm("verify:admin");

  console.log("\n✓ Fresh start complete.");
  console.log("  Login: http://localhost:8090/admin/login");
  console.log("  Email: incognitoshimul@gmail.com");
  console.log("  Password: 12345678");
  console.log("\nStart app: npm run dev");
} catch (e) {
  fail(e.message || String(e), [
    "Check SUPABASE_DB_PASSWORD matches Dashboard → Settings → Database",
    "Or run scripts/FRESH_SUPABASE_SETUP.sql manually in SQL Editor, then npm run setup:supabase",
  ]);
} finally {
  await client.end().catch(() => {});
}
