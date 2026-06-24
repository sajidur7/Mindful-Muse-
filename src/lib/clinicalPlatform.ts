import { getApiBaseUrl } from '@/lib/apiBaseUrl';
import { supabase } from '@/integrations/supabase/client';
import type { RiskLevel } from '@/types/clinical';

export type WellnessScore = {
  wellness_score: number;
  engagement_score: number;
  risk_level: RiskLevel;
  mood_component: number;
  journal_component: number;
  assessment_component: number;
  sleep_component: number;
  activity_component: number;
  computed_at: string;
};

async function authFetch(path: string, body?: object) {
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;
  if (!token) throw new Error('Not signed in');

  let res: Response;
  try {
    res = await fetch(`${getApiBaseUrl()}${path}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (e) {
    const isNetwork = e instanceof TypeError && /failed to fetch|network/i.test(e.message);
    throw new Error(
      isNetwork
        ? 'Could not reach the server. Run npm run dev and try again.'
        : e instanceof Error
          ? e.message
          : 'Network error',
    );
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}

export async function computeWellnessScore(patientId: string): Promise<WellnessScore | null> {
  const data = await authFetch('/functions/v1/compute-wellness-score', { patientId });
  return data.scores ?? null;
}

export async function generateWeeklySummary(patientId: string, doctorId?: string) {
  return authFetch('/functions/v1/clinical-weekly-summary', { patientId, doctorId });
}

export async function computeEarlyWarnings(patientId: string, doctorId?: string) {
  return authFetch('/functions/v1/compute-early-warnings', { patientId, doctorId });
}

export async function generateClinicalReport(patientId: string, doctorId: string) {
  return authFetch('/functions/v1/generate-clinical-report', { patientId, doctorId });
}

export async function fetchClinicAnalytics(doctorId: string) {
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;
  if (!token) throw new Error('Not signed in');

  let res: Response;
  try {
    res = await fetch(`${getApiBaseUrl()}/clinic/analytics?doctorId=${doctorId}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch (e) {
    const isNetwork = e instanceof TypeError && /failed to fetch|network/i.test(e.message);
    throw new Error(
      isNetwork
        ? 'Could not reach the server. Run npm run dev and try again.'
        : e instanceof Error
          ? e.message
          : 'Network error',
    );
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Analytics failed');
  return data;
}

export async function fetchAssessmentRecommendations(patientId: string, doctorId?: string) {
  return authFetch('/functions/v1/assessment-recommend', { patientId, doctorId });
}

export async function logClinicalAudit(params: {
  patientId?: string;
  actionType: string;
  entityType?: string;
  entityId?: string;
  details?: Record<string, unknown>;
}) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  await supabase.from('clinical_audit_logs').insert({
    actor_id: user.id,
    patient_id: params.patientId ?? null,
    action_type: params.actionType,
    entity_type: params.entityType ?? null,
    entity_id: params.entityId ?? null,
    details: params.details ?? {},
  });
}

export const PATIENT_TAG_PRESETS = [
  'Anxiety', 'Depression', 'Sleep Issues', 'High Risk', 'New Patient', 'PTSD', 'Burnout',
];

export const INTERVENTION_TYPES = [
  { type: 'breathing', title: 'Breathing Exercise', description: 'Guided breathing for acute stress' },
  { type: 'sleep_assessment', title: 'Sleep Assessment', description: 'Assign sleep quality screening' },
  { type: 'follow_up', title: 'Clinical Follow-up', description: 'Recommend in-person follow-up review' },
  { type: 'journal_prompt', title: 'Daily Journaling', description: 'Encourage structured journaling' },
];
