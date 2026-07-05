import { openai, OPENAI_MODEL } from "./openai";
import { ASSESSMENT_TEMPLATE_META } from "./assessmentMetadata";

export async function generateAssessmentSummary(params: {
  assessmentType: string;
  score: number;
  maxScore: number;
  severity: string;
  previousScore?: number | null;
}): Promise<string> {
  const { assessmentType, score, maxScore, severity, previousScore } = params;
  const label = ASSESSMENT_TEMPLATE_META[assessmentType]?.title ?? assessmentType;
  const trend =
    previousScore != null
      ? score > previousScore
        ? `increased by ${score - previousScore} points from the previous assessment (${previousScore})`
        : score < previousScore
          ? `decreased by ${previousScore - score} points from the previous assessment (${previousScore})`
          : "unchanged from the previous assessment"
      : "no prior score for comparison";

  if (process.env.OPENAI_API_KEY) {
    try {
      const ai = await openai.chat.completions.create({
        model: OPENAI_MODEL,
        temperature: 0.3,
        max_tokens: 180,
        messages: [
          {
            role: "system",
            content:
              "You are a clinical documentation assistant. Write a brief 2-3 sentence clinical insight for a doctor reviewing a patient assessment. Be factual, non-diagnostic, and mention score, severity, and trend. Do not prescribe treatment.",
          },
          {
            role: "user",
            content: `${label}: score ${score}/${maxScore}, severity ${severity}. Trend: ${trend}.`,
          },
        ],
      });
      const text = ai.choices[0]?.message?.content?.trim();
      if (text) return text;
    } catch {
      /* fall through to rule-based */
    }
  }

  return `Patient scored ${score}/${maxScore} on ${label} (${severity} severity). Score ${trend}. Review in context of mood check-ins and clinical notes.`;
}
