import type { Request, Response } from "express";
import { computeAssessmentScore, getAssessmentQuestions } from "../lib/assessmentHelpers";
import {
  ASSESSMENT_TEMPLATE_META,
  ASSESSMENT_TYPE_LABELS,
  displayStatus,
  doctorDisplayName,
  getMaxScore,
  isAssignableStandardType,
  lookupActiveTemplate,
  normalizeAssessmentDeadline,
  patientHasOpenAssessment,
  dedupeCompletedAssessmentsForDisplay,
} from "../lib/assessmentMetadata";
import { generateAssessmentSummary } from "../lib/assessmentSummary";
import { doctorHasPatient, requireApprovedDoctor, requirePatientUser } from "../lib/authHelpers";
import { ensurePatientRecord } from "../lib/patientHelpers";

type AdminClient = ReturnType<typeof import("../lib/supabase").createAdminClient>;

const PENDING_REC_STATUSES = ["pending_approval", "pending"];

async function loadCustomTemplateQuestions(admin: AdminClient, templateId: string, doctorId: string) {
  const { data } = await admin
    .from("doctor_custom_templates")
    .select("questions, name, purpose")
    .eq("id", templateId)
    .eq("doctor_id", doctorId)
    .maybeSingle();
  if (!data) return null;
  const questions = Array.isArray(data.questions) ? (data.questions as string[]) : [];
  return { questions, name: data.name as string, purpose: data.purpose as string | null };
}

async function insertCustomQuestions(admin: AdminClient, assessmentId: string, questions: string[]) {
  if (!questions.length) return;
  await admin.from("assessment_questions").insert(
    questions.map((q, i) => ({
      assessment_id: assessmentId,
      question_text: q,
      question_order: i,
    })),
  );
}

/** GET /doctor/assessments/templates */
export async function handleDoctorAssessmentTemplates(req: Request, res: Response) {
  try {
    const auth = await requireApprovedDoctor(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }

    const { data: dbTemplates } = await auth.admin
      .from("assessment_templates")
      .select("*")
      .eq("active", true)
      .order("title");

    const { data: customTemplates } = await auth.admin
      .from("doctor_custom_templates")
      .select("*")
      .eq("doctor_id", auth.doctor.id)
      .order("created_at", { ascending: false });

    const standard = (dbTemplates ?? [])
      .filter((t) => t.assessment_type !== "custom")
      .map((t) => {
      const meta = ASSESSMENT_TEMPLATE_META[t.assessment_type];
      return {
        ...t,
        category: t.category ?? meta?.category ?? "General",
        estimated_minutes: t.estimated_minutes ?? meta?.estimated_minutes ?? 5,
        purpose: t.purpose ?? meta?.purpose ?? t.description,
        question_count: t.question_count ?? meta?.question_count ?? 0,
        title: t.title ?? meta?.title ?? t.assessment_type,
      };
    });

    res.json({
      templates: standard,
      customTemplates: (customTemplates ?? []).map((ct) => ({
        ...ct,
        assessment_type: "custom",
        category: "Custom",
        question_count: Array.isArray(ct.questions) ? (ct.questions as string[]).length : 0,
        estimated_minutes: ct.estimated_minutes ?? 5,
        purpose: ct.purpose ?? "Custom doctor-defined assessment",
      })),
    });
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : "Failed to load templates" });
  }
}

