import type { Request, Response } from "express";
import { computePatientAnalytics } from "../lib/analyticsInsights.js";
import { doctorHasPatient, requireApprovedDoctor, requirePatientUser } from "../lib/authHelpers";
import { resolveMoodScore } from "../lib/clinicalCheckIn.js";
import { buildMoodTrendFromEntries, computeDashboardTrendStats } from "../lib/moodTrend.js";
import { ensureDoctorPatientRelationship, ensurePatientRecord } from "../lib/patientHelpers";
import { analyzePatientForRecommendations, persistRecommendations } from "../lib/recommendationEngine";
import { computeAssessmentScore, getAssessmentQuestions, LIKERT_LABELS } from "../lib/assessmentHelpers";
import { displayStatus, doctorDisplayName, getMaxScore, ASSESSMENT_TYPE_LABELS, isAssignableStandardType, patientHasOpenAssessment, dedupeCompletedAssessmentsForDisplay } from "../lib/assessmentMetadata";
import { generateAssessmentSummary } from "../lib/assessmentSummary";
import { runPostAssessmentClinicalFlow } from "../lib/earlyWarnings";
import { insertCrisisAlertIfNeeded } from "../lib/crisisAlerts";
import { buildJournalCrisisSummary } from "../lib/crisisAlertSummaries";
import { PENDING_REC_STATUSES } from "./assessments";
import { handleSupabaseQueryError } from "../lib/dbErrors";
import type { createAdminClient } from "../lib/supabase";

type AdminClient = ReturnType<typeof createAdminClient>;

const EARLY_WARNINGS_MIGRATION = "supabase/migrations/20260629000000_early_warnings.sql";
const EARLY_WARNINGS_APPLY = "npm run apply:early-warnings";

const MOOD_ENTRY_TREND_FIELDS =
  "entry_date, mood, stress_level, anxiety_level, sleep_quality, stress_score, anxiety_score, hours_slept, clinical_responses, is_clinical";
const WELLNESS_SCORE_SUMMARY_FIELDS =
  "patient_id, wellness_score, engagement_score, risk_level, mood_component, journal_component, assessment_component, sleep_component, activity_component";
const MOOD_ENTRY_CLINICAL_FIELDS =
  "entry_date, mood, stress_level, anxiety_level, sleep_quality, clinical_responses, is_clinical, check_in_analysis";
const PATIENT_CLINICAL_FIELDS =
  "id, patient_id, user_id, name, email, wellness_contact_email, assigned_doctor_id, created_at";

function todayStr() {
  return new Date().toISOString().split("T")[0];
}

async function resolveJournalCrisisAlertSummary(
  admin: AdminClient,
  params: {
    journalEntryId: string | null;
    riskLevel: string;
    primaryMood: string | null;
    summary: string | null;
    riskReason?: string | null;
    secondaryCues?: string[] | null;
    contentSnippet?: string | null;
  },
): Promise<string> {
  const trimmedSummary = params.summary?.trim() ?? "";
  const isGenericSummary = !trimmedSummary || /^Mood:.*· Risk:/.test(trimmedSummary);

  if (!isGenericSummary) return trimmedSummary;

  if (params.journalEntryId) {
    const { data: entry } = await admin
      .from("journal_entries")
      .select("content, mood_analysis_results(primary_mood, risk_level, secondary_cues)")
      .eq("id", params.journalEntryId)
      .maybeSingle();

    const content =
      params.contentSnippet ??
      (typeof entry?.content === "string" ? entry.content : null);
    const raw = entry?.mood_analysis_results;
    const analysis = (Array.isArray(raw) ? raw[0] : raw) as
      | { primary_mood?: string; risk_level?: string; secondary_cues?: string[] }
      | null
      | undefined;

    return buildJournalCrisisSummary({
      riskLevel: params.riskLevel,
      primaryMood: analysis?.primary_mood ?? params.primaryMood,
      riskReason: params.riskReason,
      secondaryCues: params.secondaryCues ?? analysis?.secondary_cues,
      contentSnippet: content,
    });
  }

  return buildJournalCrisisSummary({
    riskLevel: params.riskLevel,
    primaryMood: params.primaryMood,
    riskReason: params.riskReason,
    secondaryCues: params.secondaryCues,
    contentSnippet: params.contentSnippet,
  });
}

function weekAgoStr() {
  const d = new Date();
  d.setDate(d.getDate() - 7);
  return d.toISOString().split("T")[0];
}

type RecommendationRow = {
  patient_id: string;
  patients?: { id?: string; patient_id?: string; name?: string | null; email?: string | null } | null;
  [key: string]: unknown;
};

function enrichRecommendationRows(rows: RecommendationRow[]) {
  return rows.map((rec) => {
    const patient = rec.patients;
    return {
      ...rec,
      patient_name: patient?.name ?? null,
      patient_code: patient?.patient_id ?? null,
    };
  });
}

type EarlyWarningRow = {
  patient_id: string;
  patients?: { patient_id?: string; name?: string | null } | null;
  [key: string]: unknown;
};

function enrichEarlyWarningRows(rows: EarlyWarningRow[]) {
  return rows.map((w) => {
    const patient = w.patients;
    return {
      ...w,
      patient_name: patient?.name ?? null,
      patient_code: patient?.patient_id ?? null,
    };
  });
}

/** GET /patient/dashboard */
export async function handlePatientDashboard(req: Request, res: Response) {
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
    const weekAgo = new Date();
    weekAgo.setDate(weekAgo.getDate() - 7);
    const weekAgoStr = weekAgo.toISOString().split("T")[0];

    const [moods, assessments, streak, todayEntry, wellnessRow, journalCount] = await Promise.all([
      auth.admin.from("mood_entries").select(MOOD_ENTRY_TREND_FIELDS).eq("patient_id", patient.id).order("entry_date", { ascending: false }).limit(7),
      auth.admin.from("assessments").select("id", { count: "exact", head: true }).eq("patient_id", patient.id).eq("status", "pending"),
      auth.admin.from("streaks").select("current_streak").eq("user_id", patient.user_id).maybeSingle(),
      auth.admin.from("mood_entries").select("id").eq("patient_id", patient.id).eq("entry_date", today).maybeSingle(),
      auth.admin.from("patient_wellness_scores").select(WELLNESS_SCORE_SUMMARY_FIELDS).eq("patient_id", patient.id).maybeSingle(),
      auth.admin.from("journal_entries").select("id", { count: "exact", head: true }).eq("patient_id", patient.id),
    ]);

    const entries = moods.data ?? [];
    const trendStats = computeDashboardTrendStats(entries);
    const moodTrend = buildMoodTrendFromEntries(entries);
    const hasWellnessData = moodTrend.length > 0 || (journalCount.count ?? 0) > 0;

    res.json({
      patient,
      stats: {
        checkIns: trendStats.checkIns,
        pendingAssessments: assessments.count ?? 0,
        weeklyMood: trendStats.weeklyMood,
        weeklyMoodLabel: trendStats.weeklyMoodLabel,
        stability: trendStats.stability,
        streak: streak.data?.current_streak ?? 0,
      },
      moodTrend,
      todayCheckIn: Boolean(todayEntry.data),
      wellness: hasWellnessData ? wellnessRow.data ?? null : null,
    });
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : "Failed to load dashboard" });
  }
}

