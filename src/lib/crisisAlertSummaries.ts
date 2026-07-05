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

function containsSuicideLanguage(text: string): boolean {
  const lower = text.toLowerCase();
  return SUICIDE_KEYWORDS.some((kw) => lower.includes(kw));
}

function truncateSnippet(text: string, maxLen: number): string {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, maxLen - 1)}…`;
}

/** Build Analysis text shown on doctor Crisis Alerts for journal-triggered alerts. */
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
