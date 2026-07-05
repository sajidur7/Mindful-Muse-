import type { createAdminClient } from "./supabase";
import { resolvePatientDoctorId } from "./earlyWarnings";
import {
  buildWellnessCrisisSummary,
  resolvePrimaryCrisisTrigger,
} from "./crisisAlertSummaries";

type AdminClient = ReturnType<typeof createAdminClient>;

const DAY_MS = 86_400_000;

export const ACTIVE_CRISIS_ALERT_STATUSES = ["pending", "sent", "acknowledged"] as const;
const ACTIVE_ALERT_STATUSES = ACTIVE_CRISIS_ALERT_STATUSES;

const RISK_RANK: Record<string, number> = { low: 0, medium: 1, high: 2, critical: 3 };

function riskRank(level: string): number {
  return RISK_RANK[level] ?? 0;
}

/** Extract wellness score marker from summary for dedup (e.g. "score: 30/100"). */
function wellnessScoreMarker(summary: string): string | null {
  const match = summary.match(/score:\s*(\d+)\/100/i);
  return match ? `score: ${match[1]}/100` : null;
}

function wellnessAlertKey(riskLevel: string, summary: string): string {
  const marker = wellnessScoreMarker(summary);
  return marker ? `${riskLevel}:${marker}` : `${riskLevel}:${summary.trim()}`;
}

function isWellnessOnlyAlert(row: {
  journal_entry_id?: string | null;
  assessment_id?: string | null;
  summary?: string | null;
}): boolean {
  return !row.journal_entry_id && !row.assessment_id;
}

/** One wellness crisis alert per patient per risk/snapshot within 24h (any status). */
async function hasRecentDuplicateWellnessAlert(
  admin: AdminClient,
  patientId: string,
  riskLevel: string,
  summary: string,
): Promise<boolean> {
  const cutoff = new Date(Date.now() - DAY_MS).toISOString();
  const key = wellnessAlertKey(riskLevel, summary);

  const { data: recent } = await admin
    .from("crisis_alerts")
    .select("id, risk_level, summary, created_at, resolved_at")
    .eq("patient_id", patientId)
    .is("journal_entry_id", null)
    .is("assessment_id", null)
    .gte("created_at", cutoff)
    .order("created_at", { ascending: false })
    .limit(10);

  return (recent ?? []).some(
    (row) => isWellnessOnlyAlert(row) && wellnessAlertKey(row.risk_level, row.summary ?? "") === key,
  );
}

async function hasActiveCrisisAlert(admin: AdminClient, patientId: string): Promise<boolean> {
  const { data: existing } = await admin
    .from("crisis_alerts")
    .select("id")
    .eq("patient_id", patientId)
    .in("status", [...ACTIVE_ALERT_STATUSES])
    .limit(1)
    .maybeSingle();

  return Boolean(existing);
}

/** Pure check: recent resolved crisis alerts suppress wellness-based attention until risk escalates. */
export function isWellnessRiskSuppressedByResolve(
  scores: { risk_level: string; wellness_score: number },
  recentResolved: Array<{ risk_level: string; summary?: string | null }>,
): boolean {
  if (!recentResolved.length) return false;

  const currentRank = riskRank(scores.risk_level);
  const currentKey = wellnessAlertKey(scores.risk_level, `score: ${scores.wellness_score}/100`);

  for (const alert of recentResolved) {
    const resolvedRank = riskRank(alert.risk_level);
    const alertKey = wellnessAlertKey(alert.risk_level, alert.summary ?? "");

    // Doctor resolved this exact wellness snapshot — do not reopen within 24h.
    if (alertKey === currentKey) return true;

    // Still within cooldown and risk has not escalated since last resolve.
    if (currentRank <= resolvedRank) return true;
  }

  return false;
}

/** After any crisis resolve, suppress wellness-based dashboard flags until risk escalates. */
export function isWellnessAttentionSuppressedAfterResolve(
  scores: { risk_level: string; wellness_score: number },
  recentResolved: Array<{ risk_level: string; summary?: string | null }>,
): boolean {
  if (!recentResolved.length) return false;
  return isWellnessRiskSuppressedByResolve(scores, recentResolved);
}

