#!/usr/bin/env node
/**
 * Clean up inappropriate assessment-driven crisis alerts and duplicate same-day completions.
 *
 * Usage: node scripts/fix-assessment-crisis-data.mjs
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

async function resolveAssessmentCrisisAlerts() {
  const { data: alerts, error } = await admin
    .from("crisis_alerts")
    .select("id, patient_id, summary, assessment_id, status")
    .not("assessment_id", "is", null)
    .in("status", ["pending", "sent", "acknowledged"]);

  if (error) throw new Error(error.message);
  if (!alerts?.length) {
    console.log("No active assessment-linked crisis alerts.");
    return 0;
  }

  let resolved = 0;
  const now = new Date().toISOString();

  for (const alert of alerts) {
    const summary = alert.summary ?? "";
    const isLowItem9 =
      summary.includes("item 9") &&
      (summary.includes("several days") || summary.includes("score 1/3"));
    const isAssessmentOnly = Boolean(alert.assessment_id);

    if (isAssessmentOnly || isLowItem9) {
      const { error: updErr } = await admin
        .from("crisis_alerts")
        .update({ status: "resolved", resolved_at: now })
        .eq("id", alert.id);
      if (updErr) {
        console.warn(`Failed to resolve alert ${alert.id}:`, updErr.message);
      } else {
        resolved++;
        console.log(`Resolved assessment crisis alert ${alert.id}`);
      }
    }
  }

  return resolved;
}

async function dedupeSameDayCompletions(patientCode) {
  const { data: patient, error: pErr } = await admin
    .from("patients")
    .select("id, patient_id, name")
    .eq("patient_id", patientCode)
    .maybeSingle();

  if (pErr) throw new Error(pErr.message);
  if (!patient) {
    console.log(`Patient ${patientCode} not found — skipping dedupe.`);
    return 0;
  }

  const { data: completed, error: cErr } = await admin
    .from("assessments")
    .select("id, assessment_type, score, completed_at")
    .eq("patient_id", patient.id)
    .eq("status", "completed")
    .order("completed_at", { ascending: false });

  if (cErr) throw new Error(cErr.message);

  const byKey = new Map();
  const toDelete = [];

  for (const row of completed ?? []) {
    if (!row.completed_at) continue;
    const day = row.completed_at.split("T")[0];
    const key = `${row.assessment_type}:${day}`;
    if (byKey.has(key)) {
      toDelete.push(row.id);
    } else {
      byKey.set(key, row.id);
    }
  }

  if (!toDelete.length) {
    console.log(`No duplicate same-day completions for ${patientCode}.`);
    return 0;
  }

  for (const id of toDelete) {
    await admin.from("assessment_answers").delete().eq("assessment_id", id);
    const { error: delErr } = await admin.from("assessments").delete().eq("id", id);
    if (delErr) {
      console.warn(`Failed to delete duplicate assessment ${id}:`, delErr.message);
    } else {
      console.log(`Deleted duplicate assessment ${id} for ${patientCode}`);
    }
  }

  return toDelete.length;
}

async function main() {
  const resolved = await resolveAssessmentCrisisAlerts();
  const deduped = await dedupeSameDayCompletions("MM-P0001");
  console.log(`Done. Resolved ${resolved} crisis alert(s), removed ${deduped} duplicate assessment(s).`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
