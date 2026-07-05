import type { Request, Response } from "express";
import { createAdminClient } from "../lib/supabase";
import { requireApprovedDoctor, requirePatientUser } from "../lib/authHelpers";
import { ensurePatientRecord } from "../lib/patientHelpers";

export type NotificationItem = {
  id: string;
  type: string;
  title: string;
  message: string;
  link: string;
  read: boolean;
  created_at: string;
};

const ASSESSMENT_LABELS: Record<string, string> = {
  phq9: "PHQ-9 Depression Screening",
  gad7: "GAD-7 Anxiety Screening",
  sleep: "Sleep Quality Assessment",
  stress: "Stress Assessment",
  burnout: "Burnout Assessment",
};

function daysAgoIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString();
}

function daysAheadIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString();
}

async function requireAdminUser(req: Request) {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith("Bearer ")) {
    return { ok: false as const, status: 401, error: "Unauthorized" };
  }

  const admin = createAdminClient();
  const token = authHeader.slice(7);
  const { data: userData, error: userError } = await admin.auth.getUser(token);
  if (userError || !userData.user) {
    return { ok: false as const, status: 401, error: "Invalid session" };
  }

  const email = userData.user.email?.toLowerCase() ?? "";
  const { data: roleRow } = await admin.from("user_roles").select("role").eq("user_id", userData.user.id).maybeSingle();
  const role = roleRow?.role ?? "";
  const isAdmin = role === "admin" || role === "super_admin" || email === "incognitoshimul@gmail.com";

  if (!isAdmin) {
    return { ok: false as const, status: 403, error: "Admin access only" };
  }

  return { ok: true as const, admin, user: userData.user };
}

function sortNotifications(items: NotificationItem[]): NotificationItem[] {
  return items.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
}

/** GET /patient/notifications */
export async function handlePatientNotifications(req: Request, res: Response) {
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

    const since7d = daysAgoIso(7);
    const dueWithin3d = daysAheadIso(3);
    const notifications: NotificationItem[] = [];

    const { data: newAssessments } = await auth.admin
      .from("assessments")
      .select("id, title, assessment_type, status, deadline, created_at")
      .eq("patient_id", patient.id)
      .in("status", ["pending", "in_progress"])
      .gte("created_at", since7d)
      .order("created_at", { ascending: false })
      .limit(20);

    for (const a of newAssessments ?? []) {
      const label = a.title || ASSESSMENT_LABELS[a.assessment_type] || "Clinical assessment";
      notifications.push({
        id: `assessment-new-${a.id}`,
        type: "assessment_assigned",
        title: "New assessment assigned",
        message: `Your doctor assigned ${label}. Complete it when you're ready.`,
        link: `/patient/assessments`,
        read: false,
        created_at: a.created_at,
      });
    }

    const { data: dueAssessments } = await auth.admin
      .from("assessments")
      .select("id, title, assessment_type, deadline, created_at")
      .eq("patient_id", patient.id)
      .in("status", ["pending", "in_progress"])
      .not("deadline", "is", null)
      .lte("deadline", dueWithin3d)
      .order("deadline", { ascending: true })
      .limit(10);

    for (const a of dueAssessments ?? []) {
      const label = a.title || ASSESSMENT_LABELS[a.assessment_type] || "Clinical assessment";
      const dueDate = new Date(a.deadline!).toLocaleDateString("en", { month: "short", day: "numeric" });
      notifications.push({
        id: `assessment-due-${a.id}`,
        type: "assessment_due",
        title: "Assessment due soon",
        message: `${label} is due by ${dueDate}.`,
        link: `/patient/assessments`,
        read: false,
        created_at: a.deadline!,
      });
    }

    const { data: crisisUpdates } = await auth.admin
      .from("crisis_alerts")
      .select("id, status, risk_level, summary, created_at, resolved_at, notified_at")
      .eq("patient_id", patient.id)
      .in("status", ["acknowledged", "resolved"])
      .gte("created_at", since7d)
      .order("created_at", { ascending: false })
      .limit(10);

    for (const alert of crisisUpdates ?? []) {
      const isResolved = alert.status === "resolved";
      notifications.push({
        id: `crisis-followup-${alert.id}`,
        type: "wellness_followup",
        title: isResolved ? "Wellness alert reviewed" : "Care team responded",
        message: isResolved
          ? "Your care team has reviewed your recent wellness alert and marked it resolved."
          : "Your care team has acknowledged your recent wellness alert and may follow up with you.",
        link: "/patient/dashboard",
        read: false,
        created_at: alert.resolved_at ?? alert.notified_at ?? alert.created_at,
      });
    }

    const { data: doctorLink } = await auth.admin
      .from("doctor_patient_relationships")
      .select("id, created_at, doctors(name, clinic_name)")
      .eq("patient_id", patient.id)
      .eq("status", "active")
      .gte("created_at", since7d)
      .order("created_at", { ascending: false })
      .limit(3);

    for (const rel of doctorLink ?? []) {
      const doc = rel.doctors as { name?: string; clinic_name?: string } | null;
      const docName = doc?.name || doc?.clinic_name || "A clinician";
      notifications.push({
        id: `doctor-linked-${rel.id}`,
        type: "doctor_linked",
        title: "Doctor linked to your care",
        message: `${docName} is now connected to your profile.`,
        link: "/patient/profile",
        read: false,
        created_at: rel.created_at,
      });
    }

    const { data: doctorMessages, error: doctorMessagesError } = await auth.admin
      .from("doctor_patient_messages")
      .select("id, body, created_at, doctors(name, clinic_name)")
      .eq("patient_id", patient.id)
      .eq("sender_role", "doctor")
      .gte("created_at", since7d)
      .order("created_at", { ascending: false })
      .limit(15);

    if (!doctorMessagesError) {
      for (const msg of doctorMessages ?? []) {
      const doc = msg.doctors as { name?: string; clinic_name?: string } | null;
      const docName = doc?.name || doc?.clinic_name || "Your doctor";
      const preview = msg.body.length > 80 ? `${msg.body.slice(0, 80)}…` : msg.body;
      notifications.push({
        id: `doctor-message-${msg.id}`,
        type: "doctor_message",
        title: "Message from your doctor",
        message: `${docName}: ${preview}`,
        link: "/patient/messages",
        read: false,
        created_at: msg.created_at,
      });
      }
    }

    res.json({ notifications: sortNotifications(notifications) });
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : "Failed to load notifications" });
  }
}