/** POST /doctor/assessments/assign — enhanced assignment */
export async function handleDoctorAssignAssessment(req: Request, res: Response) {
  try {
    const auth = await requireApprovedDoctor(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }

    const patientId = String(req.body?.patient_id ?? "").trim();
    const assessmentType = String(req.body?.assessment_type ?? req.body?.assessmentType ?? "").trim();
    const customTemplateId = req.body?.custom_template_id ? String(req.body.custom_template_id) : null;
    const standardTemplateId = req.body?.template_id ? String(req.body.template_id) : null;
    const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
    const patientMessage = typeof req.body?.message === "string" ? req.body.message.trim() : "";
    const description = typeof req.body?.description === "string" ? req.body.description.trim() : "";
    const deadline = normalizeAssessmentDeadline(
      req.body?.due_date ?? req.body?.deadline ? String(req.body.due_date ?? req.body.deadline) : null,
    );
    const priority = ["high", "medium", "low"].includes(req.body?.priority) ? req.body.priority : "medium";

    if (!patientId) {
      res.status(400).json({ error: "patient_id required" });
      return;
    }

    const isCustom = assessmentType === "custom" || Boolean(customTemplateId);
    let resolvedType = assessmentType || "custom";

    if (standardTemplateId && !isCustom) {
      const dbTemplate = await lookupActiveTemplate(auth.admin, { templateId: standardTemplateId });
      if (!dbTemplate) {
        res.status(400).json({ error: "Assessment template not found" });
        return;
      }
      resolvedType = dbTemplate.assessment_type;
    }

    if (!isCustom && !resolvedType) {
      res.status(400).json({ error: "assessment_type or template_id required" });
      return;
    }

    if (!isCustom && !(await isAssignableStandardType(auth.admin, resolvedType))) {
      res.status(400).json({ error: "Invalid assessment_type" });
      return;
    }

    const allowed = await doctorHasPatient(auth.admin, auth.doctor.id, patientId);
    if (!allowed) {
      res.status(403).json({ error: "Patient not assigned to you" });
      return;
    }

    if (!isCustom && await patientHasOpenAssessment(auth.admin, patientId, resolvedType)) {
      res.status(409).json({ error: "Patient already has an open assessment of this type" });
      return;
    }

    let resolvedTitle = title;
    let customQuestions: string[] | null = null;
    let templateId: string | null = customTemplateId;

    if (isCustom && customTemplateId) {
      const custom = await loadCustomTemplateQuestions(auth.admin, customTemplateId, auth.doctor.id);
      if (!custom) {
        res.status(404).json({ error: "Custom template not found" });
        return;
      }
      resolvedType = "custom";
      customQuestions = custom.questions;
      resolvedTitle = resolvedTitle || custom.name;
    } else if (isCustom && Array.isArray(req.body?.questions) && req.body.questions.length) {
      customQuestions = req.body.questions.map((q: unknown) => String(q).trim()).filter(Boolean);
      resolvedType = "custom";
      resolvedTitle = resolvedTitle || "Custom Assessment";
    } else if (!isCustom) {
      const dbTemplate = await lookupActiveTemplate(auth.admin, {
        assessmentType: resolvedType,
        templateId: standardTemplateId,
      });
      if (dbTemplate?.title) {
        resolvedTitle = resolvedTitle || dbTemplate.title;
      }
    }

    const assessmentRow: Record<string, unknown> = {
      patient_id: patientId,
      assigned_by: auth.doctor.id,
      assessment_type: resolvedType,
      title: resolvedTitle || ASSESSMENT_TYPE_LABELS[resolvedType] || resolvedType.toUpperCase(),
      status: "pending",
      priority,
      max_score: getMaxScore(resolvedType, customQuestions?.length),
    };
    if (patientMessage) assessmentRow.patient_message = patientMessage;
    if (description) assessmentRow.description = description;
    if (deadline) assessmentRow.deadline = deadline;
    if (templateId) assessmentRow.custom_template_id = templateId;

    const { data: assessment, error } = await auth.admin
      .from("assessments")
      .insert(assessmentRow)
      .select("*, patients(id, patient_id, name, email)")
      .single();

    if (error) {
      res.status(400).json({ error: error.message });
      return;
    }

    if (customQuestions?.length) {
      await insertCustomQuestions(auth.admin, assessment.id, customQuestions);
    }

    res.json({ assessment });
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : "Failed to assign assessment" });
  }
}

/** GET /doctor/assessments/analytics */
export async function handleDoctorAssessmentAnalytics(req: Request, res: Response) {
  try {
    const auth = await requireApprovedDoctor(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }

    const { data: assessments } = await auth.admin
      .from("assessments")
      .select("id, status, score, assessment_type, completed_at, deadline, created_at")
      .eq("assigned_by", auth.doctor.id);

    const rows = assessments ?? [];
    const total = rows.length;
    const completed = rows.filter((a) => a.status === "completed");
    const pending = rows.filter((a) => a.status === "pending" || a.status === "in_progress");
    const overdue = pending.filter((a) => displayStatus(a.status, a.deadline) === "overdue");

    const weekAgo = new Date();
    weekAgo.setDate(weekAgo.getDate() - 7);
    const completedThisWeek = completed.filter(
      (a) => a.completed_at && new Date(a.completed_at) >= weekAgo,
    ).length;

    const completionRate = total > 0 ? Math.round((completed.length / total) * 100) : 0;

    const phq9Scores = completed
      .filter((a) => a.assessment_type === "phq9" && a.score != null)
      .map((a) => Number(a.score));
    const avgPhq9 =
      phq9Scores.length > 0
        ? Math.round((phq9Scores.reduce((s, v) => s + v, 0) / phq9Scores.length) * 10) / 10
        : null;

    res.json({
      completionRate,
      pendingCount: pending.length,
      overdueCount: overdue.length,
      completedThisWeek,
      averagePhq9: avgPhq9,
      totalAssigned: total,
    });
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : "Failed to load analytics" });
  }
}

