const PHQ9_QUESTIONS = [
  "Little interest or pleasure in doing things",
  "Feeling down, depressed, or hopeless",
  "Trouble falling or staying asleep, or sleeping too much",
  "Feeling tired or having little energy",
  "Poor appetite or overeating",
  "Feeling bad about yourself — or that you are a failure",
  "Trouble concentrating on things",
  "Moving or speaking slowly / being fidgety or restless",
  "Thoughts that you would be better off dead or of hurting yourself",
];

const GAD7_QUESTIONS = [
  "Feeling nervous, anxious, or on edge",
  "Not being able to stop or control worrying",
  "Worrying too much about different things",
  "Trouble relaxing",
  "Being so restless that it is hard to sit still",
  "Becoming easily annoyed or irritable",
  "Feeling afraid as if something awful might happen",
];

const STRESS_QUESTIONS = [
  "How often have you felt nervous or stressed in the last week?",
  "How often have you felt unable to control important things in your life?",
  "How often have you felt confident about handling personal problems?",
  "How often have you felt that things were going your way?",
  "How often have you felt difficulties piling up so high you could not overcome them?",
];

const BURNOUT_QUESTIONS = [
  "I feel emotionally drained from my work or daily responsibilities",
  "I feel used up at the end of the day",
  "I feel fatigued when I get up and face another day",
  "I feel burned out from my activities",
  "I feel frustrated by my responsibilities",
];

const SLEEP_QUESTIONS = [
  "How would you rate your overall sleep quality this week?",
  "How often have you had trouble falling asleep?",
  "How often have you woken up during the night?",
  "How rested do you feel upon waking?",
  "How often has poor sleep affected your daily functioning?",
];

const EMOTIONAL_WELLBEING_QUESTIONS = [
  "How would you rate your overall emotional state this week?",
  "How well have you been managing daily stress?",
  "How satisfied are you with your sleep quality?",
  "How connected do you feel to others?",
  "How hopeful do you feel about the future?",
];

const WEEKLY_REFLECTION_QUESTIONS = [
  "What was the highlight of your week?",
  "What challenged you most this week?",
  "How well did you take care of yourself?",
  "What are you grateful for this week?",
  "What is one goal for the coming week?",
];

const PTSD_QUESTIONS = [
  "Repeated, disturbing memories, thoughts, or images of a stressful experience?",
  "Repeated, disturbing dreams of a stressful experience?",
  "Suddenly acting or feeling as if a stressful experience were happening again?",
  "Feeling very upset when something reminded you of a stressful experience?",
  "Having physical reactions when something reminded you of a stressful experience?",
  "Avoiding memories, thoughts, or feelings related to a stressful experience?",
  "Avoiding external reminders (people, places, conversations) of a stressful experience?",
  "Trouble remembering important parts of a stressful experience?",
  "Loss of interest in activities you used to enjoy?",
  "Feeling distant or cut off from other people?",
];

const MOOD_DISORDER_QUESTIONS = [
  "Have you had periods when you felt unusually energetic or overactive?",
  "Have you needed much less sleep than usual without feeling tired?",
  "Have you felt unusually confident or self-important?",
  "Have you talked more or faster than usual?",
  "Have you had racing thoughts or difficulty slowing your mind?",
  "Have you been more easily distracted than usual?",
  "Have you engaged in risky or impulsive activities?",
  "Have you felt persistently sad or empty for most of the day?",
  "Have you lost interest in activities you usually enjoy?",
  "Have you had significant changes in appetite or weight?",
  "Have you had trouble sleeping or slept too much?",
  "Have you felt worthless or excessively guilty?",
  "Have you had difficulty concentrating or making decisions?",
  "Have you felt slowed down or unusually restless?",
  "Have you had thoughts of death or self-harm?",
];

export const LIKERT_LABELS = ["Not at all", "Several days", "More than half the days", "Nearly every day"];