/** Wellness alerts stay suppressed after resolve until risk escalates or cooldown expires. */
async function shouldSkipWellnessCrisisAlert(
  admin: AdminClient,
  patientId: string,
  scores: { risk_level: string; wellness_score: number },
): Promise<boolean> {
  if (await hasActiveCrisisAlert(admin, patientId)) return true;

  const cutoff = new Date(Date.now() - DAY_MS).toISOString();

  const { data: recentResolved } = await admin
    .from("crisis_alerts")
    .select("id, risk_level, summary, resolved_at")
    .eq("patient_id", patientId)
    .eq("status", "resolved")
    .is("journal_entry_id", null)
    .is("assessment_id", null)
    .gte("resolved_at", cutoff)
    .order("resolved_at", { ascending: false })
    .limit(5);

  return isWellnessRiskSuppressedByResolve(scores, recentResolved ?? []);
}

/**
 * Collapse duplicate wellness crisis alerts for assigned patients.
 * - Pending: keep newest per patient; resolve older pending duplicates.
 * - Resolved (and other non-active): keep oldest per patient+snapshot key; delete extras.
 */
async function collapseDuplicateCrisisAlerts(
  admin: AdminClient,
  doctorId: string,
  patientIds: string[],
): Promise<number> {
  if (!patientIds.length) return 0;

  const cutoff = new Date(Date.now() - DAY_MS).toISOString();
  let deleted = 0;

  const { data: pendingRows } = await admin
    .from("crisis_alerts")
    .select("id, patient_id, created_at")
    .eq("doctor_id", doctorId)
    .in("patient_id", patientIds)
    .eq("status", "pending")
    .order("created_at", { ascending: false });

  if (pendingRows?.length) {
    const seenPatients = new Set<string>();
    const duplicateIds: string[] = [];

    for (const row of pendingRows) {
      if (seenPatients.has(row.patient_id)) {
        duplicateIds.push(row.id);
      } else {
        seenPatients.add(row.patient_id);
      }
    }

    if (duplicateIds.length) {
      const now = new Date().toISOString();
      await admin
        .from("crisis_alerts")
        .update({ status: "resolved", resolved_at: now })
        .in("id", duplicateIds);
    }
  }

  const { data: wellnessRows } = await admin
    .from("crisis_alerts")
    .select("id, patient_id, risk_level, summary, created_at, status")
    .eq("doctor_id", doctorId)
    .in("patient_id", patientIds)
    .is("journal_entry_id", null)
    .is("assessment_id", null)
    .gte("created_at", cutoff)
    .order("created_at", { ascending: true });

  const deleteIds: string[] = [];
  const seenKeys = new Map<string, string>();

  for (const row of wellnessRows ?? []) {
    const key = `${row.patient_id}:${wellnessAlertKey(row.risk_level, row.summary ?? "")}`;
    const keptId = seenKeys.get(key);
    if (!keptId) {
      seenKeys.set(key, row.id);
      continue;
    }
    deleteIds.push(row.id);
  }

  if (deleteIds.length) {
    const { error } = await admin.from("crisis_alerts").delete().in("id", deleteIds);
    if (!error) deleted = deleteIds.length;
  }

  return deleted;
}

