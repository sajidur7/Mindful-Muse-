import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { chatWithTool } from "../_shared/openai.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("No authorization header");

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } },
    );

    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) throw new Error("Unauthorized");

    const weekAgo = new Date();
    weekAgo.setDate(weekAgo.getDate() - 7);

    const { data: entries, error: entriesError } = await supabase
      .from("journal_entries")
      .select(`id, content, created_at, mood_analysis_results (primary_mood, intensity, sentiment_score, risk_level)`)
      .eq("user_id", user.id)
      .gte("created_at", weekAgo.toISOString())
      .order("created_at", { ascending: true });

    if (entriesError) throw entriesError;

    if (!entries || entries.length === 0) {
      return new Response(JSON.stringify({
        summary: "You haven't written any journal entries this week. Start journaling to receive personalized weekly reflections!",
        hasEntries: false,
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const moodData = entries.map((entry) => {
      const analysis = Array.isArray(entry.mood_analysis_results)
        ? entry.mood_analysis_results[0]
        : entry.mood_analysis_results;
      return {
        day: new Date(entry.created_at).toLocaleDateString("en-US", { weekday: "long" }),
        mood: analysis?.primary_mood || "unknown",
        intensity: analysis?.intensity || 0,
        sentiment: analysis?.sentiment_score || 0,
        risk: analysis?.risk_level || "low",
        snippet: entry.content.slice(0, 150),
      };
    });

    const reflection = await chatWithTool(
      "You are a compassionate AI wellness companion analyzing a Bangladeshi university student's weekly emotional journal data. Generate a supportive, insightful weekly reflection in English.",
      `Here's the user's mood data from this past week (${entries.length} entries):\n${JSON.stringify(moodData, null, 2)}`,
      "generate_reflection",
      "Generate a structured weekly emotional reflection",
      {
        type: "object",
        properties: {
          summary: { type: "string" },
          patterns: { type: "array", items: { type: "string" } },
          suggestions: { type: "array", items: { type: "string" } },
          highlight: { type: "string" },
        },
        required: ["summary", "patterns", "suggestions", "highlight"],
        additionalProperties: false,
      },
      0.35,
    );

    const moodCounts: Record<string, number> = {};
    let totalSentiment = 0;
    moodData.forEach((m) => {
      moodCounts[m.mood] = (moodCounts[m.mood] || 0) + 1;
      totalSentiment += m.sentiment;
    });

    return new Response(JSON.stringify({
      ...reflection,
      hasEntries: true,
      stats: {
        totalEntries: entries.length,
        dominantMood: Object.entries(moodCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || "neutral",
        avgSentiment: Math.round((totalSentiment / moodData.length) * 100) / 100,
        moodBreakdown: moodCounts,
      },
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("weekly-reflection error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
