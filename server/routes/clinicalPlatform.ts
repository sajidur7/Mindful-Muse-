import type { Request, Response } from "express";
import { createAdminClient } from "../lib/supabase";
import { openai, OPENAI_MODEL } from "../lib/openai";
import { analyzePatientForRecommendations, persistRecommendations } from "../lib/recommendationEngine";
import { computeAndPersistEarlyWarnings } from "../lib/earlyWarnings";
import { refreshPatientWellnessScore } from "../lib/wellnessScore";
import { handleSupabaseQueryError, migrationRequiredResponse } from "../lib/dbErrors";

const EARLY_WARNINGS_MIGRATION = "supabase/migrations/20260629000000_early_warnings.sql";
const EARLY_WARNINGS_APPLY = "npm run apply:early-warnings";

async function getAuthUser(req: Request) {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith("Bearer ")) return null;
  const admin = createAdminClient();
  const { data, error } = await admin.auth.getUser(authHeader.slice(7));
  if (error || !data.user) return null;
  return { user: data.user, admin };
}

function weekStart(d = new Date()): string {
  const date = new Date(d);
  const day = date.getDay();
  const diff = date.getDate() - day + (day === 0 ? -6 : 1);
  date.setDate(diff);
  return date.toISOString().split("T")[0];
}

export async function handleComputeWellnessScore(req: Request, res: Response) {
  try {
    const auth = await getAuthUser(req);
    if (!auth) { res.status(401).json({ error: "Unauthorized" }); return; }

    const { patientId } = req.body ?? {};
    if (!patientId) { res.status(400).json({ error: "patientId required" }); return; }

    const scores = await refreshPatientWellnessScore(auth.admin, patientId);

    if (!scores) {
      res.json({ scores: null });
      return;
    }

    const { data, error } = await auth.admin.from("patient_wellness_scores").select("*").eq("patient_id", patientId).single();
    if (error) { res.status(400).json({ error: error.message }); return; }
    res.json({ scores: data });
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : "Failed to compute score" });
  }
}

