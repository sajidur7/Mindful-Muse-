import type { Request, Response } from "express";
import { createAdminClient } from "../lib/supabase";
import {
  ensurePatientRecord,
  findApprovedDoctorByEmail,
  linkPatientToDoctor,
} from "../lib/patientHelpers";

const ALLOWED_ROLES = new Set(["patient", "doctor", "admin"]);

export async function handleRegisterUser(req: Request, res: Response) {
  try {
    const { email, password, role, metadata } = req.body ?? {};

    if (!email || !password || !role) {
      res.status(400).json({ error: "Email, password, and role are required." });
      return;
    }

    if (!ALLOWED_ROLES.has(role)) {
      res.status(400).json({ error: "Invalid registration role." });
      return;
    }

    if (String(password).length < 8) {
      res.status(400).json({ error: "Password must be at least 8 characters." });
      return;
    }

    const admin = createAdminClient();
    let wellnessEmail: string | null = null;

    const userMeta: Record<string, unknown> = { ...(metadata ?? {}), role };
    if (typeof userMeta.specializations === "string") {
      try {
        userMeta.specializations = JSON.parse(userMeta.specializations);
      } catch {
        delete userMeta.specializations;
      }
    }

    if (role === "patient") {
      wellnessEmail = String(metadata?.wellness_contact_email ?? "").trim().toLowerCase();
      if (!wellnessEmail) {
        res.status(400).json({ error: "Assigned doctor email is required." });
        return;
      }

      const doctor = await findApprovedDoctorByEmail(admin, wellnessEmail);
      if (!doctor) {
        res.status(400).json({
          error: "No approved doctor found with that email. Ask your doctor to register and get Super Admin approval first.",
        });
        return;
      }
    }

    const { data, error } = await admin.auth.admin.createUser({
      email: String(email).trim(),
      password: String(password),
      email_confirm: true,
      user_metadata: userMeta,
    });

    if (error) {
      const msg = error.message ?? "Registration failed";
      if (/already registered|already exists|email_exists/i.test(msg)) {
        res.status(409).json({ error: "An account with this email already exists." });
        return;
      }
      res.status(400).json({ error: msg });
      return;
    }

    if (role === "patient" && wellnessEmail) {
      let patient;
      try {
        patient = await ensurePatientRecord(admin, {
          userId: data.user.id,
          email: String(email).trim(),
          fullName: String(metadata?.full_name ?? ""),
          wellnessEmail,
        });
      } catch (ensureErr) {
        await admin.auth.admin.deleteUser(data.user.id);
        res.status(400).json({
          error: ensureErr instanceof Error ? ensureErr.message : "Could not create patient record.",
        });
        return;
      }

      if (!patient.assigned_doctor_id) {
        const link = await linkPatientToDoctor(admin, patient.id, wellnessEmail);
        if (!link.doctorId) {
          await admin.auth.admin.deleteUser(data.user.id);
          res.status(400).json({
            error: link.error ?? "Could not link to doctor. Verify the doctor email is correct and approved.",
          });
          return;
        }
      }

      await admin.from("user_roles").upsert({ user_id: data.user.id, role: "patient" });

      const { data: finalPatient } = await admin
        .from("patients")
        .select("patient_id, assigned_doctor_id")
        .eq("user_id", data.user.id)
        .single();

      res.json({
        user: { id: data.user.id, email: data.user.email },
        patient_id: finalPatient?.patient_id,
        linked: Boolean(finalPatient?.assigned_doctor_id),
      });
      return;
    }

    if (role === "doctor") {
      const specs = Array.isArray(userMeta.specializations) ? userMeta.specializations : [];
      await admin.from("user_roles").upsert({ user_id: data.user.id, role: "doctor" });
      await admin.from("profiles").upsert({
        user_id: data.user.id,
        full_name: String(metadata?.full_name ?? ""),
        email: String(email).trim(),
        approval_status: "pending",
      });
      const doctorRow: Record<string, unknown> = {
        user_id: data.user.id,
        name: String(metadata?.full_name ?? ""),
        email: String(email).trim(),
        clinic_name: String(metadata?.clinic_name ?? "Private Practice"),
        specialization: String(metadata?.specialization ?? specs[0] ?? ""),
        phone: metadata?.phone ?? null,
        status: "pending",
      };
      if (specs.length) doctorRow.specializations = specs;
      const { error: docErr } = await admin.from("doctors").upsert(doctorRow, { onConflict: "user_id" });
      if (docErr) {
        console.warn("doctor upsert:", docErr.message);
        await admin.from("doctors").upsert({
          user_id: data.user.id,
          name: String(metadata?.full_name ?? ""),
          email: String(email).trim(),
          clinic_name: String(metadata?.clinic_name ?? "Private Practice"),
          specialization: String(metadata?.specialization ?? specs[0] ?? ""),
          phone: metadata?.phone ?? null,
          status: "pending",
        }, { onConflict: "user_id" });
      }
    }

    if (role === "admin") {
      await admin.from("user_roles").upsert({ user_id: data.user.id, role: "admin" });
      await admin.from("profiles").upsert({
        user_id: data.user.id,
        full_name: String(metadata?.full_name ?? ""),
        email: String(email).trim(),
        approval_status: "pending",
      });
    }

    res.json({
      user: { id: data.user.id, email: data.user.email },
    });
  } catch (e) {
    console.error("register-user error:", e);
    res.status(500).json({
      error: e instanceof Error ? e.message : "Registration failed",
    });
  }
}

/** GET /auth/validate-doctor-email?email=... */
export async function handleValidateDoctorEmail(req: Request, res: Response) {
  try {
    const email = String(req.query.email ?? "").trim().toLowerCase();
    if (!email) {
      res.status(400).json({ valid: false, error: "Email required" });
      return;
    }
    const admin = createAdminClient();
    const approved = await findApprovedDoctorByEmail(admin, email);
    if (approved) {
      res.json({ valid: true, status: "approved", doctor_id: approved.id });
      return;
    }

    const { data: doctors } = await admin.from("doctors").select("id, status, email, user_id");
    for (const d of doctors ?? []) {
      const matchesEmail = d.email?.trim().toLowerCase() === email;
      let authEmailMatch = false;
      if (d.user_id) {
        const { data: { user } } = await admin.auth.admin.getUserById(d.user_id);
        authEmailMatch = user?.email?.trim().toLowerCase() === email;
      }
      if (matchesEmail || authEmailMatch) {
        res.json({
          valid: false,
          status: d.status === "approved" ? "approved" : "pending",
          doctor_id: d.id,
        });
        return;
      }
    }

    res.json({ valid: false, status: "not_found", doctor_id: null });
  } catch (e) {
    res.status(500).json({ valid: false, error: e instanceof Error ? e.message : "Validation failed" });
  }
}
