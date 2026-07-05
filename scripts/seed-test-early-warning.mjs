#!/usr/bin/env node
/**
 * Seed or remove demo early warnings for UI preview/testing.
 *
 * Usage:
 *   npm run seed:test-early-warning          # insert demo warning
 *   npm run seed:test-early-warning -- remove # delete demo warnings
 *
 * Requires: SUPABASE_SERVICE_ROLE_KEY (+ SUPABASE_URL) in .env
 */
import "dotenv/config";
import { createClient } from "@supabase/supabase-js";

const PATIENT_EMAIL = "ashrafulrahat1819@gmail.com";
const DOCTOR_EMAIL = "sajidurrahman2132@gmail.com";
/** Internal marker for remove script only — never shown in UI */
const TEST_RULE = "test_demo_early_warning";
const LEGACY_TEST_MARKER = "[TEST]";

const DEMO_WARNING = {
  warning_type: "phq9_elevated",
  severity: "high",
  title: "Early Warning: PHQ-9 — Moderately Severe Depression",
  description:
    "Latest PHQ-9 indicates moderately severe depression (score 18). Consider follow-up and reassessment.",
  rule_triggered: TEST_RULE,
  status: "active",
};

const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !serviceKey) {
  console.error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env");
  process.exit(1);
}

const admin = createClient(url, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function findPatient() {
  const { data, error } = await admin
    .from("patients")
    .select("id, patient_id, name, email, assigned_doctor_id")
    .or(`email.eq.${PATIENT_EMAIL},wellness_contact_email.eq.${PATIENT_EMAIL}`)
    .limit(1);

  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error(`Patient not found: ${PATIENT_EMAIL}`);
  return data[0];
}

async function findDoctor(patient) {
  if (patient.assigned_doctor_id) {
    const { data } = await admin
      .from("doctors")
      .select("id, doctor_id, name, email")
      .eq("id", patient.assigned_doctor_id)
      .maybeSingle();
    if (data) return data;
  }

  const { data: profile } = await admin
    .from("profiles")
    .select("user_id")
    .eq("email", DOCTOR_EMAIL)
    .maybeSingle();

  if (!profile?.user_id) throw new Error(`Doctor profile not found: ${DOCTOR_EMAIL}`);

  const { data: doctor } = await admin
    .from("doctors")
    .select("id, doctor_id, name, email")
    .eq("user_id", profile.user_id)
    .maybeSingle();

  if (!doctor) throw new Error(`Doctor not found: ${DOCTOR_EMAIL}`);
  return doctor;
}

async function ensureRelationship(doctorId, patientId) {
  const { data: existing } = await admin
    .from("doctor_patient_relationships")
    .select("id")
    .eq("doctor_id", doctorId)
    .eq("patient_id", patientId)
    .eq("status", "active")
    .maybeSingle();

  if (existing) return;

  const { error } = await admin.from("doctor_patient_relationships").insert({
    doctor_id: doctorId,
    patient_id: patientId,
    status: "active",
    notes: "Demo relationship for early warning preview",
  });

  if (error) throw new Error(`Failed to link patient to doctor: ${error.message}`);
  console.log("Created doctor-patient relationship.");
}

async function seed() {
  const patient = await findPatient();
  const doctor = await findDoctor(patient);

  console.log(`Patient: ${patient.name ?? patient.patient_id} (${patient.email})`);
  console.log(`Doctor:  ${doctor.name ?? doctor.doctor_id} (${doctor.email})`);

  await ensureRelationship(doctor.id, patient.id);

  if (patient.assigned_doctor_id !== doctor.id) {
    await admin.from("patients").update({ assigned_doctor_id: doctor.id }).eq("id", patient.id);
    console.log("Updated patient assigned_doctor_id.");
  }

  const { data: existing } = await admin
    .from("early_warnings")
    .select("id, title, status")
    .eq("patient_id", patient.id)
    .eq("rule_triggered", TEST_RULE)
    .eq("status", "active")
    .maybeSingle();

  if (existing) {
    const { data: updated, error: updateError } = await admin
      .from("early_warnings")
      .update({
        doctor_id: doctor.id,
        ...DEMO_WARNING,
      })
      .eq("id", existing.id)
      .select()
      .single();

    if (updateError) throw new Error(updateError.message);
    console.log(`Updated demo early warning: ${updated.id}`);
    console.log(`View at: http://localhost:8090/doctor/early-warnings (sign in as ${DOCTOR_EMAIL})`);
    return;
  }

  const { data: warning, error } = await admin
    .from("early_warnings")
    .insert({
      patient_id: patient.id,
      doctor_id: doctor.id,
      ...DEMO_WARNING,
    })
    .select()
    .single();

  if (error) throw new Error(error.message);

  console.log(`Created demo early warning: ${warning.id}`);
  console.log(`View at: http://localhost:8090/doctor/early-warnings (sign in as ${DOCTOR_EMAIL})`);
}

async function remove() {
  const { data: warnings, error } = await admin
    .from("early_warnings")
    .select("id, title, patient_id")
    .or(`rule_triggered.eq.${TEST_RULE},title.ilike.%${LEGACY_TEST_MARKER}%,description.ilike.%${LEGACY_TEST_MARKER}%`);

  if (error) throw new Error(error.message);

  if (!warnings?.length) {
    console.log("No demo early warnings found.");
    return;
  }

  const ids = warnings.map((w) => w.id);
  const { error: delError } = await admin.from("early_warnings").delete().in("id", ids);
  if (delError) throw new Error(delError.message);

  console.log(`Removed ${ids.length} demo early warning(s):`);
  for (const w of warnings) {
    console.log(`  - ${w.id}: ${w.title}`);
  }
}

const action = process.argv[2] === "remove" ? "remove" : "seed";

try {
  if (action === "remove") {
    await remove();
  } else {
    await seed();
  }
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
}
