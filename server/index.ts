import "dotenv/config";
import express from "express";
import cors from "cors";
import compression from "compression";
import { chatWithTool, openai, OPENAI_MODEL } from "./lib/openai";
import { storeDrawWords, takeCachedDrawWords } from "./lib/aiWordCache";
import { createAdminClient, createUserClient } from "./lib/supabase";
import { sendWellnessAlert } from "./lib/wellnessEmail";
import {
  handleDoctorAssessmentTemplates,
  handleDoctorAssignAssessment,
  handleDoctorAssessmentAnalytics,
  handleDoctorAssessmentDetail,
  handleDoctorAssessmentReview,
  handleDoctorPatientAssessmentHistory,
  handleDoctorPendingAssessmentReviews,
  handleDoctorCreateCustomTemplate,
  handleDoctorListCustomTemplates,
  handleDeferRecommendation,
  handlePatientAssessmentResult,
} from "./routes/assessments.js";
import { handleSendClinicalAlert } from "./routes/sendClinicalAlert.js";
import { handleRegisterUser, handleValidateDoctorEmail } from "./routes/registerUser.js";
import {
  handlePatientDashboard,
  handlePatientAnalytics,
  handleDoctorPatientAnalytics,
  handleDoctorDashboardStats,
  handleDoctorPatientClinicalData,
  handleDoctorPatientReportData,
  handleDoctorRecommendationsPending,
  handleDoctorLinkPatient,
  handlePatientCrisisAlert,
  handleApproveRecommendation,
  handleRejectRecommendation,
  handlePatientAiRecommendations,
  handlePatientAssessments,
  handlePatientAssessmentDetail,
  handlePatientAssessmentStart,
  handlePatientAssessmentSubmit,
  handleDoctorPatientTimeline,
  handleDoctorListAssessments,
  handleDoctorCreateAssessment,
  handleDoctorPrescribeMedication,
  handlePatientMedications,
  handlePatientMedicationLog,
  handleDoctorListCrisisAlerts,
  handleDoctorUpdateCrisisAlert,
  handleDoctorListEarlyWarnings,
  handleDoctorUpdateEarlyWarning,
  handleDoctorEvaluateRecommendations,
} from "./routes/clinicalData.js";
import { handlePatientMe, handleUpdatePatientMe } from "./routes/patientProfile.js";
import {
  handlePatientCheckInToday,
  handlePatientClinicalCheckIn,
  handleDoctorCheckInSummary,
} from "./routes/clinicalCheckIn.js";
import { handleAdminListDoctors, handleAdminListPatients, handleAdminApproveDoctor, handleAdminSuspendDoctor, handleAdminRejectDoctor, handleAdminReinstateDoctor, handleDoctorMe, handleDoctorPatients } from "./routes/adminDoctors.js";
import {
  handleAdminListAdmins,
  handleAdminApproveAdmin,
  handleAdminRejectAdmin,
  handleAdminPromoteAdmin,
} from "./routes/adminAdmins.js";
import {
  handleComputeWellnessScore,
  handleClinicalWeeklySummary,
  handleComputeEarlyWarnings,
  handleGenerateClinicalReport,
  handleClinicAnalytics,
  handleAssessmentRecommend,
} from "./routes/clinicalPlatform.js";
import {
  handlePatientNotifications,
  handleDoctorNotifications,
  handleAdminNotifications,
} from "./routes/notifications.js";
import {
  handleDoctorPatientMessagesList,
  handleDoctorPatientMessageSend,
  handlePatientDoctorMessages,
  handlePatientDoctorMessageReply,
} from "./routes/doctorPatientMessages.js";
import { handleAdminSystemHealth } from "./routes/systemHealth.js";

const app = express();
const PORT = Number(process.env.PORT) || 3002;

app.use(cors({ origin: true }));
app.use(compression({ threshold: 1024 }));
app.use(express.json({ limit: "2mb" }));

function requireOpenAI(_req: express.Request, res: express.Response, next: express.NextFunction) {
  if (!process.env.OPENAI_API_KEY) {
    res.status(500).json({ error: "OPENAI_API_KEY is not configured in .env" });
    return;
  }
  next();
}

app.get("/health", (_req, res) => {
  res.json({
    ok: true,
    openai: Boolean(process.env.OPENAI_API_KEY),
    resend: Boolean(process.env.RESEND_API_KEY),
    supabase: Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY),
  });
});

