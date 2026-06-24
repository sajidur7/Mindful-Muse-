import type { createAdminClient } from "./supabase";
import { openai } from "./openai";

type AdminClient = ReturnType<typeof createAdminClient>;

export const OVERALL_MOOD_OPTIONS = ["Very Happy", "Happy", "Neutral", "Sad", "Very Sad"] as const;
export const OVERWHELMED_OPTIONS = ["Never", "Rarely", "Sometimes", "Often", "Constantly"] as const;
export const SIGNIFICANT_EMOTIONS = [
  "Happiness", "Calmness", "Anxiety", "Stress", "Sadness", "Anger", "Fear", "Loneliness",
] as const;
export const HOPELESS_OPTIONS = ["Not at all", "Several days", "Most of the day", "Nearly all day"] as const;
export const SELF_HARM_OPTIONS = ["Never", "Rarely", "Sometimes", "Often"] as const;

export type ClinicalCheckInPayload = {
  overall_mood: string;
  emotional_stability: number;
  overwhelmed_frequency: string;
  anxiety: number;
  stress: number;
  panic_today: boolean;
  hours_slept: number;
  sleep_quality: number;
  energy: number;
  motivation: number;
  avoided_activities: boolean;
  social_connected: number;
  interacted_today: boolean;
  significant_emotion: string;
  day_reflection?: string | null;
  hopeless?: string | null;
  isolated?: boolean | null;
  self_harm_thoughts?: string | null;
};

export type CheckInLabels = {
  mood: string;
  stress: string;
  sleep: string;
  risk: string;
};

export type CheckInAnalysis = {
  wellnessScore: number;
  labels: CheckInLabels;
  recommendation: string;
  doctorRecommendation: string;
  riskLevel: "low" | "medium" | "high" | "critical";
  deltas: {
    wellness: number | null;
    mood: number | null;
    stress: number | null;
    sleep: number | null;
    energy: number | null;
  };
  flags: string[];
};

type MoodEntryRow = {
  mood?: number;
  stress_level?: number;
  sleep_quality?: number;
  energy_level?: number;
  wellness_score?: number | null;
  stress_score?: number | null;
  energy_score?: number | null;
  check_in_analysis?: Record<string, unknown> | null;
  clinical_responses?: Record<string, unknown> | null;
  is_clinical?: boolean;
};

export function mapOverallMoodToScale(mood: string): number {
  const map: Record<string, number> = {
    "Very Happy": 5,
    Happy: 4,
    Neutral: 3,
    Sad: 2,
    "Very Sad": 1,
  };
  return map[mood] ?? 3;
}

/** Resolve 1–5 mood score from legacy or clinical check-in rows. */
export function resolveMoodScore(entry: MoodEntryRow): number | null {
  if (typeof entry.mood === "number" && entry.mood >= 1 && entry.mood <= 5) {
    return entry.mood;
  }
  const clinical = entry.clinical_responses as { overall_mood?: string } | null;
  if (clinical?.overall_mood) {
    return mapOverallMoodToScale(clinical.overall_mood);
  }
  return null;
}

export function scale10To5(value: number): number {
  return Math.max(1, Math.min(5, Math.round(value / 2)));
}

function hoursSleptScore(hours: number): number {
  if (hours >= 7 && hours <= 9) return 100;
  if (hours >= 6 && hours <= 10) return 80;
  if (hours >= 5 && hours <= 11) return 60;
  if (hours >= 4) return 40;
  return 20;
}

export function computeWellnessScoreFromClinical(data: ClinicalCheckInPayload): number {
  const mood = mapOverallMoodToScale(data.overall_mood);
  const moodPart = (mood / 5) * 100;
  const stabilityPart = (data.emotional_stability / 5) * 100;
  const anxietyPart = ((10 - data.anxiety) / 9) * 100;
  const stressPart = ((10 - data.stress) / 9) * 100;
  const sleepPart = (data.sleep_quality / 5) * 50 + hoursSleptScore(data.hours_slept) * 0.5;
  const energyPart = (data.energy / 10) * 100;
  const motivationPart = (data.motivation / 10) * 100;
  const socialPart = (data.social_connected / 5) * 100;

  let score =
    moodPart * 0.22 +
    stabilityPart * 0.08 +
    anxietyPart * 0.13 +
    stressPart * 0.13 +
    sleepPart * 0.2 +
    energyPart * 0.1 +
    motivationPart * 0.08 +
    socialPart * 0.06;

  if (data.panic_today) score -= 8;
  if (data.avoided_activities) score -= 5;
  if (!data.interacted_today) score -= 4;
  if (data.overwhelmed_frequency === "Often" || data.overwhelmed_frequency === "Constantly") score -= 6;

  return Math.max(0, Math.min(100, Math.round(score)));
}

