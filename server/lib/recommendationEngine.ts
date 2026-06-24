import type { createAdminClient } from "./supabase";
import { computePatientAnalytics } from "./analyticsInsights.js";
import { severityPhrase } from "./assessmentHelpers.js";
import type { CheckInAnalysis, CheckInLabels, ClinicalCheckInPayload } from "./clinicalCheckIn.js";

type AdminClient = ReturnType<typeof createAdminClient>;

export type AssessmentRec = {
  type: string;
  title: string;
  reason: string;
  confidence: number;
};

type ClinicalMoodEntry = {
  entry_date: string;
  mood?: number | null;
  stress_level?: number | null;
  sleep_quality?: number | null;
  stress_score?: number | null;
  anxiety_score?: number | null;
  is_clinical?: boolean | null;
  clinical_responses?: Record<string, unknown> | null;
  check_in_analysis?: Record<string, unknown> | null;
};

const LABELS: Record<string, string> = {
  phq9: "PHQ-9 Depression Screening",
  gad7: "GAD-7 Anxiety Screening",
  sleep: "Sleep Quality Assessment",
  stress: "Perceived Stress Scale",
  burnout: "Burnout Assessment",
};

const DOCTOR_REC_TO_TYPE: Array<{ pattern: RegExp; type: string }> = [
  { pattern: /sleep quality/i, type: "sleep" },
  { pattern: /stress assessment/i, type: "stress" },
  { pattern: /gad-?7|anxiety screening/i, type: "gad7" },
  { pattern: /phq-?9|depression screening/i, type: "phq9" },
  { pattern: /burnout/i, type: "burnout" },
];

function pushRec(recs: AssessmentRec[], rec: AssessmentRec) {
  recs.push(rec);
}

function mapDoctorRecommendation(text: string): { type: string; title: string } | null {
  for (const { pattern, type } of DOCTOR_REC_TO_TYPE) {
    if (pattern.test(text)) {
      return { type, title: LABELS[type] ?? type };
    }
  }
  return null;
}

function getClinicalPayload(entry: ClinicalMoodEntry): Partial<ClinicalCheckInPayload> | null {
  const raw = entry.clinical_responses;
  if (!raw || typeof raw !== "object" || Object.keys(raw).length === 0) return null;
  if (raw.overall_mood) return raw as Partial<ClinicalCheckInPayload>;
  return null;
}

function getCheckInAnalysis(entry: ClinicalMoodEntry): Partial<CheckInAnalysis> | null {
  const raw = entry.check_in_analysis;
  if (!raw || typeof raw !== "object") return null;
  return raw as Partial<CheckInAnalysis>;
}

function clinicalStress(entry: ClinicalMoodEntry, clinical: Partial<ClinicalCheckInPayload> | null): number | null {
  if (entry.stress_score != null) return entry.stress_score;
  if (clinical?.stress != null) return Number(clinical.stress);
  if (entry.stress_level != null) return entry.stress_level * 2;
  return null;
}

function clinicalAnxiety(entry: ClinicalMoodEntry, clinical: Partial<ClinicalCheckInPayload> | null): number | null {
  if (entry.anxiety_score != null) return entry.anxiety_score;
  if (clinical?.anxiety != null) return Number(clinical.anxiety);
  return null;
}

