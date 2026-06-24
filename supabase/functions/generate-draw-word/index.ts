import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { chatWithTool } from "../_shared/openai.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const FALLBACK_WORDS = ['Sun', 'Tree', 'Heart', 'Moon', 'Flower', 'Rain', 'Star', 'Cloud', 'House', 'Cat', 'Dog', 'Fish', 'Bird', 'Book', 'Car', 'Smile', 'River', 'Mountain', 'Fire', 'Guitar', 'Butterfly', 'Rainbow', 'Rocket', 'Pizza', 'Umbrella'];

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { count = 5 } = await req.json().catch(() => ({}));

    const { words } = await chatWithTool<{ words: string[] }>(
      "You generate unique, creative drawing words for a Draw & Guess game. Words should be simple enough to draw but fun and varied.",
      `Generate ${count} unique, creative, fun drawing words.`,
      "provide_words",
      "Return a list of drawing words",
      {
        type: "object",
        properties: {
          words: { type: "array", items: { type: "string" } },
        },
        required: ["words"],
        additionalProperties: false,
      },
      1.2,
    );

    if (!Array.isArray(words) || words.length === 0) throw new Error("Invalid words");

    return new Response(JSON.stringify({ words }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("generate-draw-word error:", e);
    const shuffled = [...FALLBACK_WORDS].sort(() => Math.random() - 0.5);
    return new Response(JSON.stringify({ words: shuffled.slice(0, 5) }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
