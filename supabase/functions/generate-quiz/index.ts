import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { chatWithTool } from "../_shared/openai.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { roundNumber } = await req.json();

    const quiz = await chatWithTool(
      "You are a fun trivia quiz generator for university students in Bangladesh. Generate interesting, varied questions suitable for a casual game between friends.",
      `Generate a unique trivia question for round ${roundNumber}.`,
      "create_quiz_question",
      "Create a multiple choice trivia question with 4 options",
      {
        type: "object",
        properties: {
          question: { type: "string" },
          options: { type: "array", items: { type: "string" } },
          correctIndex: { type: "number" },
          difficulty: { type: "string", enum: ["easy", "medium", "hard"] },
        },
        required: ["question", "options", "correctIndex", "difficulty"],
        additionalProperties: false,
      },
    );

    if (!quiz.question || !Array.isArray(quiz.options) || quiz.options.length !== 4 || typeof quiz.correctIndex !== "number") {
      throw new Error("Invalid quiz format");
    }

    if (quiz.correctIndex < 0 || quiz.correctIndex > 3) {
      quiz.correctIndex = 0;
    }

    return new Response(JSON.stringify(quiz), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("generate-quiz error:", error);

    const fallbackQuestions = [
      { question: "What is the capital of Bangladesh?", options: ["Chittagong", "Dhaka", "Sylhet", "Khulna"], correctIndex: 1, difficulty: "easy" },
      { question: "Who painted the Mona Lisa?", options: ["Van Gogh", "Picasso", "Da Vinci", "Monet"], correctIndex: 2, difficulty: "easy" },
      { question: "In what year did Bangladesh gain independence?", options: ["1947", "1952", "1971", "1975"], correctIndex: 2, difficulty: "easy" },
    ];

    const randomQ = fallbackQuestions[Math.floor(Math.random() * fallbackQuestions.length)];

    return new Response(JSON.stringify(randomQ), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
