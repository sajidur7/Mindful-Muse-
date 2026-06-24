import type { Request, Response } from "express";
import { doctorHasPatient, requireApprovedDoctor, requirePatientUser } from "../lib/authHelpers";
import { ensurePatientRecord } from "../lib/patientHelpers";

const MESSAGES_MIGRATION = "supabase/migrations/20260627000000_doctor_patient_messages.sql";

function isMissingTableError(error: { message?: string; code?: string } | null): boolean {
  const msg = error?.message ?? "";
  if (error?.code === "42P01") return true;
  if (msg.includes("doctor_patient_messages") && (msg.includes("does not exist") || msg.includes("schema cache"))) {
    return true;
  }
  return false;
}

function migrationRequiredMessage(): string {
  return `Table doctor_patient_messages is missing. Run \`npm run apply:doctor-messages\` locally, or paste ${MESSAGES_MIGRATION} in Supabase SQL Editor.`;
}

function migrationRequiredResponse(res: Response) {
  res.status(503).json({
    error: migrationRequiredMessage(),
    code: "migration_required",
    migration: MESSAGES_MIGRATION,
    applyCommand: "npm run apply:doctor-messages",
  });
}

async function resolvePatientDoctorId(
  admin: Parameters<typeof doctorHasPatient>[0],
  patientRecordId: string,
): Promise<string | null> {
  const { data: patient } = await admin
    .from("patients")
    .select("assigned_doctor_id")
    .eq("id", patientRecordId)
    .maybeSingle();

  if (patient?.assigned_doctor_id) return patient.assigned_doctor_id;

  const { data: rel } = await admin
    .from("doctor_patient_relationships")
    .select("doctor_id")
    .eq("patient_id", patientRecordId)
    .eq("status", "active")
    .limit(1)
    .maybeSingle();

  return rel?.doctor_id ?? null;
}

/** GET /doctor/patients/:patientId/messages */
export async function handleDoctorPatientMessagesList(req: Request, res: Response) {
  try {
    const auth = await requireApprovedDoctor(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }

    const patientRecordId = req.params.patientId;
    const allowed = await doctorHasPatient(auth.admin, auth.doctor.id, patientRecordId);
    if (!allowed) {
      res.status(403).json({ error: "Patient not assigned to you" });
      return;
    }

    const { data, error } = await auth.admin
      .from("doctor_patient_messages")
      .select("id, doctor_id, patient_id, sender_role, body, created_at, read_at")
      .eq("doctor_id", auth.doctor.id)
      .eq("patient_id", patientRecordId)
      .order("created_at", { ascending: true })
      .limit(200);

    if (error) {
      if (isMissingTableError(error)) {
        migrationRequiredResponse(res);
        return;
      }
      res.status(400).json({ error: error.message });
      return;
    }

    const unreadPatientIds = (data ?? [])
      .filter((m) => m.sender_role === "patient" && !m.read_at)
      .map((m) => m.id);

    if (unreadPatientIds.length) {
      await auth.admin
        .from("doctor_patient_messages")
        .update({ read_at: new Date().toISOString() })
        .in("id", unreadPatientIds);
    }

    res.json({ messages: data ?? [] });
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : "Failed to load messages" });
  }
}

/** POST /doctor/patients/:patientId/messages */
export async function handleDoctorPatientMessageSend(req: Request, res: Response) {
  try {
    const auth = await requireApprovedDoctor(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }

    const patientRecordId = req.params.patientId;
    const body = String(req.body?.body ?? "").trim();
    if (!body) {
      res.status(400).json({ error: "body required" });
      return;
    }
    if (body.length > 10000) {
      res.status(400).json({ error: "Message too long (max 10,000 characters)" });
      return;
    }

    const allowed = await doctorHasPatient(auth.admin, auth.doctor.id, patientRecordId);
    if (!allowed) {
      res.status(403).json({ error: "Patient not assigned to you" });
      return;
    }

    const { data: message, error } = await auth.admin
      .from("doctor_patient_messages")
      .insert({
        doctor_id: auth.doctor.id,
        patient_id: patientRecordId,
        sender_role: "doctor",
        body,
      })
      .select("id, doctor_id, patient_id, sender_role, body, created_at, read_at")
      .single();

    if (error) {
      if (isMissingTableError(error)) {
        migrationRequiredResponse(res);
        return;
      }
      res.status(400).json({ error: error.message });
      return;
    }

    res.json({ message });
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : "Failed to send message" });
  }
}

/** GET /patient/doctor-messages */
export async function handlePatientDoctorMessages(req: Request, res: Response) {
  try {
    const auth = await requirePatientUser(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }

    const patient = await ensurePatientRecord(auth.admin, {
      userId: auth.user.id,
      email: auth.user.email ?? "",
      fullName: String(auth.user.user_metadata?.full_name ?? ""),
    });

    const doctorId = await resolvePatientDoctorId(auth.admin, patient.id);
    if (!doctorId) {
      res.json({ messages: [], doctor: null });
      return;
    }

    const { data: doctor } = await auth.admin
      .from("doctors")
      .select("id, name, clinic_name, doctor_id")
      .eq("id", doctorId)
      .maybeSingle();

    const { data, error } = await auth.admin
      .from("doctor_patient_messages")
      .select("id, sender_role, body, created_at, read_at")
      .eq("patient_id", patient.id)
      .eq("doctor_id", doctorId)
      .order("created_at", { ascending: true })
      .limit(200);

    if (error) {
      if (isMissingTableError(error)) {
        res.json({
          messages: [],
          doctor: doctor ?? null,
          warning: migrationRequiredMessage(),
          code: "migration_required",
          migration: MESSAGES_MIGRATION,
          applyCommand: "npm run apply:doctor-messages",
        });
        return;
      }
      res.status(400).json({ error: error.message });
      return;
    }

    const unreadDoctorIds = (data ?? [])
      .filter((m) => m.sender_role === "doctor" && !m.read_at)
      .map((m) => m.id);

    if (unreadDoctorIds.length) {
      await auth.admin
        .from("doctor_patient_messages")
        .update({ read_at: new Date().toISOString() })
        .in("id", unreadDoctorIds);
    }

    res.json({ messages: data ?? [], doctor: doctor ?? null });
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : "Failed to load doctor messages" });
  }
}

/** POST /patient/doctor-messages */
export async function handlePatientDoctorMessageReply(req: Request, res: Response) {
  try {
    const auth = await requirePatientUser(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }

    const body = String(req.body?.body ?? "").trim();
    if (!body) {
      res.status(400).json({ error: "body required" });
      return;
    }
    if (body.length > 10000) {
      res.status(400).json({ error: "Message too long (max 10,000 characters)" });
      return;
    }

    const patient = await ensurePatientRecord(auth.admin, {
      userId: auth.user.id,
      email: auth.user.email ?? "",
    });

    const doctorId = await resolvePatientDoctorId(auth.admin, patient.id);
    if (!doctorId) {
      res.status(400).json({ error: "No assigned doctor — link your doctor in Profile first." });
      return;
    }

    const { data: message, error } = await auth.admin
      .from("doctor_patient_messages")
      .insert({
        doctor_id: doctorId,
        patient_id: patient.id,
        sender_role: "patient",
        body,
      })
      .select("id, sender_role, body, created_at, read_at")
      .single();

    if (error) {
      if (isMissingTableError(error)) {
        migrationRequiredResponse(res);
        return;
      }
      res.status(400).json({ error: error.message });
      return;
    }

    res.json({ message });
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : "Failed to send message" });
  }
}
