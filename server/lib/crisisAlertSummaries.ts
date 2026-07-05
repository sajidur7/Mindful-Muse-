/**
 * Crisis alert Analysis text builders (stored in `crisis_alerts.summary`, shown in doctor UI).
 *
 * Example strings by source:
 * - Journal + AI reason: "Journal entry flagged critical risk: patient expressed hopelessness and suicidal thoughts. Mood: overwhelmed."
 * - Journal + suicide keywords: "Journal entry flagged critical risk: patient language suggests suicidal ideation or self-harm (\"I don't want to live anymore\"). Detected mood: sad."
 * Assessment completions do not auto-create crisis alerts (early warnings cover elevated scores).
 * Crisis triggers: journal AI high/critical, check-in self-harm screening, wellness composite (generic summary).
 * - Check-in Section 7: "Daily check-in Section 7 (risk screening): self-harm thoughts \"Often\", hopelessness \"Nearly all day\", feels isolated."
 * - Wellness-only: "Wellness composite score indicates critical risk (score: 30/100). Primary contributors: mood check-ins (25/100), journal sentiment (20/100)."
 */
import type { createAdminClient } from "./supabase";
import { ASSESSMENT_TYPE_LABELS } from "./assessmentMetadata";
import { severityPhrase } from "./assessmentHelpers";
import type { ClinicalCheckInPayload } from "./clinicalCheckIn";
import type { WellnessScores } from "./wellnessScore";

type AdminClient = ReturnType<typeof createAdminClient>;

const PHQ9_ITEM9_LABELS = ["not at all", "several days", "more than half the days", "nearly every day"] as const;

const SUICIDE_KEYWORDS = [
  "suicide",
  "suicidal",
  "kill myself",
  "killing myself",
  "end my life",
  "want to die",
  "wanna die",
  "self-harm",
  "self harm",
  "hurt myself",
  "don't want to live",
  "do not want to live",
  "better off dead",
];

/** Example: "Journal entry flagged critical risk: patient expressed suicidal ideation ('I don't want to live anymore'). Mood: overwhelmed." */
export function buildJournalCrisisSummary(params: {
  riskLevel: string;
  primaryMood?: string | null;
  riskReason?: string | null;
  secondaryCues?: string[] | null;
  contentSnippet?: string | null;
}): string {
  const { riskLevel, primaryMood, riskReason, secondaryCues, contentSnippet } = params;
  const snippet = contentSnippet?.trim();
  const hasSuicideLanguage = snippet ? containsSuicideLanguage(snippet) : false;

  if (riskReason?.trim()) {
    const moodSuffix = primaryMood ? ` Mood: ${primaryMood}.` : "";
    return `Journal entry flagged ${riskLevel} risk: ${riskReason.trim()}.${moodSuffix}`;
  }

  if (hasSuicideLanguage && snippet) {
    const excerpt = truncateSnippet(snippet, 100);
    const moodSuffix = primaryMood ? ` Detected mood: ${primaryMood}.` : "";
    return `Journal entry flagged ${riskLevel} risk: patient language suggests suicidal ideation or self-harm ("${excerpt}").${moodSuffix}`;
  }

  const cues = (secondaryCues ?? []).filter(Boolean).slice(0, 4);
  if (cues.length) {
    const moodPart = primaryMood ? ` Primary mood: ${primaryMood}.` : "";
    return `Journal entry flagged ${riskLevel} risk: AI detected concerning themes (${cues.join(", ")}).${moodPart}`;
  }

  if (snippet) {
    const excerpt = truncateSnippet(snippet, 100);
    return `Journal entry flagged ${riskLevel} risk. Entry excerpt: "${excerpt}". Mood: ${primaryMood ?? "unknown"}.`;
  }

  return `Journal entry flagged ${riskLevel} risk. Mood: ${primaryMood ?? "unknown"}. Review the full entry immediately.`;
}

/** Example: "Daily check-in Section 7 (risk screening): self-harm thoughts 'Often', hopelessness 'Nearly all day'." */
export function buildCheckInCrisisSummary(data: ClinicalCheckInPayload): string {
  const selfHarm = data.self_harm_thoughts ?? "not reported";
  const hopeless = data.hopeless ?? "not reported";
  const isolated =
    data.isolated === true ? "feels isolated" : data.isolated === false ? "not isolated" : "isolation not reported";

  return `Daily check-in Section 7 (risk screening): self-harm thoughts "${selfHarm}", hopelessness "${hopeless}", ${isolated}.`;
}

function assessmentLabel(type: string, title?: string | null): string {
  return title || ASSESSMENT_TYPE_LABELS[type] || type.toUpperCase();
}

export function evaluateAssessmentCrisisTrigger(params: {
  assessmentType: string;
  answers: number[];
  score: number;
  severity: string;
  title?: string | null;
}): { riskLevel: "high" | "critical"; summary: string } | null {
  const label = assessmentLabel(params.assessmentType, params.title);

  // Reserved for explicit/manual crisis review — not called after routine assessment submit.
  if (params.assessmentType === "phq9") {
    const item9 = params.answers[8];
    if (item9 != null && item9 >= 2) {
      const riskLevel = item9 >= 3 ? "critical" : "high";
      const frequency = PHQ9_ITEM9_LABELS[item9] ?? "present";
      return {
        riskLevel,
        summary: `${label}: patient endorsed suicidal ideation on PHQ-9 item 9 (${frequency}, score ${item9}/3). Total score ${params.score}.`,
      };
    }
    if (params.score >= 20 || params.severity === "Severe") {
      return {
        riskLevel: "critical",
        summary: `${label}: severe depression screening — score ${params.score}, ${severityPhrase("phq9", params.severity)}.`,
      };
    }
  }

  if (params.assessmentType === "gad7" && (params.score >= 15 || params.severity === "Severe")) {
    return {
      riskLevel: "high",
      summary: `${label}: severe anxiety screening — score ${params.score}, ${severityPhrase("gad7", params.severity)}.`,
    };
  }

  return null;
}

