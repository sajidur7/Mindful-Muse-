import type { createAdminClient } from "./supabase";
import {
  ACTIVE_CRISIS_ALERT_STATUSES,
  isWellnessAttentionSuppressedAfterResolve,
} from "./crisisAlerts";

type AdminClient = ReturnType<typeof createAdminClient>;

export type PatientAttentionInput = {
  wellness?: { risk_level: string; wellness_score: number } | null;
  hasActiveCrisisAlert: boolean;
  hasActiveEarlyWarning: boolean;
  pendingAssessments: number;
  elevatedAssessment: boolean;
  daysSinceCheckIn: number | null;
  wellnessRiskSuppressed: boolean;
};

function isElevatedWellnessRisk(riskLevel?: string): boolean {
  return riskLevel === "high" || riskLevel === "critical";
}

/** Shared rules for doctor dashboard stats and patient list flags. */
export function computePatientAttentionFlags(input: PatientAttentionInput): {
  needs_attention: boolean;
  is_high_risk: boolean;
} {
  const wellnessElevated = isElevatedWellnessRisk(input.wellness?.risk_level);
  const wellnessActionable = wellnessElevated && !input.wellnessRiskSuppressed;

  const needs_attention =
    input.hasActiveCrisisAlert ||
    input.hasActiveEarlyWarning ||
    input.pendingAssessments > 0 ||
    input.elevatedAssessment ||
    (input.daysSinceCheckIn != null && input.daysSinceCheckIn >= 60) ||
    wellnessActionable;

  const is_high_risk =
    input.hasActiveCrisisAlert || input.hasActiveEarlyWarning || wellnessActionable;

  return { needs_attention, is_high_risk };
}

export async function loadPatientAttentionContext(
  admin: AdminClient,
  doctorId: string,
  patientIds: string[],
): Promise<{
  activeCrisisPatientIds: Set<string>;
  activeEarlyWarningPatientIds: Set<string>;
  resolvedWellnessByPatient: Map<string, Array<{ risk_level: string; summary: string | null }>>;
}> {
  const emptyId = "00000000-0000-0000-0000-000000000000";
  const idFilter = patientIds.length ? patientIds : [emptyId];
  const cutoff = new Date(Date.now() - 86_400_000).toISOString();

  const [activeCrisisRes, activeWarningsRes, resolvedCrisisRes] = await Promise.all([
    admin
      .from("crisis_alerts")
      .select("patient_id")
      .eq("doctor_id", doctorId)
      .in("patient_id", idFilter)
      .in("status", [...ACTIVE_CRISIS_ALERT_STATUSES]),
    admin
      .from("early_warnings")
      .select("patient_id")
      .eq("doctor_id", doctorId)
      .in("patient_id", idFilter)
      .eq("status", "active"),
    admin
      .from("crisis_alerts")
      .select("patient_id, risk_level, summary, resolved_at")
      .eq("doctor_id", doctorId)
      .in("patient_id", idFilter)
      .eq("status", "resolved")
      .gte("resolved_at", cutoff)
      .order("resolved_at", { ascending: false }),
  ]);

  const activeCrisisPatientIds = new Set((activeCrisisRes.data ?? []).map((r) => r.patient_id));
  const activeEarlyWarningPatientIds = new Set((activeWarningsRes.data ?? []).map((r) => r.patient_id));

  const resolvedWellnessByPatient = new Map<string, Array<{ risk_level: string; summary: string | null }>>();
  for (const row of resolvedCrisisRes.data ?? []) {
    const list = resolvedWellnessByPatient.get(row.patient_id) ?? [];
    if (list.length < 5) {
      list.push({ risk_level: row.risk_level, summary: row.summary });
      resolvedWellnessByPatient.set(row.patient_id, list);
    }
  }

  return {
    activeCrisisPatientIds,
    activeEarlyWarningPatientIds,
    resolvedWellnessByPatient,
  };
}

export function applyWellnessSuppression(
  wellnessMap: Map<string, { risk_level: string; wellness_score: number }>,
  activeCrisisPatientIds: Set<string>,
  resolvedByPatient: Map<string, Array<{ risk_level: string; summary: string | null }>>,
): Map<string, boolean> {
  const wellnessRiskSuppressedByPatient = new Map<string, boolean>();

  for (const [patientId, wellness] of wellnessMap) {
    if (activeCrisisPatientIds.has(patientId)) {
      wellnessRiskSuppressedByPatient.set(patientId, true);
      continue;
    }
    if (!isElevatedWellnessRisk(wellness.risk_level)) {
      wellnessRiskSuppressedByPatient.set(patientId, true);
      continue;
    }
    const resolved = resolvedByPatient.get(patientId) ?? [];
    wellnessRiskSuppressedByPatient.set(
      patientId,
      isWellnessAttentionSuppressedAfterResolve(wellness, resolved),
    );
  }

  return wellnessRiskSuppressedByPatient;
}
