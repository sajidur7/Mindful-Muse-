#!/usr/bin/env node
/**
 * Remove duplicate wellness crisis alerts (same patient + risk + score snapshot).
 *
 * Usage:
 *   node scripts/cleanup-crisis-alert-duplicates.mjs
 *   node scripts/cleanup-crisis-alert-duplicates.mjs MM-P0001
 *
 * Requires: SUPABASE_SERVICE_ROLE_KEY (+ SUPABASE_URL) in .env
 */
import "dotenv/config";
import { createClient } from "@supabase/supabase-js";

const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !serviceKey) {
  console.error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env");
  process.exit(1);
}

const admin = createClient(url, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const DAY_MS = 86_400_000;
const patientCode = process.argv[2] ?? null;

function wellnessScoreMarker(summary) {
  const match = (summary ?? "").match(/score:\s*(\d+)\/100/i);
  return match ? `score: ${match[1]}/100` : null;
}

function wellnessAlertKey(riskLevel, summary) {
  const marker = wellnessScoreMarker(summary);
  return marker ? `${riskLevel}:${marker}` : `${riskLevel}:${(summary ?? "").trim()}`;
}

async function resolvePatientIds() {
  if (patientCode) {
    const { data, error } = await admin
      .from("patients")
      .select("id, patient_id, name")
      .eq("patient_id", patientCode)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) {
      console.log(`Patient ${patientCode} not found.`);
      return [];
    }
    console.log(`Target: ${data.name} (${data.patient_id})`);
    return [data.id];
  }

  const { data, error } = await admin.from("patients").select("id");
  if (error) throw new Error(error.message);
  return (data ?? []).map((p) => p.id);
}

async function cleanupDuplicates(patientIds) {
  if (!patientIds.length) return 0;

  const cutoff = new Date(Date.now() - DAY_MS).toISOString();

  let query = admin
    .from("crisis_alerts")
    .select("id, patient_id, risk_level, summary, status, created_at, resolved_at")
    .is("journal_entry_id", null)
    .is("assessment_id", null)
    .gte("created_at", cutoff)
    .order("created_at", { ascending: true });

  if (patientIds.length === 1) {
    query = query.eq("patient_id", patientIds[0]);
  } else {
    query = query.in("patient_id", patientIds);
  }

  const { data: rows, error } = await query;
  if (error) throw new Error(error.message);
  if (!rows?.length) {
    console.log("No wellness crisis alerts in the last 24h.");
    return 0;
  }

  const seenKeys = new Map();
  const deleteIds = [];

  for (const row of rows) {
    const key = `${row.patient_id}:${wellnessAlertKey(row.risk_level, row.summary)}`;
    if (seenKeys.has(key)) {
      deleteIds.push(row.id);
      console.log(
        `Duplicate: ${row.id} (${row.status}, created ${row.created_at}) — key ${key}`,
      );
    } else {
      seenKeys.set(key, row.id);
      console.log(`Keeping: ${row.id} (${row.status}, created ${row.created_at}) — key ${key}`);
    }
  }

  if (!deleteIds.length) {
    console.log("No duplicate wellness crisis alerts to remove.");
    return 0;
  }

  const { error: delErr } = await admin.from("crisis_alerts").delete().in("id", deleteIds);
  if (delErr) throw new Error(delErr.message);

  return deleteIds.length;
}

async function main() {
  const patientIds = await resolvePatientIds();
  const deleted = await cleanupDuplicates(patientIds);
  console.log(`Done. Deleted ${deleted} duplicate crisis alert row(s).`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