app.post("/functions/v1/analyze-mood", requireOpenAI, async (req, res) => {
  try {
    const { content, imageUrls } = req.body;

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
- image_category: if images described, categorize as one of: happy memory, travel reflection, lonely moment, stressful day, peaceful mood, social connection, emotional expression, uncertain feeling (or null if no images)
- entry_category: categorize the overall journal entry into ONE of: travel, education, work, health, relationships, personal_growth, creativity, food, fitness, nature, entertainment, spirituality, finance, family, social, other`;

    const trimmedContent = String(content ?? "").slice(0, 4000);
    const userMessage =
      imageUrls && imageUrls.length > 0
        ? `Journal entry:\n"${trimmedContent}"\n\nThe user also attached ${imageUrls.length} image(s) to this entry.`
        : `Journal entry:\n"${trimmedContent}"`;

    const analysis = await chatWithTool(
      OPENAI_MODEL,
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
      0.5,
      650,
    );

    res.json(analysis);
  } catch (e) {
    console.error("analyze-mood error:", e);
    res.status(500).json({ error: e instanceof Error ? e.message : "Unknown error" });
  }
});

const WELLNESS_CHAT_SYSTEM =
  "You are a warm, concise mental wellness companion for Mindful Muse. Offer empathetic listening and gentle coping ideas. Keep replies under 120 words. Never diagnose. If someone mentions self-harm or crisis, encourage emergency services or a trusted person immediately.";

function sanitizeWellnessMessages(messages: { role: string; content: string }[]) {
  return messages
    .filter((m) => m?.content && (m.role === "user" || m.role === "assistant"))
    .slice(-12)
    .map((m) => ({ role: m.role as "user" | "assistant", content: String(m.content).slice(0, 2000) }));
}

app.post("/functions/v1/wellness-chat", requireOpenAI, async (req, res) => {
  try {
    const { messages, stream: wantStream } = req.body as {
      messages?: { role: string; content: string }[];
      stream?: boolean;
    };
    if (!Array.isArray(messages) || messages.length === 0) {
      res.status(400).json({ error: "messages required" });
      return;
    }

    const sanitized = sanitizeWellnessMessages(messages);
    const chatMessages = [{ role: "system" as const, content: WELLNESS_CHAT_SYSTEM }, ...sanitized];

    if (wantStream) {
      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache");
      res.setHeader("Connection", "keep-alive");
      res.flushHeaders?.();

      const completion = await openai.chat.completions.create({
        model: OPENAI_MODEL,
        temperature: 0.6,
        max_tokens: 320,
        stream: true,
        messages: chatMessages,
      });

      for await (const chunk of completion) {
        const content = chunk.choices[0]?.delta?.content;
        if (content) {
          res.write(`data: ${JSON.stringify({ content })}\n\n`);
        }
      }
      res.write("data: [DONE]\n\n");
      res.end();
      return;
    }

    const response = await openai.chat.completions.create({
      model: OPENAI_MODEL,
      temperature: 0.6,
      max_tokens: 320,
      messages: chatMessages,
    });

    const reply = response.choices[0]?.message?.content?.trim();
    if (!reply) throw new Error("Empty AI response");
    res.json({ reply });
  } catch (e) {
    console.error("wellness-chat error:", e);
    if (!res.headersSent) {
      res.status(500).json({ error: e instanceof Error ? e.message : "Unknown error" });
    }
  }
});

app.post("/functions/v1/generate-quiz", async (req, res) => {
  try {
    if (!process.env.OPENAI_API_KEY) {
      throw new Error("OPENAI_API_KEY not configured");
    }

    const { roundNumber = 1 } = req.body;

    const quiz = await chatWithTool(
      OPENAI_MODEL,
      "Generate one fun trivia question for Bangladeshi university students. Keep question and options short.",
      `Round ${roundNumber}: one multiple-choice trivia question, 4 options.`,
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
      0.8,
      280,
    );

    if (!quiz.question || !Array.isArray(quiz.options) || quiz.options.length !== 4) {
      throw new Error("Invalid quiz format");
    }

    res.json(quiz);
  } catch (e) {
    console.error("generate-quiz error:", e);
    const fallbackQuestions = [
      { question: "What is the capital of Bangladesh?", options: ["Chittagong", "Dhaka", "Sylhet", "Khulna"], correctIndex: 1, difficulty: "easy" },
      { question: "Who painted the Mona Lisa?", options: ["Van Gogh", "Picasso", "Da Vinci", "Monet"], correctIndex: 2, difficulty: "easy" },
      { question: "In what year did Bangladesh gain independence?", options: ["1947", "1952", "1971", "1975"], correctIndex: 2, difficulty: "easy" },
    ];
    res.json(fallbackQuestions[Math.floor(Math.random() * fallbackQuestions.length)]);
  }
});

app.post("/functions/v1/generate-draw-word", async (req, res) => {
  const FALLBACK_WORDS = ["Sun", "Tree", "Heart", "Moon", "Flower", "Rain", "Star", "Cloud", "House", "Cat"];

  try {
    if (!process.env.OPENAI_API_KEY) {
      throw new Error("OPENAI_API_KEY not configured");
    }

    const count = Math.min(Math.max(Number(req.body?.count) || 5, 1), 15);
    const cached = takeCachedDrawWords(count);
    if (cached) {
      res.json({ words: cached });
      return;
    }

    const batchSize = Math.max(count, 12);
    const result = await chatWithTool<{ words: string[] }>(
      OPENAI_MODEL,
      "Generate simple, drawable nouns for a Draw & Guess game. One or two words each.",
      `Return ${batchSize} unique drawing words.`,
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
      0.9,
      120,
    );

    if (!Array.isArray(result.words) || result.words.length === 0) {
      throw new Error("Invalid words");
    }

    const words = result.words;
    if (words.length > count) {
      storeDrawWords(words.slice(count));
    }
    res.json({ words: words.slice(0, count) });
  } catch (e) {
    console.error("generate-draw-word error:", e);
    const shuffled = [...FALLBACK_WORDS].sort(() => Math.random() - 0.5);
    res.json({ words: shuffled.slice(0, 5) });
  }
});

app.post("/functions/v1/send-risk-alert", async (req, res) => {
  try {
    const { alertId, userName, userEmail, userPhotoUrl, riskLevel, trustedEmail, entryDate } = req.body;

    if (!trustedEmail) {
      res.status(400).json({ error: "trustedEmail is required" });
      return;
    }

    const result = await sendWellnessAlert({
      alertId,
      userName,
      userEmail,
      userPhotoUrl,
      riskLevel,
      trustedEmail,
      entryDate,
    });

    if (!result.success) {
      res.status(400).json({ error: result.error || "Could not send wellness alert" });
      return;
    }

    res.json({
      success: true,
      method: result.method,
      sentTo: trustedEmail,
      message:
        result.method === "logged"
          ? `SMTP unavailable. Alert logged for wellness contact: ${trustedEmail}`
          : `Wellness alert emailed to ${trustedEmail}`,
    });
  } catch (e) {
    console.error("send-risk-alert error:", e);
    res.status(500).json({ error: e instanceof Error ? e.message : "Unknown error" });
  }
});

app.post("/functions/v1/weekly-reflection", requireOpenAI, async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader) {
      res.status(401).json({ error: "No authorization header" });
      return;
    }

    const supabase = createUserClient(authHeader);
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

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
      res.json({
        summary: "You haven't written any journal entries this week. Start journaling to receive personalized weekly reflections!",
        hasEntries: false,
      });
      return;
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
      OPENAI_MODEL,
      "Compassionate wellness companion for a Bangladeshi university student. Brief, supportive weekly reflection in English.",
      `Past week (${entries.length} entries): ${JSON.stringify(moodData)}`,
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
      450,
    );

    const moodCounts: Record<string, number> = {};
    let totalSentiment = 0;
    moodData.forEach((m) => {
      moodCounts[m.mood] = (moodCounts[m.mood] || 0) + 1;
      totalSentiment += m.sentiment;
    });

    res.json({
      ...reflection,
      hasEntries: true,
      stats: {
        totalEntries: entries.length,
        dominantMood: Object.entries(moodCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || "neutral",
        avgSentiment: Math.round((totalSentiment / moodData.length) * 100) / 100,
        moodBreakdown: moodCounts,
      },
    });
  } catch (e) {
    console.error("weekly-reflection error:", e);
    res.status(500).json({ error: e instanceof Error ? e.message : "Unknown error" });
  }
});

app.post("/functions/v1/delete-user", async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader) {
      res.status(401).json({ error: "No authorization header" });
      return;
    }

    const supabaseUser = createUserClient(authHeader);
    const { data: { user: callerUser }, error: userError } = await supabaseUser.auth.getUser();
    if (userError || !callerUser) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    const supabaseAdmin = createAdminClient();
    const { data: callerRoles } = await supabaseAdmin.from("user_roles").select("role").eq("user_id", callerUser.id);
    const isAdmin = callerRoles?.some((r) => r.role === "admin" || r.role === "super_admin");
    if (!isAdmin) {
      res.status(403).json({ error: "Only admins can delete users" });
      return;
    }

    const { userId } = req.body;
    if (!userId) {
      res.status(400).json({ error: "User ID is required" });
      return;
    }

    const { data: targetRoles } = await supabaseAdmin.from("user_roles").select("role").eq("user_id", userId);
    if (targetRoles?.some((r) => r.role === "super_admin")) {
      res.status(400).json({ error: "Cannot delete super admin accounts" });
      return;
    }

    await supabaseAdmin.from("alerts").delete().eq("user_id", userId);

    const { data: entries } = await supabaseAdmin.from("journal_entries").select("id").eq("user_id", userId);
    if (entries && entries.length > 0) {
      const entryIds = entries.map((e) => e.id);
      await supabaseAdmin.from("mood_analysis_results").delete().in("journal_entry_id", entryIds);
      await supabaseAdmin.from("journal_images").delete().in("journal_entry_id", entryIds);
    }

    await supabaseAdmin.from("journal_entries").delete().eq("user_id", userId);

    const { data: matches } = await supabaseAdmin.from("matches").select("id").or(`user1_id.eq.${userId},user2_id.eq.${userId}`);
    if (matches && matches.length > 0) {
      const matchIds = matches.map((m) => m.id);
      await supabaseAdmin.from("match_messages").delete().in("match_id", matchIds);
      await supabaseAdmin.from("game_sessions").delete().in("match_id", matchIds);
      await supabaseAdmin.from("game_invites").delete().in("match_id", matchIds);
      await supabaseAdmin.from("chat_reports").delete().in("match_id", matchIds);
      await supabaseAdmin.from("matches").delete().in("id", matchIds);
    }

    await supabaseAdmin.from("saved_quotes").delete().eq("user_id", userId);
    await supabaseAdmin.from("streaks").delete().eq("user_id", userId);
    await supabaseAdmin.from("trusted_contacts").delete().eq("user_id", userId);
    await supabaseAdmin.from("user_roles").delete().eq("user_id", userId);
    await supabaseAdmin.from("profiles").delete().eq("user_id", userId);
    await supabaseAdmin.from("match_queue").delete().eq("user_id", userId);

    const { error: deleteError } = await supabaseAdmin.auth.admin.deleteUser(userId);
    if (deleteError) throw new Error(`Failed to delete user: ${deleteError.message}`);

    res.json({ success: true });
  } catch (e) {
    console.error("delete-user error:", e);
    res.status(400).json({ error: e instanceof Error ? e.message : "Unknown error" });
  }
});


app.post("/functions/v1/send-clinical-alert", handleSendClinicalAlert);

/** Server-side signup — auto-confirms email (avoids Supabase built-in email rate limits). */
app.post("/auth/register", handleRegisterUser);
app.get("/auth/validate-doctor-email", handleValidateDoctorEmail);

/** Super Admin doctor list (service role — avoids RLS recursion on doctors table). */
app.get("/admin/doctors", handleAdminListDoctors);
app.get("/admin/patients", handleAdminListPatients);
app.post("/admin/doctors/:id/approve", handleAdminApproveDoctor);
app.post("/admin/doctors/:id/suspend", handleAdminSuspendDoctor);
app.post("/admin/doctors/:id/reject", handleAdminRejectDoctor);
app.post("/admin/doctors/:id/reinstate", handleAdminReinstateDoctor);
app.get("/admin/admins", handleAdminListAdmins);
app.post("/admin/admins/:userId/approve", handleAdminApproveAdmin);
app.post("/admin/admins/:userId/reject", handleAdminRejectAdmin);
app.post("/admin/admins/:userId/promote", handleAdminPromoteAdmin);
app.get("/doctor/me", handleDoctorMe);
app.get("/doctor/patients", handleDoctorPatients);
app.get("/doctor/dashboard/stats", handleDoctorDashboardStats);
app.get("/patient/me", handlePatientMe);
app.patch("/patient/me", handleUpdatePatientMe);
app.get("/patient/check-in/today", handlePatientCheckInToday);
app.post("/patient/check-in", handlePatientClinicalCheckIn);
app.get("/doctor/patients/:id/check-in-summary", handleDoctorCheckInSummary);
app.get("/patient/dashboard", handlePatientDashboard);
app.get("/patient/analytics", handlePatientAnalytics);
app.get("/patient/assessments", handlePatientAssessments);
app.get("/patient/assessments/:assessmentId/result", handlePatientAssessmentResult);
app.get("/patient/assessments/:assessmentId", handlePatientAssessmentDetail);
app.post("/patient/assessments/:assessmentId/start", handlePatientAssessmentStart);
app.post("/patient/assessments/:assessmentId/submit", handlePatientAssessmentSubmit);
app.get("/patient/doctor-messages", handlePatientDoctorMessages);
app.post("/patient/doctor-messages", handlePatientDoctorMessageReply);
app.get("/doctor/patients/:patientId/messages", handleDoctorPatientMessagesList);
app.post("/doctor/patients/:patientId/messages", handleDoctorPatientMessageSend);
app.get("/patient/medications", handlePatientMedications);
app.post("/patient/medications/:medicationId/log", handlePatientMedicationLog);
app.post("/patient/crisis-alert", handlePatientCrisisAlert);
app.get("/doctor/patients/:patientId/clinical-data", handleDoctorPatientClinicalData);
app.post("/doctor/patients/:patientId/medications", handleDoctorPrescribeMedication);
app.get("/doctor/patients/:patientId/report-data", handleDoctorPatientReportData);
app.get("/doctor/patients/:patientId/analytics", handleDoctorPatientAnalytics);
app.get("/doctor/patients/:patientId/timeline", handleDoctorPatientTimeline);
app.get("/doctor/recommendations/pending", handleDoctorRecommendationsPending);
app.get("/doctor/assessments", handleDoctorListAssessments);
app.get("/doctor/assessments/templates", handleDoctorAssessmentTemplates);
app.get("/doctor/assessments/analytics", handleDoctorAssessmentAnalytics);
app.get("/doctor/assessments/pending-reviews", handleDoctorPendingAssessmentReviews);
app.get("/doctor/assessments/custom-templates", handleDoctorListCustomTemplates);
app.get("/doctor/assessments/:assessmentId", handleDoctorAssessmentDetail);
app.post("/doctor/assessments/assign", handleDoctorAssignAssessment);
app.post("/doctor/assessments/create", handleDoctorCreateAssessment);
app.post("/doctor/assessments/:assessmentId/review", handleDoctorAssessmentReview);
app.post("/doctor/assessments/custom-templates", handleDoctorCreateCustomTemplate);
app.get("/doctor/patients/:patientId/assessments/history", handleDoctorPatientAssessmentHistory);
app.get("/doctor/crisis-alerts", handleDoctorListCrisisAlerts);
app.patch("/doctor/crisis-alerts/:id", handleDoctorUpdateCrisisAlert);
app.get("/doctor/early-warnings", handleDoctorListEarlyWarnings);
app.patch("/doctor/early-warnings/:id", handleDoctorUpdateEarlyWarning);
app.post("/doctor/patients/:patientId/evaluate-recommendations", handleDoctorEvaluateRecommendations);
app.post("/doctor/patients/link", handleDoctorLinkPatient);
app.post("/doctor/recommendations/:id/approve", handleApproveRecommendation);
app.post("/doctor/recommendations/:id/reject", handleRejectRecommendation);
app.post("/doctor/recommendations/:id/defer", handleDeferRecommendation);
app.post("/patient/ai-recommendations/evaluate", handlePatientAiRecommendations);

app.post("/functions/v1/compute-wellness-score", handleComputeWellnessScore);
app.post("/functions/v1/clinical-weekly-summary", handleClinicalWeeklySummary);
app.post("/functions/v1/compute-early-warnings", handleComputeEarlyWarnings);
app.post("/functions/v1/generate-clinical-report", handleGenerateClinicalReport);
app.post("/functions/v1/assessment-recommend", handleAssessmentRecommend);
app.get("/clinic/analytics", handleClinicAnalytics);
app.get("/patient/notifications", handlePatientNotifications);
app.get("/doctor/notifications", handleDoctorNotifications);
app.get("/admin/notifications", handleAdminNotifications);
app.get("/admin/system-health", handleAdminSystemHealth);

app.listen(PORT, "127.0.0.1", () => {
  console.log(`API server running at http://127.0.0.1:${PORT}`);
  console.log(`Health check: http://127.0.0.1:${PORT}/health`);
  console.log(`Via Vite proxy: http://localhost:8090/local-api/health`);
  if (!process.env.OPENAI_API_KEY) console.warn("⚠ OPENAI_API_KEY not set — AI features use fallbacks or will fail");
  if (!process.env.RESEND_API_KEY && !process.env.SMTP_HOST) {
    console.warn("⚠ No email provider — wellness alerts will be logged to server/logs/wellness-alerts.log");
  } else if (!process.env.SMTP_HOST) {
    console.warn("⚠ Resend free tier only emails YOUR verified address — add Gmail SMTP to email wellness contacts");
  }
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) console.warn("⚠ SUPABASE_SERVICE_ROLE_KEY not set — admin delete-user needs this");
});
