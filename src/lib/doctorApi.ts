import { getApiBaseUrl } from '@/lib/apiBaseUrl';
import { supabase } from '@/integrations/supabase/client';

async function doctorAuthFetch(path: string, init?: RequestInit) {
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;
  if (!token) throw new Error('Not signed in');

  let res: Response;
  try {
    res = await fetch(`${getApiBaseUrl()}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
        ...init?.headers,
      },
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

  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail =
      (typeof body.error === 'string' && body.error) ||
      (res.statusText ? `HTTP ${res.status} ${res.statusText}` : `HTTP ${res.status}`);
    throw new Error(detail || 'Request failed');
  }
  return body;
}

async function adminAuthFetch(path: string, init?: RequestInit) {
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;
  if (!token) return { error: 'Not signed in' as const };

  let res: Response;
  try {
    res = await fetch(`${getApiBaseUrl()}${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${token}`, ...init?.headers },
    });
  } catch (e) {
    const isNetwork = e instanceof TypeError && /failed to fetch|network/i.test(e.message);
    return {
      error: isNetwork
        ? 'Could not reach the server. Run npm run dev and try again.'
        : e instanceof Error
          ? e.message
          : 'Network error',
    };
  }

  const body = await res.json().catch(() => ({}));
  if (!res.ok) return { error: body.error || 'Request failed' };
  return body;
}

export async function approveDoctorViaApi(doctorUuid: string): Promise<{ doctor_id?: string; doctor_code?: string; error?: string }> {
  const body = await adminAuthFetch(`/admin/doctors/${doctorUuid}/approve`, { method: 'POST' });
  if ('error' in body && body.error) return { error: body.error };
  return { doctor_id: body.doctor_id, doctor_code: body.doctor_code };
}

export async function suspendDoctorViaApi(doctorUuid: string): Promise<{ error?: string }> {
  const body = await adminAuthFetch(`/admin/doctors/${doctorUuid}/suspend`, { method: 'POST' });
  if ('error' in body && body.error) return { error: body.error };
  return {};
}

export async function rejectDoctorViaApi(doctorUuid: string): Promise<{ error?: string }> {
  const body = await adminAuthFetch(`/admin/doctors/${doctorUuid}/reject`, { method: 'POST' });
  if ('error' in body && body.error) return { error: body.error };
  return {};
}

export async function reinstateDoctorViaApi(doctorUuid: string): Promise<{ error?: string }> {
  const body = await adminAuthFetch(`/admin/doctors/${doctorUuid}/reinstate`, { method: 'POST' });
  if ('error' in body && body.error) return { error: body.error };
  return {};
}

export type DoctorMeResponse = {
  role: string | null;
  doctor: {
    status?: string;
    doctor_id?: string;
    doctor_code?: string;
    id?: string;
    user_id?: string;
    email?: string;
  } | null;
};

export async function fetchDoctorMe(accessToken?: string): Promise<DoctorMeResponse> {
  if (accessToken) {
    let res: Response;
    try {
      res = await fetch(`${getApiBaseUrl()}/doctor/me`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
    } catch (e) {
      const isNetwork = e instanceof TypeError && /failed to fetch|network/i.test(e.message);
      throw new Error(isNetwork ? 'Could not reach the server. Run npm run dev and try again.' : 'Network error');
    }
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || 'Failed to load doctor profile');
    return body;
  }
  return doctorAuthFetch('/doctor/me');
}

export type DoctorPatientListItem = {
  patient_id: string;
  status: string;
  created_at: string;
  wellness?: { risk_level?: string; wellness_score?: number } | null;
  latest_mood?: number | null;
  pending_assessments?: number;
  assessment_status?: 'up_to_date' | 'pending' | 'none';
  last_check_in_date?: string | null;
  days_since_last_check_in?: number | null;
  days_since_activity?: number | null;
  engagement_flag?: 'watch' | 'inactive' | null;
  needs_attention?: boolean;
  is_high_risk?: boolean;
  latest_assessment?: { severity: string; assessment_type: string } | null;
  patients: {
    id: string;
    patient_id: string;
    user_id: string;
    name?: string | null;
    email?: string | null;
    wellness_contact_email?: string | null;
  } | null;
};

export type DoctorDashboardStats = {
  moodDistribution: Array<{ name: string; count: number }>;
  activityData: Array<{ day: string; date: string; checkIns: number }>;
  activePatients: number;
  totalCheckIns: number;
};

export async function fetchDoctorDashboardStats(): Promise<DoctorDashboardStats> {
  return doctorAuthFetch('/doctor/dashboard/stats');
}

export async function fetchDoctorPatients(): Promise<{ doctor_id?: string; patients: DoctorPatientListItem[] }> {
  return doctorAuthFetch('/doctor/patients');
}

export type DoctorPatientAnalytics = {
  moodData: Array<{
    date: string;
    mood: number;
    energy: number;
    stress: number;
    anxiety: number | null;
    sleep: number;
  }>;
  daysInRange: number;
  stats: {
    avgMood: number;
    avgStress: number;
    avgAnxiety: number;
    avgSleep: number;
    avgEnergy: number;
    journalSentiment: number;
    highRiskJournals: number;
  };
  insights: {
    checkInCount: number;
    checkInDays: number;
    daysInRange: number;
    missedDays: number;
    streak: number;
    engagementPercent: number;
    hasAnxietyData: boolean;
    moodTrendDirection: 'up' | 'down' | 'stable';
    moodChangePercent: number;
    sleepTrendDirection: 'up' | 'down' | 'stable';
    stressTrendDirection: 'up' | 'down' | 'stable';
    dominantCheckInMood: string | null;
    journalDominantMood: string | null;
    journalEntryCount: number;
    highRiskCount: number;
    tips: string[];
    lastCheckInDate: string | null;
    daysSinceLastCheckIn: number | null;
  };
  assessments?: {
    pending: number;
    completed: number;
    total: number;
    status: 'up_to_date' | 'pending' | 'none';
    trends?: Array<{
      assessment_type: string;
      title: string;
      latestScore: number;
      latestSeverity: string;
      trend: number | null;
      completed_at: string;
    }>;
  };
};

export async function fetchDoctorPatientAnalytics(patientRecordId: string, days = 30): Promise<DoctorPatientAnalytics> {
  return doctorAuthFetch(`/doctor/patients/${patientRecordId}/analytics?days=${days}`);
}

export async function fetchDoctorPatientClinicalData(patientRecordId: string) {
  return doctorAuthFetch(`/doctor/patients/${patientRecordId}/clinical-data`);
}

export type DoctorCheckInSummary = {
  hasCheckInToday: boolean;
  summary: {
    entryDate?: string;
    wellnessScore: number | null;
    moodScore: number | null;
    moodLabel: string;
    sleepQuality: number | null;
    sleepLabel: string;
    stress: number | null;
    stressLabel: string;
    energy: number | null;
    riskLevel: string;
    recommendation: string;
    deltas: {
      wellness: number | null;
      mood: number | null;
      stress: number | null;
      sleep: number | null;
      energy: number | null;
    };
    riskFlags: string[];
  } | null;
  latestAssessments?: Array<{
    id: string;
    title?: string | null;
    assessment_type: string;
    score?: number | null;
    severity?: string | null;
    completed_at?: string | null;
  }>;
};

export async function fetchDoctorCheckInSummary(patientRecordId: string): Promise<DoctorCheckInSummary> {
  return doctorAuthFetch(`/doctor/patients/${patientRecordId}/check-in-summary`);
}

export async function prescribeDoctorMedicationApi(
  patientRecordId: string,
  payload: { name: string; dosage: string; frequency?: string; instructions?: string },
) {
  return doctorAuthFetch(`/doctor/patients/${patientRecordId}/medications`, {
    method: 'POST',
    body: JSON.stringify(payload),
  }) as Promise<{ medication: Record<string, unknown> }>;
}

export async function fetchDoctorPatientReportData(patientRecordId: string) {
  const body = await doctorAuthFetch(`/doctor/patients/${patientRecordId}/report-data`);
  return body.report;
}

export async function fetchDoctorRecommendationsPending() {
  return doctorAuthFetch('/doctor/recommendations/pending');
}

export async function linkPatientByCodeApi(patientCode: string) {
  return doctorAuthFetch('/doctor/patients/link', {
    method: 'POST',
    body: JSON.stringify({ patientCode }),
  });
}

export async function fetchDoctorPatientTimeline(patientRecordId: string) {
  return doctorAuthFetch(`/doctor/patients/${patientRecordId}/timeline`) as Promise<{
    events: Array<{
      id: string;
      type: string;
      title: string;
      description?: string;
      risk_level?: string;
      created_at: string;
      metadata?: Record<string, unknown>;
    }>;
  }>;
}

export async function approveRecommendationApi(recId: string, assessmentType?: string, reason?: string) {
  return doctorAuthFetch(`/doctor/recommendations/${recId}/approve`, {
    method: 'POST',
    body: JSON.stringify({ assessmentType, reason }),
  });
}

export async function rejectRecommendationApi(recId: string) {
  return doctorAuthFetch(`/doctor/recommendations/${recId}/reject`, { method: 'POST' });
}

export async function deferRecommendationApi(recId: string) {
  return doctorAuthFetch(`/doctor/recommendations/${recId}/defer`, { method: 'POST' });
}

export type AssessmentTemplateRow = {
  id: string;
  assessment_type: string;
  title: string;
  description?: string | null;
  question_count: number;
  category?: string;
  estimated_minutes?: number;
  purpose?: string;
};

export type DoctorCustomTemplateRow = {
  id: string;
  name: string;
  purpose?: string | null;
  questions: string[];
  estimated_minutes?: number;
  created_at: string;
};

export async function fetchAssessmentTemplates() {
  return doctorAuthFetch('/doctor/assessments/templates') as Promise<{
    templates: AssessmentTemplateRow[];
    customTemplates: DoctorCustomTemplateRow[];
  }>;
}

export async function fetchAssessmentAnalytics() {
  return doctorAuthFetch('/doctor/assessments/analytics') as Promise<{
    completionRate: number;
    pendingCount: number;
    overdueCount: number;
    completedThisWeek: number;
    averagePhq9: number | null;
    totalAssigned: number;
  }>;
}

export async function fetchPendingAssessmentReviews() {
  return doctorAuthFetch('/doctor/assessments/pending-reviews') as Promise<{
    assessments: DoctorAssessmentRow[];
  }>;
}

export async function fetchDoctorAssessmentDetail(assessmentId: string) {
  return doctorAuthFetch(`/doctor/assessments/${assessmentId}`) as Promise<{
    assessment: DoctorAssessmentRow & {
      severity?: string | null;
      max_score?: number | null;
      ai_summary?: string | null;
      completed_at?: string | null;
      reviewed_at?: string | null;
      doctor_note?: string | null;
      patient_message?: string | null;
      priority?: string;
      display_status?: string;
    };
    trend: number | null;
    history: Array<{ id: string; score: number; completed_at: string; severity?: string }>;
    assignedByDoctor: string;
  }>;
}

export async function reviewDoctorAssessmentApi(assessmentId: string, note?: string) {
  return doctorAuthFetch(`/doctor/assessments/${assessmentId}/review`, {
    method: 'POST',
    body: JSON.stringify({ note }),
  });
}

export async function fetchPatientAssessmentHistory(patientRecordId: string, type = 'phq9') {
  return doctorAuthFetch(`/doctor/patients/${patientRecordId}/assessments/history?type=${type}`) as Promise<{
    history: Array<{ id: string; score: number; severity?: string; completed_at: string; title: string }>;
  }>;
}

export async function createCustomAssessmentTemplateApi(params: {
  name: string;
  purpose?: string;
  questions: string[];
}) {
  return doctorAuthFetch('/doctor/assessments/custom-templates', {
    method: 'POST',
    body: JSON.stringify(params),
  }) as Promise<{ template: DoctorCustomTemplateRow }>;
}

export async function assignDoctorAssessmentApi(params: {
  patient_id: string;
  assessment_type: string;
  custom_template_id?: string;
  template_id?: string;
  priority?: 'high' | 'medium' | 'low';
  due_date?: string;
  message?: string;
  title?: string;
}) {
  return doctorAuthFetch('/doctor/assessments/assign', {
    method: 'POST',
    body: JSON.stringify(params),
  }) as Promise<{ assessment: DoctorAssessmentRow }>;
}

export type DoctorAssessmentRow = {
  id: string;
  title: string;
  description?: string | null;
  assessment_type: string;
  status: string;
  score?: number | null;
  severity?: string | null;
  max_score?: number | null;
  ai_summary?: string | null;
  deadline?: string | null;
  priority?: string | null;
  patient_message?: string | null;
  completed_at?: string | null;
  reviewed_at?: string | null;
  created_at: string;
  patients?: { id: string; patient_id: string; name?: string | null; email?: string | null } | null;
};

export async function fetchDoctorAssessments(): Promise<{ assessments: DoctorAssessmentRow[] }> {
  return doctorAuthFetch('/doctor/assessments');
}

export type DoctorPatientMessage = {
  id: string;
  doctor_id: string;
  patient_id: string;
  sender_role: 'doctor' | 'patient';
  body: string;
  created_at: string;
  read_at?: string | null;
};

export async function fetchDoctorPatientMessages(patientRecordId: string): Promise<{ messages: DoctorPatientMessage[] }> {
  return doctorAuthFetch(`/doctor/patients/${patientRecordId}/messages`);
}

export async function sendDoctorPatientMessageApi(
  patientRecordId: string,
  messageBody: string,
): Promise<{ message: DoctorPatientMessage }> {
  return doctorAuthFetch(`/doctor/patients/${patientRecordId}/messages`, {
    method: 'POST',
    body: JSON.stringify({ body: messageBody }),
  });
}

export async function createDoctorAssessmentApi(params: {
  patient_id: string;
  assessment_type: string;
  title?: string;
  description?: string;
  deadline?: string;
}) {
  return doctorAuthFetch('/doctor/assessments/create', {
    method: 'POST',
    body: JSON.stringify(params),
  }) as Promise<{ assessment: DoctorAssessmentRow }>;
}

export type AiRecommendationRow = {
  id: string;
  patient_id: string;
  patient_name?: string | null;
  patient_code?: string | null;
  recommended_assessment_type: string;
  reason: string;
  confidence?: number | null;
  status: string;
  created_at: string;
  patients?: { id: string; patient_id: string; name?: string | null; email?: string | null } | null;
};

export function aiRecommendationPatientLabel(rec: AiRecommendationRow): string {
  const name = rec.patient_name ?? rec.patients?.name ?? 'Patient';
  const code = rec.patient_code ?? rec.patients?.patient_id;
  return code ? `${name} (${code})` : name;
}

export async function evaluatePatientRecommendationsApi(patientRecordId: string) {
  return doctorAuthFetch(`/doctor/patients/${patientRecordId}/evaluate-recommendations`, {
    method: 'POST',
  }) as Promise<{
    recommendations: Array<{ type: string; title: string; reason: string; confidence: number }>;
    created: number;
    pendingRecommendations: AiRecommendationRow[];
  }>;
}

export type DoctorCrisisAlertRow = {
  id: string;
  patient_id: string;
  doctor_id: string;
  risk_level: string;
  status: string;
  summary?: string | null;
  created_at: string;
  resolved_at?: string | null;
  patients?: { patient_id: string; name?: string | null; email?: string | null } | null;
};

export async function fetchDoctorCrisisAlerts(): Promise<{ alerts: DoctorCrisisAlertRow[] }> {
  return doctorAuthFetch('/doctor/crisis-alerts');
}

export async function updateDoctorCrisisAlertApi(alertId: string, status: 'acknowledged' | 'resolved') {
  return doctorAuthFetch(`/doctor/crisis-alerts/${alertId}`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  }) as Promise<{ alert: DoctorCrisisAlertRow }>;
}

export type DoctorEarlyWarningRow = {
  id: string;
  /** Patient record UUID — use for `/doctor/patients/:patientId` navigation */
  patient_id: string;
  doctor_id: string;
  title: string;
  description?: string | null;
  severity: string;
  warning_type?: string | null;
  rule_triggered?: string | null;
  status: string;
  created_at: string;
  patient_name?: string | null;
  /** Display ID e.g. MM-P0001 */
  patient_code?: string | null;
  patients?: { patient_id: string; name?: string | null } | null;
};

export async function fetchDoctorEarlyWarnings(): Promise<{ warnings: DoctorEarlyWarningRow[] }> {
  return doctorAuthFetch('/doctor/early-warnings');
}

export async function updateDoctorEarlyWarningApi(warningId: string, status: 'acknowledged' | 'resolved') {
  return doctorAuthFetch(`/doctor/early-warnings/${warningId}`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  }) as Promise<{ warning: DoctorEarlyWarningRow }>;
}
