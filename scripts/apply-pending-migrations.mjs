#!/usr/bin/env node
/**
 * Apply recent migrations that may be missing from hosted Supabase.
 * Uses pooler fallback via apply-migration.mjs for each file in order.
 */
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const applyScript = path.join(__dirname, "apply-migration.mjs");

const migrations = [
  "supabase/migrations/20260628000000_clinical_daily_checkin.sql",
  "supabase/migrations/20260629000000_early_warnings.sql",
  "supabase/migrations/20260629000001_clinical_platform_v2_remaining.sql",
  "supabase/migrations/20260630000000_assessment_module_upgrade.sql",
  "supabase/migrations/20260704000000_assessment_ptsd_mood_types.sql",
];

for (const migration of migrations) {
  console.log(`\n── ${migration} ──`);
  const result = spawnSync(process.execPath, [applyScript, migration], {
    stdio: "inherit",
    cwd: path.join(__dirname, ".."),
  });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

console.log("\n✓ All pending migrations applied");