export async function handleClinicalWeeklySummary(req: Request, res: Response) {
  try {
    const auth = await getAuthUser(req);
    if (!auth) { res.status(401).json({ error: "Unauthorized" }); return; }

    const { patientId, doctorId } = req.body ?? {};
    if (!patientId) { res.status(400).json({ error: "patientId required" }); return; }

    const { admin } = auth;
    const ws = weekStart();
    const prevWeek = new Date(ws);
    prevWeek.setDate(prevWeek.getDate() - 7);
    const prevWeekStr = prevWeek.toISOString().split("T")[0];

    const { data: patient } = await admin.from("patients").select("patient_id, name").eq("id", patientId).single();

    const [thisMoods, prevMoods, assessments, journals] = await Promise.all([
      admin.from("mood_entries").select("*").eq("patient_id", patientId).gte("entry_date", ws),
      admin.from("mood_entries").select("mood").eq("patient_id", patientId).gte("entry_date", prevWeekStr).lt("entry_date", ws),
      admin.from("assessments").select("title, status, score, assessment_type").eq("patient_id", patientId).gte("created_at", ws),
      admin.from("journal_entries").select("title, content, created_at").eq("patient_id", patientId).gte("created_at", ws).limit(5),
    ]);

    const avgThis = thisMoods.data?.length ? thisMoods.data.reduce((s, m) => s + m.mood, 0) / thisMoods.data.length : 0;
    const avgPrev = prevMoods.data?.length ? prevMoods.data.reduce((s, m) => s + m.mood, 0) / prevMoods.data.length : avgThis;
    const moodChangePct = avgPrev ? Math.round(((avgThis - avgPrev) / avgPrev) * 100) : 0;
    const avgSleep = thisMoods.data?.length ? thisMoods.data.reduce((s, m) => s + m.sleep_quality, 0) / thisMoods.data.length : 0;
    const avgStress = thisMoods.data?.length ? thisMoods.data.reduce((s, m) => s + m.stress_level, 0) / thisMoods.data.length : 0;
    const completedAssess = assessments.data?.filter((a) => a.status === "completed").length ?? 0;

    let summaryText: string;
    let recommendedAction: string;
    let riskLevel = avgThis <= 2 ? "high" : avgThis <= 3 ? "medium" : "low";

    if (process.env.OPENAI_API_KEY) {
      const prompt = `Generate a concise clinical weekly summary for a psychiatrist reviewing patient ${patient?.patient_id ?? patientId}.

Data this week:
- Mood change: ${moodChangePct}% vs prior week
- Avg mood (1-5): ${avgThis.toFixed(1)}
- Avg sleep quality (1-5): ${avgSleep.toFixed(1)}
- Avg stress (1-5): ${avgStress.toFixed(1)}
- Check-ins: ${thisMoods.data?.length ?? 0}
- Assessments completed: ${completedAssess}
- Journal entries: ${journals.data?.length ?? 0}

Format as bullet points. End with "Recommended Action:" one line. Keep professional tone. No diagnosis.`;

      const ai = await openai.chat.completions.create({
        model: OPENAI_MODEL,
        temperature: 0.4,
        messages: [{ role: "user", content: prompt }],
        max_tokens: 320,
      });
      summaryText = ai.choices[0]?.message?.content ?? "";
      recommendedAction = summaryText.includes("Recommended Action:")
        ? summaryText.split("Recommended Action:").pop()?.trim() ?? "Schedule follow-up consultation."
        : "Schedule follow-up consultation.";
    } else {
      summaryText = `Weekly Patient Summary\n\nPatient: ${patient?.patient_id ?? patientId}\n\n` +
        `• Mood ${moodChangePct >= 0 ? "improved" : "declined"} by ${Math.abs(moodChangePct)}%.\n` +
        `• Sleep quality average: ${avgSleep.toFixed(1)}/5.\n` +
        `• Stress average: ${avgStress.toFixed(1)}/5.\n` +
        `• Completed ${completedAssess} assessment(s).\n` +
        `• ${thisMoods.data?.length ?? 0} daily check-in(s).\n` +
        `• Risk Level: ${riskLevel.charAt(0).toUpperCase() + riskLevel.slice(1)}.`;
      recommendedAction = moodChangePct < -10 || avgThis <= 2.5
        ? "Schedule follow-up consultation."
        : "Continue monitoring; encourage daily check-ins.";
    }

    const { data, error } = await admin.from("patient_weekly_summaries").upsert({
      patient_id: patientId,
      doctor_id: doctorId ?? null,
      week_start: ws,
      summary_text: summaryText,
      mood_change_pct: moodChangePct,
      risk_level: riskLevel,
      recommended_action: recommendedAction,
      ai_generated: Boolean(process.env.OPENAI_API_KEY),
    }, { onConflict: "patient_id,week_start" }).select().single();

    if (error) { res.status(400).json({ error: error.message }); return; }
    res.json({ summary: data });
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : "Summary generation failed" });
  }
}

export async function handleComputeEarlyWarnings(req: Request, res: Response) {
  try {
    const auth = await getAuthUser(req);
    if (!auth) { res.status(401).json({ error: "Unauthorized" }); return; }

    const { patientId, doctorId } = req.body ?? {};
    if (!patientId) { res.status(400).json({ error: "patientId required" }); return; }

    try {
      const result = await computeAndPersistEarlyWarnings(auth.admin, patientId, doctorId ?? null);
      res.json(result);
    } catch (inner) {
      const msg = inner instanceof Error ? inner.message : "Early warning failed";
      if (/early_warnings|does not exist|schema cache/i.test(msg)) {
        migrationRequiredResponse(res, "early_warnings", EARLY_WARNINGS_MIGRATION, EARLY_WARNINGS_APPLY);
        return;
      }
      throw inner;
    }
    return;
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Early warning failed";
    if (/early_warnings|does not exist|schema cache/i.test(msg)) {
      migrationRequiredResponse(res, "early_warnings", EARLY_WARNINGS_MIGRATION, EARLY_WARNINGS_APPLY);
      return;
    }
    res.status(500).json({ error: msg });
  }
}