export function getAssessmentQuestions(type: string, customQuestions?: string[]): string[] {
  if (type === "phq9") return PHQ9_QUESTIONS;
  if (type === "gad7") return GAD7_QUESTIONS;
  if (type === "stress") return STRESS_QUESTIONS;
  if (type === "burnout") return BURNOUT_QUESTIONS;
  if (type === "sleep") return SLEEP_QUESTIONS;
  if (type === "emotional_wellbeing") return EMOTIONAL_WELLBEING_QUESTIONS;
  if (type === "weekly_reflection") return WEEKLY_REFLECTION_QUESTIONS;
  if (type === "ptsd") return PTSD_QUESTIONS;
  if (type === "mood_disorder") return MOOD_DISORDER_QUESTIONS;
  if (type === "custom" && customQuestions?.length) return customQuestions;
  return EMOTIONAL_WELLBEING_QUESTIONS;
}

export function getQuestionCount(type: string, customCount?: number): number {
  if (type === "custom" && customCount) return customCount;
  return getAssessmentQuestions(type).length;
}

const SEVERITY_PHRASES: Record<string, Record<string, string>> = {
  phq9: {
    Minimal: "minimal depression symptoms",
    Mild: "mild depression symptoms",
    Moderate: "moderate depression symptoms",
    "Moderately Severe": "moderately severe depression symptoms",
    Severe: "severe depression symptoms",
  },
  gad7: {
    Minimal: "minimal anxiety symptoms",
    Mild: "mild anxiety symptoms",
    Moderate: "moderate anxiety symptoms",
    Severe: "severe anxiety symptoms",
  },
  sleep: {
    Minimal: "good sleep quality",
    Mild: "mild sleep concerns",
    Moderate: "moderate sleep difficulties",
    Elevated: "poor sleep quality",
  },
  stress: {
    Minimal: "low perceived stress",
    Mild: "mild stress levels",
    Moderate: "moderate stress levels",
    Elevated: "elevated perceived stress",
  },
  burnout: {
    Minimal: "low burnout risk",
    Mild: "mild burnout signs",
    Moderate: "moderate burnout risk",
    Elevated: "elevated burnout risk",
  },
  ptsd: {
    Minimal: "minimal PTSD symptoms",
    Mild: "mild PTSD symptoms",
    Moderate: "moderate PTSD symptoms",
    Elevated: "elevated PTSD symptoms",
  },
  mood_disorder: {
    Minimal: "minimal mood concerns",
    Mild: "mild mood symptoms",
    Moderate: "moderate mood symptoms",
    Elevated: "elevated mood disorder risk",
  },
};

export function severityPhrase(type: string, severity: string): string {
  return SEVERITY_PHRASES[type]?.[severity] ?? severity.toLowerCase();
}

export function isAssessmentSeverityConcerning(type: string, severity: string): boolean {
  if (type === "phq9" || type === "gad7") {
    return ["Moderate", "Moderately Severe", "Severe"].includes(severity);
  }
  return severity === "Moderate" || severity === "Elevated";
}

export function computeAssessmentScore(type: string, answers: number[]): { score: number; severity: string } {
  if (type === "phq9") {
    const score = answers.reduce((s, v) => s + v, 0);
    let severity = "Severe";
    if (score <= 4) severity = "Minimal";
    else if (score <= 9) severity = "Mild";
    else if (score <= 14) severity = "Moderate";
    else if (score <= 19) severity = "Moderately Severe";
    return { score, severity };
  }
  if (type === "gad7") {
    const score = answers.reduce((s, v) => s + v, 0);
    let severity = "Severe";
    if (score <= 4) severity = "Minimal";
    else if (score <= 9) severity = "Mild";
    else if (score <= 14) severity = "Moderate";
    return { score, severity };
  }
  if (type === "ptsd") {
    const score = answers.reduce((s, v) => s + v, 0);
    const severity = score <= 6 ? "Minimal" : score <= 12 ? "Mild" : score <= 20 ? "Moderate" : "Elevated";
    return { score, severity };
  }
  const score = answers.reduce((s, v) => s + v, 0);
  const avg = score / answers.length;
  const severity = avg <= 1 ? "Minimal" : avg <= 2 ? "Mild" : avg <= 2.5 ? "Moderate" : "Elevated";
  return { score, severity };
}
