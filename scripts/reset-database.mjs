#!/usr/bin/env node
/**
 * Wipe all app data + auth users, then seed the single Super Admin account.
 *
 * Requires in .env:
 *   VITE_SUPABASE_URL (or SUPABASE_URL)
 *   VITE_SUPABASE_PUBLISHABLE_KEY (or SUPABASE_ANON_KEY)
 *   SUPABASE_SERVICE_ROLE_KEY (recommended — role/profile + auth fallback)
 *   SUPABASE_DB_PASSWORD (or SUPABASE_DB_URL / DATABASE_URL)
 *
 * Usage: npm run reset:database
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

const SUPER_ADMIN_EMAIL = "incognitoshimul@gmail.com";
const SUPER_ADMIN_PASSWORD = "12345678";

const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
const dbPassword = process.env.SUPABASE_DB_PASSWORD;
const projectRef = url ? new URL(url).hostname.split(".")[0] : null;

function fail(msg, hints = []) {
  console.error("\n✗ " + msg);
  hints.forEach((h) => console.error("  → " + h));
  process.exit(1);
}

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

async function connectWithFallback() {
  const candidates = buildConnectionCandidates();
  if (!candidates.length) {
    fail("Missing database credentials", [
      "Set SUPABASE_DB_PASSWORD (or SUPABASE_DB_URL) and SUPABASE_URL in .env",
      "Or run scripts/reset-all-users.sql in Supabase SQL Editor, then npm run seed:admin",
    ]);
  }

  let lastError;
  for (const connectionString of candidates) {
    const client = new pg.Client({ connectionString, ssl: { rejectUnauthorized: false } });
    try {
      await client.connect();
      const host = connectionString.includes("pooler") ? "pooler" : "direct";
      console.log(`Connected to Postgres (${host}).`);
      return client;
    } catch (e) {
      lastError = e;
      await client.end().catch(() => {});
    }
  }
  throw lastError ?? new Error("Could not connect to Supabase Postgres");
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
  if (!url || !service) return 0;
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
  return total;
}

function runNpm(script) {
  const r = spawnSync("npm", ["run", script], {
    stdio: "inherit",
    cwd: ROOT,
    env: process.env,
  });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

async function verifyCounts(client) {
  const queries = [
    ["auth.users", "SELECT count(*)::int AS n FROM auth.users"],
    ["auth.identities", "SELECT count(*)::int AS n FROM auth.identities"],
    ["public.profiles", "SELECT count(*)::int AS n FROM public.profiles"],
    ["public.user_roles", "SELECT count(*)::int AS n FROM public.user_roles"],
    ["public.patients", "SELECT count(*)::int AS n FROM public.patients"],
    ["public.doctors", "SELECT count(*)::int AS n FROM public.doctors"],
    ["public.mood_entries", "SELECT count(*)::int AS n FROM public.mood_entries"],
    ["public.journal_entries", "SELECT count(*)::int AS n FROM public.journal_entries"],
    ["public.patient_wellness_scores", "SELECT count(*)::int AS n FROM public.patient_wellness_scores"],
    ["public.mood_analysis_results", "SELECT count(*)::int AS n FROM public.mood_analysis_results"],
  ];

  console.log("\nPost-reset counts:");
  for (const [label, sql] of queries) {
    try {
      const { rows } = await client.query(sql);
      console.log(`  ${label}: ${rows[0]?.n ?? "?"}`);
    } catch {
      console.log(`  ${label}: (table unavailable)`);
    }
  }

  try {
    const { rows } = await client.query(
      `SELECT u.email, ur.role
       FROM auth.users u
       LEFT JOIN public.user_roles ur ON ur.user_id = u.id`,
    );
    if (rows.length) {
      console.log("\nRemaining auth users:");
      for (const row of rows) {
        console.log(`  ${row.email} — ${row.role ?? "no role"}`);
      }
    }
  } catch {
    /* ignore */
  }
}

console.log("Mindful Muse — database reset\n");
console.log("Project:", projectRef ?? "(unknown)");
console.log(`Super Admin: ${SUPER_ADMIN_EMAIL}\n`);

const client = await connectWithFallback();

try {
  await runSqlFile(client, "scripts/reset-all-users.sql");

  console.log("\nPurging any remaining auth users (API fallback)…");
  try {
    const removed = await purgeAuthViaApi();
    if (removed > 0) console.log(`  ✓ Removed ${removed} auth user(s) via Admin API`);
    else console.log("  ✓ Auth already empty after SQL reset");
  } catch (e) {
    const remaining = await client.query("SELECT count(*)::int AS n FROM auth.users");
    if (remaining.rows[0]?.n > 0) throw e;
    console.log("  ✓ Auth already empty after SQL reset");
  }

  await verifyCounts(client);

  console.log("\nSeeding Super Admin…");
  runNpm("seed:admin");

  console.log("\nVerifying login…");
  runNpm("verify:admin");

  console.log("\n✓ Database reset complete.");
  console.log("  Login: http://localhost:8090/admin/login");
  console.log(`  Email: ${SUPER_ADMIN_EMAIL}`);
  console.log(`  Password: ${SUPER_ADMIN_PASSWORD}`);
  console.log("\nPatient IDs restart at MM-P0001; doctor IDs at MM-D001 on next approval.");
  console.log("\nIf you still see old patient data in the browser:");
  console.log("  • Sign out, or use an incognito/private window");
  console.log("  • Clear localStorage (Supabase session + mm_notifications_read_*)");
  console.log("  • Hard-refresh (Cmd+Shift+R / Ctrl+Shift+R)");
  console.log("\nStart app: npm run dev");
} catch (e) {
  fail(e.message || String(e), [
    "Check SUPABASE_DB_PASSWORD matches Dashboard → Settings → Database",
    "Or run scripts/reset-all-users.sql in Supabase SQL Editor, then npm run seed:admin",
  ]);
} finally {
  await client.end().catch(() => {});
}
