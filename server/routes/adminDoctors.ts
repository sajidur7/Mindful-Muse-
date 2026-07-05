import type { Request, Response } from "express";
import { createAdminClient } from "../lib/supabase";
import { findDoctorForUser, resolveApprovedDoctorForUser } from "../lib/authHelpers";
import { syncDoctorPatientLinks, ensureDoctorPatientRelationship } from "../lib/patientHelpers";
import { daysBetween } from "../lib/analyticsInsights.js";
import { resolveMoodScore } from "../lib/clinicalCheckIn.js";
import {
  applyWellnessSuppression,
  computePatientAttentionFlags,
  loadPatientAttentionContext,
} from "../lib/doctorPatientAttention.js";

async function requirePlatformAdmin(req: Request): Promise<{ ok: true; admin: ReturnType<typeof createAdminClient> } | { ok: false; status: number; error: string }> {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith("Bearer ")) {
    return { ok: false, status: 401, error: "Unauthorized" };
  }

  const token = authHeader.slice(7);
  const admin = createAdminClient();
  const { data: userData, error: userError } = await admin.auth.getUser(token);
  if (userError || !userData.user) {
    return { ok: false, status: 401, error: "Invalid session" };
  }

  const email = userData.user.email?.toLowerCase() ?? "";
  const { data: roleRow } = await admin.from("user_roles").select("role").eq("user_id", userData.user.id).maybeSingle();
  const role = roleRow?.role ?? "";
  const isPlatformAdmin = role === "admin" || role === "super_admin" || email === "incognitoshimul@gmail.com";

  if (!isPlatformAdmin) {
    return { ok: false, status: 403, error: "Admin access only" };
  }

  return { ok: true, admin };
}

function nextDoctorId(existing: { doctor_id: string | null }[]): string {
  let max = 0;
  for (const row of existing) {
    const match = row.doctor_id?.match(/^MM-D(\d+)$/);
    if (match) max = Math.max(max, parseInt(match[1], 10));
  }
  return `MM-D${String(max + 1).padStart(3, "0")}`;
}

function randomDoctorCode(): string {
  return `DOC-${String(Math.floor(Math.random() * 99999) + 1).padStart(5, "0")}`;
}

/** Columns confirmed in core migrations; omit specializations/clinic_id until optional migrations run. */
const DOCTOR_API_FIELDS =
  "id, user_id, name, email, status, specialization, clinic_name, phone, doctor_id, doctor_code, bio, created_at, updated_at";

function omitLicenseNumber<T extends Record<string, unknown>>(row: T): Omit<T, "license_number"> {
  const { license_number: _omit, ...rest } = row;
  return rest;
}

/** Platform admin doctor list — bypasses client RLS (service role). */
export async function handleAdminListDoctors(req: Request, res: Response) {
  try {
    const auth = await requirePlatformAdmin(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }

    const status = typeof req.query.status === "string" ? req.query.status : undefined;
    const includePatients = req.query.include === "patients" || req.query.includePatients === "true";
    let query = auth.admin.from("doctors").select(DOCTOR_API_FIELDS).order("created_at", { ascending: false });
    if (status && status !== "all") query = query.eq("status", status);

    const { data, error } = await query;
    if (error) {
      res.status(400).json({ error: error.message });
      return;
    }

    const doctors = (data ?? []).map((row) => omitLicenseNumber(row as Record<string, unknown>));
    if (!includePatients || !doctors.length) {
      res.json({ doctors });
      return;
    }

    const doctorIds = doctors.map((d) => d.id as string);
    const { data: rels, error: relError } = await auth.admin
      .from("doctor_patient_relationships")
      .select("doctor_id, patient_id, patients(id, patient_id, name, email)")
      .in("doctor_id", doctorIds)
      .eq("status", "active");

    if (relError) {
      res.status(400).json({ error: relError.message });
      return;
    }

    const patientsByDoctor = new Map<string, Array<{ id: string; patient_id: string; name: string | null; email: string | null }>>();
    for (const rel of rels ?? []) {
      const patient = rel.patients as { id: string; patient_id: string; name: string | null; email: string | null } | null;
      if (!patient) continue;
      const list = patientsByDoctor.get(rel.doctor_id as string) ?? [];
      list.push(patient);
      patientsByDoctor.set(rel.doctor_id as string, list);
    }

    const withPatients = doctors.map((doc) => ({
      ...doc,
      patients: patientsByDoctor.get(doc.id as string) ?? [],
      patient_count: (patientsByDoctor.get(doc.id as string) ?? []).length,
    }));

    res.json({ doctors: withPatients });
  } catch (e) {
    console.error("admin/doctors error:", e);
    res.status(500).json({ error: e instanceof Error ? e.message : "Failed to load doctors" });
  }
}

