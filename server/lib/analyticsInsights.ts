import type { SupabaseClient } from "@supabase/supabase-js";
import { ASSESSMENT_TYPE_LABELS } from "./assessmentMetadata";

export const CHECKIN_MOOD_LABELS = ["Very Low", "Low", "Neutral", "Good", "Excellent"] as const;

export function checkInMoodLabel(score: number): string {
  const idx = Math.min(4, Math.max(0, Math.round(score) - 1));
  return CHECKIN_MOOD_LABELS[idx];
}

export function computeCheckInStreak(entryDates: string[]): number {
  if (!entryDates.length) return 0;
  const dateSet = new Set(entryDates);
  const cursor = new Date();
  cursor.setHours(0, 0, 0, 0);
  const todayStr = cursor.toISOString().split("T")[0];
  if (!dateSet.has(todayStr)) {
    cursor.setDate(cursor.getDate() - 1);
  }
  let streak = 0;
  while (true) {
    const key = cursor.toISOString().split("T")[0];
    if (!dateSet.has(key)) break;
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export function trendFromSeries(values: number[]): { direction: "up" | "down" | "stable"; changePercent: number } {
  if (values.length < 2) return { direction: "stable", changePercent: 0 };
  const mid = Math.floor(values.length / 2);
  const first = values.slice(0, mid);
  const second = values.slice(mid);
  const avg = (arr: number[]) => arr.reduce((s, v) => s + v, 0) / arr.length;
  const firstAvg = avg(first);
  const secondAvg = avg(second);
  const changePercent = firstAvg > 0 ? Math.round(((secondAvg - firstAvg) / firstAvg) * 100) : 0;
  if (changePercent >= 8) return { direction: "up", changePercent };
  if (changePercent <= -8) return { direction: "down", changePercent };
  return { direction: "stable", changePercent };
}

export function dominantJournalMood(analyses: { primary_mood?: string | null }[]): string | null {
  const counts: Record<string, number> = {};
  for (const row of analyses) {
    const mood = row.primary_mood;
    if (!mood) continue;
    counts[mood] = (counts[mood] ?? 0) + 1;
  }
  const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  return sorted[0]?.[0] ?? null;
}

export function buildWellnessTips(metrics: {
  avgMood: number;
  avgStress: number;
  avgSleep: number;
  avgEnergy: number;
  checkInDays: number;
  daysInRange: number;
  moodTrendDirection: "up" | "down" | "stable";
}): string[] {
  const tips: string[] = [];
  if (metrics.checkInDays < Math.ceil(metrics.daysInRange * 0.4)) {
    tips.push("Try a quick daily check-in — even 2 minutes helps you notice patterns over time.");
  }
  if (metrics.avgSleep < 3) {
    tips.push("Sleep has been on the lower side. A consistent wind-down routine may help you rest better.");
  } else if (metrics.avgSleep >= 4) {
    tips.push("Your sleep quality looks solid lately. Keeping a regular schedule can help maintain that.");
  }
  if (metrics.avgStress >= 4) {
    tips.push("Stress has been elevated. Short breathing breaks or a brief walk can help you reset during the day.");
  }
  if (metrics.avgEnergy <= 2.5) {
    tips.push("Energy has been lower than usual. Gentle movement, hydration, and breaks may support how you feel.");
  }
  if (metrics.moodTrendDirection === "down") {
    tips.push("Mood dipped a bit recently — that's normal. Journaling or reaching out to someone you trust can help.");
  } else if (metrics.moodTrendDirection === "up") {
    tips.push("Your mood trend is moving in a positive direction. Notice what's been helping you feel better.");
  }
  if (tips.length === 0) {
    tips.push("Keep tracking how you feel — small consistent habits often make the biggest difference.");
  }
  return tips.slice(0, 3);
}

export function daysBetween(fromDate: string | Date, toDate = new Date()): number {
  const from = typeof fromDate === "string" ? new Date(fromDate.includes("T") ? fromDate : `${fromDate}T12:00:00.000Z`) : fromDate;
  const to = new Date(toDate);
  from.setHours(0, 0, 0, 0);
  to.setHours(0, 0, 0, 0);
  return Math.max(0, Math.floor((to.getTime() - from.getTime()) / (1000 * 60 * 60 * 24)));
}

export type PatientAnalyticsPayload = {
  moodData: Array<{
    date: string;
    mood: number;
    energy: number;
    stress: number;
    anxiety: number | null;
    sleep: number;
  }>;
  daysInRange: number;
  stats: {
    avgMood: number;
    avgStress: number;
    avgAnxiety: number;
    avgSleep: number;
    avgEnergy: number;
    journalSentiment: number;
    highRiskJournals: number;
  };
  insights: {
    checkInCount: number;
    checkInDays: number;
    daysInRange: number;
    missedDays: number;
    streak: number;
    engagementPercent: number;
    hasAnxietyData: boolean;
    moodTrendDirection: "up" | "down" | "stable";
    moodChangePercent: number;
    sleepTrendDirection: "up" | "down" | "stable";
    stressTrendDirection: "up" | "down" | "stable";
    dominantCheckInMood: string | null;
    journalDominantMood: string | null;
    journalEntryCount: number;
    highRiskCount: number;
    tips: string[];
    lastCheckInDate: string | null;
    daysSinceLastCheckIn: number | null;
  };
  assessments?: {
    pending: number;
    completed: number;
    total: number;
    status: "up_to_date" | "pending" | "none";
    trends?: Array<{
      assessment_type: string;
      title: string;
      latestScore: number;
      latestSeverity: string;
      trend: number | null;
      completed_at: string;
    }>;
  };
};

export async function computePatientAnalytics(
  admin: SupabaseClient,
  params: { patientId: string; userId: string; daysInRange: number; includeAssessments?: boolean },
): Promise<PatientAnalyticsPayload> {
  const { patientId, userId, daysInRange, includeAssessments = false } = params;
  const since = new Date();
  since.setDate(since.getDate() - daysInRange);
  const sinceStr = since.toISOString().split("T")[0];

  const { data: moods } = await admin
    .from("mood_entries")
    .select("*")
    .eq("patient_id", patientId)
    .gte("entry_date", sinceStr)
    .order("entry_date", { ascending: true });

  const entries = moods ?? [];
  const moodData = entries.map((m) => ({
    date: new Date(m.entry_date).toLocaleDateString("en", { month: "short", day: "numeric" }).replace(",", ""),
    mood: m.mood,
    energy: m.energy_level,
    stress: m.stress_level,
    anxiety: m.anxiety_level ?? null,
    sleep: m.sleep_quality,
  }));

  const checkInCount = entries.length;
  const uniqueDates = [...new Set(entries.map((m) => m.entry_date))];
  const checkInDays = uniqueDates.length;
  const missedDays = Math.max(0, daysInRange - checkInDays);
  const streak = computeCheckInStreak(uniqueDates);
  const engagementPercent = Math.round((checkInDays / daysInRange) * 100);

  const n = entries.length || 1;
  const sum = (key: "mood" | "stress_level" | "sleep_quality" | "energy_level") =>
    entries.reduce((s, m) => s + (Number(m[key]) || 0), 0) / n;

  const avgMood = Math.round(sum("mood") * 10) / 10;
  const avgStress = Math.round(sum("stress_level") * 10) / 10;
  const avgSleep = Math.round(sum("sleep_quality") * 10) / 10;
  const avgEnergy = Math.round(sum("energy_level") * 10) / 10;

  const anxietyEntries = entries.filter((m) => m.anxiety_level != null);
  const hasAnxietyData = anxietyEntries.length > 0;
  const avgAnxiety = hasAnxietyData
    ? Math.round((anxietyEntries.reduce((s, m) => s + m.anxiety_level, 0) / anxietyEntries.length) * 10) / 10
    : Math.round(sum("stress_level") * 10) / 10;

  const moodTrend = trendFromSeries(entries.map((m) => Number(m.mood) || 0));
  const sleepTrend = trendFromSeries(entries.map((m) => Number(m.sleep_quality) || 0));
  const stressTrend = trendFromSeries(entries.map((m) => Number(m.stress_level) || 0));

  const { data: journalRows } = await admin
    .from("journal_entries")
    .select("id")
    .eq("user_id", userId)
    .gte("created_at", since.toISOString());

  const journalIds = (journalRows ?? []).map((j) => j.id);
  const journalEntryCount = journalIds.length;
  let journalSentiment = 0;
  let highRiskCount = 0;
  let journalDominantMood: string | null = null;

  if (journalIds.length) {
    const { data: analyses } = await admin
      .from("mood_analysis_results")
      .select("sentiment_score, risk_level, primary_mood")
      .in("journal_entry_id", journalIds)
      .order("created_at", { ascending: false })
      .limit(50);

    if (analyses?.length) {
      journalSentiment = analyses.reduce((s, a) => s + (a.sentiment_score || 0), 0) / analyses.length;
      highRiskCount = analyses.filter((a) => ["high", "critical"].includes(a.risk_level)).length;
      journalDominantMood = dominantJournalMood(analyses);
    }
  }

  const { data: latestCheckIn } = await admin
    .from("mood_entries")
    .select("entry_date")
    .eq("patient_id", patientId)
    .order("entry_date", { ascending: false })
    .limit(1)
    .maybeSingle();

  const lastCheckInDate = latestCheckIn?.entry_date ?? null;
  const daysSinceLastCheckIn = lastCheckInDate ? daysBetween(lastCheckInDate) : null;

  const tips = buildWellnessTips({
    avgMood,
    avgStress,
    avgSleep,
    avgEnergy,
    checkInDays,
    daysInRange,
    moodTrendDirection: moodTrend.direction,
  });

  let assessments: PatientAnalyticsPayload["assessments"];
  if (includeAssessments) {
    const { data: assessmentRows } = await admin
      .from("assessments")
      .select("assessment_type, title, status, score, severity, completed_at")
      .eq("patient_id", patientId)
      .order("completed_at", { ascending: false });

    const rows = assessmentRows ?? [];
    const pending = rows.filter((a) => a.status === "pending" || a.status === "in_progress").length;
    const completed = rows.filter((a) => a.status === "completed").length;
    const total = rows.length;
    const status: "up_to_date" | "pending" | "none" =
      total === 0 ? "none" : pending > 0 ? "pending" : "up_to_date";

    const completedRows = rows.filter((a) => a.status === "completed" && a.score != null);
    const byType = new Map<string, typeof completedRows>();
    for (const row of completedRows) {
      const list = byType.get(row.assessment_type) ?? [];
      list.push(row);
      byType.set(row.assessment_type, list);
    }

    const trends = [...byType.entries()].map(([type, typeRows]) => {
      const sorted = [...typeRows].sort(
        (a, b) => new Date(b.completed_at ?? 0).getTime() - new Date(a.completed_at ?? 0).getTime(),
      );
      const latest = sorted[0];
      const previous = sorted[1];
      return {
        assessment_type: type,
        title: latest.title || ASSESSMENT_TYPE_LABELS[type] || type.toUpperCase(),
        latestScore: Number(latest.score),
        latestSeverity: latest.severity ?? "—",
        trend: previous?.score != null ? Number(latest.score) - Number(previous.score) : null,
        completed_at: latest.completed_at ?? "",
      };
    });

    assessments = { pending, completed, total, status, trends };
  }

  return {
    moodData,
    daysInRange,
    stats: {
      avgMood,
      avgStress,
      avgAnxiety,
      avgSleep,
      avgEnergy,
      journalSentiment: Math.round(journalSentiment * 100) / 100,
      highRiskJournals: highRiskCount,
    },
    insights: {
      checkInCount,
      checkInDays,
      daysInRange,
      missedDays,
      streak,
      engagementPercent,
      hasAnxietyData,
      moodTrendDirection: moodTrend.direction,
      moodChangePercent: moodTrend.changePercent,
      sleepTrendDirection: sleepTrend.direction,
      stressTrendDirection: stressTrend.direction,
      dominantCheckInMood: entries.length ? checkInMoodLabel(avgMood) : null,
      journalDominantMood,
      journalEntryCount,
      highRiskCount,
      tips,
      lastCheckInDate,
      daysSinceLastCheckIn,
    },
    ...(assessments ? { assessments } : {}),
  };
}