/** GET /patient/analytics?days=30 */
export async function handlePatientAnalytics(req: Request, res: Response) {
  try {
    const auth = await requirePatientUser(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }

    const daysInRange = Math.min(90, Math.max(7, Number(req.query.days) || 30));

    const patient = await ensurePatientRecord(auth.admin, {
      userId: auth.user.id,
      email: auth.user.email ?? "",
    });

    const payload = await computePatientAnalytics(auth.admin, {
      patientId: patient.id,
      userId: patient.user_id,
      daysInRange,
      includeAssessments: true,
    });

    res.json(payload);
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : "Failed to load analytics" });
  }
}

/** GET /doctor/dashboard/stats — mood distribution + check-in activity (service role) */
export async function handleDoctorDashboardStats(req: Request, res: Response) {
  try {
    const auth = await requireApprovedDoctor(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }

    const [relsRes, assignedRes] = await Promise.all([
      auth.admin
        .from("doctor_patient_relationships")
        .select("patient_id")
        .eq("doctor_id", auth.doctor.id)
        .eq("status", "active"),
      auth.admin.from("patients").select("id").eq("assigned_doctor_id", auth.doctor.id),
    ]);

    if (relsRes.error) {
      res.status(400).json({ error: relsRes.error.message });
      return;
    }

    const relPatientIds = new Set((relsRes.data ?? []).map((r) => r.patient_id));
    const missingRels = (assignedRes.data ?? []).filter((row) => !relPatientIds.has(row.id));
    if (missingRels.length) {
      await Promise.all(
        missingRels.map((row) => ensureDoctorPatientRelationship(auth.admin, auth.doctor.id, row.id)),
      );
      for (const row of missingRels) relPatientIds.add(row.id);
    }

    const patientIds = [...relPatientIds];
    const emptyId = "00000000-0000-0000-0000-000000000000";
    const idFilter = patientIds.length ? patientIds : [emptyId];
    const since = weekAgoStr();

    const { data: moodRows, error: moodError } = await auth.admin
      .from("mood_entries")
      .select("mood, entry_date, patient_id, check_in_analysis, clinical_responses, is_clinical")
      .in("patient_id", idFilter)
      .gte("entry_date", since)
      .order("entry_date", { ascending: true });

    if (moodError) {
      res.status(400).json({ error: moodError.message });
      return;
    }

    const entries = moodRows ?? [];
    const moodBuckets = [0, 0, 0, 0, 0];
    for (const entry of entries) {
      const score = resolveMoodScore(entry);
      if (score != null && score >= 1 && score <= 5) {
        moodBuckets[score - 1]++;
      }
    }

    const activePatientSet = new Set(entries.map((e) => e.patient_id));

    const activity: Array<{ day: string; date: string; checkIns: number }> = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split("T")[0];
      const day = d.toLocaleDateString("en", { weekday: "short" });
      const count = entries.filter((e) => e.entry_date === dateStr).length;
      activity.push({ day, date: dateStr, checkIns: count });
    }

    res.json({
      moodDistribution: [
        { name: "Very Low", count: moodBuckets[0] },
        { name: "Low", count: moodBuckets[1] },
        { name: "Neutral", count: moodBuckets[2] },
        { name: "Good", count: moodBuckets[3] },
        { name: "Excellent", count: moodBuckets[4] },
      ],
      activityData: activity,
      activePatients: activePatientSet.size,
      totalCheckIns: entries.length,
    });
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : "Failed to load dashboard stats" });
  }
}

/** GET /doctor/patients/:patientId/analytics?days=30 — assigned doctor view of patient analytics */
export async function handleDoctorPatientAnalytics(req: Request, res: Response) {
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

    const { data: patient } = await auth.admin
      .from("patients")
      .select("id, user_id")
      .eq("id", patientRecordId)
      .maybeSingle();

    if (!patient) {
      res.status(404).json({ error: "Patient not found" });
      return;
    }

    const daysInRange = Math.min(90, Math.max(7, Number(req.query.days) || 30));
    const payload = await computePatientAnalytics(auth.admin, {
      patientId: patient.id,
      userId: patient.user_id,
      daysInRange,
      includeAssessments: true,
    });

    res.json(payload);
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : "Failed to load patient analytics" });
  }
}

