import type { Request, Response } from "express";
import { doctorHasPatient, requireApprovedDoctor, requirePatientUser } from "../lib/authHelpers";
import { ensurePatientRecord } from "../lib/patientHelpers";
import {
  buildCheckInAnalysis,
  buildDoctorSummary,
  flagCrisisIfNeeded,
  mapOverallMoodToScale,
  scale10To5,
  shouldShowRiskSection,
  upsertEarlyWarningFromCheckIn,
  validateClinicalPayload,
} from "../lib/clinicalCheckIn.js";
import { refreshPatientWellnessScore } from "../lib/wellnessScore";

const DUPLICATE_MSG =
  "You already completed today's check-in. Try again tomorrow, or use Journal to write about your mood.";

function todayStr() {
  return new Date().toISOString().split("T")[0];
}

function yesterdayStr(dateStr: string) {
  const d = new Date(dateStr);
  d.setDate(d.getDate() - 1);
  return d.toISOString().split("T")[0];
}

/** GET /patient/check-in/today — status + whether risk section should show */
export async function handlePatientCheckInToday(req: Request, res: Response) {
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

    const today = todayStr();

    const [todayRes, recentRes] = await Promise.all([
      auth.admin
        .from("mood_entries")
        .select("*")
        .eq("patient_id", patient.id)
        .eq("entry_date", today)
        .maybeSingle(),
      auth.admin
        .from("mood_entries")
        .select("*")
        .eq("patient_id", patient.id)
        .lt("entry_date", today)
        .order("entry_date", { ascending: false })
        .limit(7),
    ]);

    const showRiskSection = shouldShowRiskSection(recentRes.data ?? []);

    res.json({
      completed: Boolean(todayRes.data),
      showRiskSection,
      todayEntry: todayRes.data ?? null,
      analysis: todayRes.data?.check_in_analysis ?? null,
    });
  } catch (e) {
    console.error("patient/check-in/today error:", e);
    res.status(500).json({ error: e instanceof Error ? e.message : "Failed to load check-in status" });
  }
}

