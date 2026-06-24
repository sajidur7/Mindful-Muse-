-- Mindful Muse Clinical Platform Schema
-- Transforms wellness app into mental health monitoring platform

-- Extend app_role enum with clinical roles
DO $$ BEGIN
  ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'patient';
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'doctor';
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Patient profiles (extends auth.users)
CREATE TABLE IF NOT EXISTS public.patients (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  patient_id TEXT NOT NULL UNIQUE,
  date_of_birth DATE,
  emergency_contact_name TEXT,
  emergency_contact_phone TEXT,
  assigned_doctor_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Doctor / clinician profiles
CREATE TABLE IF NOT EXISTS public.doctors (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  clinic_name TEXT NOT NULL DEFAULT 'Private Practice',
  specialty TEXT,
  license_number TEXT,
  phone TEXT,
  address TEXT,
  bio TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Doctor-patient relationships
CREATE TABLE IF NOT EXISTS public.doctor_patient_relationships (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  doctor_id UUID NOT NULL REFERENCES public.doctors(id) ON DELETE CASCADE,
  patient_id UUID NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'pending')),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (doctor_id, patient_id)
);

-- Daily mood check-ins (separate from journals)
CREATE TABLE IF NOT EXISTS public.mood_entries (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  patient_id UUID NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  mood INTEGER NOT NULL CHECK (mood BETWEEN 1 AND 5),
  energy_level INTEGER NOT NULL CHECK (energy_level BETWEEN 1 AND 5),
  stress_level INTEGER NOT NULL CHECK (stress_level BETWEEN 1 AND 5),
  sleep_quality INTEGER NOT NULL CHECK (sleep_quality BETWEEN 1 AND 5),
  notes TEXT,
  entry_date DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (patient_id, entry_date)
);