/** GET /doctor/patients/:patientId/clinical-data */
export async function handleDoctorPatientClinicalData(req: Request, res: Response) {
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

    const [patientRes, moods, wellness, weekly, meds, goals, tags, interventions, assessmentHistory] = await Promise.all([
      auth.admin.from("patients").select(PATIENT_CLINICAL_FIELDS).eq("id", patientRecordId).single(),
      auth.admin.from("mood_entries").select(MOOD_ENTRY_CLINICAL_FIELDS).eq("patient_id", patientRecordId).order("entry_date", { ascending: true }).limit(30),
      auth.admin.from("patient_wellness_scores").select(WELLNESS_SCORE_SUMMARY_FIELDS).eq("patient_id", patientRecordId).maybeSingle(),
      auth.admin.from("patient_weekly_summaries").select("id, patient_id, week_start, summary, highlights, created_at").eq("patient_id", patientRecordId).order("week_start", { ascending: false }).limit(1).maybeSingle(),
      auth.admin.from("patient_medications").select("id, name, dosage, frequency, active, start_date, end_date, notes").eq("patient_id", patientRecordId).eq("active", true),
      auth.admin.from("therapy_goals").select("id, title, description, status, target_date, progress").eq("patient_id", patientRecordId).eq("status", "active"),
      auth.admin.from("patient_tags").select("tag").eq("patient_id", patientRecordId),
      auth.admin.from("ai_interventions").select("id, title, description, status, priority, created_at").eq("patient_id", patientRecordId).eq("status", "suggested"),
      auth.admin.from("assessments").select("id, title, assessment_type, score, severity, status, completed_at, created_at").eq("patient_id", patientRecordId).eq("status", "completed").order("completed_at", { ascending: false }).limit(20),
    ]);

    const patient = patientRes.data;
    if (!patient) {
      res.status(404).json({ error: "Patient not found" });
      return;
    }

    const { data: journalRows } = await auth.admin
      .from("journal_entries")
      .select("id, title, content, created_at, user_id, patient_id")
      .or(`patient_id.eq.${patientRecordId},user_id.eq.${patient.user_id}`)
      .order("created_at", { ascending: false })
      .limit(20);

    const journalIds = (journalRows ?? []).map((j) => j.id);
    let analysisMap = new Map<string, Record<string, unknown>>();

    if (journalIds.length) {
      const { data: analyses } = await auth.admin
        .from("mood_analysis_results")
        .select("journal_entry_id, primary_mood, intensity, sentiment_score, risk_level, secondary_cues, recommendations, quote")
        .in("journal_entry_id", journalIds);
      for (const a of analyses ?? []) {
        analysisMap.set(a.journal_entry_id, a);
      }
    }

    const journals = (journalRows ?? []).map((j) => ({
      ...j,
      mood_analysis_results: analysisMap.get(j.id) ?? null,
    }));

    const moodEntries = moods.data ?? [];
    const hasWellnessData = moodEntries.length > 0 || journals.length > 0;

    res.json({
      patient,
      moodData: moodEntries.map((m) => ({
        date: m.entry_date,
        mood: m.mood,
        stress: m.stress_level,
        anxiety: m.anxiety_level ?? m.stress_level,
        sleep: m.sleep_quality,
      })),
      journals,
      wellness: hasWellnessData ? wellness.data : null,
      weeklySummary: weekly.data,
      medications: meds.data ?? [],
      goals: goals.data ?? [],
      tags: (tags.data ?? []).map((t) => t.tag),
      interventions: interventions.data ?? [],
      assessments: dedupeCompletedAssessmentsForDisplay(assessmentHistory.data ?? []),
    });
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : "Failed to load patient data" });
  }
}

function formatReportDate(iso: string, style: 'short' | 'long' = 'short'): string {
  const d = new Date(iso);
  if (style === 'long') {
    return d.toLocaleString('en-US', { month: 'long', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
  }
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/** GET /doctor/patients/:patientId/report-data */
export async function handleDoctorPatientReportData(req: Request, res: Response) {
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

    const { data: patient } = await auth.admin
      .from("patients")
      .select("id, patient_id, name, email, user_id")
      .eq("id", patientRecordId)
      .single();

    if (!patient) {
      res.status(404).json({ error: "Patient not found" });
      return;
    }

    const [moodsRes, assessmentsRes, alertsRes, messagesRes, journalRows] = await Promise.all([
      auth.admin.from("mood_entries").select(MOOD_ENTRY_CLINICAL_FIELDS).eq("patient_id", patientRecordId).order("entry_date", { ascending: false }).limit(30),
      auth.admin.from("assessments").select("id, title, assessment_type, score, severity, status, completed_at, created_at").eq("patient_id", patientRecordId).order("created_at", { ascending: false }),
      auth.admin.from("crisis_alerts").select("id, risk_level, status, message, created_at, resolved_at").eq("patient_id", patientRecordId).order("created_at", { ascending: false }).limit(20),
      auth.admin.from("doctor_patient_messages").select("id, message, sender_role, created_at, read_at").eq("patient_id", patientRecordId).eq("doctor_id", auth.doctor.id).order("created_at", { ascending: false }).limit(20),
      auth.admin
        .from("journal_entries")
        .select("id, title, created_at, user_id, patient_id")
        .or(`patient_id.eq.${patientRecordId},user_id.eq.${patient.user_id}`)
        .order("created_at", { ascending: false })
        .limit(10),
    ]);

    const journalIds = (journalRows.data ?? []).map((j) => j.id);
    let analysisMap = new Map<string, Record<string, unknown>>();
    if (journalIds.length) {
      const { data: analyses } = await auth.admin
        .from("mood_analysis_results")
        .select("journal_entry_id, primary_mood, risk_level")
        .in("journal_entry_id", journalIds);
      for (const a of analyses ?? []) {
        analysisMap.set(a.journal_entry_id, a);
      }
    }

    const moodEntries = moodsRes.data ?? [];
    const avg = moodEntries.length ? moodEntries.reduce((s, m) => s + m.mood, 0) / moodEntries.length : 0;
    const stressAvg = moodEntries.length ? moodEntries.reduce((s, m) => s + m.stress_level, 0) / moodEntries.length : 0;

    res.json({
      report: {
        patientName: patient.name || patient.email || patient.patient_id,
        patientId: patient.patient_id,
        doctorName: auth.doctor.name || auth.doctor.email || "Assigned Doctor",
        generatedAt: formatReportDate(new Date().toISOString(), 'long'),
        moodTrend: [...moodEntries].reverse().map((m) => ({
          date: formatReportDate(m.entry_date),
          mood: m.mood,
          stress: m.stress_level,
          anxiety: m.anxiety_level ?? m.stress_level,
          sleep: m.sleep_quality,
        })),
        assessments: (assessmentsRes.data ?? []).map((a) => ({
          title: a.title,
          type: a.assessment_type,
          score: a.score,
          status: a.status,
          completedAt: a.completed_at,
        })),
        alerts: (alertsRes.data ?? []).map((a) => ({
          riskLevel: a.risk_level,
          summary: a.summary || "Crisis alert",
          date: formatReportDate(a.created_at, 'long'),
        })),
        journalSummaries: (journalRows.data ?? []).map((j) => {
          const analysis = analysisMap.get(j.id);
          return {
            title: j.title || "Journal",
            mood: String(analysis?.primary_mood ?? "—"),
            risk: String(analysis?.risk_level ?? "—"),
            date: formatReportDate(j.created_at),
          };
        }),
        doctorMessages: (messagesRes.data ?? []).map((m) => ({
          sender: m.sender_role,
          content: m.body,
          date: formatReportDate(m.created_at, 'long'),
        })),
        weeklyMoodAvg: moodEntries.length ? avg : null,
        stabilityScore: moodEntries.length ? Math.max(0, Math.round((5 - stressAvg) * 20)) : null,
      },
    });
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : "Failed to load report data" });
  }
}