/** Super Admin / admin patient list — bypasses client RLS (service role). */
export async function handleAdminListPatients(req: Request, res: Response) {
  try {
    const auth = await requirePlatformAdmin(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }

    const { data: patientRows, error: patientError } = await auth.admin
      .from("patients")
      .select("id, patient_id, user_id, name, email, wellness_contact_email, assigned_doctor_id, created_at")
      .order("created_at", { ascending: false });

    if (patientError) {
      res.status(400).json({ error: patientError.message });
      return;
    }

    const doctorIds = [...new Set((patientRows ?? []).map((p) => p.assigned_doctor_id).filter(Boolean))] as string[];
    let doctorMap = new Map<string, { id: string; name: string | null; doctor_id: string | null; doctor_code: string | null; email: string | null }>();

    if (doctorIds.length) {
      const { data: doctorRows, error: doctorError } = await auth.admin
        .from("doctors")
        .select("id, name, doctor_id, doctor_code, email")
        .in("id", doctorIds);

      if (doctorError) {
        res.status(400).json({ error: doctorError.message });
        return;
      }

      doctorMap = new Map((doctorRows ?? []).map((d) => [d.id as string, d as { id: string; name: string | null; doctor_id: string | null; doctor_code: string | null; email: string | null }]));
    }

    const patients = (patientRows ?? []).map((p) => ({
      ...p,
      doctors: p.assigned_doctor_id ? doctorMap.get(p.assigned_doctor_id as string) ?? null : null,
    }));

    res.json({ patients });
  } catch (e) {
    console.error("admin/patients error:", e);
    res.status(500).json({ error: e instanceof Error ? e.message : "Failed to load patients" });
  }
}

export async function handleAdminRejectDoctor(req: Request, res: Response) {
  try {
    const auth = await requirePlatformAdmin(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }

    const doctorUuid = req.params.id;
    const { data: existing, error: fetchError } = await auth.admin
      .from("doctors")
      .select("status, user_id")
      .eq("id", doctorUuid)
      .maybeSingle();

    if (fetchError || !existing) {
      res.status(404).json({ error: "Doctor not found" });
      return;
    }

    if (existing.status !== "pending") {
      res.status(400).json({ error: "Only pending doctor registrations can be rejected" });
      return;
    }

    const { error: updateError } = await auth.admin
      .from("doctors")
      .update({ status: "suspended", updated_at: new Date().toISOString() })
      .eq("id", doctorUuid);

    if (updateError) {
      res.status(400).json({ error: updateError.message });
      return;
    }

    if (existing.user_id) {
      await auth.admin.from("profiles").update({ approval_status: "suspended" }).eq("user_id", existing.user_id);
    }

    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : "Reject failed" });
  }
}