export async function handleGenerateClinicalReport(req: Request, res: Response) {
  try {
    const auth = await getAuthUser(req);
    if (!auth) { res.status(401).json({ error: "Unauthorized" }); return; }

    const { patientId, doctorId } = req.body ?? {};
    if (!patientId || !doctorId) { res.status(400).json({ error: "patientId and doctorId required" }); return; }

    const { admin } = auth;
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const thirtyDaysStr = thirtyDaysAgo.toISOString().split("T")[0];

    const [patientRes, doctorRes, wellnessRes, summaryRes, moods, assessments, alerts, notes] = await Promise.all([
      admin.from("patients").select("patient_id, name, email").eq("id", patientId).single(),
      admin.from("doctors").select("name, clinic_name").eq("id", doctorId).single(),
      admin.from("patient_wellness_scores").select("*").eq("patient_id", patientId).maybeSingle(),
      admin.from("patient_weekly_summaries").select("*").eq("patient_id", patientId).order("week_start", { ascending: false }).limit(1).maybeSingle(),
      admin.from("mood_entries").select("*").eq("patient_id", patientId).gte("entry_date", thirtyDaysStr).order("entry_date"),
      admin.from("assessments").select("*").eq("patient_id", patientId).order("created_at", { ascending: false }).limit(10),
      admin.from("crisis_alerts").select("*").eq("patient_id", patientId).order("created_at", { ascending: false }).limit(10),
      admin.from("clinical_notes").select("*").eq("patient_id", patientId).order("created_at", { ascending: false }).limit(5),
    ]);

    const patient = patientRes.data;
    const doctor = doctorRes.data;
    const wellness = wellnessRes.data;
    const summary = summaryRes.data;

    let aiNarrative = "";
    if (process.env.OPENAI_API_KEY) {
      const prompt = `Write a 2-paragraph clinical progress narrative for a monthly patient report. Patient ${patient?.patient_id}. Wellness score: ${wellness?.wellness_score ?? "N/A"}/100. Risk: ${wellness?.risk_level ?? "unknown"}. Mood entries last 30 days: ${moods.data?.length ?? 0}. No medical diagnosis. Professional tone.`;
      const ai = await openai.chat.completions.create({
        model: OPENAI_MODEL,
        temperature: 0.4,
        messages: [{ role: "user", content: prompt }],
        max_tokens: 280,
      });
      aiNarrative = ai.choices[0]?.message?.content ?? "";
    }

    res.json({
      report: {
        patientName: patient?.name ?? patient?.email ?? patient?.patient_id,
        patientId: patient?.patient_id,
        doctorName: doctor?.name ?? doctor?.clinic_name,
        generatedAt: new Date().toISOString(),
        wellnessScore: wellness?.wellness_score ?? null,
        engagementScore: wellness?.engagement_score ?? null,
        riskLevel: wellness?.risk_level ?? "low",
        weeklySummary: summary?.summary_text ?? null,
        aiNarrative,
        moodTrend: moods.data ?? [],
        assessments: assessments.data ?? [],
        alerts: alerts.data ?? [],
        notes: notes.data ?? [],
      },
    });
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : "Report generation failed" });
  }
}

