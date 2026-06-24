// Clinical platform types — Mindful Muse revamp

export type UserRole = 'patient' | 'doctor' | 'admin' | 'super_admin';

export type RiskLevel = 'low' | 'medium' | 'high' | 'critical';

export type AlertStatus = 'pending' | 'acknowledged' | 'resolved' | 'sent' | 'failed';

export type AssessmentType =
  | 'phq9'
  | 'gad7'
  | 'burnout'
  | 'stress'
  | 'sleep'
  | 'ptsd'
  | 'mood_disorder'
  | 'weekly_reflection'
  | 'therapy_followup'
  | 'custom';

export type RelationshipStatus = 'active' | 'inactive' | 'pending';

export interface PatientProfile {
  id: string;
  user_id: string;
  patient_id: string;
  date_of_birth?: string;
  emergency_contact_name?: string;
  emergency_contact_phone?: string;
  assigned_doctor_id?: string;
  created_at: string;
}

export interface DoctorProfile {
  id: string;
  user_id: string;
  clinic_name: string;
  clinic_id?: string;
  specialty?: string;
  phone?: string;
  address?: string;
  created_at: string;
}

export interface Clinic {
  id: string;
  name: string;
  subscription_tier: 'free' | 'professional' | 'enterprise';
  max_patients: number;
}

export interface WellnessScoreRecord {
  wellness_score: number;
  engagement_score: number;
  risk_level: RiskLevel;
  mood_component?: number;
  journal_component?: number;
  assessment_component?: number;
  sleep_component?: number;
  activity_component?: number;
  computed_at: string;
}

export interface PatientMedication {
  id: string;
  patient_id: string;
  doctor_id: string;
  name: string;
  dosage: string;
  frequency: string;
  instructions?: string;
  active: boolean;
}

export interface MedicationLog {
  id: string;
  medication_id: string;
  log_date: string;
  status: 'taken' | 'missed' | 'skipped';
}

export interface EarlyWarning {
  id: string;
  patient_id: string;
  title: string;
  description?: string;
  severity: string;
  status: string;
  created_at: string;
}

export interface WeeklySummary {
  id: string;
  summary_text: string;
  mood_change_pct?: number;
  risk_level?: RiskLevel;
  recommended_action?: string;
  week_start: string;
}

export interface TherapyGoal {
  id: string;
  title: string;
  description?: string;
  current_progress: number;
  target_progress: number;
  status: string;
}

export interface AiIntervention {
  id: string;
  intervention_type: string;
  title: string;
  description?: string;
  status: 'suggested' | 'accepted' | 'dismissed';
}

export interface MoodEntry {
  id: string;
  patient_id: string;
  mood: number;
  energy_level: number;
  stress_level: number;
  sleep_quality: number;
  notes?: string;
  entry_date: string;
  created_at: string;
}

export interface ClinicalNote {
  id: string;
  doctor_id: string;
  patient_id: string;
  content: string;
  note_type: 'progress' | 'follow_up' | 'therapy' | 'treatment' | 'general';
  visible_to_patient?: boolean;
  created_at: string;
}

export interface CrisisAlert {
  id: string;
  patient_id: string;
  doctor_id?: string;
  journal_entry_id?: string;
  assessment_id?: string;
  risk_level: RiskLevel;
  status: AlertStatus;
  summary?: string;
  created_at: string;
}

export interface TimelineEvent {
  id: string;
  type: 'mood' | 'journal' | 'ai_analysis' | 'assessment' | 'note' | 'alert' | 'medication' | 'warning' | 'audit';
  title: string;
  description?: string;
  risk_level?: RiskLevel;
  created_at: string;
  metadata?: Record<string, unknown>;
}

export interface AssessmentTemplate {
  id: string;
  assessment_type: string;
  title: string;
  description?: string;
  question_count: number;
}