function analyzeClinicalCheckIns(entries: ClinicalMoodEntry[]): AssessmentRec[] {
  const recs: AssessmentRec[] = [];
  const clinicalEntries = entries.filter(
    (e) => e.is_clinical || getClinicalPayload(e) || getCheckInAnalysis(e)?.labels,
  );
  if (!clinicalEntries.length) return recs;

  const latest = clinicalEntries[clinicalEntries.length - 1];
  const analysis = getCheckInAnalysis(latest);
  const clinical = getClinicalPayload(latest);
  const labels = (analysis?.labels ?? {}) as Partial<CheckInLabels>;
  const entryDate = latest.entry_date;

  if (analysis?.doctorRecommendation) {
    const mapped = mapDoctorRecommendation(analysis.doctorRecommendation);
    if (mapped) {
      pushRec(recs, {
        type: mapped.type,
        title: mapped.title,
        reason: `Clinical check-in (${entryDate}): ${analysis.doctorRecommendation}`,
        confidence: 93,
      });
    }
  }

  if (labels.sleep === "Poor" || (latest.sleep_quality != null && latest.sleep_quality <= 2)) {
    pushRec(recs, {
      type: "sleep",
      title: LABELS.sleep,
      reason: `Poor sleep reported in clinical check-in (${entryDate})${labels.sleep ? ` — ${labels.sleep}` : ""}`,
      confidence: 85,
    });
  }

  const stressVal = clinicalStress(latest, clinical);
  if (labels.stress === "High" || (stressVal != null && stressVal >= 7)) {
    pushRec(recs, {
      type: "stress",
      title: LABELS.stress,
      reason: `Elevated stress in clinical check-in (${entryDate})${stressVal != null ? ` — ${stressVal}/10` : ""}`,
      confidence: 84,
    });
  } else if (labels.stress === "Medium" || (stressVal != null && stressVal >= 4)) {
    pushRec(recs, {
      type: "stress",
      title: LABELS.stress,
      reason: `Moderate stress in clinical check-in (${entryDate}) — consider stress screening`,
      confidence: 72,
    });
  }

  const anxietyVal = clinicalAnxiety(latest, clinical);
  if (anxietyVal != null && anxietyVal >= 7) {
    pushRec(recs, {
      type: "gad7",
      title: LABELS.gad7,
      reason: `Elevated anxiety in clinical check-in (${entryDate}) — ${anxietyVal}/10`,
      confidence: 86,
    });
  }

  if (labels.mood === "Low" || (latest.mood != null && latest.mood <= 2)) {
    pushRec(recs, {
      type: "phq9",
      title: LABELS.phq9,
      reason: `Low mood in clinical check-in (${entryDate})${labels.mood ? ` — ${labels.mood}` : ""}`,
      confidence: 83,
    });
  }

  if (labels.risk === "High" || labels.risk === "Critical" || analysis?.riskLevel === "high" || analysis?.riskLevel === "critical") {
    pushRec(recs, {
      type: "phq9",
      title: LABELS.phq9,
      reason: `Elevated risk level in clinical check-in (${entryDate}) — ${labels.risk ?? analysis?.riskLevel}`,
      confidence: 90,
    });
    pushRec(recs, {
      type: "gad7",
      title: LABELS.gad7,
      reason: `Elevated risk level in clinical check-in (${entryDate}) — review anxiety symptoms`,
      confidence: 88,
    });
  }

  if (clinical?.avoided_activities && clinical.motivation != null && clinical.motivation <= 4) {
    pushRec(recs, {
      type: "burnout",
      title: LABELS.burnout,
      reason: `Avoided activities and low motivation in clinical check-in (${entryDate})`,
      confidence: 76,
    });
  }

  return recs;
}

function analyzeAssessmentScores(
  assessments: Array<{ assessment_type: string; status: string; score: number | null; severity?: string | null; completed_at?: string | null }>,
): AssessmentRec[] {
  const recs: AssessmentRec[] = [];
  const latestByType = new Map<string, (typeof assessments)[number]>();

  for (const a of assessments) {
    if (a.status !== "completed" || a.score == null) continue;
    const existing = latestByType.get(a.assessment_type);
    if (!existing || new Date(a.completed_at ?? 0) > new Date(existing.completed_at ?? 0)) {
      latestByType.set(a.assessment_type, a);
    }
  }

  for (const a of latestByType.values()) {
    const sev = a.severity ?? "";

    if (a.assessment_type === "phq9" && a.score >= 10) {
      pushRec(recs, {
        type: "phq9",
        title: LABELS.phq9,
        reason: `Latest PHQ-9 indicates ${severityPhrase("phq9", sev)} — follow-up screening recommended`,
        confidence: Math.min(95, 70 + a.score),
      });
    }
    if (a.assessment_type === "gad7" && a.score >= 10) {
      pushRec(recs, {
        type: "gad7",
        title: LABELS.gad7,
        reason: `Latest GAD-7 indicates ${severityPhrase("gad7", sev)} — follow-up screening recommended`,
        confidence: Math.min(95, 70 + a.score),
      });
    }
    if (a.assessment_type === "sleep" && (sev === "Moderate" || sev === "Elevated")) {
      pushRec(recs, {
        type: "sleep",
        title: LABELS.sleep,
        reason: `Sleep assessment shows ${severityPhrase("sleep", sev)}`,
        confidence: sev === "Elevated" ? 85 : 78,
      });
    }
    if (a.assessment_type === "stress" && (sev === "Moderate" || sev === "Elevated")) {
      pushRec(recs, {
        type: "stress",
        title: LABELS.stress,
        reason: `Stress assessment indicates ${severityPhrase("stress", sev)}`,
        confidence: sev === "Elevated" ? 84 : 76,
      });
    }
    if (a.assessment_type === "burnout" && (sev === "Moderate" || sev === "Elevated")) {
      pushRec(recs, {
        type: "burnout",
        title: LABELS.burnout,
        reason: `Burnout assessment indicates ${severityPhrase("burnout", sev)}`,
        confidence: sev === "Elevated" ? 82 : 74,
      });
    }
  }

  return recs;
}

