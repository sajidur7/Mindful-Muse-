import { getApiBaseUrl } from "@/lib/apiBaseUrl";
import { supabase } from "@/integrations/supabase/client";

export type PatientMeResponse = {
  patient: {
    id: string;
    user_id: string;
    patient_id: string;
    emergency_contact_name?: string | null;
    emergency_contact_phone?: string | null;
    wellness_contact_email?: string | null;
    assigned_doctor_id?: string | null;
    name?: string | null;
    email?: string | null;
  } | null;
  assigned_doctor: {
    id: string;
    name: string;
    doctor_id?: string | null;
    doctor_code?: string | null;
    clinic_name?: string | null;
    email?: string | null;
    specialization?: string | null;
    status?: string | null;
  } | null;
};

export class PatientApiError extends Error {
  status?: number;
  code?: string;

  constructor(message: string, status?: number, code?: string) {
    super(message);
    this.name = "PatientApiError";
    this.status = status;
    this.code = code;
  }
}

const TOKEN_REFRESH_BUFFER_MS = 60_000;

async function resolveAccessToken(forceRefresh = false): Promise<string> {
  if (forceRefresh) {
    const { data, error } = await supabase.auth.refreshSession();
    if (error || !data.session?.access_token) {
      throw new PatientApiError("Session expired. Please sign in again.", 401, "session_expired");
    }
    return data.session.access_token;
  }

  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) {
    throw new PatientApiError("Not signed in", 401, "not_signed_in");
  }

  const expiresAtMs = session.expires_at ? session.expires_at * 1000 : 0;
  if (expiresAtMs && expiresAtMs - Date.now() < TOKEN_REFRESH_BUFFER_MS) {
    return resolveAccessToken(true);
  }

  return session.access_token;
}

async function authFetch(path: string, init?: RequestInit) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const token = await resolveAccessToken(attempt === 1);

    let res: Response;
    try {
      res = await fetch(`${getApiBaseUrl()}${path}`, {
        ...init,
        headers: {
          Authorization: `Bearer ${token}`,
          ...(init?.body ? { "Content-Type": "application/json" } : {}),
          ...init?.headers,
        },
      });
    } catch (e) {
      const isNetwork = e instanceof TypeError && /failed to fetch|network/i.test(e.message);
      throw new PatientApiError(
        isNetwork
          ? "Could not reach the server. Run npm run dev and try again."
          : e instanceof Error
            ? e.message
            : "Network error",
        0,
        "network_error",
      );
    }

    const body = await res.json().catch(() => ({}));
    if (res.ok) return body;

    if (res.status === 401 && attempt === 0) {
      continue;
    }

    throw new PatientApiError(body.error || "Request failed", res.status, body.code);
  }

  throw new PatientApiError("Session expired. Please sign in again.", 401, "session_expired");
}

async function authGet(path: string) {
  return authFetch(path);
}

async function authPost(path: string, payload?: object) {
  return authFetch(path, {
    method: "POST",
    body: payload ? JSON.stringify(payload) : undefined,
  });
}

export async function fetchPatientMe(): Promise<PatientMeResponse> {
  return authGet("/patient/me");
}

