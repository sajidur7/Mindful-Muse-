import { mapOverallMoodToScale, type ClinicalCheckInPayload } from "./clinicalCheckIn.js";

export type MoodEntryForTrend = {
  entry_date: string;
  mood?: number | null;
  stress_level?: number | null;
  anxiety_level?: number | null;
  sleep_quality?: number | null;
  stress_score?: number | null;
  anxiety_score?: number | null;
  hours_slept?: number | null;
  clinical_responses?: Record<string, unknown> | null;
  is_clinical?: boolean | null;
};

export type MoodTrendPoint = {
  date: string;
  mood: number;
  moodLabel: string;
  stress: number | null;
  stressLabel: string | null;
  anxiety: number | null;
  anxietyLabel: string | null;
  sleep: number | null;
  sleepLabel: string | null;
  hoursSlept: number | null;
};

export type DashboardTrendStats = {
  checkIns: number;
  weeklyMood: number | null;
  weeklyMoodLabel: string | null;
  stability: number | null;
};

const MOOD_SCALE_LABELS = ["Very Low", "Low", "Neutral", "Good", "Excellent"] as const;
const SLEEP_SCALE_LABELS = ["Very Poor", "Poor", "Fair", "Good", "Excellent"] as const;

export function scale10IntensityLabel(value: number): string {
  const v = Math.round(value);
  if (v <= 2) return "Very Low";
  if (v <= 4) return "Low";
  if (v <= 6) return "Moderate";
  if (v <= 8) return "High";
  return "Very High";
}

export function sleepQualityLabel(quality: number, _hours?: number | null): string {
  const idx = Math.min(4, Math.max(0, Math.round(quality) - 1));
  return SLEEP_SCALE_LABELS[idx];
}

export function moodScaleLabel(mood: number, overallMood?: string | null): string {
  if (overallMood) return overallMood;
  const idx = Math.min(4, Math.max(0, Math.round(mood) - 1));
  return MOOD_SCALE_LABELS[idx];
}

function getClinicalPayload(entry: MoodEntryForTrend): Partial<ClinicalCheckInPayload> | null {
  const raw = entry.clinical_responses;
  if (!raw || typeof raw !== "object" || Object.keys(raw).length === 0) return null;
  if (raw.overall_mood) return raw as Partial<ClinicalCheckInPayload>;
  return null;
}

function extractMood(entry: MoodEntryForTrend, clinical: Partial<ClinicalCheckInPayload> | null): number | null {
  if (clinical?.overall_mood) return mapOverallMoodToScale(String(clinical.overall_mood));
  if (entry.mood != null && entry.mood >= 1 && entry.mood <= 5) return entry.mood;
  return null;
}

function extractStress(entry: MoodEntryForTrend, clinical: Partial<ClinicalCheckInPayload> | null): number | null {
  if (entry.stress_score != null && entry.stress_score >= 1 && entry.stress_score <= 10) {
    return entry.stress_score;
  }
  if (clinical?.stress != null) {
    const value = Number(clinical.stress);
    if (Number.isInteger(value) && value >= 1 && value <= 10) return value;
  }
  if (entry.stress_level != null && entry.stress_level >= 1 && entry.stress_level <= 5) {
    return entry.stress_level * 2;
  }
  return null;
}

function extractAnxiety(entry: MoodEntryForTrend, clinical: Partial<ClinicalCheckInPayload> | null): number | null {
  if (entry.anxiety_score != null && entry.anxiety_score >= 1 && entry.anxiety_score <= 10) {
    return entry.anxiety_score;
  }
  if (clinical?.anxiety != null) {
    const value = Number(clinical.anxiety);
    if (Number.isInteger(value) && value >= 1 && value <= 10) return value;
  }
  if (entry.anxiety_level != null && entry.anxiety_level >= 1 && entry.anxiety_level <= 5) {
    return entry.anxiety_level * 2;
  }
  return null;
}

function extractSleep(entry: MoodEntryForTrend, clinical: Partial<ClinicalCheckInPayload> | null): number | null {
  if (entry.sleep_quality != null && entry.sleep_quality >= 1 && entry.sleep_quality <= 5) {
    return entry.sleep_quality;
  }
  if (clinical?.sleep_quality != null) {
    const value = Number(clinical.sleep_quality);
    if (Number.isInteger(value) && value >= 1 && value <= 5) return value;
  }
  return null;
}

/** Map a mood_entries row to a chart point; returns null when no usable check-in data exists. */
export function parseMoodEntryForTrend(entry: MoodEntryForTrend): MoodTrendPoint | null {
  const clinical = getClinicalPayload(entry);
  const mood = extractMood(entry, clinical);
  if (mood == null) return null;

  const stress = extractStress(entry, clinical);
  const anxiety = extractAnxiety(entry, clinical);
  const sleep = extractSleep(entry, clinical);
  const hoursSlept =
    entry.hours_slept != null
      ? Number(entry.hours_slept)
      : clinical?.hours_slept != null
        ? Number(clinical.hours_slept)
        : null;
  const overallMood = clinical?.overall_mood ? String(clinical.overall_mood) : null;

  return {
    date: new Date(entry.entry_date.includes("T") ? entry.entry_date : `${entry.entry_date}T12:00:00.000Z`).toLocaleDateString(
      "en",
      { weekday: "short" },
    ),
    mood,
    moodLabel: moodScaleLabel(mood, overallMood),
    stress,
    stressLabel: stress != null ? scale10IntensityLabel(stress) : null,
    anxiety,
    anxietyLabel: anxiety != null ? scale10IntensityLabel(anxiety) : null,
    sleep,
    sleepLabel: sleep != null ? sleepQualityLabel(sleep, hoursSlept) : null,
    hoursSlept: hoursSlept != null && !Number.isNaN(hoursSlept) ? hoursSlept : null,
  };
}

export function buildMoodTrendFromEntries(entries: MoodEntryForTrend[]): MoodTrendPoint[] {
  return [...entries]
    .reverse()
    .map(parseMoodEntryForTrend)
    .filter((point): point is MoodTrendPoint => point != null);
}

export function computeDashboardTrendStats(entries: MoodEntryForTrend[]): DashboardTrendStats {
  const points = entries.map(parseMoodEntryForTrend).filter((point): point is MoodTrendPoint => point != null);

  if (!points.length) {
    return { checkIns: 0, weeklyMood: null, weeklyMoodLabel: null, stability: null };
  }

  const avgMood = points.reduce((sum, point) => sum + point.mood, 0) / points.length;
  const stressValues = points.map((point) => point.stress).filter((value): value is number => value != null);
  const avgStress = stressValues.length
    ? stressValues.reduce((sum, value) => sum + value, 0) / stressValues.length
    : null;

  return {
    checkIns: points.length,
    weeklyMood: Math.round(avgMood * 10) / 10,
    weeklyMoodLabel: moodScaleLabel(avgMood),
    stability: avgStress != null ? Math.max(0, Math.round(((10 - avgStress) / 9) * 100)) : null,
  };
}
