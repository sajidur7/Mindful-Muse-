import type { createAdminClient } from "./supabase";
import { ASSESSMENT_TYPE_LABELS } from "./assessmentMetadata";
import { isAssessmentSeverityConcerning, severityPhrase } from "./assessmentHelpers";
import { analyzePatientForRecommendations, persistRecommendations } from "./recommendationEngine";
import { refreshPatientWellnessScore } from "./wellnessScore";

type AdminClient = ReturnType<typeof createAdminClient>;

export type EarlyWarningCandidate = {
  warning_type: string;
  severity: string;
  title: string;
  description: string;
  rule_triggered: string;
};

type AssessmentRow = {
  id?: string;
  assessment_type: string;
  title?: string | null;
  score: number | null;
  severity?: string | null;
  status: string;
  completed_at?: string | null;
};

export async function resolvePatientDoctorId(
  admin: AdminClient,
  patientId: string,
  assignedBy?: string | null,
): Promise<string | null> {
  if (assignedBy) return assignedBy;

  const { data: patient } = await admin
    .from("patients")
    .select("assigned_doctor_id")
    .eq("id", patientId)
    .maybeSingle();

  if (patient?.assigned_doctor_id) return patient.assigned_doctor_id;

  const { data: rel } = await admin
    .from("doctor_patient_relationships")
    .select("doctor_id")
    .eq("patient_id", patientId)
    .eq("status", "active")
    .limit(1)
    .maybeSingle();

  return rel?.doctor_id ?? null;
}

function assessmentLabel(type: string, title?: string | null): string {
  return title || ASSESSMENT_TYPE_LABELS[type] || type.toUpperCase();
}

function latestByType(assessments: AssessmentRow[], type: string): AssessmentRow[] {
  return assessments.filter((a) => a.assessment_type === type && a.status === "completed" && a.score != null);
}