export async function handleAdminApproveDoctor(req: Request, res: Response) {
  try {
    const auth = await requirePlatformAdmin(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }

    const doctorUuid = req.params.id;
    const { data: existing, error: fetchError } = await auth.admin
      .from("doctors")
      .select("doctor_id, doctor_code, status")
      .eq("id", doctorUuid)
      .maybeSingle();

    if (fetchError || !existing) {
      res.status(404).json({ error: "Doctor not found" });
      return;
    }

    const { data: allIds } = await auth.admin.from("doctors").select("doctor_id").not("doctor_id", "is", null);
    const doctor_id = existing.doctor_id || nextDoctorId(allIds ?? []);
    const doctor_code = existing.doctor_code || randomDoctorCode();

    const { data: updated, error: updateError } = await auth.admin
      .from("doctors")
      .update({ status: "approved", doctor_id, doctor_code, updated_at: new Date().toISOString() })
      .eq("id", doctorUuid)
      .select("doctor_id, doctor_code, status, user_id")
      .single();

    if (updateError) {
      res.status(400).json({ error: updateError.message });
      return;
    }

    if (updated.user_id) {
      await auth.admin.from("profiles").update({ approval_status: "active" }).eq("user_id", updated.user_id);
    }

    res.json({ doctor_id: updated.doctor_id, doctor_code: updated.doctor_code, status: updated.status });
  } catch (e) {
    console.error("admin/approve-doctor error:", e);
    res.status(500).json({ error: e instanceof Error ? e.message : "Approve failed" });
  }
}

export async function handleAdminSuspendDoctor(req: Request, res: Response) {
  try {
    const auth = await requirePlatformAdmin(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }

    const { error } = await auth.admin
      .from("doctors")
      .update({ status: "suspended", updated_at: new Date().toISOString() })
      .eq("id", req.params.id);

    if (error) {
      res.status(400).json({ error: error.message });
      return;
    }
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : "Suspend failed" });
  }
}

export async function handleAdminReinstateDoctor(req: Request, res: Response) {
  try {
    const auth = await requirePlatformAdmin(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }

    const doctorUuid = req.params.id;
    const { data: existing, error: fetchError } = await auth.admin
      .from("doctors")
      .select("doctor_id, doctor_code, status, user_id")
      .eq("id", doctorUuid)
      .maybeSingle();

    if (fetchError || !existing) {
      res.status(404).json({ error: "Doctor not found" });
      return;
    }

    if (existing.status !== "suspended") {
      res.status(400).json({ error: "Only suspended doctors can be reinstated" });
      return;
    }

    const { data: allIds } = await auth.admin.from("doctors").select("doctor_id").not("doctor_id", "is", null);
    const doctor_id = existing.doctor_id || nextDoctorId(allIds ?? []);
    const doctor_code = existing.doctor_code || randomDoctorCode();

    const { error: updateError } = await auth.admin
      .from("doctors")
      .update({ status: "approved", doctor_id, doctor_code, updated_at: new Date().toISOString() })
      .eq("id", doctorUuid);

    if (updateError) {
      res.status(400).json({ error: updateError.message });
      return;
    }

    if (existing.user_id) {
      await auth.admin.from("profiles").update({ approval_status: "active" }).eq("user_id", existing.user_id);
    }

    res.json({ ok: true, doctor_id, doctor_code });
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : "Reinstate failed" });
  }
}

function normalizeDoctorStatus(status: string | null | undefined): string | null {
  if (!status) return null;
  const s = status.trim().toLowerCase();
  if (s === "active") return "approved";
  return s;
}

export async function handleDoctorMe(req: Request, res: Response) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith("Bearer ")) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    const admin = createAdminClient();
    const { data: userData, error: userError } = await admin.auth.getUser(authHeader.slice(7));
    if (userError || !userData.user) {
      res.status(401).json({ error: "Invalid session" });
      return;
    }

    const { data: roleRow } = await admin.from("user_roles").select("role").eq("user_id", userData.user.id).maybeSingle();
    const doctor = await findDoctorForUser(admin, userData.user.id, userData.user.email);

    if (doctor && !doctor.user_id) {
      await admin.from("doctors").update({ user_id: userData.user.id }).eq("id", doctor.id);
      doctor.user_id = userData.user.id;
    }

    const payload = doctor
      ? {
          ...omitLicenseNumber(doctor as Record<string, unknown>),
          status: normalizeDoctorStatus(doctor.status as string) ?? doctor.status,
        }
      : null;

    res.json({ role: roleRow?.role ?? null, doctor: payload });
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : "Failed to load doctor profile" });
  }
}