/** GET /doctor/notifications */
export async function handleDoctorNotifications(req: Request, res: Response) {
  try {
    const auth = await requireApprovedDoctor(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }

    const since7d = daysAgoIso(7);
    const notifications: NotificationItem[] = [];

    const { data: crisisAlerts } = await auth.admin
      .from("crisis_alerts")
      .select("id, risk_level, status, summary, created_at, patients(patient_id, name)")
      .eq("doctor_id", auth.doctor.id)
      .in("risk_level", ["high", "critical"])
      .in("status", ["pending", "sent"])
      .gte("created_at", since7d)
      .order("created_at", { ascending: false })
      .limit(20);

    for (const alert of crisisAlerts ?? []) {
      const patient = alert.patients as { patient_id?: string; name?: string } | null;
      const patientLabel = patient?.name || patient?.patient_id || "A patient";
      notifications.push({
        id: `crisis-${alert.id}`,
        type: "crisis_alert",
        title: `${alert.risk_level === "critical" ? "Critical" : "High"} crisis alert`,
        message: `${patientLabel}: ${alert.summary || "Immediate review recommended."}`,
        link: "/doctor/alerts",
        read: false,
        created_at: alert.created_at,
      });
    }

    const { data: rels } = await auth.admin
      .from("doctor_patient_relationships")
      .select("patient_id")
      .eq("doctor_id", auth.doctor.id)
      .eq("status", "active");

    const patientIds = (rels ?? []).map((r) => r.patient_id);

    if (patientIds.length) {
      const { data: pendingRecs } = await auth.admin
        .from("ai_recommendations")
        .select("id, recommended_assessment_type, reason, created_at, patients(patient_id, name)")
        .in("patient_id", patientIds)
        .in("status", ["pending_approval", "pending"])
        .order("created_at", { ascending: false })
        .limit(15);

      for (const rec of pendingRecs ?? []) {
        const patient = rec.patients as { patient_id?: string; name?: string } | null;
        const patientLabel = patient?.name || patient?.patient_id || "Patient";
        const assessmentLabel = ASSESSMENT_LABELS[rec.recommended_assessment_type] || rec.recommended_assessment_type;
        notifications.push({
          id: `ai-rec-${rec.id}`,
          type: "ai_recommendation",
          title: "AI recommendation awaiting review",
          message: `${patientLabel}: Suggested ${assessmentLabel}. ${rec.reason?.slice(0, 80) || ""}`.trim(),
          link: "/doctor/recommendations",
          read: false,
          created_at: rec.created_at,
        });
      }
    }

    const { data: completedAssessments } = await auth.admin
      .from("assessments")
      .select("id, title, assessment_type, score, completed_at, patients(patient_id, name)")
      .eq("assigned_by", auth.doctor.id)
      .eq("status", "completed")
      .gte("completed_at", since7d)
      .order("completed_at", { ascending: false })
      .limit(15);

    for (const a of completedAssessments ?? []) {
      const patient = a.patients as { patient_id?: string; name?: string } | null;
      const patientLabel = patient?.name || patient?.patient_id || "Patient";
      const label = a.title || ASSESSMENT_LABELS[a.assessment_type] || "Assessment";
      notifications.push({
        id: `assessment-done-${a.id}`,
        type: "assessment_completed",
        title: "Assessment results ready",
        message: `${patientLabel} completed ${label}${a.score != null ? ` (score: ${a.score})` : ""}.`,
        link: `/doctor/assessments/${a.id}`,
        read: false,
        created_at: a.completed_at!,
      });
    }

    const { data: warnings } = await auth.admin
      .from("early_warnings")
      .select("id, title, severity, description, created_at, patients(patient_id, name)")
      .eq("doctor_id", auth.doctor.id)
      .eq("status", "active")
      .order("created_at", { ascending: false })
      .limit(15);

    for (const w of warnings ?? []) {
      const patient = w.patients as { patient_id?: string; name?: string } | null;
      const patientLabel = patient?.name || patient?.patient_id || "Patient";
      notifications.push({
        id: `early-warning-${w.id}`,
        type: "early_warning",
        title: `${w.severity === "high" ? "High" : "Active"} early warning`,
        message: `${patientLabel}: ${w.title}${w.description ? ` — ${w.description.slice(0, 60)}` : ""}`,
        link: "/doctor/early-warnings",
        read: false,
        created_at: w.created_at,
      });
    }

    const { data: patientReplies } = await auth.admin
      .from("doctor_patient_messages")
      .select("id, body, created_at, patient_id, patients(patient_id, name)")
      .eq("doctor_id", auth.doctor.id)
      .eq("sender_role", "patient")
      .gte("created_at", since7d)
      .order("created_at", { ascending: false })
      .limit(15);

    for (const msg of patientReplies ?? []) {
      const patient = msg.patients as { patient_id?: string; name?: string } | null;
      const patientLabel = patient?.name || patient?.patient_id || "Patient";
      const preview = msg.body.length > 80 ? `${msg.body.slice(0, 80)}…` : msg.body;
      notifications.push({
        id: `patient-message-${msg.id}`,
        type: "patient_message",
        title: "Patient message",
        message: `${patientLabel}: ${preview}`,
        link: `/doctor/patients/${msg.patient_id}`,
        read: false,
        created_at: msg.created_at,
      });
    }

    const { data: newPatients } = await auth.admin
      .from("doctor_patient_relationships")
      .select("id, created_at, patients(patient_id, name)")
      .eq("doctor_id", auth.doctor.id)
      .eq("status", "active")
      .gte("created_at", since7d)
      .order("created_at", { ascending: false })
      .limit(10);

    for (const rel of newPatients ?? []) {
      const patient = rel.patients as { patient_id?: string; name?: string } | null;
      const patientLabel = patient?.name || patient?.patient_id || "New patient";
      notifications.push({
        id: `patient-linked-${rel.id}`,
        type: "patient_linked",
        title: "New patient linked",
        message: `${patientLabel} has been linked to your care panel.`,
        link: "/doctor/patients",
        read: false,
        created_at: rel.created_at,
      });
    }

    res.json({ notifications: sortNotifications(notifications) });
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : "Failed to load notifications" });
  }
}

