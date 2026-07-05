import OpenAI from "openai";

export const OPENAI_MODEL = process.env.OPENAI_MODEL || "gpt-4o-mini";
export const OPENAI_TIMEOUT_MS = Number(process.env.OPENAI_TIMEOUT_MS) || 45_000;

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
  timeout: OPENAI_TIMEOUT_MS,
});

export async function chatWithTool<T>(
  model: string,
  systemPrompt: string,
  userMessage: string,
  toolName: string,
  toolDescription: string,
  parameters: Record<string, unknown>,
  temperature = 0.7,
  maxTokens = 800,
): Promise<T> {
  const response = await openai.chat.completions.create({
    model,
    temperature,
    max_tokens: maxTokens,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userMessage },
    ],
    tools: [
      {
        type: "function",
        function: {
          name: toolName,
          description: toolDescription,
          parameters,
        },
      },
    ],
    tool_choice: { type: "function", function: { name: toolName } },
  });

  const toolCall = response.choices[0]?.message?.tool_calls?.[0];
  if (!toolCall?.function?.arguments) {
    throw new Error("No tool call response from OpenAI");
  }

  return JSON.parse(toolCall.function.arguments) as T;
}

export { openai };
