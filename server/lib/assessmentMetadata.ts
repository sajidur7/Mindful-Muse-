export type AssessmentTemplateMeta = {
  assessment_type: string;
  title: string;
  description: string;
  question_count: number;
  category: string;
  estimated_minutes: number;
  purpose: string;
  max_score: number;
};

export const ASSESSMENT_TEMPLATE_META: Record<string, AssessmentTemplateMeta> = {
  phq9: {
    assessment_type: "phq9",
    title: "PHQ-9",
    description: "Patient Health Questionnaire — depression screening",
    question_count: 9,
    category: "Depression",
    estimated_minutes: 5,
    purpose: "Screen for depressive symptoms and monitor severity over time",
    max_score: 27,
  },
  gad7: {
    assessment_type: "gad7",
    title: "GAD-7",
    description: "Generalized Anxiety Disorder scale",
    question_count: 7,
    category: "Anxiety",
    estimated_minutes: 4,
    purpose: "Measure generalized anxiety severity",
    max_score: 21,
  },
  stress: {
    assessment_type: "stress",
    title: "Perceived Stress Scale",
    description: "Stress level assessment",
    question_count: 5,
    category: "Stress",
    estimated_minutes: 4,
    purpose: "Evaluate perceived stress in daily life",
    max_score: 15,
  },
  burnout: {
    assessment_type: "burnout",
    title: "Burnout Inventory",
    description: "Work-related burnout screening",
    question_count: 5,
    category: "Burnout",
    estimated_minutes: 4,
    purpose: "Identify emotional exhaustion and burnout risk",
    max_score: 15,
  },
  sleep: {
    assessment_type: "sleep",
    title: "Sleep Quality Index",
    description: "Sleep pattern evaluation",
    question_count: 5,
    category: "Sleep",
    estimated_minutes: 4,
    purpose: "Assess sleep quality and disturbances",
    max_score: 15,
  },
  emotional_wellbeing: {
    assessment_type: "emotional_wellbeing",
    title: "Emotional Wellbeing",
    description: "Holistic emotional health check",
    question_count: 5,
    category: "Wellbeing",
    estimated_minutes: 4,
    purpose: "Broad emotional wellness screening",
    max_score: 15,
  },
  weekly_reflection: {
    assessment_type: "weekly_reflection",
    title: "Weekly Reflection",
    description: "Structured weekly self-reflection",
    question_count: 5,
    category: "Reflection",
    estimated_minutes: 6,
    purpose: "Guide patient reflection on the past week",
    max_score: 15,
  },
  custom: {
    assessment_type: "custom",
    title: "Custom Assessment",
    description: "Doctor-defined questionnaire",
    question_count: 0,
    category: "Custom",
    estimated_minutes: 5,
    purpose: "Tailored questions for individual patient needs",
    max_score: 0,
  },
};

export const ASSESSMENT_TYPE_LABELS: Record<string, string> = Object.fromEntries(
  Object.values(ASSESSMENT_TEMPLATE_META).map((t) => [t.assessment_type, t.title]),
);

export const VALID_ASSIGNMENT_TYPES = new Set(
  Object.keys(ASSESSMENT_TEMPLATE_META).filter((k) => k !== "custom"),
);

export function getMaxScore(type: string, questionCount?: number): number {
  const meta = ASSESSMENT_TEMPLATE_META[type];
  if (meta?.max_score) return meta.max_score;
  if (type === "custom" && questionCount) return questionCount * 3;
  return questionCount ? questionCount * 3 : 15;
}

export function isOverdue(deadline: string | null | undefined, status: string): boolean {
  if (!deadline || status === "completed") return false;
  return new Date(deadline) < new Date();
}

export function displayStatus(status: string, deadline?: string | null): string {
  if (status === "completed") return "completed";
  if (isOverdue(deadline, status)) return "overdue";
  if (status === "in_progress") return "in_progress";
  return "pending";
}