/** GET /doctor/recommendations/pending */
export async function handleDoctorRecommendationsPending(req: Request, res: Response) {
  try {
    const auth = await requireApprovedDoctor(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }

    const { data: rels } = await auth.admin
      .from("doctor_patient_relationships")
      .select("patient_id, patients(id, patient_id, name, email, user_id)")
      .eq("doctor_id", auth.doctor.id)
      .eq("status", "active");

    const patientIds = (rels ?? []).map((r) => r.patient_id);
    let pendingRecs: RecommendationRow[] = [];
    if (patientIds.length) {
      const { data: recs } = await auth.admin
        .from("ai_recommendations")
        .select("*, patients(id, patient_id, name, email)")
        .in("patient_id", patientIds)
        .in("status", PENDING_REC_STATUSES)
        .order("created_at", { ascending: false });
      pendingRecs = (recs ?? []) as RecommendationRow[];
    }

    res.json({
      patients: rels ?? [],
      pendingRecommendations: enrichRecommendationRows(pendingRecs),
    });
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : "Failed to load recommendations" });
  }
}

/** POST /doctor/patients/link — link by MM-P code */
export async function handleDoctorLinkPatient(req: Request, res: Response) {
  try {
    const auth = await requireApprovedDoctor(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }

    const code = String(req.body?.patientCode ?? "").trim().toUpperCase();
    if (!code) {
      res.status(400).json({ error: "Patient ID required" });
      return;
    }

    const { data: patient, error: findErr } = await auth.admin
      .from("patients")
      .select("id, patient_id, assigned_doctor_id")
      .eq("patient_id", code)
      .maybeSingle();

    if (findErr || !patient) {
      res.status(404).json({ error: "Patient ID not found" });
      return;
    }

    if (patient.assigned_doctor_id && patient.assigned_doctor_id !== auth.doctor.id) {
      res.status(403).json({ error: "This patient is already assigned to another doctor." });
      return;
    }

    const relErr = await ensureDoctorPatientRelationship(auth.admin, auth.doctor.id, patient.id);
    if (relErr) {
      res.status(400).json({ error: relErr });
      return;
    }

    await auth.admin
      .from("patients")
      .update({ assigned_doctor_id: auth.doctor.id, updated_at: new Date().toISOString() })
      .eq("id", patient.id);

    res.json({ success: true, patientId: patient.id });
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : "Link failed" });
  }
}

/** POST /patient/crisis-alert */
export async function handlePatientCrisisAlert(req: Request, res: Response) {
  try {
    const auth = await requirePatientUser(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }

    const { journalEntryId, riskLevel, primaryMood, summary, riskReason, secondaryCues, contentSnippet } = req.body ?? {};
    if (!["high", "critical"].includes(String(riskLevel))) {
      res.json({ skipped: true });
      return;
    }

    const patient = await ensurePatientRecord(auth.admin, {
      userId: auth.user.id,
      email: auth.user.email ?? "",
    });

    let doctorId = patient.assigned_doctor_id;
    if (!doctorId) {
      const { data: rel } = await auth.admin
        .from("doctor_patient_relationships")
        .select("doctor_id")
        .eq("patient_id", patient.id)
        .eq("status", "active")
        .limit(1)
        .maybeSingle();
      doctorId = rel?.doctor_id ?? null;
    }

    if (!doctorId) {
      res.status(400).json({ error: "No assigned doctor — link your doctor email in Profile first." });
      return;
    }

    const alertSummary = await resolveJournalCrisisAlertSummary(auth.admin, {
      journalEntryId: journalEntryId ?? null,
      riskLevel: String(riskLevel),
      primaryMood: primaryMood ?? null,
      summary: typeof summary === "string" ? summary : null,
      riskReason: typeof riskReason === "string" ? riskReason : null,
      secondaryCues: Array.isArray(secondaryCues) ? secondaryCues : null,
      contentSnippet: typeof contentSnippet === "string" ? contentSnippet : null,
    });

    await insertCrisisAlertIfNeeded(auth.admin, {
      patientId: patient.id,
      doctorId,
      riskLevel: riskLevel as "high" | "critical",
      summary: alertSummary,
      journalEntryId: journalEntryId ?? null,
    });

    let alertQuery = auth.admin
      .from("crisis_alerts")
      .select("*")
      .eq("patient_id", patient.id)
      .order("created_at", { ascending: false })
      .limit(1);

    if (journalEntryId) {
      alertQuery = alertQuery.eq("journal_entry_id", journalEntryId);
    }

    const { data: alert, error } = await alertQuery.maybeSingle();

    if (error) {
      res.status(400).json({ error: error.message });
      return;
    }

    res.json({ alert: alert ?? { skipped: true } });
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : "Failed to create alert" });
  }
}

/** POST /doctor/recommendations/:id/approve */
export async function handleApproveRecommendation(req: Request, res: Response) {
  try {
    const auth = await requireApprovedDoctor(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }

    const recId = req.params.id;
    const assessmentType = String(req.body?.assessmentType ?? "");
    const customReason = typeof req.body?.reason === "string" ? req.body.reason.trim() : undefined;

    const { data: rec } = await auth.admin.from("ai_recommendations").select("*").eq("id", recId).maybeSingle();
    if (!rec) {
      res.status(404).json({ error: "Recommendation not found" });
      return;
    }

    const allowed = await doctorHasPatient(auth.admin, auth.doctor.id, rec.patient_id);
    if (!allowed) {
      res.status(403).json({ error: "Not your patient" });
      return;
    }

    const type = assessmentType || rec.recommended_assessment_type;

    if (!(await patientHasOpenAssessment(auth.admin, rec.patient_id, type))) {
      const assessmentRow: Record<string, unknown> = {
        patient_id: rec.patient_id,
        assigned_by: auth.doctor.id,
        assessment_type: type,
        title: ASSESSMENT_TYPE_LABELS[type] || type.toUpperCase(),
        status: "pending",
      };
      const reasonText = customReason || rec.reason;
      if (reasonText) assessmentRow.description = reasonText;
      await auth.admin.from("assessments").insert(assessmentRow);
    }

    await auth.admin.from("ai_recommendations").update({
      status: "approved",
      reviewed_by: auth.doctor.id,
      recommended_assessment_type: type,
      reason: customReason || rec.reason,
    }).eq("id", recId);

    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : "Approve failed" });
  }
}

/** POST /doctor/recommendations/:id/reject */
export async function handleRejectRecommendation(req: Request, res: Response) {
  try {
    const auth = await requireApprovedDoctor(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }

    const { data: rec } = await auth.admin.from("ai_recommendations").select("patient_id").eq("id", req.params.id).maybeSingle();
    if (!rec) {
      res.status(404).json({ error: "Not found" });
      return;
    }

    const allowed = await doctorHasPatient(auth.admin, auth.doctor.id, rec.patient_id);
    if (!allowed) {
      res.status(403).json({ error: "Not your patient" });
      return;
    }

    await auth.admin.from("ai_recommendations").update({
      status: "rejected",
      reviewed_by: auth.doctor.id,
    }).eq("id", req.params.id);

    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : "Reject failed" });
  }
}