export async function updatePatientProfile(payload: {
  emergency_contact_name?: string;
  emergency_contact_phone?: string;
  wellness_contact_email?: string;
}): Promise<PatientMeResponse> {
  return authFetch("/patient/me", {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function fetchPatientCheckInToday(): Promise<{
  completed: boolean;
  showRiskSection: boolean;
  todayEntry: Record<string, unknown> | null;
  analysis: Record<string, unknown> | null;
}> {
  return authGet("/patient/check-in/today");
}

export type ClinicalCheckInPayload = {
  overall_mood: string;
  emotional_stability: number;
  overwhelmed_frequency: string;
  anxiety: number;
  stress: number;
  panic_today: boolean;
  hours_slept: number;
  sleep_quality: number;
  energy: number;
  motivation: number;
  avoided_activities: boolean;
  social_connected: number;
  interacted_today: boolean;
  significant_emotion: string;
  day_reflection?: string | null;
  hopeless?: string | null;
  isolated?: boolean | null;
  self_harm_thoughts?: string | null;
  show_risk_section?: boolean;
  risk_section_required?: boolean;
};

export type CheckInAnalysisResult = {
  wellnessScore: number;
  labels: { mood: string; stress: string; sleep: string; risk: string };
  recommendation: string;
  doctorRecommendation: string;
  riskLevel: string;
  deltas: {
    wellness: number | null;
    mood: number | null;
    stress: number | null;
    sleep: number | null;
    energy: number | null;
  };
  flags: string[];
};

export async function savePatientCheckIn(
  payload: ClinicalCheckInPayload,
): Promise<{ entry: Record<string, unknown>; analysis: CheckInAnalysisResult }> {
  return authPost("/patient/check-in", payload);
}

export async function fetchPatientDashboard() {
  return authGet("/patient/dashboard");
}

export async function fetchPatientAnalytics(days = 30) {
  return authGet(`/patient/analytics?days=${days}`);
}

export async function createPatientCrisisAlert(payload: {
  journalEntryId: string;
  riskLevel: string;
  primaryMood?: string;
  summary?: string;
}) {
  return authPost("/patient/crisis-alert", {
    journalEntryId: payload.journalEntryId,
    riskLevel: payload.riskLevel,
    primaryMood: payload.primaryMood,
    summary: payload.summary,
  });
}

export async function fetchPatientAssessments() {
  return authGet("/patient/assessments") as Promise<{ assessments: Array<Record<string, unknown>> }>;
}

export type PatientDoctorMessage = {
  id: string;
  sender_role: 'doctor' | 'patient';
  body: string;
  created_at: string;
  read_at?: string | null;
};

export type PatientAssignedDoctor = {
  id: string;
  name?: string | null;
  clinic_name?: string | null;
  doctor_id?: string | null;
};

export async function fetchPatientDoctorMessages(): Promise<{
  messages: PatientDoctorMessage[];
  doctor: PatientAssignedDoctor | null;
  warning?: string;
  code?: string;
  migration?: string;
}> {
  return authGet("/patient/doctor-messages");
}

export async function sendPatientDoctorMessage(body: string): Promise<{ message: PatientDoctorMessage }> {
  return authPost("/patient/doctor-messages", { body });
}

export type PatientMedication = {
  id: string;
  name: string;
  dosage: string;
  frequency: string;
  instructions?: string | null;
  start_date?: string;
  active: boolean;
  created_at?: string;
};

export async function fetchPatientMedications(): Promise<{
  medications: PatientMedication[];
  todayLogs: Record<string, string>;
  logDate: string;
}> {
  return authGet("/patient/medications");
}

export async function logPatientMedication(
  medicationId: string,
  status: "taken" | "missed",
): Promise<{ log: Record<string, unknown> }> {
  return authPost(`/patient/medications/${medicationId}/log`, { status });
}

export async function fetchPatientAssessmentDetail(assessmentId: string) {
  return authGet(`/patient/assessments/${assessmentId}`) as Promise<{
    assessment: Record<string, unknown>;
    questions: string[];
    patientId: string;
  }>;
}

export async function startPatientAssessment(assessmentId: string) {
  return authPost(`/patient/assessments/${assessmentId}/start`);
}

export async function submitPatientAssessment(assessmentId: string, answers: number[]) {
  return authPost(`/patient/assessments/${assessmentId}/submit`, { answers }) as Promise<{
    ok: boolean;
    score: number;
    severity: string;
    maxScore?: number;
    trend?: number | null;
    aiSummary?: string;
  }>;
}

export async function fetchPatientAssessmentResult(assessmentId: string) {
  return authGet(`/patient/assessments/${assessmentId}/result`) as Promise<{
    assessment: Record<string, unknown>;
    doctorName: string;
    purpose?: string;
    estimatedMinutes?: number;
    maxScore: number;
    trend: number | null;
    history: Array<{ id: string; score: number; completed_at: string; severity?: string }>;
  }>;
}