-- Assessments (templates + assigned)
CREATE TABLE IF NOT EXISTS public.assessments (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT,
  assessment_type TEXT NOT NULL CHECK (assessment_type IN (
    'phq9', 'gad7', 'sleep', 'weekly_reflection', 'therapy_followup', 'custom', 'stress', 'burnout'
  )),
  created_by UUID REFERENCES auth.users(id),
  is_template BOOLEAN NOT NULL DEFAULT false,
  deadline TIMESTAMPTZ,
  patient_id UUID REFERENCES public.patients(id) ON DELETE CASCADE,
  assigned_by UUID REFERENCES public.doctors(id),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed', 'expired')),
  score NUMERIC,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.assessment_questions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  assessment_id UUID NOT NULL REFERENCES public.assessments(id) ON DELETE CASCADE,
  question_text TEXT NOT NULL,
  question_order INTEGER NOT NULL DEFAULT 0,
  options JSONB DEFAULT '[]',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.assessment_answers (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  assessment_id UUID NOT NULL REFERENCES public.assessments(id) ON DELETE CASCADE,
  question_id UUID NOT NULL REFERENCES public.assessment_questions(id) ON DELETE CASCADE,
  patient_id UUID NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  answer_value TEXT NOT NULL,
  answer_score INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- AI assessment recommendations
CREATE TABLE IF NOT EXISTS public.ai_recommendations (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  patient_id UUID NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  recommended_assessment_type TEXT NOT NULL,
  reason TEXT NOT NULL,
  confidence NUMERIC,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'reviewed', 'assigned', 'dismissed')),
  reviewed_by UUID REFERENCES public.doctors(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Clinical notes (doctor-only, private)
CREATE TABLE IF NOT EXISTS public.clinical_notes (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  doctor_id UUID NOT NULL REFERENCES public.doctors(id) ON DELETE CASCADE,
  patient_id UUID NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  note_type TEXT NOT NULL DEFAULT 'general' CHECK (note_type IN (
    'progress', 'follow_up', 'therapy', 'treatment', 'general'
  )),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Crisis alerts (clinical — doctor is primary contact)
CREATE TABLE IF NOT EXISTS public.crisis_alerts (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  patient_id UUID NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  doctor_id UUID REFERENCES public.doctors(id),
  journal_entry_id UUID REFERENCES public.journal_entries(id) ON DELETE SET NULL,
  assessment_id UUID REFERENCES public.assessments(id) ON DELETE SET NULL,
  risk_level TEXT NOT NULL CHECK (risk_level IN ('low', 'medium', 'high', 'critical')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN (
    'pending', 'acknowledged', 'resolved', 'sent', 'failed', 'logged_locally'
  )),
  summary TEXT,
  notified_at TIMESTAMPTZ,
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Appointments
CREATE TABLE IF NOT EXISTS public.appointments (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  patient_id UUID NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  doctor_id UUID NOT NULL REFERENCES public.doctors(id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT 'Follow-up Session',
  notes TEXT,
  scheduled_at TIMESTAMPTZ NOT NULL,
  reminder_sent BOOLEAN NOT NULL DEFAULT false,
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'completed', 'cancelled', 'no_show')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Audit logs (clinical actions)
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  actor_id UUID NOT NULL REFERENCES auth.users(id),
  action_type TEXT NOT NULL,
  entity_type TEXT,
  entity_id UUID,
  details JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Link journal entries to patients
ALTER TABLE public.journal_entries
  ADD COLUMN IF NOT EXISTS patient_id UUID REFERENCES public.patients(id);

-- Generate unique patient ID
CREATE OR REPLACE FUNCTION public.generate_patient_id()
RETURNS TEXT
LANGUAGE plpgsql
AS $$
DECLARE
  new_id TEXT;
  done BOOLEAN := false;
BEGIN
  WHILE NOT done LOOP
    new_id := 'MM-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 8));
    done := NOT EXISTS (SELECT 1 FROM public.patients WHERE patient_id = new_id);
  END LOOP;
  RETURN new_id;
END;
$$;

-- Create patient record on signup when role is patient
CREATE OR REPLACE FUNCTION public.handle_clinical_signup()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  signup_role TEXT;
  new_doctor_id UUID;
  new_patient_id UUID;
BEGIN
  signup_role := COALESCE(NEW.raw_user_meta_data->>'role', 'patient');

  IF signup_role = 'doctor' THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'doctor')
    ON CONFLICT (user_id) DO UPDATE SET role = 'doctor';

    INSERT INTO public.doctors (user_id, clinic_name, specialty)
    VALUES (
      NEW.id,
      COALESCE(NEW.raw_user_meta_data->>'clinic_name', 'Private Practice'),
      NEW.raw_user_meta_data->>'specialty'
    )
    RETURNING id INTO new_doctor_id;

  ELSE
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'patient')
    ON CONFLICT (user_id) DO UPDATE SET role = 'patient';

    INSERT INTO public.patients (user_id, patient_id)
    VALUES (NEW.id, public.generate_patient_id())
    RETURNING id INTO new_patient_id;
  END IF;

  RETURN NEW;
END;
$$;

-- Run after existing handle_new_user if present
DROP TRIGGER IF EXISTS on_auth_user_created_clinical ON auth.users;
CREATE TRIGGER on_auth_user_created_clinical
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_clinical_signup();

-- Helper: get patient record for current user
CREATE OR REPLACE FUNCTION public.get_my_patient_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id FROM public.patients WHERE user_id = auth.uid() LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.get_my_doctor_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id FROM public.doctors WHERE user_id = auth.uid() LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_doctor(_user_id UUID DEFAULT auth.uid())
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role IN ('doctor', 'admin', 'super_admin')
  );
$$;

-- Enable RLS
ALTER TABLE public.patients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.doctors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.doctor_patient_relationships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mood_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assessment_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assessment_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_recommendations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clinical_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crisis_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Patients: own record
CREATE POLICY "Patients view own record" ON public.patients FOR SELECT TO authenticated
USING (user_id = auth.uid());

CREATE POLICY "Patients update own record" ON public.patients FOR UPDATE TO authenticated
USING (user_id = auth.uid());

-- Doctors view their patients
CREATE POLICY "Doctors view assigned patients" ON public.patients FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.doctor_patient_relationships dpr
    JOIN public.doctors d ON d.id = dpr.doctor_id
    WHERE dpr.patient_id = patients.id AND d.user_id = auth.uid() AND dpr.status = 'active'
  )
  OR public.is_doctor(auth.uid())
);

-- Doctors own profile
CREATE POLICY "Doctors manage own profile" ON public.doctors FOR ALL TO authenticated
USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY "Patients view assigned doctor" ON public.doctors FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.doctor_patient_relationships dpr
    JOIN public.patients p ON p.id = dpr.patient_id
    WHERE dpr.doctor_id = doctors.id AND p.user_id = auth.uid()
  )
);