/** GET /patient/assessments — patient assessments via service role (avoids RLS) */
export async function handlePatientAssessments(req: Request, res: Response) {
  try {
    const auth = await requirePatientUser(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }

    const patient = await ensurePatientRecord(auth.admin, {
      userId: auth.user.id,
      email: auth.user.email ?? "",
    });

    const { data, error } = await auth.admin
      .from("assessments")
      .select("*, doctors:assigned_by(name, email, clinic_name)")
      .eq("patient_id", patient.id)
      .in("status", ["pending", "in_progress", "completed"])
      .order("created_at", { ascending: false });

    if (error) {
      res.status(400).json({ error: error.message });
      return;
    }

    const assessments = (data ?? []).map((a) => {
      const doctor = a.doctors as { name?: string; email?: string; clinic_name?: string } | null;
      return {
        ...a,
        assigned_by_name: doctorDisplayName(doctor, ""),
        display_status: displayStatus(a.status, a.deadline),
        doctors: undefined,
      };
    });

    res.json({ assessments });
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : "Failed to load assessments" });
  }
}

/** GET /patient/assessments/:assessmentId — load assessment + questions (service role) */
export async function handlePatientAssessmentDetail(req: Request, res: Response) {
  try {
    const auth = await requirePatientUser(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }

    const patient = await ensurePatientRecord(auth.admin, {
      userId: auth.user.id,
      email: auth.user.email ?? "",
    });

    const assessmentId = req.params.assessmentId;
    const { data: assessment, error } = await auth.admin
      .from("assessments")
      .select("*, doctors:assigned_by(name, email, clinic_name)")
      .eq("id", assessmentId)
      .eq("patient_id", patient.id)
      .maybeSingle();

    if (error || !assessment) {
      res.status(404).json({ error: error?.message || "Assessment not found" });
      return;
    }

    const doctor = assessment.doctors as { name?: string; email?: string; clinic_name?: string } | null;
    const enriched = {
      ...assessment,
      assigned_by_name: doctorDisplayName(doctor, ""),
      doctors: undefined,
    };

    let questions: string[] = [];
    if (assessment.assessment_type === "custom") {
      const { data: customQs } = await auth.admin
        .from("assessment_questions")
        .select("question_text")
        .eq("assessment_id", assessmentId)
        .order("question_order");
      questions = customQs?.map((q) => q.question_text) ?? getAssessmentQuestions("custom");
    } else {
      questions = getAssessmentQuestions(assessment.assessment_type);
    }

    res.json({ assessment: enriched, questions, patientId: patient.id });
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : "Failed to load assessment" });
  }
}

/** POST /patient/assessments/:assessmentId/start */
export async function handlePatientAssessmentStart(req: Request, res: Response) {
  try {
    const auth = await requirePatientUser(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }

    const patient = await ensurePatientRecord(auth.admin, {
      userId: auth.user.id,
      email: auth.user.email ?? "",
    });

    const assessmentId = req.params.assessmentId;
    const { data: assessment } = await auth.admin
      .from("assessments")
      .select("id, status")
      .eq("id", assessmentId)
      .eq("patient_id", patient.id)
      .maybeSingle();

    if (!assessment) {
      res.status(404).json({ error: "Assessment not found" });
      return;
    }

    if (assessment.status === "completed") {
      res.status(400).json({ error: "Assessment already completed" });
      return;
    }

    if (assessment.status === "pending") {
      await auth.admin.from("assessments").update({ status: "in_progress" }).eq("id", assessmentId);
    }

    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : "Failed to start assessment" });
  }
}

/** POST /patient/assessments/:assessmentId/submit */
export async function handlePatientAssessmentSubmit(req: Request, res: Response) {
  try {
    const auth = await requirePatientUser(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }

    const patient = await ensurePatientRecord(auth.admin, {
      userId: auth.user.id,
      email: auth.user.email ?? "",
    });

    const assessmentId = req.params.assessmentId;
    const answers = req.body?.answers;
    if (!Array.isArray(answers) || answers.some((a) => typeof a !== "number" || a < 0)) {
      res.status(400).json({ error: "Valid answers array required" });
      return;
    }

    const { data: assessment } = await auth.admin
      .from("assessments")
      .select("*")
      .eq("id", assessmentId)
      .eq("patient_id", patient.id)
      .maybeSingle();

    if (!assessment) {
      res.status(404).json({ error: "Assessment not found" });
      return;
    }

    if (assessment.status === "completed") {
      res.status(400).json({ error: "Assessment already completed" });
      return;
    }

    let questions: string[] = [];
    if (assessment.assessment_type === "custom") {
      const { data: customQs } = await auth.admin
        .from("assessment_questions")
        .select("id, question_text")
        .eq("assessment_id", assessmentId)
        .order("question_order");
      questions = customQs?.map((q) => q.question_text) ?? [];
    } else {
      questions = getAssessmentQuestions(assessment.assessment_type);
    }

    if (answers.length !== questions.length) {
      res.status(400).json({ error: "Please answer all questions" });
      return;
    }

    const { score, severity } = computeAssessmentScore(assessment.assessment_type, answers);
    const maxScore = assessment.max_score ?? getMaxScore(assessment.assessment_type, questions.length);

    const { data: prevCompleted } = await auth.admin
      .from("assessments")
      .select("score")
      .eq("patient_id", patient.id)
      .eq("assessment_type", assessment.assessment_type)
      .eq("status", "completed")
      .neq("id", assessmentId)
      .order("completed_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    const aiSummary = await generateAssessmentSummary({
      assessmentType: assessment.assessment_type,
      score,
      maxScore: Number(maxScore),
      severity,
      previousScore: prevCompleted?.score != null ? Number(prevCompleted.score) : null,
    });

    let questionIds: string[] = [];
    const { data: existingQs } = await auth.admin
      .from("assessment_questions")
      .select("id, question_text")
      .eq("assessment_id", assessmentId)
      .order("question_order");

    if (existingQs?.length) {
      questionIds = existingQs.map((q) => q.id);
    } else {
      const inserts = questions.map((q, i) => ({
        assessment_id: assessmentId,
        question_text: q,
        question_order: i,
      }));
      const { data: createdQs, error: qErr } = await auth.admin
        .from("assessment_questions")
        .insert(inserts)
        .select("id");
      if (qErr) {
        res.status(400).json({ error: qErr.message });
        return;
      }
      questionIds = createdQs?.map((q) => q.id) ?? [];
    }

    if (questionIds.length === questions.length) {
      await auth.admin.from("assessment_answers").delete().eq("assessment_id", assessmentId).eq("patient_id", patient.id);
      const answerRows = questions.map((_, i) => ({
        assessment_id: assessmentId,
        question_id: questionIds[i],
        patient_id: patient.id,
        answer_value: LIKERT_LABELS[answers[i]] ?? String(answers[i]),
        answer_score: answers[i],
      }));
      const { error: aErr } = await auth.admin.from("assessment_answers").insert(answerRows);
      if (aErr) {
        res.status(400).json({ error: aErr.message });
        return;
      }
    }

    const { data: updated, error: updateErr } = await auth.admin
      .from("assessments")
      .update({
        status: "completed",
        score,
        severity,
        max_score: maxScore,
        ai_summary: aiSummary,
        completed_at: new Date().toISOString(),
      })
      .eq("id", assessmentId)
      .eq("patient_id", patient.id)
      .in("status", ["pending", "in_progress"])
      .select("id")
      .maybeSingle();

    if (updateErr) {
      res.status(400).json({ error: updateErr.message });
      return;
    }

    if (!updated) {
      res.status(400).json({ error: "Assessment already completed" });
      return;
    }

    await runPostAssessmentClinicalFlow(auth.admin, patient.id, {
      assessmentId,
      assessmentType: assessment.assessment_type,
      answers,
      score,
      severity,
      title: assessment.title,
      assignedBy: assessment.assigned_by,
    }).catch((err) => console.error("post-assessment clinical flow:", err));

    if (assessment.assigned_by) {
      const label = assessment.title || assessment.assessment_type;
      const { error: msgErr } = await auth.admin.from("doctor_patient_messages").insert({
        doctor_id: assessment.assigned_by,
        patient_id: patient.id,
        sender_role: "patient",
        body: `Completed ${label} — score ${score}${severity ? ` (${severity})` : ""}. Results are ready for review.`,
      });
      if (msgErr && !msgErr.message.includes("does not exist")) {
        console.error("assessment completion message:", msgErr.message);
      }
    }

    const trend =
      prevCompleted?.score != null ? score - Number(prevCompleted.score) : null;

    res.json({ ok: true, score, severity, maxScore, aiSummary, trend });
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : "Failed to submit assessment" });
  }
}

