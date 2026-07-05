import type { createAdminClient } from "../lib/supabase";

type AdminClient = ReturnType<typeof createAdminClient>;

export async function findApprovedDoctorByEmail(admin: AdminClient, email: string) {
  const normalized = email.trim().toLowerCase();
  const { data: doctors } = await admin
    .from("doctors")
    .select("id, status, email, user_id")
    .eq("status", "approved");

  for (const d of doctors ?? []) {
    if (d.email?.trim().toLowerCase() === normalized) return d;
    if (d.user_id) {
      const { data: { user } } = await admin.auth.admin.getUserById(d.user_id);
      if (user?.email?.trim().toLowerCase() === normalized) return d;
    }
  }
  return null;
}

export async function nextPatientId(admin: AdminClient): Promise<string> {
  const { data: rpcId, error } = await admin.rpc("generate_patient_id");
  if (!error && typeof rpcId === "string" && rpcId) return rpcId;

  const { data } = await admin.from("patients").select("patient_id").not("patient_id", "is", null);
  let max = 0;
  for (const row of data ?? []) {
    const match = row.patient_id?.match(/^MM-P(\d+)$/i);
    if (match) max = Math.max(max, parseInt(match[1], 10));
  }
  return `MM-P${String(max + 1).padStart(4, "0")}`;
}

export async function ensurePatientRecord(
  admin: AdminClient,
  params: {
    userId: string;
    email: string;
    fullName?: string;
    wellnessEmail?: string | null;
  },
) {
  const wellness = params.wellnessEmail?.trim().toLowerCase() || null;
  const normalizedEmail = params.email?.trim().toLowerCase() || "";

  let { data: patient } = await admin
    .from("patients")
    .select("*")
    .eq("user_id", params.userId)
    .maybeSingle();

  if (!patient && normalizedEmail) {
    const { data: emailMatches } = await admin
      .from("patients")
      .select("*")
      .ilike("email", normalizedEmail)
      .order("created_at", { ascending: true });

    const claimable = (emailMatches ?? []).find(
      (row) => !row.user_id || row.user_id === params.userId,
    );
    if (claimable) patient = claimable;
  }

  if (!patient) {
    const patient_id = await nextPatientId(admin);
    const { data: created, error } = await admin
      .from("patients")
      .insert({
        user_id: params.userId,
        patient_id,
        name: params.fullName ?? "",
        email: params.email,
        wellness_contact_email: wellness,
      })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    patient = created;
  } else {
    const patch: Record<string, unknown> = {};
    if (!patient.user_id) patch.user_id = params.userId;
    if (!patient.patient_id) patch.patient_id = await nextPatientId(admin);
    if (params.fullName && !patient.name) patch.name = params.fullName;
    if (normalizedEmail && !patient.email) patch.email = params.email;
    if (wellness && !patient.wellness_contact_email) patch.wellness_contact_email = wellness;

    if (Object.keys(patch).length) {
      const { data: updated, error } = await admin
        .from("patients")
        .update({ ...patch, updated_at: new Date().toISOString() })
        .eq("id", patient.id)
        .select("*")
        .single();
      if (error) throw new Error(error.message);
      patient = updated ?? patient;
    }
  }

  return patient;
}

export async function linkPatientToDoctor(
  admin: AdminClient,
  patientRecordId: string,
  wellnessEmail: string,
): Promise<{ doctorId: string | null; error?: string }> {
  const normalized = wellnessEmail.trim().toLowerCase();
  if (!normalized) return { doctorId: null, error: "Doctor email is required" };

  const doctor = await findApprovedDoctorByEmail(admin, normalized);
  if (!doctor) {
    return { doctorId: null, error: "No approved doctor found with that email" };
  }

  const { error: patientErr } = await admin
    .from("patients")
    .update({
      assigned_doctor_id: doctor.id,
      wellness_contact_email: normalized,
      updated_at: new Date().toISOString(),
    })
    .eq("id", patientRecordId);

  if (patientErr) return { doctorId: null, error: patientErr.message };

  const relError = await ensureDoctorPatientRelationship(admin, doctor.id, patientRecordId);
  if (relError) return { doctorId: null, error: relError };

  return { doctorId: doctor.id };
}

/** Ensure relationship row exists (patient list reads from this table). */
export async function ensureDoctorPatientRelationship(
  admin: AdminClient,
  doctorId: string,
  patientRecordId: string,
): Promise<string | null> {
  const { data: existing } = await admin
    .from("doctor_patient_relationships")
    .select("id, status")
    .eq("doctor_id", doctorId)
    .eq("patient_id", patientRecordId)
    .maybeSingle();

  if (existing) {
    if (existing.status !== "active") {
      const { error } = await admin
        .from("doctor_patient_relationships")
        .update({ status: "active" })
        .eq("id", existing.id);
      if (error) return error.message;
    }
    return null;
  }

  const { error: insertErr } = await admin.from("doctor_patient_relationships").insert({
    doctor_id: doctorId,
    patient_id: patientRecordId,
    status: "active",
  });

  if (insertErr) {
    if (insertErr.code === "23505") {
      const { error: updateErr } = await admin
        .from("doctor_patient_relationships")
        .update({ status: "active" })
        .eq("doctor_id", doctorId)
        .eq("patient_id", patientRecordId);
      if (updateErr) return updateErr.message;
      return null;
    }
    return insertErr.message;
  }

  return null;
}

/** Backfill relationship rows for patients already assigned to a doctor. */
export async function syncDoctorPatientLinks(admin: AdminClient, doctorId: string): Promise<void> {
  const { data: assigned } = await admin
    .from("patients")
    .select("id")
    .eq("assigned_doctor_id", doctorId);

  for (const row of assigned ?? []) {
    await ensureDoctorPatientRelationship(admin, doctorId, row.id);
  }
}