/** GET /doctor/assessments/:assessmentId — result detail for doctor review */
export async function handleDoctorAssessmentDetail(req: Request, res: Response) {
  try {
    const auth = await requireApprovedDoctor(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }

    const assessmentId = req.params.assessmentId;
    const { data: assessment } = await auth.admin
      .from("assessments")
      .select("*, patients(id, patient_id, name, email)")
      .eq("id", assessmentId)
      .eq("assigned_by", auth.doctor.id)
      .maybeSingle();

    if (!assessment) {
      res.status(404).json({ error: "Assessment not found" });
      return;
    }

    const { data: history } = await auth.admin
      .from("assessments")
      .select("id, score, severity, completed_at, assessment_type")
      .eq("patient_id", assessment.patient_id)
      .eq("assessment_type", assessment.assessment_type)
      .eq("status", "completed")
      .order("completed_at", { ascending: true });

    const historyRows = history ?? [];
    const prev = historyRows.filter((h) => h.id !== assessment.id).pop();
    const trend =
      assessment.score != null && prev?.score != null
        ? Number(assessment.score) - Number(prev.score)
        : null;

    const { data: doctor } = await auth.admin
      .from("doctors")
      .select("name, email, clinic_name")
      .eq("id", auth.doctor.id)
      .maybeSingle();

    res.json({
      assessment: {
        ...assessment,
        display_status: displayStatus(assessment.status, assessment.deadline),
      },
      trend,
      history: historyRows,
      assignedByDoctor: doctorDisplayName(doctor),
    });
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : "Failed to load assessment" });
  }
}

/** POST /doctor/assessments/:assessmentId/review */
export async function handleDoctorAssessmentReview(req: Request, res: Response) {
  try {
    const auth = await requireApprovedDoctor(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }

    const assessmentId = req.params.assessmentId;
    const doctorNote = typeof req.body?.note === "string" ? req.body.note.trim() : "";

    const { data: assessment } = await auth.admin
      .from("assessments")
      .select("id")
      .eq("id", assessmentId)
      .eq("assigned_by", auth.doctor.id)
      .eq("status", "completed")
      .maybeSingle();

    if (!assessment) {
      res.status(404).json({ error: "Completed assessment not found" });
      return;
    }

    const updates: Record<string, unknown> = { reviewed_at: new Date().toISOString() };
    if (doctorNote) updates.doctor_note = doctorNote;

    await auth.admin.from("assessments").update(updates).eq("id", assessmentId);

    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : "Review failed" });
  }
}

/** GET /doctor/patients/:patientId/assessments/history */
export async function handleDoctorPatientAssessmentHistory(req: Request, res: Response) {
  try {
    const auth = await requireApprovedDoctor(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }

    const patientRecordId = req.params.patientId;
    const assessmentType = String(req.query.type ?? "phq9");

    const allowed = await doctorHasPatient(auth.admin, auth.doctor.id, patientRecordId);
    if (!allowed) {
      res.status(403).json({ error: "Patient not assigned to you" });
      return;
    }

    const { data, error } = await auth.admin
      .from("assessments")
      .select("id, score, severity, completed_at, assessment_type, title")
      .eq("patient_id", patientRecordId)
      .eq("assessment_type", assessmentType)
      .eq("status", "completed")
      .order("completed_at", { ascending: true });

    if (error) {
      res.status(400).json({ error: error.message });
      return;
    }

    res.json({ history: dedupeCompletedAssessmentsForDisplay(data ?? []) });
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : "Failed to load history" });
  }
}

/** GET /doctor/assessments/pending-reviews */
export async function handleDoctorPendingAssessmentReviews(req: Request, res: Response) {
  try {
    const auth = await requireApprovedDoctor(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }

    const { data } = await auth.admin
      .from("assessments")
      .select("*, patients(id, patient_id, name, email)")
      .eq("assigned_by", auth.doctor.id)
      .eq("status", "completed")
      .is("reviewed_at", null)
      .order("completed_at", { ascending: false })
      .limit(20);

    res.json({ assessments: data ?? [] });
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : "Failed to load pending reviews" });
  }
}