/** GET /doctor/patients/:patientId/timeline — unified chronological events */
export async function handleDoctorPatientTimeline(req: Request, res: Response) {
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

    const { data: patient } = await auth.admin
      .from("patients")
      .select("user_id")
      .eq("id", patientRecordId)
      .maybeSingle();

    if (!patient) {
      res.status(404).json({ error: "Patient not found" });
      return;
    }

    const [moodsRes, journalsRes, assessmentsRes, messagesRes, alertsRes, aiRecsRes] = await Promise.all([
      auth.admin.from("mood_entries").select("*").eq("patient_id", patientRecordId).order("entry_date", { ascending: false }).limit(50),
      auth.admin.from("journal_entries")
        .select("id, title, content, created_at, user_id, patient_id")
        .or(`patient_id.eq.${patientRecordId},user_id.eq.${patient.user_id}`)
        .order("created_at", { ascending: false })
        .limit(50),
      auth.admin.from("assessments").select("*").eq("patient_id", patientRecordId).order("created_at", { ascending: false }).limit(30),
      auth.admin.from("doctor_patient_messages").select("*").eq("patient_id", patientRecordId).eq("doctor_id", auth.doctor.id).order("created_at", { ascending: false }).limit(30),
      auth.admin.from("crisis_alerts").select("*").eq("patient_id", patientRecordId).eq("doctor_id", auth.doctor.id).order("created_at", { ascending: false }).limit(30),
      auth.admin.from("ai_recommendations").select("*").eq("patient_id", patientRecordId).eq("status", "assigned").order("created_at", { ascending: false }).limit(20),
    ]);

    const journalIds = (journalsRes.data ?? []).map((j) => j.id);
    let analysisMap = new Map<string, Record<string, unknown>>();
    if (journalIds.length) {
      const { data: analyses } = await auth.admin
        .from("mood_analysis_results")
        .select("*")
        .in("journal_entry_id", journalIds);
      for (const a of analyses ?? []) {
        analysisMap.set(a.journal_entry_id, a);
      }
    }

    type TimelineItem = {
      id: string;
      type: string;
      title: string;
      description?: string;
      risk_level?: string;
      created_at: string;
      metadata?: Record<string, unknown>;
    };

    const events: TimelineItem[] = [];

    for (const m of moodsRes.data ?? []) {
      events.push({
        id: m.id,
        type: "mood",
        title: `Daily Check-In — Mood ${m.mood}/5`,
        description: m.notes || undefined,
        created_at: m.created_at || `${m.entry_date}T12:00:00.000Z`,
        metadata: m,
      });
    }

    for (const j of journalsRes.data ?? []) {
      events.push({
        id: j.id,
        type: "journal",
        title: j.title || "Journal Entry",
        created_at: j.created_at,
        metadata: j,
      });
      const analysis = analysisMap.get(j.id);
      if (analysis) {
        events.push({
          id: `analysis-${analysis.id ?? j.id}`,
          type: "ai_analysis",
          title: `AI Mood Analysis — ${analysis.primary_mood ?? "analyzed"}`,
          description: analysis.quote ? String(analysis.quote).slice(0, 120) : undefined,
          risk_level: analysis.risk_level as string | undefined,
          created_at: (analysis.created_at as string) || j.created_at,
          metadata: analysis,
        });
      }
    }

    for (const a of assessmentsRes.data ?? []) {
      events.push({
        id: a.id,
        type: "assessment",
        title: a.title,
        description: `Status: ${a.status}${a.score != null ? ` · Score: ${a.score}` : ""}`,
        created_at: a.created_at,
        metadata: a,
      });
    }

    for (const m of messagesRes.data ?? []) {
      events.push({
        id: m.id,
        type: "message",
        title: m.sender_role === "doctor" ? "Message to patient" : "Patient reply",
        description: m.body?.slice(0, 120),
        created_at: m.created_at,
      });
    }

    for (const a of alertsRes.data ?? []) {
      events.push({
        id: a.id,
        type: "alert",
        title: `Crisis Alert — ${a.risk_level}`,
        description: a.summary || undefined,
        risk_level: a.risk_level,
        created_at: a.created_at,
      });
    }

    for (const r of aiRecsRes.data ?? []) {
      events.push({
        id: r.id,
        type: "assessment",
        title: `Assessment Assigned — ${r.recommended_assessment_type}`,
        description: r.reason || undefined,
        created_at: r.created_at,
        metadata: r,
      });
    }

    events.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

    res.json({ events });
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : "Failed to load timeline" });
  }
}