export function computeRiskLevel(
  data: ClinicalCheckInPayload,
  wellnessScore: number,
): "low" | "medium" | "high" | "critical" {
  if (data.self_harm_thoughts === "Often") return "critical";
  if (data.self_harm_thoughts === "Sometimes") return "high";
  if (data.hopeless === "Nearly all day") return "high";
  if (data.hopeless === "Most of the day" && data.self_harm_thoughts === "Rarely") return "high";
  if (data.panic_today && data.stress >= 8) return "high";
  if (data.self_harm_thoughts === "Rarely") return "medium";
  if (data.hopeless === "Most of the day" || data.hopeless === "Several days") return "medium";
  if (data.isolated === true && data.social_connected <= 2) return "medium";
  if (wellnessScore < 35 || mapOverallMoodToScale(data.overall_mood) <= 1) return "medium";
  if (wellnessScore < 50 && data.stress >= 7) return "medium";
  return "low";
}

export function computeCheckInLabels(data: ClinicalCheckInPayload, wellnessScore: number): CheckInLabels {
  const moodScale = mapOverallMoodToScale(data.overall_mood);
  let mood: string;
  if (moodScale >= 4) mood = "Very Positive";
  else if (moodScale >= 3) mood = "Moderately Positive";
  else if (moodScale >= 2) mood = "Neutral";
  else mood = "Low";

  let stress: string;
  if (data.stress <= 3) stress = "Low";
  else if (data.stress <= 6) stress = "Medium";
  else stress = "High";

  let sleep: string;
  if (data.sleep_quality >= 4 && data.hours_slept >= 6) sleep = "Good";
  else if (data.sleep_quality >= 3 && data.hours_slept >= 5) sleep = "Fair";
  else sleep = "Poor";

  const riskLevel = computeRiskLevel(data, wellnessScore);
  const riskMap: Record<string, string> = {
    low: "Low",
    medium: "Medium",
    high: "High",
    critical: "Critical",
  };

  return { mood, stress, sleep, risk: riskMap[riskLevel] };
}

function pctDelta(today: number, yesterday: number | null | undefined): number | null {
  if (yesterday == null || yesterday === 0) return null;
  return Math.round(((today - yesterday) / yesterday) * 100);
}

export function computeDeltas(
  today: { mood: number; stress: number; sleep: number; energy: number; wellness: number },
  yesterday: MoodEntryRow | null,
): CheckInAnalysis["deltas"] {
  if (!yesterday) {
    return { wellness: null, mood: null, stress: null, sleep: null, energy: null };
  }
  const yMood = yesterday.mood ?? null;
  const yStress = yesterday.stress_score ?? (yesterday.stress_level != null ? yesterday.stress_level * 2 : null);
  const ySleep = yesterday.sleep_quality ?? null;
  const yEnergy = yesterday.energy_score ?? (yesterday.energy_level != null ? yesterday.energy_level * 2 : null);
  const yWellness = yesterday.wellness_score ?? null;

  return {
    wellness: pctDelta(today.wellness, yWellness),
    mood: pctDelta(today.mood, yMood),
    stress: pctDelta(today.stress, yStress),
    sleep: pctDelta(today.sleep, ySleep),
    energy: pctDelta(today.energy, yEnergy),
  };
}