/** GET /admin/notifications */
export async function handleAdminNotifications(req: Request, res: Response) {
  try {
    const auth = await requireAdminUser(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }

    const since7d = daysAgoIso(7);
    const notifications: NotificationItem[] = [];

    const { data: pendingDoctors } = await auth.admin
      .from("doctors")
      .select("id, name, email, clinic_name, created_at")
      .eq("status", "pending")
      .order("created_at", { ascending: false })
      .limit(20);

    for (const doc of pendingDoctors ?? []) {
      const label = doc.name || doc.clinic_name || doc.email || "New doctor";
      notifications.push({
        id: `doctor-pending-${doc.id}`,
        type: "doctor_pending",
        title: "Doctor pending approval",
        message: `${label} is awaiting platform approval.`,
        link: "/admin/doctors",
        read: false,
        created_at: doc.created_at,
      });
    }

    const { data: recentDoctors } = await auth.admin
      .from("doctors")
      .select("id, name, email, clinic_name, status, created_at")
      .gte("created_at", since7d)
      .order("created_at", { ascending: false })
      .limit(10);

    for (const doc of recentDoctors ?? []) {
      if (doc.status !== "pending") continue;
      notifications.push({
        id: `doctor-register-${doc.id}`,
        type: "doctor_registration",
        title: "New doctor registration",
        message: `${doc.name || doc.email || "A clinician"} registered this week.`,
        link: "/admin/doctors",
        read: false,
        created_at: doc.created_at,
      });
    }

    const { data: adminRoles } = await auth.admin.from("user_roles").select("user_id").eq("role", "admin");
    const adminIds = (adminRoles ?? []).map((r) => r.user_id);
    if (adminIds.length) {
      const { data: pendingAdmins } = await auth.admin
        .from("profiles")
        .select("user_id, full_name, email, created_at")
        .in("user_id", adminIds)
        .eq("approval_status", "pending")
        .order("created_at", { ascending: false })
        .limit(20);

      for (const adminProfile of pendingAdmins ?? []) {
        const label = adminProfile.full_name || adminProfile.email || "New admin";
        notifications.push({
          id: `admin-pending-${adminProfile.user_id}`,
          type: "admin_pending",
          title: "Admin pending approval",
          message: `${label} is awaiting platform approval.`,
          link: "/admin/admins",
          read: false,
          created_at: adminProfile.created_at,
        });
      }
    }

    const seen = new Set<string>();
    const deduped = notifications.filter((n) => {
      if (seen.has(n.id)) return false;
      seen.add(n.id);
      return true;
    });

    res.json({ notifications: sortNotifications(deduped) });
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : "Failed to load notifications" });
  }
}