export async function insertCrisisAlertIfNeeded(
  admin: AdminClient,
  params: {
    patientId: string;
    doctorId?: string | null;
    riskLevel: "high" | "critical";
    summary: string;
    journalEntryId?: string | null;
    assessmentId?: string | null;
  },
): Promise<void> {
  const doctorId = params.doctorId ?? (await resolvePatientDoctorId(admin, params.patientId));
  if (!doctorId) return;

  if (await hasActiveCrisisAlert(admin, params.patientId)) return;

  // Journal/assessment alerts: one per source entity; wellness uses separate path.
  if (params.journalEntryId) {
    const { data: existing } = await admin
      .from("crisis_alerts")
      .select("id")
      .eq("patient_id", params.patientId)
      .eq("journal_entry_id", params.journalEntryId)
      .limit(1)
      .maybeSingle();
    if (existing) return;
  }

  if (params.assessmentId) {
    const { data: existing } = await admin
      .from("crisis_alerts")
      .select("id")
      .eq("patient_id", params.patientId)
      .eq("assessment_id", params.assessmentId)
      .limit(1)
      .maybeSingle();
    if (existing) return;
  }

  const isWellnessOnly = !params.journalEntryId && !params.assessmentId;
  if (
    isWellnessOnly &&
    (await hasRecentDuplicateWellnessAlert(admin, params.patientId, params.riskLevel, params.summary))
  ) {
    return;
  }

  await admin.from("crisis_alerts").insert({
    patient_id: params.patientId,
    doctor_id: doctorId,
    journal_entry_id: params.journalEntryId ?? null,
    assessment_id: params.assessmentId ?? null,
    risk_level: params.riskLevel,
    status: "pending",
    summary: params.summary,
  });
}

export async function flagCrisisFromWellnessScore(
  admin: AdminClient,
  patientId: string,
  scores: {
    risk_level: string;
    wellness_score: number;
    mood_component?: number;
    journal_component?: number;
    assessment_component?: number;
    sleep_component?: number;
    activity_component?: number;
  },
  doctorId?: string | null,
): Promise<void> {
  if (scores.risk_level !== "high" && scores.risk_level !== "critical") return;

  if (await shouldSkipWellnessCrisisAlert(admin, patientId, scores)) return;

  const specific = await resolvePrimaryCrisisTrigger(admin, patientId);
  if (specific) {
    await insertCrisisAlertIfNeeded(admin, {
      patientId,
      doctorId,
      riskLevel: specific.riskLevel,
      summary: specific.summary,
      journalEntryId: specific.journalEntryId,
      assessmentId: specific.assessmentId,
    });
    return;
  }

  const summary = buildWellnessCrisisSummary({
    wellness_score: scores.wellness_score,
    risk_level: scores.risk_level as "high" | "critical",
    mood_component: scores.mood_component,
    journal_component: scores.journal_component,
    assessment_component: scores.assessment_component,
    sleep_component: scores.sleep_component,
    activity_component: scores.activity_component,
  });

  await insertCrisisAlertIfNeeded(admin, {
    patientId,
    doctorId,
    riskLevel: scores.risk_level as "high" | "critical",
    summary,
  });
}

/** Backfill crisis alerts for assigned patients with high/critical wellness but no active alert. */
export async function syncCrisisAlertsForDoctorWellness(
  admin: AdminClient,
  doctorId: string,
): Promise<void> {
  const { data: rels } = await admin
    .from("doctor_patient_relationships")
    .select("patient_id")
    .eq("doctor_id", doctorId)
    .eq("status", "active");

  const patientIds = (rels ?? []).map((r) => r.patient_id);
  if (!patientIds.length) return;

  await collapseDuplicateCrisisAlerts(admin, doctorId, patientIds);

  const { data: wellnessRows } = await admin
    .from("patient_wellness_scores")
    .select("patient_id, risk_level, wellness_score, mood_component, journal_component, assessment_component, sleep_component, activity_component")
    .in("patient_id", patientIds)
    .in("risk_level", ["high", "critical"]);

  if (!wellnessRows?.length) return;

  const { data: activeAlerts } = await admin
    .from("crisis_alerts")
    .select("patient_id")
    .eq("doctor_id", doctorId)
    .in("patient_id", patientIds)
    .in("status", [...ACTIVE_ALERT_STATUSES]);

  const patientsWithAlert = new Set((activeAlerts ?? []).map((a) => a.patient_id));

  await Promise.all(
    wellnessRows
      .filter((w) => !patientsWithAlert.has(w.patient_id))
      .map((w) => flagCrisisFromWellnessScore(admin, w.patient_id, w, doctorId)),
  );
}