const VALID_ASSESSMENT_TYPES = new Set([
  "phq9", "gad7", "sleep", "stress", "burnout", "emotional_wellbeing", "weekly_reflection",
  "ptsd", "mood_disorder", "custom",
]);

/** GET /doctor/assessments — assessments assigned by logged-in doctor (service role) */
export async function handleDoctorListAssessments(req: Request, res: Response) {
  try {
    const auth = await requireApprovedDoctor(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }

    const { data, error } = await auth.admin
      .from("assessments")
      .select("*, patients(id, patient_id, name, email)")
      .eq("assigned_by", auth.doctor.id)
      .order("created_at", { ascending: false })
      .limit(50);

    if (error) {
      res.status(400).json({ error: error.message });
      return;
    }

    res.json({ assessments: data ?? [] });
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : "Failed to load assessments" });
  }
}

/** POST /doctor/assessments/create — manually assign assessment to patient */
export async function handleDoctorCreateAssessment(req: Request, res: Response) {
  try {
    const auth = await requireApprovedDoctor(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }

    const patientId = String(req.body?.patient_id ?? "").trim();
    const assessmentType = String(req.body?.assessment_type ?? "").trim();
    const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
    const description = typeof req.body?.description === "string" ? req.body.description.trim() : "";
    const deadline = req.body?.deadline ? String(req.body.deadline) : null;

    if (!patientId) {
      res.status(400).json({ error: "patient_id required" });
      return;
    }
    if (!(VALID_ASSESSMENT_TYPES.has(assessmentType) || (await isAssignableStandardType(auth.admin, assessmentType)))) {
      res.status(400).json({ error: "Invalid assessment_type" });
      return;
    }

    const allowed = await doctorHasPatient(auth.admin, auth.doctor.id, patientId);
    if (!allowed) {
      res.status(403).json({ error: "Patient not assigned to you" });
      return;
    }

    if (await patientHasOpenAssessment(auth.admin, patientId, assessmentType)) {
      res.status(409).json({ error: "Patient already has an open assessment of this type" });
      return;
    }

    const assessmentRow: Record<string, unknown> = {
      patient_id: patientId,
      assigned_by: auth.doctor.id,
      assessment_type: assessmentType,
      title: title || ASSESSMENT_TYPE_LABELS[assessmentType] || assessmentType.toUpperCase(),
      status: "pending",
    };
    if (description) assessmentRow.description = description;
    if (deadline) assessmentRow.deadline = deadline;

    const { data: assessment, error } = await auth.admin
      .from("assessments")
      .insert(assessmentRow)
      .select("*, patients(id, patient_id, name, email)")
      .single();

    if (error) {
      res.status(400).json({ error: error.message });
      return;
    }

    res.json({ assessment });
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : "Failed to create assessment" });
  }
}

/** POST /doctor/patients/:patientId/medications — prescribe medication (service role) */
export async function handleDoctorPrescribeMedication(req: Request, res: Response) {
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

    const name = String(req.body?.name ?? "").trim();
    const dosage = String(req.body?.dosage ?? "").trim();
    const frequency = String(req.body?.frequency ?? "Once Daily").trim();
    const instructions = req.body?.instructions ? String(req.body.instructions).trim() : null;

    if (!name || !dosage) {
      res.status(400).json({ error: "name and dosage are required" });
      return;
    }

    const { data: medication, error } = await auth.admin
      .from("patient_medications")
      .insert({
        patient_id: patientRecordId,
        doctor_id: auth.doctor.id,
        name,
        dosage,
        frequency,
        instructions,
        active: true,
      })
      .select("*")
      .single();

    if (error) {
      res.status(400).json({ error: error.message });
      return;
    }

    res.json({ medication });
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : "Failed to prescribe medication" });
  }
}

/** GET /patient/medications — active prescriptions + today's adherence logs */
export async function handlePatientMedications(req: Request, res: Response) {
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
    const [medsRes, logsRes] = await Promise.all([
      auth.admin
        .from("patient_medications")
        .select("*")
        .eq("patient_id", patient.id)
        .eq("active", true)
        .order("created_at", { ascending: false }),
      auth.admin
        .from("medication_logs")
        .select("medication_id, status")
        .eq("patient_id", patient.id)
        .eq("log_date", today),
    ]);

    if (medsRes.error) {
      res.status(400).json({ error: medsRes.error.message });
      return;
    }
    if (logsRes.error) {
      res.status(400).json({ error: logsRes.error.message });
      return;
    }

    const todayLogs: Record<string, string> = {};
    for (const log of logsRes.data ?? []) {
      todayLogs[log.medication_id] = log.status;
    }

    res.json({
      medications: medsRes.data ?? [],
      todayLogs,
      logDate: today,
    });
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : "Failed to load medications" });
  }
}

/** POST /patient/medications/:medicationId/log — record taken/missed for today */
export async function handlePatientMedicationLog(req: Request, res: Response) {
  try {
    const auth = await requirePatientUser(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }

    const medicationId = req.params.medicationId;
    const status = String(req.body?.status ?? "").trim();
    if (status !== "taken" && status !== "missed") {
      res.status(400).json({ error: "status must be taken or missed" });
      return;
    }

    const patient = await ensurePatientRecord(auth.admin, {
      userId: auth.user.id,
      email: auth.user.email ?? "",
    });

    const { data: med } = await auth.admin
      .from("patient_medications")
      .select("id, patient_id, active")
      .eq("id", medicationId)
      .eq("patient_id", patient.id)
      .maybeSingle();

    if (!med) {
      res.status(404).json({ error: "Medication not found" });
      return;
    }
    if (!med.active) {
      res.status(400).json({ error: "Medication is no longer active" });
      return;
    }

    const today = todayStr();
    const { data: log, error } = await auth.admin
      .from("medication_logs")
      .upsert(
        {
          medication_id: medicationId,
          patient_id: patient.id,
          log_date: today,
          status,
        },
        { onConflict: "medication_id,log_date" },
      )
      .select("*")
      .single();

    if (error) {
      res.status(400).json({ error: error.message });
      return;
    }

    res.json({ log });
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : "Failed to log medication" });
  }
}