function ruleBasedPatientRecommendation(data: ClinicalCheckInPayload, labels: CheckInLabels): string {
  const parts: string[] = [];
  if (labels.stress === "High" || data.stress >= 7) {
    parts.push("Try a 5-minute breathing exercise and a short walk to lower stress.");
  }
  if (labels.sleep === "Poor") {
    parts.push("Prioritize sleep tonight — aim for a consistent bedtime and limit screens before bed.");
  }
  if (labels.mood === "Low" || mapOverallMoodToScale(data.overall_mood) <= 2) {
    parts.push("Be gentle with yourself today. One small enjoyable activity can help shift your mood.");
  }
  if (data.avoided_activities) {
    parts.push("Consider one low-pressure activity you usually enjoy, even for 10 minutes.");
  }
  if (data.panic_today) {
    parts.push("Grounding techniques (5-4-3-2-1 senses) can help after intense worry or panic.");
  }
  if (!parts.length) {
    parts.push("You're doing well keeping up with your check-in. Continue your current self-care routines.");
  }
  return parts.join(" ");
}

function ruleBasedDoctorRecommendation(data: ClinicalCheckInPayload, labels: CheckInLabels): string {
  if (labels.risk === "Critical" || labels.risk === "High") return "Urgent follow-up — review risk screening responses";
  if (data.stress >= 7 || labels.stress === "High") return "Assign Stress Assessment";
  if (data.anxiety >= 7) return "Assign GAD-7 Anxiety Screening";
  if (labels.sleep === "Poor") return "Assign Sleep Quality Assessment";
  if (labels.mood === "Low") return "Assign PHQ-9 Depression Screening";
  if (data.avoided_activities && data.motivation <= 4) return "Schedule motivation check-in";
  return "Continue monitoring — no immediate intervention suggested";
}

export async function generateAiRecommendation(
  data: ClinicalCheckInPayload,
  labels: CheckInLabels,
  wellnessScore: number,
): Promise<string | null> {
  if (!process.env.OPENAI_API_KEY) return null;
  try {
    const prompt = `You are a supportive mental wellness coach. Write 2-3 sentences of personalized, actionable self-care advice for a patient who just completed a daily check-in.
Wellness score: ${wellnessScore}/100. Mood: ${labels.mood}. Stress: ${labels.stress}. Sleep: ${labels.sleep}. Risk: ${labels.risk}.
Significant emotion today: ${data.significant_emotion}. Do not diagnose. Warm, concise tone.`;
    const ai = await openai.chat.completions.create({
      model: process.env.OPENAI_MODEL || "gpt-4o-mini",
      messages: [{ role: "user", content: prompt }],
      max_tokens: 180,
    });
    return ai.choices[0]?.message?.content?.trim() ?? null;
  } catch {
    return null;
  }
}

export function collectRiskFlags(data: ClinicalCheckInPayload, riskLevel: string): string[] {
  const flags: string[] = [];
  if (data.self_harm_thoughts === "Sometimes" || data.self_harm_thoughts === "Often") {
    flags.push("self_harm_concerning");
  }
  if (data.hopeless === "Most of the day" || data.hopeless === "Nearly all day") flags.push("hopelessness");
  if (data.isolated === true) flags.push("isolation");
  if (data.panic_today) flags.push("panic_today");
  if (data.stress >= 8) flags.push("elevated_stress");
  if (riskLevel === "high" || riskLevel === "critical") flags.push("elevated_risk");
  return flags;
}

export async function buildCheckInAnalysis(
  data: ClinicalCheckInPayload,
  yesterday: MoodEntryRow | null,
): Promise<CheckInAnalysis> {
  const wellnessScore = computeWellnessScoreFromClinical(data);
  const labels = computeCheckInLabels(data, wellnessScore);
  const riskLevel = computeRiskLevel(data, wellnessScore);
  const mood = mapOverallMoodToScale(data.overall_mood);

  const deltas = computeDeltas(
    { mood, stress: data.stress, sleep: data.sleep_quality, energy: data.energy, wellness: wellnessScore },
    yesterday,
  );

  const aiRec = await generateAiRecommendation(data, labels, wellnessScore);
  const recommendation = aiRec ?? ruleBasedPatientRecommendation(data, labels);
  const doctorRecommendation = ruleBasedDoctorRecommendation(data, labels);
  const flags = collectRiskFlags(data, riskLevel);

  return {
    wellnessScore,
    labels,
    recommendation,
    doctorRecommendation,
    riskLevel,
    deltas,
    flags,
  };
}