function latestActivityDate(
  patientId: string,
  lastCheckInMap: Map<string, string>,
  lastJournalMap: Map<string, string>,
  lastAssessmentMap: Map<string, string>,
): string | null {
  const dates = [
    lastCheckInMap.get(patientId),
    lastJournalMap.get(patientId),
    lastAssessmentMap.get(patientId),
  ].filter(Boolean) as string[];
  if (!dates.length) return null;
  return dates.sort((a, b) => new Date(b).getTime() - new Date(a).getTime())[0];
}

function patientAssessmentStatus(
  pendingMap: Map<string, number>,
  completedMap: Map<string, number>,
  patientId: string,
): "up_to_date" | "pending" | "none" {
  const pending = pendingMap.get(patientId) ?? 0;
  const completed = completedMap.get(patientId) ?? 0;
  if (pending > 0) return "pending";
  if (completed > 0) return "up_to_date";
  return "none";
}

/** Crisis backfill must not block or fail the patient list response. */
function scheduleDoctorCrisisAlertSync(
  admin: ReturnType<typeof createAdminClient>,
  doctorId: string,
): void {
  void import("../lib/crisisAlerts")
    .then(({ syncCrisisAlertsForDoctorWellness }) => syncCrisisAlertsForDoctorWellness(admin, doctorId))
    .catch((e) => {
      console.warn(
        "[doctor/patients] crisis alert sync failed:",
        e instanceof Error ? e.message : e,
      );
    });
}

function logDoctorPatientsQueryError(label: string, error: { message: string } | null): void {
  if (error) console.warn(`[doctor/patients] ${label}:`, error.message);
}