/** POST /patient/check-in — clinical multi-section daily check-in */
export async function handlePatientClinicalCheckIn(req: Request, res: Response) {
  try {
    const auth = await requirePatientUser(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }

    const validated = validateClinicalPayload(req.body ?? {});
    if (!validated.ok) {
      res.status(400).json({ error: validated.error });
      return;
    }

    const data = validated.data;
    const showRisk = Boolean(req.body?.show_risk_section);
    const riskRequired = showRisk || req.body?.risk_section_required;

    if (riskRequired) {
      if (!data.hopeless || data.isolated == null || !data.self_harm_thoughts) {
        res.status(400).json({ error: "Please complete the risk screening section." });
        return;
      }
    }

    const patient = await ensurePatientRecord(auth.admin, {
      userId: auth.user.id,
      email: auth.user.email ?? "",
      fullName: String(auth.user.user_metadata?.full_name ?? ""),
    });

    const today = todayStr();
    const entry_date =
      typeof req.body?.entry_date === "string" && req.body.entry_date ? req.body.entry_date : today;

    const { data: existing } = await auth.admin
      .from("mood_entries")
      .select("id")
      .eq("patient_id", patient.id)
      .eq("entry_date", entry_date)
      .maybeSingle();

    if (existing) {
      res.status(409).json({ error: DUPLICATE_MSG, code: "check_in_duplicate" });
      return;
    }

    const yStr = yesterdayStr(entry_date);
    const { data: yesterdayEntry } = await auth.admin
      .from("mood_entries")
      .select("*")
      .eq("patient_id", patient.id)
      .eq("entry_date", yStr)
      .maybeSingle();

    const analysis = await buildCheckInAnalysis(data, yesterdayEntry);

    const mood = mapOverallMoodToScale(data.overall_mood);
    const notes = data.day_reflection?.trim() || null;

    const payload: Record<string, unknown> = {
      patient_id: patient.id,
      mood,
      energy_level: scale10To5(data.energy),
      stress_level: scale10To5(data.stress),
      sleep_quality: data.sleep_quality,
      anxiety_level: scale10To5(data.anxiety),
      notes,
      entry_date,
      clinical_responses: data,
      check_in_analysis: analysis,
      wellness_score: analysis.wellnessScore,
      risk_level: analysis.riskLevel,
      hours_slept: data.hours_slept,
      anxiety_score: data.anxiety,
      stress_score: data.stress,
      energy_score: data.energy,
      is_clinical: true,
    };

    let result = await auth.admin.from("mood_entries").insert(payload).select().single();

    if (result.error?.message?.match(/clinical_|wellness_score|risk_level|hours_slept|anxiety_score|stress_score|energy_score|is_clinical/)) {
      const legacyPayload = {
        patient_id: patient.id,
        mood,
        energy_level: scale10To5(data.energy),
        stress_level: scale10To5(data.stress),
        sleep_quality: data.sleep_quality,
        anxiety_level: scale10To5(data.anxiety),
        notes,
        entry_date,
      };
      result = await auth.admin.from("mood_entries").insert(legacyPayload).select().single();
    }

    if (result.error) {
      const duplicate =
        result.error.code === "23505" ||
        /duplicate key|unique constraint|already exists/i.test(result.error.message ?? "");
      if (duplicate) {
        res.status(409).json({ error: DUPLICATE_MSG, code: "check_in_duplicate" });
        return;
      }
      res.status(400).json({ error: result.error.message });
      return;
    }

    const doctorId = patient.assigned_doctor_id ?? null;
    await flagCrisisIfNeeded(auth.admin, patient.id, doctorId, data, analysis.riskLevel);
    await upsertEarlyWarningFromCheckIn(auth.admin, patient.id, doctorId, analysis.flags);
    await refreshPatientWellnessScore(auth.admin, patient.id);

    res.json({ entry: result.data, analysis });
  } catch (e) {
    console.error("patient/check-in error:", e);
    res.status(500).json({ error: e instanceof Error ? e.message : "Failed to save check-in" });
  }
}

/** GET /doctor/patients/:id/check-in-summary — aggregated doctor view */
export async function handleDoctorCheckInSummary(req: Request, res: Response) {
  try {
    const auth = await requireApprovedDoctor(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }

    const patientRecordId = req.params.id;
    if (!patientRecordId) {
      res.status(400).json({ error: "Patient id required" });
      return;
    }

    const allowed = await doctorHasPatient(auth.admin, auth.doctor.id, patientRecordId);
    if (!allowed) {
      res.status(403).json({ error: "Not authorized for this patient" });
      return;
    }

    const today = todayStr();

    const [{ data: todayEntry }, { data: recentAssessments }] = await Promise.all([
      auth.admin
        .from("mood_entries")
        .select("*")
        .eq("patient_id", patientRecordId)
        .eq("entry_date", today)
        .maybeSingle(),
      auth.admin
        .from("assessments")
        .select("id, title, assessment_type, score, severity, status, completed_at")
        .eq("patient_id", patientRecordId)
        .eq("status", "completed")
        .order("completed_at", { ascending: false })
        .limit(5),
    ]);

    const latestByType = new Map<string, NonNullable<typeof recentAssessments>[number]>();
    for (const a of recentAssessments ?? []) {
      if (!latestByType.has(a.assessment_type)) latestByType.set(a.assessment_type, a);
    }
    const latestAssessments = [...latestByType.values()];

    if (!todayEntry) {
      res.json({
        hasCheckInToday: false,
        summary: null,
        latestAssessments,
      });
      return;
    }

    res.json({
      hasCheckInToday: true,
      summary: buildDoctorSummary(todayEntry),
      latestAssessments,
    });
  } catch (e) {
    console.error("doctor check-in summary error:", e);
    res.status(500).json({ error: e instanceof Error ? e.message : "Failed to load check-in summary" });
  }
}
