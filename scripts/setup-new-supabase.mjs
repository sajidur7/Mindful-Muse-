#!/usr/bin/env node
/**
 * Validates .env for a new Supabase project, then seeds and verifies Super Admin.
 * Prerequisites: run scripts/FRESH_SUPABASE_SETUP.sql in Supabase SQL Editor first.
 */
import "dotenv/config";
import { spawnSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";

const OLD_REF = "hvtfhwigrdrmefioafkv";
const PLACEHOLDER_PATTERNS = [
  /YOUR_PROJECT_REF/i,

  /^your-/i,
  /^https:\/\/your-project\.supabase\.co/i,
  /^$/,
];

function mask(value) {
  if (!value || value.length < 12) return "(missing or too short)";
  return `${value.slice(0, 8)}…${value.slice(-4)}`;
}

function isPlaceholder(value) {
  if (!value || !String(value).trim()) return true;
  const v = String(value).trim();
  return PLACEHOLDER_PATTERNS.some((re) => re.test(v));
}

function extractProjectRef(url) {
  try {
    const host = new URL(url).hostname;
    return host.split(".")[0] || "";
  } catch {
    return "";
  }
}

function fail(msg, hints = []) {
  console.error("\n✗ " + msg);
  for (const h of hints) console.error("  → " + h);
  process.exit(1);
}

const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
const anon = process.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY;

console.log("Mindful Muse — new Supabase setup\n");

if (isPlaceholder(url) || isPlaceholder(anon)) {
  fail("Supabase URL or anon key is missing in .env", [
    "Create a project at https://supabase.com/dashboard",
    "Settings → API: copy Project URL and anon (public) key",
    "Paste into VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL, SUPABASE_ANON_KEY",
    "See scripts/RUN_FRESH_START.md",
  ]);
}

const ref = extractProjectRef(url);
if (ref === OLD_REF) {
  console.warn(
    "Warning: .env still points at deleted project ref hvtfhwigrdrmefioafkv — update to your new project URL."
  );
}

if (isPlaceholder(service)) {
  fail("SUPABASE_SERVICE_ROLE_KEY is empty in .env", [
    "Supabase Dashboard → Settings → API → service_role (secret) — copy into .env",
    "Required to assign super_admin role after signup",
  ]);
}

console.log("Project URL:", url);
console.log("Project ref:", ref || "(could not parse)");
console.log("Anon key:", mask(anon));
console.log("Service role:", mask(service));

async function probeSchema() {
  const admin = createClient(url, service, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { error } = await admin.from("user_roles").select("user_id").limit(1);
  if (error) {
    const msg = error.message || String(error);
    if (/relation|schema|does not exist/i.test(msg)) {
      fail("Database schema not ready", [
        "Run scripts/FRESH_SUPABASE_SETUP.sql in Supabase SQL Editor (entire file)",
        "Then run: npm run setup:supabase",
      ]);
    }
    fail("Could not reach Supabase with service role: " + msg, [
      "Check URL and keys match the same new project",
    ]);
  }
}

function runNpm(script) {
  const r = spawnSync("npm", ["run", script], {
    stdio: "inherit",
    cwd: process.cwd(),
    env: process.env,
  });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

await probeSchema();

console.log("\nRunning seed:admin…");
runNpm("seed:admin");

console.log("\nRunning verify:admin…");
runNpm("verify:admin");

console.log("\n✓ Setup complete.");
console.log("  Login: http://localhost:8090/admin/login");
console.log("  Email: incognitoshimul@gmail.com");
console.log("  Password: 12345678");
console.log("\nStart the app: npm run dev");