/** Example: "Wellness composite score indicates critical risk (score: 30/100). Primary contributors: mood check-ins (25/100), journal sentiment (20/100)." */
export function buildWellnessCrisisSummary(
  scores: Pick<WellnessScores, "wellness_score" | "risk_level"> & Partial<WellnessScores>,
): string {
  const contributors = buildWellnessContributingFactors(scores);
  const levelWord = scores.risk_level === "critical" ? "critical" : "high";
  const base = `Wellness composite score indicates ${levelWord} risk (score: ${scores.wellness_score}/100).`;

  if (contributors.length) {
    return `${base} Primary contributors: ${contributors.join(", ")}.`;
  }

  return `${base} Review mood check-ins, journals, and clinical screenings holistically.`;
}

export function buildWellnessContributingFactors(
  scores: Partial<
    Pick<
      WellnessScores,
      "mood_component" | "journal_component" | "assessment_component" | "sleep_component" | "activity_component"
    >
  >,
): string[] {
  const components = [
    { name: "mood check-ins", value: scores.mood_component },
    { name: "journal sentiment", value: scores.journal_component },
    { name: "clinical screenings", value: scores.assessment_component },
    { name: "sleep quality", value: scores.sleep_component },
    { name: "engagement/activity", value: scores.activity_component },
  ].filter((c): c is { name: string; value: number } => typeof c.value === "number");

  return components
    .filter((c) => c.value < 45)
    .sort((a, b) => a.value - b.value)
    .slice(0, 3)
    .map((c) => `${c.name} (${c.value}/100)`);
}

export type CrisisTriggerResolution = {
  riskLevel: "high" | "critical";
  summary: string;
  journalEntryId?: string;
  assessmentId?: string;
};

function containsSuicideLanguage(text: string): boolean {
  const lower = text.toLowerCase();
  return SUICIDE_KEYWORDS.some((kw) => lower.includes(kw));
}

function truncateSnippet(text: string, maxLen: number): string {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, maxLen - 1)}…`;
}

function journalTriggerRank(riskLevel: string, hasSuicideLanguage: boolean): number {
  if (hasSuicideLanguage) return 100;
  if (riskLevel === "critical") return 80;
  if (riskLevel === "high") return 60;
  return 0;
}

/** Prefer suicide language > critical journal > check-in self-harm > wellness-only (no assessment auto-triggers). */
export async function resolvePrimaryCrisisTrigger(
  admin: AdminClient,
  patientId: string,
): Promise<CrisisTriggerResolution | null> {
  const twoWeeksAgo = new Date();
  twoWeeksAgo.setDate(twoWeeksAgo.getDate() - 14);
  const cutoff = twoWeeksAgo.toISOString();

  let best: (CrisisTriggerResolution & { rank: number }) | null = null;

  const consider = (candidate: CrisisTriggerResolution & { rank: number }) => {
    if (!best || candidate.rank > best.rank) best = candidate;
  };

  const { data: journalRows } = await admin
    .from("journal_entries")
    .select("id, content, created_at, mood_analysis_results(primary_mood, risk_level, secondary_cues)")
    .eq("patient_id", patientId)
    .gte("created_at", cutoff)
    .order("created_at", { ascending: false })
    .limit(10);

  for (const row of journalRows ?? []) {
    const raw = row.mood_analysis_results;
    const analysis = (Array.isArray(raw) ? raw[0] : raw) as
      | { primary_mood?: string; risk_level?: string; secondary_cues?: string[] }
      | null
      | undefined;
    const riskLevel = analysis?.risk_level;
    if (riskLevel !== "high" && riskLevel !== "critical") continue;

    const content = typeof row.content === "string" ? row.content : "";
    const hasSuicide = containsSuicideLanguage(content);
    const summary = buildJournalCrisisSummary({
      riskLevel,
      primaryMood: analysis?.primary_mood,
      secondaryCues: analysis?.secondary_cues,
      contentSnippet: content,
    });

    consider({
      riskLevel: riskLevel as "high" | "critical",
      summary,
      journalEntryId: row.id,
      rank: journalTriggerRank(riskLevel, hasSuicide),
    });
  }

  const { data: checkInRows } = await admin
    .from("mood_entries")
    .select("clinical_responses, check_in_analysis, entry_date")
    .eq("patient_id", patientId)
    .eq("is_clinical", true)
    .gte("entry_date", cutoff.split("T")[0])
    .order("entry_date", { ascending: false })
    .limit(5);

  for (const row of checkInRows ?? []) {
    const responses = row.clinical_responses as ClinicalCheckInPayload | null;
    if (!responses) continue;

    const selfHarm = responses.self_harm_thoughts;
    const hopeless = responses.hopeless;
    const analysis = row.check_in_analysis as { riskLevel?: string } | null;
    const concerning =
      selfHarm === "Sometimes" ||
      selfHarm === "Often" ||
      analysis?.riskLevel === "critical" ||
      (analysis?.riskLevel === "high" && hopeless === "Nearly all day");

    if (!concerning) continue;

    const alertRisk = selfHarm === "Often" || analysis?.riskLevel === "critical" ? "critical" : "high";
    consider({
      riskLevel: alertRisk,
      summary: buildCheckInCrisisSummary(responses),
      rank: selfHarm === "Often" ? 75 : 40,
    });
  }

  if (!best) return null;
  const { rank: _rank, ...resolution } = best;
  return resolution;
}