export async function analyzePatientForRecommendations(
  admin: AdminClient,
  patientRecordId: string,
): Promise<AssessmentRec[]> {
  const { data: patient } = await admin.from("patients").select("user_id").eq("id", patientRecordId).maybeSingle();
  if (!patient) return [];

  const since = new Date();
  since.setDate(since.getDate() - 30);
  const sinceStr = since.toISOString().split("T")[0];

  const [analytics, moodsRes, assessmentsRes, pendingRecsRes] = await Promise.all([
    computePatientAnalytics(admin, {
      patientId: patientRecordId,
      userId: patient.user_id,
      daysInRange: 30,
      includeAssessments: true,
    }),
    admin
      .from("mood_entries")
      .select("entry_date, mood, stress_level, sleep_quality, stress_score, anxiety_score, is_clinical, clinical_responses, check_in_analysis")
      .eq("patient_id", patientRecordId)
      .gte("entry_date", sinceStr)
      .order("entry_date", { ascending: true }),
    admin.from("assessments").select("assessment_type, status, score, severity, completed_at").eq("patient_id", patientRecordId),
    admin.from("ai_recommendations").select("recommended_assessment_type")
      .eq("patient_id", patientRecordId)
      .in("status", ["pending_approval", "pending", "reviewed"]),
  ]);

  if (moodsRes.error) {
    throw new Error(`Failed to load check-in data: ${moodsRes.error.message}`);
  }

  const { stats, insights } = analytics;
  const recs: AssessmentRec[] = [];

  recs.push(...analyzeClinicalCheckIns((moodsRes.data ?? []) as ClinicalMoodEntry[]));
  recs.push(...analyzeAssessmentScores(assessmentsRes.data ?? []));

  const {
    avgMood,
    avgStress,
    avgSleep,
    avgAnxiety,
    journalSentiment,
    highRiskJournals,
  } = stats;
  const {
    moodTrendDirection,
    stressTrendDirection,
    sleepTrendDirection,
    dominantCheckInMood,
    journalDominantMood,
    highRiskCount,
    checkInCount,
  } = insights;

  const minCheckIns = checkInCount >= 1 ? 1 : 2;

  if (checkInCount >= minCheckIns) {
    if (avgMood <= 2.5) {
      pushRec(recs, {
        type: "phq9",
        title: LABELS.phq9,
        reason: `Average mood ${avgMood.toFixed(1)}/5 over 30 days${dominantCheckInMood ? ` (dominant: ${dominantCheckInMood})` : ""}`,
        confidence: Math.min(95, Math.round((2.5 - avgMood) * 30 + 70)),
      });
    }

    if (checkInCount >= 2 && moodTrendDirection === "down" && avgMood <= 3) {
      pushRec(recs, {
        type: "phq9",
        title: LABELS.phq9,
        reason: `Declining mood trend (${insights.moodChangePercent}% change over 30 days)`,
        confidence: Math.min(92, 75 + Math.abs(insights.moodChangePercent)),
      });
    }

    if (avgAnxiety >= 3.5 || avgStress >= 3.5) {
      pushRec(recs, {
        type: "gad7",
        title: LABELS.gad7,
        reason: `Elevated anxiety/stress (anxiety ${avgAnxiety.toFixed(1)}/5, stress ${avgStress.toFixed(1)}/5)`,
        confidence: Math.min(95, Math.round((Math.max(avgAnxiety, avgStress) - 3) * 25 + 65)),
      });
    }

    if (checkInCount >= 2 && stressTrendDirection === "up" && avgStress >= 3) {
      pushRec(recs, {
        type: "stress",
        title: LABELS.stress,
        reason: "Stress levels trending upward over recent check-ins",
        confidence: 82,
      });
    }

    if (avgSleep <= 2.5) {
      pushRec(recs, {
        type: "sleep",
        title: LABELS.sleep,
        reason: `Poor sleep average ${avgSleep.toFixed(1)}/5${sleepTrendDirection === "down" ? " with declining trend" : ""}`,
        confidence: Math.min(90, Math.round((2.5 - avgSleep) * 28 + 60)),
      });
    }

    if (avgStress >= 4) {
      pushRec(recs, {
        type: "stress",
        title: LABELS.stress,
        reason: "Consistently high stress readings across check-ins",
        confidence: 88,
      });
    }

    if (avgMood <= 2 && avgStress >= 3.5) {
      pushRec(recs, {
        type: "burnout",
        title: LABELS.burnout,
        reason: "Low mood combined with sustained stress — burnout risk pattern",
        confidence: 80,
      });
    }
  }

  const journalRiskCount = highRiskCount || highRiskJournals;
  if (journalRiskCount >= 2) {
    pushRec(recs, {
      type: "gad7",
      title: LABELS.gad7,
      reason: `${journalRiskCount} high-risk journal entries in 30 days`,
      confidence: 85,
    });
  }

  if (journalSentiment < -0.3 && checkInCount >= 1) {
    pushRec(recs, {
      type: "phq9",
      title: LABELS.phq9,
      reason: `Negative journal sentiment trend${journalDominantMood ? ` (dominant mood: ${journalDominantMood})` : ""}`,
      confidence: 78,
    });
  }

  const negativeMoods = ["sad", "anxious", "angry", "fearful", "lonely", "hopeless"];
  if (journalDominantMood && negativeMoods.some((m) => journalDominantMood.toLowerCase().includes(m))) {
    pushRec(recs, {
      type: "gad7",
      title: LABELS.gad7,
      reason: `Journal analysis shows dominant mood: ${journalDominantMood}`,
      confidence: 76,
    });
  }

  const blockedTypes = new Set<string>();
  for (const a of assessmentsRes.data ?? []) {
    if (a.status === "completed" || a.status === "pending" || a.status === "in_progress") {
      blockedTypes.add(a.assessment_type);
    }
  }
  for (const r of pendingRecsRes.data ?? []) {
    blockedTypes.add(r.recommended_assessment_type);
  }

  const seen = new Set<string>();
  return recs
    .sort((a, b) => {
      const aClinical = a.reason.includes("Clinical check-in") ? 1 : 0;
      const bClinical = b.reason.includes("Clinical check-in") ? 1 : 0;
      if (bClinical !== aClinical) return bClinical - aClinical;
      return b.confidence - a.confidence;
    })
    .filter((r) => {
      if (seen.has(r.type) || blockedTypes.has(r.type)) return false;
      seen.add(r.type);
      return true;
    });
}