/** POST /doctor/patients/:patientId/evaluate-recommendations — run AI engine for doctor review */
export async function handleDoctorEvaluateRecommendations(req: Request, res: Response) {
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

    const recs = await analyzePatientForRecommendations(auth.admin, patientRecordId);
    const created = recs.length
      ? await persistRecommendations(auth.admin, patientRecordId, auth.doctor.id, recs)
      : 0;

    const { data: pendingRecs, error: pendingErr } = await auth.admin
      .from("ai_recommendations")
      .select("*, patients(id, patient_id, name, email)")
      .eq("patient_id", patientRecordId)
      .in("status", PENDING_REC_STATUSES)
      .order("created_at", { ascending: false });

    if (
      handleSupabaseQueryError(
        res,
        pendingErr,
        "ai_recommendations",
        "supabase/migrations/20260614000000_clinical_platform.sql",
        "npm run apply:pending-migrations",
      )
    ) {
      return;
    }

    res.json({
      recommendations: recs,
      created,
      pendingRecommendations: enrichRecommendationRows((pendingRecs ?? []) as RecommendationRow[]),
    });
  } catch (e) {
    console.error("evaluate-recommendations error:", e);
    const msg = e instanceof Error ? e.message : "Failed to evaluate recommendations";
    if (/ai_recommendations|does not exist|schema cache/i.test(msg)) {
      res.status(503).json({
        error: "Table ai_recommendations is missing. Run npm run apply:pending-migrations.",
        code: "migration_required",
      });
      return;
    }
    res.status(500).json({ error: msg });
  }
}

/** POST /patient/ai-recommendations/evaluate — rule-based recs after journal/check-in */
export async function handlePatientAiRecommendations(req: Request, res: Response) {
  try {
    const auth = await requirePatientUser(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }

    const patient = await ensurePatientRecord(auth.admin, {
      userId: auth.user.id,
      email: auth.user.email ?? "",
    });

    let doctorId = patient.assigned_doctor_id;
    if (!doctorId) {
      const { data: rel } = await auth.admin
        .from("doctor_patient_relationships")
        .select("doctor_id")
        .eq("patient_id", patient.id)
        .eq("status", "active")
        .limit(1)
        .maybeSingle();
      doctorId = rel?.doctor_id ?? null;
    }

    const recs = await analyzePatientForRecommendations(auth.admin, patient.id);
    if (!recs.length) {
      res.json({ created: 0 });
      return;
    }

    const created = await persistRecommendations(auth.admin, patient.id, doctorId, recs);
    res.json({ created });
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : "Failed to evaluate recommendations" });
  }
}

/** GET /doctor/crisis-alerts — crisis alerts for logged-in doctor (service role) */
export async function handleDoctorListCrisisAlerts(req: Request, res: Response) {
  try {
    const auth = await requireApprovedDoctor(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }

    const { syncCrisisAlertsForDoctorWellness } = await import("../lib/crisisAlerts");
    await syncCrisisAlertsForDoctorWellness(auth.admin, auth.doctor.id);

    const { data, error } = await auth.admin
      .from("crisis_alerts")
      .select("*, patients(patient_id, name, email)")
      .eq("doctor_id", auth.doctor.id)
      .order("created_at", { ascending: false })
      .limit(200);

    if (error) {
      res.status(400).json({ error: error.message });
      return;
    }

    res.json({ alerts: data ?? [] });
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : "Failed to load crisis alerts" });
  }
}

/** PATCH /doctor/crisis-alerts/:id — acknowledge or resolve */
export async function handleDoctorUpdateCrisisAlert(req: Request, res: Response) {
  try {
    const auth = await requireApprovedDoctor(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }

    const alertId = req.params.id;
    const status = String(req.body?.status ?? "").trim();
    if (!["acknowledged", "resolved"].includes(status)) {
      res.status(400).json({ error: "status must be acknowledged or resolved" });
      return;
    }

    const { data: existing } = await auth.admin
      .from("crisis_alerts")
      .select("id, doctor_id")
      .eq("id", alertId)
      .maybeSingle();

    if (!existing || existing.doctor_id !== auth.doctor.id) {
      res.status(404).json({ error: "Alert not found" });
      return;
    }

    const patch: Record<string, string> = { status };
    if (status === "resolved") {
      patch.resolved_at = new Date().toISOString();
    }

    const { data: alert, error } = await auth.admin
      .from("crisis_alerts")
      .update(patch)
      .eq("id", alertId)
      .select()
      .single();

    if (error) {
      res.status(400).json({ error: error.message });
      return;
    }

    res.json({ alert });
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : "Failed to update crisis alert" });
  }
}

/** GET /doctor/early-warnings — early warnings for logged-in doctor (service role) */
export async function handleDoctorListEarlyWarnings(req: Request, res: Response) {
  try {
    const auth = await requireApprovedDoctor(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }

    const { data, error } = await auth.admin
      .from("early_warnings")
      .select("*, patients(patient_id, name)")
      .eq("doctor_id", auth.doctor.id)
      .in("status", ["active", "acknowledged"])
      .order("created_at", { ascending: false })
      .limit(200);

    if (handleSupabaseQueryError(res, error, "early_warnings", EARLY_WARNINGS_MIGRATION, EARLY_WARNINGS_APPLY)) {
      return;
    }

    res.json({ warnings: enrichEarlyWarningRows((data ?? []) as EarlyWarningRow[]) });
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : "Failed to load early warnings" });
  }
}

/** PATCH /doctor/early-warnings/:id — acknowledge or resolve */
export async function handleDoctorUpdateEarlyWarning(req: Request, res: Response) {
  try {
    const auth = await requireApprovedDoctor(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }

    const warningId = req.params.id;
    const status = String(req.body?.status ?? "").trim();
    if (!["acknowledged", "resolved"].includes(status)) {
      res.status(400).json({ error: "status must be acknowledged or resolved" });
      return;
    }

    const { data: existing } = await auth.admin
      .from("early_warnings")
      .select("id, doctor_id")
      .eq("id", warningId)
      .maybeSingle();

    if (!existing || existing.doctor_id !== auth.doctor.id) {
      res.status(404).json({ error: "Warning not found" });
      return;
    }

    const { data: warning, error } = await auth.admin
      .from("early_warnings")
      .update({ status })
      .eq("id", warningId)
      .select()
      .single();

    if (handleSupabaseQueryError(res, error, "early_warnings", EARLY_WARNINGS_MIGRATION, EARLY_WARNINGS_APPLY)) {
      return;
    }

    res.json({ warning });
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : "Failed to update early warning" });
  }
}
