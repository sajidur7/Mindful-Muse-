import type { createAdminClient } from "./supabase";

type AdminClient = ReturnType<typeof createAdminClient>;

export type WellnessScores = {
  wellness_score: number;
  engagement_score: number;
  risk_level: "low" | "medium" | "high" | "critical";
  mood_component: number;
  journal_component: number;
  assessment_component: number;
  sleep_component: number;
  activity_component: number;
};

type AssessmentRow = {
  score: number | null;
  status: string;
  assessment_type: string;
  severity?: string | null;
};

export function computeWellnessFromData(params: {
  moods: { mood: number; stress_level: number; sleep_quality: number; entry_date: string }[];
  journals: { sentiment_score?: number; risk_level?: string }[];
  assessments: AssessmentRow[];
}): WellnessScores | null {
  const { moods, journals, assessments } = params;

  const hasCompletedAssessment = assessments.some((a) => a.status === "completed" && a.score != null);
  if (!moods.length && !journals.length && !hasCompletedAssessment) {
    return null;
  }

  let moodComponent = 50;
  if (moods.length) {
    const avgMood = moods.reduce((s, m) => s + m.mood, 0) / moods.length;
    moodComponent = Math.round((avgMood / 5) * 100);
  }

  let sleepComponent = 50;
  if (moods.length) {
    const avgSleep = moods.reduce((s, m) => s + m.sleep_quality, 0) / moods.length;
    sleepComponent = Math.round((avgSleep / 5) * 100);
  }

  let journalComponent = 50;
  if (journals.length) {
    const sentiments = journals.map((j) => j.sentiment_score ?? 0);
    const avgSent = sentiments.reduce((s, v) => s + v, 0) / sentiments.length;
    journalComponent = Math.round(((avgSent + 1) / 2) * 100);
  }

  let assessmentComponent = 50;
  const completed = assessments.filter((a) => a.status === "completed" && a.score != null);
  if (completed.length) {
    const phq9 = completed.find((a) => a.assessment_type === "phq9");
    const gad7 = completed.find((a) => a.assessment_type === "gad7");
    let score = 70;
    if (phq9?.score != null) score = Math.max(0, 100 - phq9.score * 4);
    if (gad7?.score != null) score = Math.round((score + Math.max(0, 100 - gad7.score * 5)) / 2);
    assessmentComponent = score;
  }

  const uniqueDays = new Set(moods.map((m) => m.entry_date)).size;
  const activityComponent = Math.min(100, Math.round((uniqueDays / 14) * 100));

  const wellnessScore = Math.round(
    moodComponent * 0.25 +
    journalComponent * 0.2 +
    assessmentComponent * 0.2 +
    sleepComponent * 0.2 +
    activityComponent * 0.15,
  );

  let engagementScore = 50;
  if (moods.length || journals.length) {
    const checkInRate = Math.min(100, Math.round((uniqueDays / 7) * 100));
    const journalRate = Math.min(100, journals.length * 15);
    const assessRate = assessments.filter((a) => a.status === "completed").length * 20;
    engagementScore = Math.min(100, Math.round((checkInRate + journalRate + assessRate) / 3));
  }

  let riskLevel: "low" | "medium" | "high" | "critical" = "low";
  if (wellnessScore < 35) riskLevel = "critical";
  else if (wellnessScore < 50) riskLevel = "high";
  else if (wellnessScore < 65) riskLevel = "medium";

  const highRiskJournals = journals.filter((j) => j.risk_level === "high" || j.risk_level === "critical").length;
  if (highRiskJournals >= 2) riskLevel = riskLevel === "low" ? "medium" : riskLevel;

  const latestPhq9 = completed.find((a) => a.assessment_type === "phq9");
  const latestGad7 = completed.find((a) => a.assessment_type === "gad7");
  if (latestPhq9?.score != null && latestPhq9.score >= 20) riskLevel = "critical";
  else if (latestPhq9?.score != null && latestPhq9.score >= 15) riskLevel = riskLevel === "low" ? "high" : riskLevel;
  if (latestGad7?.score != null && latestGad7.score >= 15) riskLevel = riskLevel === "low" ? "high" : riskLevel;
  else if (latestGad7?.score != null && latestGad7.score >= 10) riskLevel = riskLevel === "low" ? "medium" : riskLevel;

  return {
    wellness_score: Math.max(0, Math.min(100, wellnessScore)),
    engagement_score: Math.max(0, Math.min(100, engagementScore)),
    risk_level: riskLevel,
    mood_component: moodComponent,
    journal_component: journalComponent,
    assessment_component: assessmentComponent,
    sleep_component: sleepComponent,
    activity_component: activityComponent,
  };
}

export async function refreshPatientWellnessScore(
  admin: AdminClient,
  patientId: string,
): Promise<WellnessScores | null> {
  const twoWeeksAgo = new Date();
  twoWeeksAgo.setDate(twoWeeksAgo.getDate() - 14);
  const dateStr = twoWeeksAgo.toISOString().split("T")[0];

  const [moods, journals, assessments] = await Promise.all([
    admin.from("mood_entries").select("mood, stress_level, sleep_quality, entry_date").eq("patient_id", patientId).gte("entry_date", dateStr),
    admin.from("journal_entries").select("id, mood_analysis_results(sentiment_score, risk_level)").eq("patient_id", patientId).gte("created_at", twoWeeksAgo.toISOString()).limit(20),
    admin.from("assessments").select("score, status, assessment_type, severity").eq("patient_id", patientId).order("completed_at", { ascending: false }).limit(10),
  ]);

  const journalAnalysis = (journals.data ?? []).flatMap((j: { mood_analysis_results?: unknown }) => {
    const raw = j.mood_analysis_results;
    const a = Array.isArray(raw) ? raw[0] : raw;
    return a && typeof a === "object" ? [{ sentiment_score: (a as { sentiment_score?: number }).sentiment_score, risk_level: (a as { risk_level?: string }).risk_level }] : [];
  });

  const scores = computeWellnessFromData({
    moods: moods.data ?? [],
    journals: journalAnalysis,
    assessments: assessments.data ?? [],
  });

  if (!scores) {
    await admin.from("patient_wellness_scores").delete().eq("patient_id", patientId);
    return null;
  }

  await admin.from("patient_wellness_scores").upsert(
    { patient_id: patientId, ...scores, computed_at: new Date().toISOString() },
    { onConflict: "patient_id" },
  );

  if (scores.risk_level === "high" || scores.risk_level === "critical") {
    const { flagCrisisFromWellnessScore } = await import("./crisisAlerts");
    await flagCrisisFromWellnessScore(admin, patientId, scores);
  }

  return scores;
}