/** POST /doctor/assessments/custom-templates */
export async function handleDoctorCreateCustomTemplate(req: Request, res: Response) {
  try {
    const auth = await requireApprovedDoctor(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }

    const name = String(req.body?.name ?? "").trim();
    const purpose = typeof req.body?.purpose === "string" ? req.body.purpose.trim() : "";
    const questions = Array.isArray(req.body?.questions)
      ? req.body.questions.map((q: unknown) => String(q).trim()).filter(Boolean)
      : [];

    if (!name || questions.length < 1) {
      res.status(400).json({ error: "name and at least one question required" });
      return;
    }

    const { data, error } = await auth.admin
      .from("doctor_custom_templates")
      .insert({
        doctor_id: auth.doctor.id,
        name,
        purpose: purpose || null,
        questions,
        estimated_minutes: Math.max(3, Math.ceil(questions.length * 0.75)),
      })
      .select("*")
      .single();

    if (error) {
      res.status(400).json({ error: error.message });
      return;
    }

    res.json({ template: data });
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : "Failed to create template" });
  }
}

/** GET /doctor/assessments/custom-templates */
export async function handleDoctorListCustomTemplates(req: Request, res: Response) {
  try {
    const auth = await requireApprovedDoctor(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }

    const { data } = await auth.admin
      .from("doctor_custom_templates")
      .select("*")
      .eq("doctor_id", auth.doctor.id)
      .order("created_at", { ascending: false });

    res.json({ templates: data ?? [] });
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : "Failed to load custom templates" });
  }
}

/** POST /doctor/recommendations/:id/defer — assign later */
export async function handleDeferRecommendation(req: Request, res: Response) {
  try {
    const auth = await requireApprovedDoctor(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }

    const { data: rec } = await auth.admin
      .from("ai_recommendations")
      .select("patient_id")
      .eq("id", req.params.id)
      .maybeSingle();

    if (!rec) {
      res.status(404).json({ error: "Not found" });
      return;
    }

    const allowed = await doctorHasPatient(auth.admin, auth.doctor.id, rec.patient_id);
    if (!allowed) {
      res.status(403).json({ error: "Not your patient" });
      return;
    }

    await auth.admin
      .from("ai_recommendations")
      .update({ status: "deferred", reviewed_by: auth.doctor.id })
      .eq("id", req.params.id);

    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : "Defer failed" });
  }
}

/** GET /patient/assessments/:assessmentId/result */
export async function handlePatientAssessmentResult(req: Request, res: Response) {
  try {
    const auth = await requirePatientUser(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }

    const patient = await ensurePatientRecord(auth.admin, {
      userId: auth.user.id,
      email: auth.user.email ?? "",
    });

    const assessmentId = req.params.assessmentId;
    const { data: assessment } = await auth.admin
      .from("assessments")
      .select("*")
      .eq("id", assessmentId)
      .eq("patient_id", patient.id)
      .eq("status", "completed")
      .maybeSingle();

    if (!assessment) {
      res.status(404).json({ error: "Completed assessment not found" });
      return;
    }

    const { data: history } = await auth.admin
      .from("assessments")
      .select("id, score, severity, completed_at")
      .eq("patient_id", patient.id)
      .eq("assessment_type", assessment.assessment_type)
      .eq("status", "completed")
      .order("completed_at", { ascending: true });

    const historyRows = history ?? [];
    const idx = historyRows.findIndex((h) => h.id === assessment.id);
    const prev = idx > 0 ? historyRows[idx - 1] : null;
    const trend =
      assessment.score != null && prev?.score != null
        ? Number(assessment.score) - Number(prev.score)
        : null;

    let doctorName = "Your doctor";
    if (assessment.assigned_by) {
      const { data: doc } = await auth.admin
        .from("doctors")
        .select("name, email, clinic_name")
        .eq("id", assessment.assigned_by)
        .maybeSingle();
      doctorName = doctorDisplayName(doc);
    }

    const meta = ASSESSMENT_TEMPLATE_META[assessment.assessment_type];

    res.json({
      assessment,
      doctorName,
      purpose: meta?.purpose,
      estimatedMinutes: meta?.estimated_minutes,
      maxScore: assessment.max_score ?? getMaxScore(assessment.assessment_type),
      trend,
      history: historyRows,
    });
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : "Failed to load result" });
  }
}

export { PENDING_REC_STATUSES };
