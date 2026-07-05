import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { chatWithTool } from "../_shared/openai.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { content, imageUrls } = await req.json();

    const systemPrompt = `You are an empathetic AI mood analyst for a journaling app used primarily by Bangladeshi university students. Analyze the user's journal entry and provide emotional insights with cultural awareness.

You MUST respond using the "analyze_mood" tool/function provided. Do not respond with plain text.

Guidelines:
- primary_mood must be one of: happy, sad, anxious, neutral, angry, hopeful, lonely, overwhelmed
- confidence: 0-100 (how confident you are in the mood assessment)
- intensity: 1-10 (emotional intensity)
- risk_level: low, medium, high, or critical
- risk_reason: when risk_level is high or critical, one concise sentence explaining why (cite specific themes or language from the entry; if self-harm or suicidal ideation is present, state that explicitly). Use null when risk_level is low or medium.
- sentiment_score: -1.0 to 1.0 (negative to positive)
- secondary_cues: array of 2-4 emotional keywords detected
- recommendations: array of 3-5 short actionable self-care activities
- quote: Generate a UNIQUE, PERSONALIZED motivational message directly inspired by the user's specific journal entry
- image_category: if images described, categorize appropriately (or null if no images)
- entry_category: categorize the overall journal entry into ONE of: travel, education, work, health, relationships, personal_growth, creativity, food, fitness, nature, entertainment, spirituality, finance, family, social, other`;

    const userMessage = imageUrls && imageUrls.length > 0
      ? `Journal entry:\n"${content}"\n\nThe user also attached ${imageUrls.length} image(s) to this entry.`
      : `Journal entry:\n"${content}"`;

    const analysis = await chatWithTool(
      systemPrompt,
      userMessage,
      "analyze_mood",
      "Analyze the mood and emotional state of a journal entry",
      {
        type: "object",
        properties: {
          primary_mood: { type: "string", enum: ["happy", "sad", "anxious", "neutral", "angry", "hopeful", "lonely", "overwhelmed"] },
          confidence: { type: "number" },
          intensity: { type: "number" },
          risk_level: { type: "string", enum: ["low", "medium", "high", "critical"] },
          risk_reason: { type: "string", nullable: true },
          sentiment_score: { type: "number" },
          secondary_cues: { type: "array", items: { type: "string" } },
          recommendations: { type: "array", items: { type: "string" } },
          quote: { type: "string" },
          image_category: { type: "string", nullable: true },
          entry_category: { type: "string", enum: ["travel", "education", "work", "health", "relationships", "personal_growth", "creativity", "food", "fitness", "nature", "entertainment", "spirituality", "finance", "family", "social", "other"] },
        },
        required: ["primary_mood", "confidence", "intensity", "risk_level", "risk_reason", "sentiment_score", "secondary_cues", "recommendations", "quote", "entry_category"],
        additionalProperties: false,
      },
      0.8,
    );

    return new Response(JSON.stringify(analysis), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("analyze-mood error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