export function evaluateEarlyWarnings(params: {
  moodRows: Array<Record<string, unknown>>;
  assessments: AssessmentRow[];
  lastActivityDate?: string | null;
}): EarlyWarningCandidate[] {
  const { moodRows, assessments, lastActivityDate } = params;
  const warnings: EarlyWarningCandidate[] = [];

  if (moodRows.length >= 5) {
    const negativeDays = moodRows.filter((m) => {
      const moodVal = (m.mood as number) ?? 3;
      const stressVal = (m.stress_score as number) ?? (m.stress_level != null ? (m.stress_level as number) * 2 : 5);
      return moodVal <= 2 || stressVal >= 8;
    }).length;
    if (negativeDays >= 5) {
      warnings.push({
        warning_type: "negative_mood_streak",
        severity: "high",
        title: "Early Warning: Sustained Low Mood",
        description: `${negativeDays} of last ${moodRows.length} days with low mood or high stress from daily check-ins.`,
        rule_triggered: "7_days_negative_mood",
      });
    }
  }

  if (moodRows.length >= 5) {
    const lowSleepDays = moodRows.filter((m) => {
      const sleepQ = (m.sleep_quality as number) ?? 3;
      const hours = m.hours_slept as number | null | undefined;
      return sleepQ <= 2 || (hours != null && hours < 5);
    }).length;
    if (lowSleepDays >= 5) {
      warnings.push({
        warning_type: "sleep_deprivation",
        severity: "medium",
        title: "Early Warning: Poor Sleep Pattern",
        description: `Poor sleep reported on ${lowSleepDays} of the last ${moodRows.length} check-in days.`,
        rule_triggered: "sleep_under_5hrs_5_days",
      });
    }
  }

  const clinicalRisk = moodRows.filter((m) => {
    const analysis = m.check_in_analysis as { flags?: string[]; riskLevel?: string } | null;
    return analysis?.flags?.includes("self_harm_concerning") || analysis?.riskLevel === "high" || analysis?.riskLevel === "critical";
  });
  if (clinicalRisk.length >= 1) {
    warnings.push({
      warning_type: "clinical_risk_screen",
      severity: "high",
      title: "Early Warning: Check-In Risk Screening",
      description: "Recent clinical check-in flagged concerning risk screening responses.",
      rule_triggered: "clinical_checkin_risk_screen",
    });
  }

  const completed = assessments.filter((a) => a.status === "completed" && a.score != null);

  const phq9Rows = latestByType(completed, "phq9").sort(
    (a, b) => new Date(b.completed_at ?? 0).getTime() - new Date(a.completed_at ?? 0).getTime(),
  );
  if (phq9Rows.length) {
    const latest = phq9Rows[0];
    const score = latest.score ?? 0;
    const sev = latest.severity ?? "Unknown";
    const label = assessmentLabel("phq9", latest.title);

    if (score >= 15) {
      warnings.push({
        warning_type: "phq9_elevated",
        severity: score >= 20 ? "high" : "high",
        title: `Early Warning: ${label} — ${sev} Depression`,
        description: `Latest ${label} indicates ${severityPhrase("phq9", sev)}. Review patient mood and follow up clinically.`,
        rule_triggered: "phq9_score_elevated",
      });
    }

    if (phq9Rows.length >= 2) {
      const previous = phq9Rows[1].score ?? 0;
      if (previous > 0 && score > previous * 1.2) {
        const pct = Math.round(((score - previous) / previous) * 100);
        warnings.push({
          warning_type: "phq9_increase",
          severity: "high",
          title: `Early Warning: ${label} Worsening`,
          description: `${label} rose from ${severityPhrase("phq9", phq9Rows[1].severity ?? "prior level")} to ${severityPhrase("phq9", sev)} (+${pct}% change).`,
          rule_triggered: "phq9_increased_20pct",
        });
      }
    }
  }

  const gad7Rows = latestByType(completed, "gad7").sort(
    (a, b) => new Date(b.completed_at ?? 0).getTime() - new Date(a.completed_at ?? 0).getTime(),
  );
  if (gad7Rows.length) {
    const latest = gad7Rows[0];
    const score = latest.score ?? 0;
    if (score >= 10) {
      const sev = latest.severity ?? "Elevated";
      warnings.push({
        warning_type: "gad7_elevated",
        severity: score >= 15 ? "high" : "medium",
        title: `Early Warning: ${assessmentLabel("gad7", latest.title)} — ${sev} Anxiety`,
        description: `Latest GAD-7 indicates ${severityPhrase("gad7", sev)}. Consider anxiety follow-up and support.`,
        rule_triggered: "gad7_score_elevated",
      });
    }
  }

  const sleepRows = latestByType(completed, "sleep");
  if (sleepRows.length) {
    const latest = sleepRows[0];
    const sev = latest.severity ?? "";
    if (sev === "Elevated" || sev === "Moderate") {
      warnings.push({
        warning_type: "sleep_assessment_poor",
        severity: sev === "Elevated" ? "high" : "medium",
        title: `Early Warning: Sleep Quality — ${sev}`,
        description: `Sleep assessment shows ${severityPhrase("sleep", sev)}. Poor sleep may affect mood and functioning.`,
        rule_triggered: "sleep_assessment_poor",
      });
    }
  }

  const stressRows = latestByType(completed, "stress");
  if (stressRows.length) {
    const latest = stressRows[0];
    const sev = latest.severity ?? "";
    if (sev === "Elevated" || sev === "Moderate") {
      warnings.push({
        warning_type: "stress_elevated",
        severity: sev === "Elevated" ? "high" : "medium",
        title: `Early Warning: Stress — ${sev}`,
        description: `Stress assessment indicates ${severityPhrase("stress", sev)} perceived stress.`,
        rule_triggered: "stress_assessment_elevated",
      });
    }
  }

  const burnoutRows = latestByType(completed, "burnout");
  if (burnoutRows.length) {
    const latest = burnoutRows[0];
    const sev = latest.severity ?? "";
    if (sev === "Elevated" || sev === "Moderate") {
      warnings.push({
        warning_type: "burnout_elevated",
        severity: sev === "Elevated" ? "high" : "medium",
        title: `Early Warning: Burnout — ${sev}`,
        description: `Burnout assessment indicates ${severityPhrase("burnout", sev)} exhaustion risk.`,
        rule_triggered: "burnout_assessment_elevated",
      });
    }
  }

  if (lastActivityDate) {
    const daysSince = Math.floor((Date.now() - new Date(lastActivityDate).getTime()) / 86400000);
    if (daysSince >= 14) {
      warnings.push({
        warning_type: "inactivity",
        severity: "medium",
        title: "Follow-Up Recommended: Patient Inactive",
        description: `No check-in for ${daysSince} days.`,
        rule_triggered: "inactive_14_days",
      });
    }
  }

  return warnings;
}

