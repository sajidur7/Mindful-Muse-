import type { Request } from "express";
import { createAdminClient } from "./supabase";

type AdminClient = ReturnType<typeof createAdminClient>;

function normalizeDoctorStatus(status: string | null | undefined): string | null {
  if (!status) return null;
  const s = status.trim().toLowerCase();
  if (s === "active") return "approved";
  return s;
}

export async function findDoctorForUser(
  admin: AdminClient,
  userId: string,
  email: string | null | undefined,
) {
  const { data: byUserId } = await admin.from("doctors").select("*").eq("user_id", userId).maybeSingle();
  if (byUserId) return byUserId;

  const normalizedEmail = email?.trim().toLowerCase();
  if (!normalizedEmail) return null;

  const { data: doctors } = await admin.from("doctors").select("*");
  for (const row of doctors ?? []) {
    const rowEmail = row.email?.trim().toLowerCase();
    if (rowEmail === normalizedEmail) return row;
    if (row.user_id) {
      const { data: { user } } = await admin.auth.admin.getUserById(row.user_id);
      if (user?.email?.trim().toLowerCase() === normalizedEmail) return row;
    }
  }

  return null;
}

/** Resolve approved doctor for auth user; links user_id when found by email. */
export async function resolveApprovedDoctorForUser(
  admin: AdminClient,
  userId: string,
  email: string | null | undefined,
) {
  const doctor = await findDoctorForUser(admin, userId, email);
  if (!doctor?.id) return null;

  const status = normalizeDoctorStatus(doctor.status as string);
  if (status !== "approved") return null;

  if (!doctor.user_id) {
    await admin.from("doctors").update({ user_id: userId }).eq("id", doctor.id);
    doctor.user_id = userId;
  }

  return { id: doctor.id as string, status: status as string };
}

function sessionAuthError(error: { message?: string } | null) {
  const msg = error?.message?.toLowerCase() ?? "";
  if (msg.includes("expired") || msg.includes("invalid jwt")) {
    return "Session expired. Please sign in again.";
  }
  return "Invalid session. Please sign in again.";
}

export async function requirePatientUser(req: Request) {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith("Bearer ")) {
    return { ok: false as const, status: 401, error: "Unauthorized" };
  }

  const admin = createAdminClient();
  const token = authHeader.slice(7);
  const { data: userData, error: userError } = await admin.auth.getUser(token);
  if (userError || !userData.user) {
    return { ok: false as const, status: 401, error: sessionAuthError(userError) };
  }

  const user = userData.user;
  const { data: roleRow } = await admin.from("user_roles").select("role").eq("user_id", user.id).maybeSingle();
  const role = roleRow?.role ?? user.user_metadata?.role ?? "patient";

  if (role !== "patient") {
    return { ok: false as const, status: 403, error: "Patient access only" };
  }

  return { ok: true as const, admin, user };
}

export async function requireApprovedDoctor(req: Request) {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith("Bearer ")) {
    return { ok: false as const, status: 401, error: "Unauthorized" };
  }

  const admin = createAdminClient();
  const token = authHeader.slice(7);
  const { data: userData, error: userError } = await admin.auth.getUser(token);
  if (userError || !userData.user) {
    return { ok: false as const, status: 401, error: "Invalid session" };
  }

  const resolved = await resolveApprovedDoctorForUser(admin, userData.user.id, userData.user.email);
  if (!resolved) {
    return { ok: false as const, status: 403, error: "Approved doctor access only" };
  }

  const { data: doctor } = await admin
    .from("doctors")
    .select("id, status, name, email")
    .eq("id", resolved.id)
    .maybeSingle();

  if (!doctor?.id) {
    return { ok: false as const, status: 403, error: "Approved doctor access only" };
  }

  return { ok: true as const, admin, user: userData.user, doctor };
}

export async function doctorHasPatient(
  admin: ReturnType<typeof createAdminClient>,
  doctorId: string,
  patientRecordId: string,
): Promise<boolean> {
  const { data: rel } = await admin
    .from("doctor_patient_relationships")
    .select("id")
    .eq("doctor_id", doctorId)
    .eq("patient_id", patientRecordId)
    .eq("status", "active")
    .maybeSingle();
  if (rel) return true;

  const { data: patient } = await admin
    .from("patients")
    .select("id")
    .eq("id", patientRecordId)
    .eq("assigned_doctor_id", doctorId)
    .maybeSingle();
  return Boolean(patient);
}