/** GET /doctor/patients — assigned patients for logged-in approved doctor (service role). */
export async function handleDoctorPatients(req: Request, res: Response) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith("Bearer ")) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    const admin = createAdminClient();
    const { data: userData, error: userError } = await admin.auth.getUser(authHeader.slice(7));
    if (userError || !userData.user) {
      res.status(401).json({ error: "Invalid session" });
      return;
    }

    const doctor = await resolveApprovedDoctorForUser(admin, userData.user.id, userData.user.email);

    if (!doctor?.id) {
      res.status(403).json({ error: "Approved doctor access only" });
      return;
    }

    try {
      await syncDoctorPatientLinks(admin, doctor.id);
    } catch (e) {
      console.warn(
        "[doctor/patients] relationship sync failed:",
        e instanceof Error ? e.message : e,
      );
    }

    const [relsResult, assignedResult] = await Promise.all([
      admin
        .from("doctor_patient_relationships")
        .select("patient_id, status, created_at")
        .eq("doctor_id", doctor.id)
        .eq("status", "active")
        .order("created_at", { ascending: false }),
      admin.from("patients").select("id, created_at").eq("assigned_doctor_id", doctor.id),
    ]);

    if (relsResult.error) {
      res.status(400).json({ error: relsResult.error.message });
      return;
    }

    const relMap = new Map((relsResult.data ?? []).map((r) => [r.patient_id, r]));
    const missingRels = (assignedResult.data ?? []).filter((row) => !relMap.has(row.id));
    if (missingRels.length) {
      await Promise.all(
        missingRels.map((row) => ensureDoctorPatientRelationship(admin, doctor.id, row.id)),
      );
      for (const row of missingRels) {
        relMap.set(row.id, {
          patient_id: row.id,
          status: "active",
          created_at: row.created_at ?? new Date().toISOString(),
        });
      }
    }

    const rels = [...relMap.values()].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
    );

    const patientIds = [...new Set((rels ?? []).map((r) => r.patient_id))];

    let patientMap = new Map<string, Record<string, unknown>>();

    if (patientIds.length) {
      const { data: patientRows, error: patientError } = await admin
        .from("patients")
        .select("id, patient_id, user_id, name, email, wellness_contact_email, assigned_doctor_id")
        .in("id", patientIds);

      if (patientError) {
        res.status(400).json({ error: patientError.message });
        return;
      }

      patientMap = new Map((patientRows ?? []).map((p) => [p.id as string, p as Record<string, unknown>]));

      const moodCutoff = new Date();
      moodCutoff.setDate(moodCutoff.getDate() - 120);
      const moodCutoffStr = moodCutoff.toISOString().slice(0, 10);

      let patients: Record<string, unknown>[];

      try {
        const [wellness, moods, pendingAssessments, completedAssessments, journals] = await Promise.all([
          admin.from("patient_wellness_scores").select("patient_id, risk_level, wellness_score").in("patient_id", patientIds),
          admin
            .from("mood_entries")
            .select("patient_id, mood, entry_date, created_at, clinical_responses, is_clinical")
            .in("patient_id", patientIds)
            .gte("entry_date", moodCutoffStr)
            .order("entry_date", { ascending: false }),
          admin
            .from("assessments")
            .select("patient_id")
            .in("patient_id", patientIds)
            .in("status", ["pending", "in_progress"]),
          admin
            .from("assessments")
            .select("patient_id, status, created_at, assessment_type, severity, score, completed_at")
            .in("patient_id", patientIds)
            .eq("status", "completed")
            .order("completed_at", { ascending: false, nullsFirst: false })
            .limit(500),
          admin
            .from("journal_entries")
            .select("patient_id, user_id, created_at")
            .in("patient_id", patientIds)
            .order("created_at", { ascending: false })
            .limit(500),
        ]);

        logDoctorPatientsQueryError("wellness", wellness.error);
        logDoctorPatientsQueryError("mood_entries", moods.error);
        logDoctorPatientsQueryError("pending_assessments", pendingAssessments.error);
        logDoctorPatientsQueryError("completed_assessments", completedAssessments.error);
        logDoctorPatientsQueryError("journal_entries", journals.error);

        const userIds = [...new Set((patientRows ?? []).map((p) => p.user_id as string).filter(Boolean))];
        let journalByUser: { user_id: string; created_at: string }[] = [];
        if (userIds.length) {
          const { data: userJournals, error: userJournalError } = await admin
            .from("journal_entries")
            .select("user_id, created_at")
            .in("user_id", userIds)
            .order("created_at", { ascending: false })
            .limit(300);
          logDoctorPatientsQueryError("journal_entries_by_user", userJournalError);
          journalByUser = userJournals ?? [];
        }

        const wellnessMap = new Map((wellness.data ?? []).map((w) => [w.patient_id, w]));
        const attentionContext = await loadPatientAttentionContext(admin, doctor.id, patientIds);
        const wellnessRiskSuppressed = applyWellnessSuppression(
          wellnessMap,
          attentionContext.activeCrisisPatientIds,
          attentionContext.resolvedWellnessByPatient,
        );
        const latestMoodMap = new Map<string, number>();
        const lastCheckInMap = new Map<string, string>();
        for (const m of moods.data ?? []) {
          if (!latestMoodMap.has(m.patient_id)) {
            const score = resolveMoodScore(m);
            if (score != null) latestMoodMap.set(m.patient_id, score);
          }
          if (!lastCheckInMap.has(m.patient_id)) lastCheckInMap.set(m.patient_id, m.entry_date);
        }

        const pendingMap = new Map<string, number>();
        for (const a of pendingAssessments.data ?? []) {
          pendingMap.set(a.patient_id, (pendingMap.get(a.patient_id) ?? 0) + 1);
        }

        const completedMap = new Map<string, number>();
        const lastAssessmentMap = new Map<string, string>();
        const latestAssessmentSeverityMap = new Map<string, { severity: string; assessment_type: string }>();
        for (const a of completedAssessments.data ?? []) {
          completedMap.set(a.patient_id, (completedMap.get(a.patient_id) ?? 0) + 1);
          if (!latestAssessmentSeverityMap.has(a.patient_id) && a.severity) {
            latestAssessmentSeverityMap.set(a.patient_id, {
              severity: a.severity as string,
              assessment_type: a.assessment_type as string,
            });
          }
          if (!lastAssessmentMap.has(a.patient_id)) lastAssessmentMap.set(a.patient_id, a.created_at);
        }

        const userIdByPatient = new Map((patientRows ?? []).map((p) => [p.id as string, p.user_id as string]));
        const lastJournalMap = new Map<string, string>();
        const latestJournalByUser = new Map<string, string>();
        for (const j of journalByUser) {
          if (!latestJournalByUser.has(j.user_id)) latestJournalByUser.set(j.user_id, j.created_at);
        }
        for (const j of journals.data ?? []) {
          if (j.patient_id && !lastJournalMap.has(j.patient_id)) {
            lastJournalMap.set(j.patient_id, j.created_at);
          }
        }
        for (const [patientId, userId] of userIdByPatient) {
          if (!lastJournalMap.has(patientId)) {
            const d = latestJournalByUser.get(userId);
            if (d) lastJournalMap.set(patientId, d);
          }
        }

        patients = (rels ?? []).map((rel) => {
          const p = patientMap.get(rel.patient_id);
          const w = wellnessMap.get(rel.patient_id);
          const lastCheckIn = lastCheckInMap.get(rel.patient_id) ?? null;
          const daysSinceCheckIn = lastCheckIn ? daysBetween(lastCheckIn) : null;
          const lastActivity = latestActivityDate(rel.patient_id, lastCheckInMap, lastJournalMap, lastAssessmentMap);
          const daysSinceActivity = lastActivity ? daysBetween(lastActivity) : null;
          const pendingCount = pendingMap.get(rel.patient_id) ?? 0;
          const latestAssessment = latestAssessmentSeverityMap.get(rel.patient_id);
          const elevatedAssessment =
            latestAssessment &&
            (["Moderate", "Moderately Severe", "Severe", "Elevated"].includes(latestAssessment.severity));
          const { needs_attention, is_high_risk } = computePatientAttentionFlags({
            wellness: w ?? null,
            hasActiveCrisisAlert: attentionContext.activeCrisisPatientIds.has(rel.patient_id),
            hasActiveEarlyWarning: attentionContext.activeEarlyWarningPatientIds.has(rel.patient_id),
            pendingAssessments: pendingCount,
            elevatedAssessment: Boolean(elevatedAssessment),
            daysSinceCheckIn: daysSinceCheckIn,
            wellnessRiskSuppressed: wellnessRiskSuppressed.get(rel.patient_id) ?? true,
          });

          return {
            patient_id: rel.patient_id,
            status: rel.status,
            created_at: rel.created_at,
            patients: p ?? null,
            wellness: w ? { risk_level: w.risk_level, wellness_score: w.wellness_score } : null,
            latest_mood: latestMoodMap.get(rel.patient_id) ?? null,
            pending_assessments: pendingCount,
            assessment_status: patientAssessmentStatus(pendingMap, completedMap, rel.patient_id),
            latest_assessment: latestAssessment ?? null,
            last_check_in_date: lastCheckIn,
            days_since_last_check_in: daysSinceCheckIn,
            days_since_activity: daysSinceActivity,
            engagement_flag: daysSinceActivity != null && daysSinceActivity >= 60 && daysSinceActivity < 90 ? "watch" : daysSinceActivity != null && daysSinceActivity >= 90 ? "inactive" : null,
            needs_attention,
            is_high_risk,
          };
        });
      } catch (e) {
        console.warn(
          "[doctor/patients] enrichment failed, returning basic list:",
          e instanceof Error ? e.message : e,
        );
        patients = (rels ?? []).map((rel) => ({
          patient_id: rel.patient_id,
          status: rel.status,
          created_at: rel.created_at,
          patients: patientMap.get(rel.patient_id) ?? null,
        }));
      }

      res.json({ patients, doctor_id: doctor.id });
      scheduleDoctorCrisisAlertSync(admin, doctor.id);
      return;
    }

    const patients = (rels ?? []).map((rel) => ({
      patient_id: rel.patient_id,
      status: rel.status,
      created_at: rel.created_at,
      patients: patientMap.get(rel.patient_id) ?? null,
    }));

    res.json({ patients, doctor_id: doctor.id });
    scheduleDoctorCrisisAlertSync(admin, doctor.id);
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : "Failed to load patients" });
  }
}