export async function persistEarlyWarnings(
  admin: AdminClient,
  patientId: string,
  doctorId: string | null,
  warnings: EarlyWarningCandidate[],
): Promise<unknown[]> {
  const inserted: unknown[] = [];

  for (const w of warnings) {
    const { data: existing } = await admin
      .from("early_warnings")
      .select("id")
      .eq("patient_id", patientId)
      .eq("rule_triggered", w.rule_triggered)
      .eq("status", "active")
      .maybeSingle();

    if (existing) continue;

    const { data, error } = await admin.from("early_warnings").insert({
      patient_id: patientId,
      doctor_id: doctorId,
      ...w,
      status: "active",
    }).select().single();

    if (!error && data) inserted.push(data);
  }

  return inserted;
}

export async function computeAndPersistEarlyWarnings(
  admin: AdminClient,
  patientId: string,
  doctorId?: string | null,
): Promise<{ warnings: unknown[]; evaluated: number }> {
  const resolvedDoctorId = doctorId ?? (await resolvePatientDoctorId(admin, patientId));

  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
  const dateStr = sevenDaysAgo.toISOString().split("T")[0];

  const [moods, assessments, lastActivity] = await Promise.all([
    admin.from("mood_entries").select("*").eq("patient_id", patientId).gte("entry_date", dateStr).order("entry_date"),
    admin.from("assessments").select("id, assessment_type, title, score, severity, status, completed_at").eq("patient_id", patientId).eq("status", "completed").order("completed_at", { ascending: false }).limit(20),
    admin.from("mood_entries").select("entry_date").eq("patient_id", patientId).order("entry_date", { ascending: false }).limit(1),
  ]);

  const warnings = evaluateEarlyWarnings({
    moodRows: moods.data ?? [],
    assessments: assessments.data ?? [],
    lastActivityDate: lastActivity.data?.[0]?.entry_date,
  });

  const inserted = await persistEarlyWarnings(admin, patientId, resolvedDoctorId, warnings);
  return { warnings: inserted, evaluated: warnings.length };
}

export async function flagCrisisFromAssessment(
  admin: AdminClient,
  patientId: string,
  doctorId: string | null,
  params: {
    assessmentType: string;
    answers: number[];
    score: number;
    severity: string;
    title?: string | null;
  },
): Promise<void> {
  if (!doctorId) return;

  const label = assessmentLabel(params.assessmentType, params.title);
  let alertRisk: "high" | "critical" | null = null;
  let summary = "";

  if (params.assessmentType === "phq9") {
    const item9 = params.answers[8];
    if (item9 != null && item9 >= 1) {
      alertRisk = item9 >= 2 ? "critical" : "high";
      summary = `${label}: patient endorsed self-harm thoughts (item 9 — ${["not at all", "several days", "more than half the days", "nearly every day"][item9] ?? "present"}).`;
    } else if (params.score >= 20 || params.severity === "Severe") {
      alertRisk = "critical";
      summary = `${label}: severe depression screening result (${severityPhrase("phq9", params.severity)}).`;
    } else if (params.score >= 15 || params.severity === "Moderately Severe") {
      alertRisk = "high";
      summary = `${label}: moderately severe depression screening (${severityPhrase("phq9", params.severity)}).`;
    }
  } else if (params.assessmentType === "gad7" && (params.score >= 15 || params.severity === "Severe")) {
    alertRisk = "high";
    summary = `${label}: severe anxiety screening (${severityPhrase("gad7", params.severity)}).`;
  }

  if (!alertRisk) return;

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

function shouldTriggerRecommendations(assessmentType: string, score: number, severity: string): boolean {
  if (assessmentType === "phq9" && score >= 10) return true;
  if (assessmentType === "gad7" && score >= 8) return true;
  if (assessmentType === "sleep" && isAssessmentSeverityConcerning("sleep", severity)) return true;
  if (assessmentType === "stress" && isAssessmentSeverityConcerning("stress", severity)) return true;
  if (assessmentType === "burnout" && isAssessmentSeverityConcerning("burnout", severity)) return true;
  return false;
}

export async function runPostAssessmentClinicalFlow(
  admin: AdminClient,
  patientId: string,
  params: {
    assessmentType: string;
    answers: number[];
    score: number;
    severity: string;
    title?: string | null;
    assignedBy?: string | null;
  },
): Promise<void> {
  const doctorId = await resolvePatientDoctorId(admin, patientId, params.assignedBy);

  await refreshPatientWellnessScore(admin, patientId);
  await computeAndPersistEarlyWarnings(admin, patientId, doctorId);
  await flagCrisisFromAssessment(admin, patientId, doctorId, params);

  if (shouldTriggerRecommendations(params.assessmentType, params.score, params.severity)) {
    const recs = await analyzePatientForRecommendations(admin, patientId);
    if (recs.length) {
      await persistRecommendations(admin, patientId, doctorId, recs);
    }
  }
}