-- Relationships
CREATE POLICY "Doctors manage relationships" ON public.doctor_patient_relationships FOR ALL TO authenticated
USING (
  EXISTS (SELECT 1 FROM public.doctors d WHERE d.id = doctor_patient_relationships.doctor_id AND d.user_id = auth.uid())
)
WITH CHECK (
  EXISTS (SELECT 1 FROM public.doctors d WHERE d.id = doctor_patient_relationships.doctor_id AND d.user_id = auth.uid())
);

CREATE POLICY "Patients view own relationships" ON public.doctor_patient_relationships FOR SELECT TO authenticated
USING (
  EXISTS (SELECT 1 FROM public.patients p WHERE p.id = doctor_patient_relationships.patient_id AND p.user_id = auth.uid())
);

-- Mood entries
CREATE POLICY "Patients manage own mood entries" ON public.mood_entries FOR ALL TO authenticated
USING (patient_id = public.get_my_patient_id())
WITH CHECK (patient_id = public.get_my_patient_id());

CREATE POLICY "Doctors view patient mood entries" ON public.mood_entries FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.doctor_patient_relationships dpr
    JOIN public.doctors d ON d.id = dpr.doctor_id
    WHERE dpr.patient_id = mood_entries.patient_id AND d.user_id = auth.uid() AND dpr.status = 'active'
  )
);

-- Assessments
CREATE POLICY "Patients view assigned assessments" ON public.assessments FOR SELECT TO authenticated
USING (patient_id IN (SELECT id FROM public.patients WHERE user_id = auth.uid()));

CREATE POLICY "Patients update own assessments" ON public.assessments FOR UPDATE TO authenticated
USING (patient_id IN (SELECT id FROM public.patients WHERE user_id = auth.uid()));

CREATE POLICY "Doctors manage assessments" ON public.assessments FOR ALL TO authenticated
USING (
  assigned_by = public.get_my_doctor_id()
  OR created_by = auth.uid()
  OR public.has_role(auth.uid(), 'admin')
);

-- Clinical notes — doctor only
CREATE POLICY "Doctors manage clinical notes" ON public.clinical_notes FOR ALL TO authenticated
USING (doctor_id = public.get_my_doctor_id())
WITH CHECK (doctor_id = public.get_my_doctor_id());

-- Crisis alerts
CREATE POLICY "Patients view own alerts" ON public.crisis_alerts FOR SELECT TO authenticated
USING (patient_id IN (SELECT id FROM public.patients WHERE user_id = auth.uid()));

CREATE POLICY "Doctors manage crisis alerts" ON public.crisis_alerts FOR ALL TO authenticated
USING (
  doctor_id = public.get_my_doctor_id()
  OR EXISTS (
    SELECT 1 FROM public.doctor_patient_relationships dpr
    JOIN public.doctors d ON d.id = dpr.doctor_id
    WHERE dpr.patient_id = crisis_alerts.patient_id AND d.user_id = auth.uid()
  )
);

-- Appointments
CREATE POLICY "Patients view own appointments" ON public.appointments FOR SELECT TO authenticated
USING (patient_id IN (SELECT id FROM public.patients WHERE user_id = auth.uid()));

CREATE POLICY "Doctors manage appointments" ON public.appointments FOR ALL TO authenticated
USING (doctor_id = public.get_my_doctor_id())
WITH CHECK (doctor_id = public.get_my_doctor_id());

-- AI recommendations
CREATE POLICY "Patients view own recommendations" ON public.ai_recommendations FOR SELECT TO authenticated
USING (patient_id IN (SELECT id FROM public.patients WHERE user_id = auth.uid()));

CREATE POLICY "Doctors view patient recommendations" ON public.ai_recommendations FOR ALL TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.doctor_patient_relationships dpr
    JOIN public.doctors d ON d.id = dpr.doctor_id
    WHERE dpr.patient_id = ai_recommendations.patient_id AND d.user_id = auth.uid()
  )
);

-- Realtime for clinical tables
ALTER PUBLICATION supabase_realtime ADD TABLE public.crisis_alerts;
ALTER PUBLICATION supabase_realtime ADD TABLE public.appointments;

-- Indexes
CREATE INDEX IF NOT EXISTS idx_mood_entries_patient_date ON public.mood_entries(patient_id, entry_date DESC);
CREATE INDEX IF NOT EXISTS idx_crisis_alerts_doctor_status ON public.crisis_alerts(doctor_id, status);
CREATE INDEX IF NOT EXISTS idx_assessments_patient_status ON public.assessments(patient_id, status);
CREATE INDEX IF NOT EXISTS idx_patients_patient_id ON public.patients(patient_id);