export async function persistRecommendations(
  admin: AdminClient,
  patientRecordId: string,
  doctorId: string | null,
  recs: AssessmentRec[],
): Promise<number> {
  let created = 0;
  for (const rec of recs) {
    const { data: existing, error: existingErr } = await admin.from("ai_recommendations").select("id")
      .eq("patient_id", patientRecordId)
      .eq("recommended_assessment_type", rec.type)
      .in("status", ["pending_approval", "pending", "reviewed"])
      .maybeSingle();

    if (existingErr) {
      throw new Error(`Failed to check existing recommendations: ${existingErr.message}`);
    }

    if (!existing) {
      const { error: insertErr } = await admin.from("ai_recommendations").insert({
        patient_id: patientRecordId,
        recommended_assessment_type: rec.type,
        reason: rec.reason,
        confidence: rec.confidence,
        status: "pending_approval",
      });
      if (insertErr) {
        throw new Error(`Failed to save recommendation (${rec.type}): ${insertErr.message}`);
      }
      created++;
    }

    if (doctorId) {
      const { data: intExisting, error: intLookupErr } = await admin.from("ai_interventions").select("id")
        .eq("patient_id", patientRecordId)
        .eq("doctor_id", doctorId)
        .eq("intervention_type", rec.type)
        .eq("status", "suggested")
        .maybeSingle();
      if (intLookupErr) {
        throw new Error(`Failed to check interventions: ${intLookupErr.message}`);
      }
      if (!intExisting) {
        const { error: intInsertErr } = await admin.from("ai_interventions").insert({
          patient_id: patientRecordId,
          doctor_id: doctorId,
          intervention_type: rec.type,
          title: rec.title,
          description: rec.reason,
          status: "suggested",
        });
        if (intInsertErr) {
          throw new Error(`Failed to save intervention (${rec.type}): ${intInsertErr.message}`);
        }
      }
    }
  }
  return created;
}
