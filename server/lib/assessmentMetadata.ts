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
  ptsd: {
    assessment_type: "ptsd",
    title: "PTSD Screening",
    description: "Post-traumatic stress screening",
    question_count: 10,
    category: "Trauma",
    estimated_minutes: 5,
    purpose: "Screen for post-traumatic stress symptoms",
    max_score: 30,
  },
  mood_disorder: {
    assessment_type: "mood_disorder",
    title: "Mood Disorder Screening",
    description: "Bipolar/mood spectrum screening",
    question_count: 15,
    category: "Mood",
    estimated_minutes: 8,
    purpose: "Identify mood elevation and depression patterns",
    max_score: 45,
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

export type AssessmentTemplateRow = {
  id?: string;
  assessment_type: string;
  title: string;
  description?: string | null;
  question_count?: number;
  estimated_minutes?: number;
  purpose?: string | null;
};

type AdminClient = ReturnType<typeof import("./supabase").createAdminClient>;

export async function lookupActiveTemplate(
  admin: AdminClient,
  opts: { assessmentType?: string; templateId?: string | null },
): Promise<AssessmentTemplateRow | null> {
  const cols = "id, assessment_type, title, description, question_count, estimated_minutes, purpose";
  if (opts.templateId) {
    const { data } = await admin
      .from("assessment_templates")
      .select(cols)
      .eq("id", opts.templateId)
      .eq("active", true)
      .maybeSingle();
    return data;
  }
  if (opts.assessmentType) {
    const { data } = await admin
      .from("assessment_templates")
      .select(cols)
      .eq("assessment_type", opts.assessmentType)
      .eq("active", true)
      .maybeSingle();
    return data;
  }
  return null;
}

export async function isAssignableStandardType(admin: AdminClient, assessmentType: string): Promise<boolean> {
  if (VALID_ASSIGNMENT_TYPES.has(assessmentType)) return true;
  const row = await lookupActiveTemplate(admin, { assessmentType });
  return Boolean(row);
}

/** doctors table uses `name`, not profiles.full_name */
export function doctorDisplayName(
  doctor: { name?: string | null; email?: string | null; clinic_name?: string | null } | null | undefined,
  fallback = "Your doctor",
): string {
  return doctor?.name || doctor?.email || doctor?.clinic_name || fallback;
}

const OPEN_ASSESSMENT_STATUSES = ["pending", "in_progress"] as const;

/** True when patient already has an incomplete assignment for this instrument. */
export async function patientHasOpenAssessment(
  admin: AdminClient,
  patientId: string,
  assessmentType: string,
): Promise<boolean> {
  const { data } = await admin
    .from("assessments")
    .select("id")
    .eq("patient_id", patientId)
    .eq("assessment_type", assessmentType)
    .in("status", [...OPEN_ASSESSMENT_STATUSES])
    .limit(1)
    .maybeSingle();
  return Boolean(data);
}

type CompletedAssessmentRow = {
  id: string;
  assessment_type: string;
  completed_at: string | null;
  score?: number | null;
  [key: string]: unknown;
};

/** One history row per instrument per calendar day (keeps the latest completion). */
export function dedupeCompletedAssessmentsForDisplay<T extends CompletedAssessmentRow>(rows: T[]): T[] {
  const byKey = new Map<string, T>();
  for (const row of rows) {
    if (!row.completed_at) continue;
    const day = row.completed_at.split("T")[0];
    const key = `${row.assessment_type}:${day}`;
    const existing = byKey.get(key);
    if (!existing || new Date(row.completed_at) > new Date(existing.completed_at!)) {
      byKey.set(key, row);
    }
  }
  return [...byKey.values()].sort(
    (a, b) => new Date(b.completed_at!).getTime() - new Date(a.completed_at!).getTime(),
  );
}

/** Date-only due dates (from HTML date input) → end of that UTC day */
export function normalizeAssessmentDeadline(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return `${trimmed}T23:59:59.999Z`;
  return trimmed;
}
