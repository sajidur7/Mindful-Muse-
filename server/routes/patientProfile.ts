import type { Request, Response } from "express";
import { requirePatientUser } from "../lib/authHelpers";
import {
  ensurePatientRecord,
  findApprovedDoctorByEmail,
  linkPatientToDoctor,
  syncDoctorPatientLinks,
  ensureDoctorPatientRelationship,
} from "../lib/patientHelpers";

/** GET /patient/me — ensure patient row, patient_id, and doctor link (service role). */
export async function handlePatientMe(req: Request, res: Response) {
  try {
    const auth = await requirePatientUser(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }

    const fullName = String(auth.user.user_metadata?.full_name ?? "");
    const wellnessFromMeta = auth.user.user_metadata?.wellness_contact_email as string | undefined;

    let patient = await ensurePatientRecord(auth.admin, {
      userId: auth.user.id,
      email: auth.user.email ?? "",
      fullName,
      wellnessEmail: wellnessFromMeta,
    });

    const wellnessEmail = patient.wellness_contact_email || wellnessFromMeta || null;
    if (wellnessEmail) {
      if (!patient.assigned_doctor_id) {
        const link = await linkPatientToDoctor(auth.admin, patient.id, wellnessEmail);
        if (link.doctorId) {
          const { data: refreshed } = await auth.admin
            .from("patients")
            .select("*")
            .eq("id", patient.id)
            .single();
          if (refreshed) patient = refreshed;
        }
      } else {
        await ensureDoctorPatientRelationship(auth.admin, patient.assigned_doctor_id, patient.id);
      }
    }

    let assignedDoctor = null;
    if (patient.assigned_doctor_id) {
      const { data: doctor } = await auth.admin
        .from("doctors")
        .select("id, name, doctor_id, doctor_code, clinic_name, email, specialization, status")
        .eq("id", patient.assigned_doctor_id)
        .maybeSingle();
      assignedDoctor = doctor;
    }

    res.json({ patient, assigned_doctor: assignedDoctor });
  } catch (e) {
    console.error("patient/me error:", e);
    res.status(500).json({ error: e instanceof Error ? e.message : "Failed to load patient profile" });
  }
}

/** PATCH /patient/me — update emergency contact and optionally link doctor by email. */
export async function handleUpdatePatientMe(req: Request, res: Response) {
  try {
    const auth = await requirePatientUser(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }

    const body = req.body ?? {};
    const emergency_contact_name =
      typeof body.emergency_contact_name === "string" ? body.emergency_contact_name.trim() : undefined;
    const emergency_contact_phone =
      typeof body.emergency_contact_phone === "string" ? body.emergency_contact_phone.trim() : undefined;
    const wellness_contact_email =
      typeof body.wellness_contact_email === "string"
        ? body.wellness_contact_email.trim().toLowerCase()
        : undefined;

    let patient = await ensurePatientRecord(auth.admin, {
      userId: auth.user.id,
      email: auth.user.email ?? "",
      fullName: String(auth.user.user_metadata?.full_name ?? ""),
    });

    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (emergency_contact_name !== undefined) patch.emergency_contact_name = emergency_contact_name || null;
    if (emergency_contact_phone !== undefined) patch.emergency_contact_phone = emergency_contact_phone || null;
    if (wellness_contact_email !== undefined) patch.wellness_contact_email = wellness_contact_email || null;

    const { data: updated, error: updateError } = await auth.admin
      .from("patients")
      .update(patch)
      .eq("id", patient.id)
      .select("*")
      .single();

    if (updateError) {
      res.status(400).json({ error: updateError.message });
      return;
    }

    patient = updated;

    if (wellness_contact_email) {
      const doctor = await findApprovedDoctorByEmail(auth.admin, wellness_contact_email);
      if (!doctor) {
        res.status(400).json({
          error: "No approved doctor found with that email. Ask your doctor to register and get Super Admin approval first.",
          patient,
        });
        return;
      }

      const link = await linkPatientToDoctor(auth.admin, patient.id, wellness_contact_email);
      if (link.error) {
        res.status(400).json({ error: link.error, patient });
        return;
      }

      const { data: refreshed } = await auth.admin.from("patients").select("*").eq("id", patient.id).single();
      if (refreshed) patient = refreshed;
    }

    let assignedDoctor = null;
    if (patient.assigned_doctor_id) {
      const { data: doctor } = await auth.admin
        .from("doctors")
        .select("id, name, doctor_id, doctor_code, clinic_name, email, specialization, status")
        .eq("id", patient.assigned_doctor_id)
        .maybeSingle();
      assignedDoctor = doctor;
    }

    res.json({ patient, assigned_doctor: assignedDoctor });
  } catch (e) {
    console.error("patient/me PATCH error:", e);
    res.status(500).json({ error: e instanceof Error ? e.message : "Failed to update profile" });
  }
}