export async function handleClinicAnalytics(req: Request, res: Response) {
  try {
    const auth = await getAuthUser(req);
    if (!auth) { res.status(401).json({ error: "Unauthorized" }); return; }

    const { admin } = auth;
    const doctorId = req.query.doctorId as string;
    if (!doctorId) { res.status(400).json({ error: "doctorId required" }); return; }

    const { data: doctor } = await admin.from("doctors").select("*, clinic:clinic_id(*)").eq("id", doctorId).single();
    const { data: relationships } = await admin.from("doctor_patient_relationships")
      .select("patient_id").eq("doctor_id", doctorId).eq("status", "active");

    const patientIds = relationships?.map((r) => r.patient_id) ?? [];
    const empty = ["00000000-0000-0000-0000-000000000000"];

    const [wellness, alerts, assessments, moods, warnings] = await Promise.all([
      admin.from("patient_wellness_scores").select("*").in("patient_id", patientIds.length ? patientIds : empty),
      admin.from("crisis_alerts").select("risk_level").eq("doctor_id", doctorId).in("status", ["pending", "sent"]),
      admin.from("assessments").select("status, score, assessment_type").in("patient_id", patientIds.length ? patientIds : empty),
      admin.from("mood_entries").select("mood").in("patient_id", patientIds.length ? patientIds : empty),
      admin.from("early_warnings").select("severity").eq("doctor_id", doctorId).eq("status", "active"),
    ]);

    const wellnessRows = wellness.data ?? [];
    const avgWellness = wellnessRows.length
      ? Math.round(wellnessRows.reduce((s, w) => s + w.wellness_score, 0) / wellnessRows.length)
      : 0;
    const highRisk = wellnessRows.filter((w) => w.risk_level === "high" || w.risk_level === "critical").length;
    const phq9Scores = (assessments.data ?? []).filter((a) => a.assessment_type === "phq9" && a.score != null);
    const avgPhq9 = phq9Scores.length ? (phq9Scores.reduce((s, a) => s + (a.score ?? 0), 0) / phq9Scores.length).toFixed(1) : "—";
    const avgMood = moods.data?.length
      ? (moods.data.reduce((s, m) => s + m.mood, 0) / moods.data.length).toFixed(1)
      : "—";
    const completed = (assessments.data ?? []).filter((a) => a.status === "completed").length;
    const total = (assessments.data ?? []).length;
    const completionRate = total ? Math.round((completed / total) * 100) : 0;

    let clinicDoctors: unknown[] = [];
    if (doctor?.clinic_id) {
      const { data: docs } = await admin.from("doctors").select("id, name, doctor_id, specialty, status").eq("clinic_id", doctor.clinic_id);
      clinicDoctors = docs ?? [];
    }

    res.json({
      clinic: doctor?.clinic ?? { name: doctor?.clinic_name ?? "Clinic" },
      analytics: {
        totalPatients: patientIds.length,
        highRiskPatients: highRisk,
        averageWellnessScore: avgWellness,
        averagePhq9: avgPhq9,
        averageMoodScore: avgMood,
        assessmentCompletionRate: completionRate,
        activeAlerts: alerts.data?.length ?? 0,
        earlyWarnings: warnings.data?.length ?? 0,
      },
      clinicDoctors,
    });
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : "Analytics failed" });
  }
}

export async function handleAssessmentRecommend(req: Request, res: Response) {
  try {
    const auth = await getAuthUser(req);
    if (!auth) { res.status(401).json({ error: "Unauthorized" }); return; }

    const { patientId, doctorId } = req.body ?? {};
    if (!patientId) { res.status(400).json({ error: "patientId required" }); return; }

    const { admin } = auth;
    const recs = await analyzePatientForRecommendations(admin, patientId);
    if (!recs.length) {
      res.json({ recommendations: [], interventions: [] });
      return;
    }

    await persistRecommendations(admin, patientId, doctorId ?? null, recs);

    const { data: interventions } = await admin
      .from("ai_interventions")
      .select("*")
      .eq("patient_id", patientId)
      .eq("status", "suggested")
      .order("created_at", { ascending: false })
      .limit(recs.length);

    res.json({ recommendations: recs, interventions: interventions ?? [] });
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : "Recommendation failed" });
  }
}