export function shouldShowRiskSection(recentEntries: MoodEntryRow[]): boolean {
  if (recentEntries.length < 2) return false;

  const slice = recentEntries.slice(0, 5);
  const avgMood = slice.reduce((s, e) => s + (e.mood ?? 3), 0) / slice.length;
  const avgStress = slice.reduce((s, e) => {
    const st = e.stress_score ?? (e.stress_level != null ? e.stress_level * 2 : 5);
    return s + st;
  }, 0) / slice.length;
  const avgSleep = slice.reduce((s, e) => s + (e.sleep_quality ?? 3), 0) / slice.length;

  const lowMoodDays = slice.filter((e) => (e.mood ?? 3) <= 2).length;
  const highStressDays = slice.filter((e) => {
    const st = e.stress_score ?? (e.stress_level != null ? e.stress_level * 2 : 5);
    return st >= 7;
  }).length;
  const poorSleepDays = slice.filter((e) => (e.sleep_quality ?? 3) <= 2).length;

  return avgMood <= 2.8 || avgStress >= 6.5 || avgSleep <= 2.5 || lowMoodDays >= 2 || highStressDays >= 2 || poorSleepDays >= 2;
}

export function validateClinicalPayload(body: Record<string, unknown>): { ok: true; data: ClinicalCheckInPayload } | { ok: false; error: string } {
  const overall_mood = String(body.overall_mood ?? "");
  if (!OVERALL_MOOD_OPTIONS.includes(overall_mood as typeof OVERALL_MOOD_OPTIONS[number])) {
    return { ok: false, error: "Invalid overall mood selection." };
  }

  const emotional_stability = Number(body.emotional_stability);
  if (!Number.isInteger(emotional_stability) || emotional_stability < 1 || emotional_stability > 5) {
    return { ok: false, error: "Emotional stability must be 1–5." };
  }

  const overwhelmed_frequency = String(body.overwhelmed_frequency ?? "");
  if (!OVERWHELMED_OPTIONS.includes(overwhelmed_frequency as typeof OVERWHELMED_OPTIONS[number])) {
    return { ok: false, error: "Invalid overwhelmed frequency." };
  }

  const anxiety = Number(body.anxiety);
  const stress = Number(body.stress);
  if (!Number.isInteger(anxiety) || anxiety < 1 || anxiety > 10) return { ok: false, error: "Anxiety must be 1–10." };
  if (!Number.isInteger(stress) || stress < 1 || stress > 10) return { ok: false, error: "Stress must be 1–10." };

  const hours_slept = Number(body.hours_slept);
  const sleep_quality = Number(body.sleep_quality);
  if (Number.isNaN(hours_slept) || hours_slept < 0 || hours_slept > 12) return { ok: false, error: "Hours slept must be 0–12." };
  if (!Number.isInteger(sleep_quality) || sleep_quality < 1 || sleep_quality > 5) {
    return { ok: false, error: "Sleep quality must be 1–5." };
  }

  const energy = Number(body.energy);
  const motivation = Number(body.motivation);
  if (!Number.isInteger(energy) || energy < 1 || energy > 10) return { ok: false, error: "Energy must be 1–10." };
  if (!Number.isInteger(motivation) || motivation < 1 || motivation > 10) return { ok: false, error: "Motivation must be 1–10." };

  const social_connected = Number(body.social_connected);
  if (!Number.isInteger(social_connected) || social_connected < 1 || social_connected > 5) {
    return { ok: false, error: "Social connection must be 1–5." };
  }

  const significant_emotion = String(body.significant_emotion ?? "");
  if (!SIGNIFICANT_EMOTIONS.includes(significant_emotion as typeof SIGNIFICANT_EMOTIONS[number])) {
    return { ok: false, error: "Invalid significant emotion." };
  }

  const panic_today = Boolean(body.panic_today);
  const avoided_activities = Boolean(body.avoided_activities);
  const interacted_today = Boolean(body.interacted_today);

  const day_reflection = body.day_reflection != null ? String(body.day_reflection).trim().slice(0, 500) : null;

  let hopeless: string | null = null;
  let isolated: boolean | null = null;
  let self_harm_thoughts: string | null = null;

  if (body.hopeless != null) {
    hopeless = String(body.hopeless);
    if (!HOPELESS_OPTIONS.includes(hopeless as typeof HOPELESS_OPTIONS[number])) {
      return { ok: false, error: "Invalid hopeless response." };
    }
  }
  if (body.isolated != null) isolated = Boolean(body.isolated);
  if (body.self_harm_thoughts != null) {
    self_harm_thoughts = String(body.self_harm_thoughts);
    if (!SELF_HARM_OPTIONS.includes(self_harm_thoughts as typeof SELF_HARM_OPTIONS[number])) {
      return { ok: false, error: "Invalid self-harm thoughts response." };
    }
  }

  return {
    ok: true,
    data: {
      overall_mood,
      emotional_stability,
      overwhelmed_frequency,
      anxiety,
      stress,
      panic_today,
      hours_slept,
      sleep_quality,
      energy,
      motivation,
      avoided_activities,
      social_connected,
      interacted_today,
      significant_emotion,
      day_reflection: day_reflection || null,
      hopeless,
      isolated,
      self_harm_thoughts,
    },
  };
}

export async function flagCrisisIfNeeded(
  admin: AdminClient,
  patientId: string,
  doctorId: string | null,
  data: ClinicalCheckInPayload,
  riskLevel: string,
): Promise<void> {
  const concerning =
    data.self_harm_thoughts === "Sometimes" ||
    data.self_harm_thoughts === "Often" ||
    riskLevel === "critical" ||
    (riskLevel === "high" && data.hopeless === "Nearly all day");

  if (!concerning) return;

  const alertRisk = data.self_harm_thoughts === "Often" || riskLevel === "critical" ? "critical" : "high";
  const summary = `Clinical check-in risk screening: self-harm thoughts "${data.self_harm_thoughts ?? "N/A"}", hopeless "${data.hopeless ?? "N/A"}".`;

  const { data: existing } = await admin
    .from("crisis_alerts")
    .select("id")
    .eq("patient_id", patientId)
    .eq("status", "pending")
    .gte("created_at", new Date(Date.now() - 86400000).toISOString())
    .maybeSingle();

  if (existing) return;

  await admin.from("crisis_alerts").insert({
    patient_id: patientId,
    doctor_id: doctorId,
    risk_level: alertRisk,
    status: "pending",
    summary,
  });
}

export async function upsertEarlyWarningFromCheckIn(
  admin: AdminClient,
  patientId: string,
  doctorId: string | null,
  flags: string[],
): Promise<void> {
  if (!flags.includes("self_harm_concerning") && !flags.includes("hopelessness")) return;

  const { data: existing } = await admin
    .from("early_warnings")
    .select("id")
    .eq("patient_id", patientId)
    .eq("rule_triggered", "clinical_checkin_risk_screen")
    .eq("status", "active")
    .maybeSingle();

  if (existing) return;

  await admin.from("early_warnings").insert({
    patient_id: patientId,
    doctor_id: doctorId,
    warning_type: "clinical_risk_screen",
    severity: flags.includes("self_harm_concerning") ? "high" : "medium",
    title: "Early Warning: Check-In Risk Screening",
    description: "Patient reported concerning responses in daily check-in risk screening.",
    rule_triggered: "clinical_checkin_risk_screen",
    status: "active",
  });
}

export function buildDoctorSummary(entry: MoodEntryRow & { entry_date?: string }) {
  const analysis = (entry.check_in_analysis ?? {}) as Partial<CheckInAnalysis & { labels?: CheckInLabels; doctorRecommendation?: string }>;
  const labels = analysis.labels ?? { mood: "—", stress: "—", sleep: "—", risk: "—" };
  const deltas = analysis.deltas ?? { wellness: null, mood: null, stress: null, sleep: null, energy: null };

  return {
    entryDate: entry.entry_date,
    wellnessScore: entry.wellness_score ?? analysis.wellnessScore ?? null,
    moodScore: entry.mood ?? null,
    moodLabel: labels.mood,
    sleepQuality: entry.sleep_quality ?? null,
    sleepLabel: labels.sleep,
    stress: entry.stress_score ?? (entry.stress_level != null ? entry.stress_level * 2 : null),
    stressLabel: labels.stress,
    energy: entry.energy_score ?? (entry.energy_level != null ? entry.energy_level * 2 : null),
    riskLevel: entry.risk_level ?? analysis.riskLevel ?? "low",
    recommendation: analysis.doctorRecommendation ?? "Continue monitoring",
    deltas,
    riskFlags: analysis.flags ?? [],
  };
}
