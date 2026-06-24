-- =============================================================================
-- FRESH SUPABASE SETUP — run once on a brand-new Supabase project
-- =============================================================================
-- Dashboard: https://supabase.com/dashboard → your project → SQL Editor → New query
-- Paste this entire file → Run
--
-- After SQL succeeds:
--   1. Copy Project URL, anon key, service_role key into .env (see .env.example)
--   2. npm run setup:supabase
--   3. npm run dev → http://localhost:8090/admin/login
--
-- Super Admin (created by setup script, not SQL):
--   Email: incognitoshimul@gmail.com
--   Password: 12345678
-- =============================================================================

-- Mindful Muse — Clinical Database Setup (consolidated)
-- =============================================================================
-- Run this entire script once in Supabase Dashboard → SQL Editor → New query.
-- Safe to re-run on fresh OR partially-migrated databases (uses IF NOT EXISTS).
-- See scripts/SETUP_DATABASE.md for step-by-step instructions.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- SECTION 1: Wellness prerequisites (minimal bootstrap)
-- -----------------------------------------------------------------------------

-- app_role enum
DO $$ BEGIN
  CREATE TYPE public.app_role AS ENUM ('admin', 'user', 'super_admin', 'patient', 'doctor');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'patient';
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'doctor';
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Core wellness tables
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT,
  email TEXT,
  photo_url TEXT,
  is_blocked BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.user_roles (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL DEFAULT 'user'
);

CREATE TABLE IF NOT EXISTS public.journal_entries (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT,
  content TEXT,
  category TEXT,
  is_draft BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.streaks (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  current_streak INTEGER NOT NULL DEFAULT 0,
  longest_streak INTEGER NOT NULL DEFAULT 0,
  last_entry_date DATE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- has_role() — required by clinical RLS policies
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role public.app_role)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  );
$$;

-- -----------------------------------------------------------------------------
-- SECTION 2: Clinical platform tables
-- -----------------------------------------------------------------------------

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

CREATE TABLE IF NOT EXISTS public.doctor_patient_relationships (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  doctor_id UUID NOT NULL REFERENCES public.doctors(id) ON DELETE CASCADE,
  patient_id UUID NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'pending')),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (doctor_id, patient_id)
);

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

-- -----------------------------------------------------------------------------
-- SECTION 3: Role structure extensions
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.is_super_admin_email(_email TEXT)
RETURNS BOOLEAN LANGUAGE sql IMMUTABLE AS $$
  SELECT lower(trim(_email)) = 'incognitoshimul@gmail.com';
$$;

CREATE OR REPLACE FUNCTION public.generate_doctor_id()
RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE
  seq INT;
  new_id TEXT;
BEGIN
  SELECT COALESCE(MAX(CAST(substring(doctor_id from 'MM-D(\d+)') AS INT)), 0) + 1
  INTO seq FROM public.doctors WHERE doctor_id ~ '^MM-D[0-9]+$';
  new_id := 'MM-D' || lpad(seq::text, 3, '0');
  RETURN new_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.generate_doctor_code()
RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE
  new_code TEXT;
  done BOOLEAN := false;
BEGIN
  WHILE NOT done LOOP
    new_code := 'DOC-' || lpad((floor(random() * 99999 + 1))::int::text, 5, '0');
    done := NOT EXISTS (SELECT 1 FROM public.doctors WHERE doctor_code = new_code);
  END LOOP;
  RETURN new_code;
END;
$$;

CREATE OR REPLACE FUNCTION public.generate_patient_id()
RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE
  seq INT;
BEGIN
  SELECT COALESCE(MAX(CAST(substring(patient_id from 'MM-P(\d+)') AS INT)), 0) + 1
  INTO seq FROM public.patients WHERE patient_id ~ '^MM-P[0-9]+$';
  RETURN 'MM-P' || lpad(seq::text, 4, '0');
END;
$$;

ALTER TABLE public.doctors ADD COLUMN IF NOT EXISTS doctor_id TEXT UNIQUE;
ALTER TABLE public.doctors ADD COLUMN IF NOT EXISTS doctor_code TEXT UNIQUE;
ALTER TABLE public.doctors ADD COLUMN IF NOT EXISTS name TEXT;
ALTER TABLE public.doctors ADD COLUMN IF NOT EXISTS email TEXT;
ALTER TABLE public.doctors ADD COLUMN IF NOT EXISTS specialization TEXT;
ALTER TABLE public.doctors ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'pending'
  CHECK (status IN ('pending', 'approved', 'suspended', 'rejected'));

ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS name TEXT;
ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS email TEXT;
ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS wellness_contact_email TEXT;

-- Add FK on assigned_doctor_id if missing
DO $$ BEGIN
  ALTER TABLE public.patients
    ADD CONSTRAINT patients_assigned_doctor_id_fkey
    FOREIGN KEY (assigned_doctor_id) REFERENCES public.doctors(id);
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE OR REPLACE FUNCTION public.link_patient_to_doctor_by_email(
  _patient_record_id UUID,
  _wellness_email TEXT
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _doctor_id UUID;
  _doctor_user_id UUID;
BEGIN
  IF _wellness_email IS NULL OR trim(_wellness_email) = '' THEN
    RETURN NULL;
  END IF;

  SELECT d.id, d.user_id INTO _doctor_id, _doctor_user_id
  FROM public.doctors d
  JOIN auth.users u ON u.id = d.user_id
  WHERE lower(trim(u.email)) = lower(trim(_wellness_email))
     OR lower(trim(d.email)) = lower(trim(_wellness_email))
  LIMIT 1;

  IF _doctor_id IS NULL THEN
    RETURN NULL;
  END IF;

  UPDATE public.patients
  SET assigned_doctor_id = _doctor_id,
      wellness_contact_email = lower(trim(_wellness_email))
  WHERE id = _patient_record_id;

  INSERT INTO public.doctor_patient_relationships (doctor_id, patient_id, status)
  VALUES (_doctor_id, _patient_record_id, 'active')
  ON CONFLICT (doctor_id, patient_id) DO UPDATE SET status = 'active';

  RETURN _doctor_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.approve_doctor(_doctor_uuid UUID)
RETURNS public.doctors
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  result public.doctors;
BEGIN
  IF NOT public.has_role(auth.uid(), 'super_admin') AND NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  UPDATE public.doctors SET
    status = 'approved',
    doctor_id = COALESCE(doctor_id, public.generate_doctor_id()),
    doctor_code = COALESCE(doctor_code, public.generate_doctor_code()),
    updated_at = now()
  WHERE id = _doctor_uuid
  RETURNING * INTO result;

  INSERT INTO public.audit_logs (actor_id, action_type, entity_type, entity_id, details)
  VALUES (auth.uid(), 'approve_doctor', 'doctors', _doctor_uuid, jsonb_build_object('doctor_id', result.doctor_id));

  RETURN result;
END;
$$;

CREATE OR REPLACE FUNCTION public.suspend_doctor(_doctor_uuid UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'super_admin') AND NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;
  UPDATE public.doctors SET status = 'suspended', updated_at = now() WHERE id = _doctor_uuid;
  INSERT INTO public.audit_logs (actor_id, action_type, entity_type, entity_id, details)
  VALUES (auth.uid(), 'suspend_doctor', 'doctors', _doctor_uuid, '{}');
END;
$$;

-- -----------------------------------------------------------------------------
-- SECTION 4: Anxiety level column
-- -----------------------------------------------------------------------------

ALTER TABLE public.mood_entries
  ADD COLUMN IF NOT EXISTS anxiety_level INTEGER CHECK (anxiety_level BETWEEN 1 AND 5);

COMMENT ON COLUMN public.mood_entries.anxiety_level IS 'Patient-reported anxiety level (1-5) from daily check-in';

-- -----------------------------------------------------------------------------
-- SECTION 5: Helper functions
-- -----------------------------------------------------------------------------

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

-- -----------------------------------------------------------------------------
-- SECTION 6: Unified signup handler + trigger
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  signup_role TEXT;
  _patient_uuid UUID;
  _doctor_uuid UUID;
  _wellness_email TEXT;
  _assigned_doctor UUID;
  _role public.app_role;
BEGIN
  signup_role := COALESCE(NEW.raw_user_meta_data->>'role', 'patient');
  _wellness_email := NEW.raw_user_meta_data->>'wellness_contact_email';

  IF public.is_super_admin_email(NEW.email) THEN
    _role := 'super_admin';
  ELSIF signup_role = 'admin' THEN
    _role := 'admin';
  ELSIF signup_role = 'doctor' THEN
    _role := 'doctor';
  ELSE
    _role := 'patient';
  END IF;

  INSERT INTO public.profiles (user_id, full_name, email)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'full_name', ''), NEW.email)
  ON CONFLICT (user_id) DO UPDATE SET full_name = EXCLUDED.full_name, email = EXCLUDED.email;

  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, _role)
  ON CONFLICT (user_id) DO UPDATE SET role = EXCLUDED.role;

  IF _role = 'doctor' THEN
    INSERT INTO public.doctors (
      user_id, name, email, clinic_name, specialty, specialization,
      license_number, phone, status
    ) VALUES (
      NEW.id,
      COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
      NEW.email,
      COALESCE(NEW.raw_user_meta_data->>'clinic_name', 'Private Practice'),
      NEW.raw_user_meta_data->>'specialty',
      COALESCE(NEW.raw_user_meta_data->>'specialization', NEW.raw_user_meta_data->>'specialty'),
      NEW.raw_user_meta_data->>'license_number',
      NEW.raw_user_meta_data->>'phone',
      'pending'
    )
    ON CONFLICT (user_id) DO UPDATE SET
      name = EXCLUDED.name,
      email = EXCLUDED.email,
      clinic_name = EXCLUDED.clinic_name,
      specialization = EXCLUDED.specialization,
      license_number = EXCLUDED.license_number,
      phone = EXCLUDED.phone
    RETURNING id INTO _doctor_uuid;

  ELSIF _role = 'patient' THEN
    INSERT INTO public.patients (user_id, patient_id, name, email, wellness_contact_email)
    VALUES (
      NEW.id,
      public.generate_patient_id(),
      COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
      NEW.email,
      lower(trim(_wellness_email))
    )
    ON CONFLICT (user_id) DO UPDATE SET
      name = EXCLUDED.name,
      email = EXCLUDED.email,
      wellness_contact_email = EXCLUDED.wellness_contact_email
    RETURNING id INTO _patient_uuid;

    IF _patient_uuid IS NOT NULL AND _wellness_email IS NOT NULL THEN
      _assigned_doctor := public.link_patient_to_doctor_by_email(_patient_uuid, _wellness_email);
    END IF;
  END IF;

  INSERT INTO public.streaks (user_id) VALUES (NEW.id) ON CONFLICT DO NOTHING;

  RETURN NEW;
END;
$$;

DO $$ BEGIN
  DROP TRIGGER IF EXISTS on_auth_user_created_clinical ON auth.users;
  DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
  CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_new_user();
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'Trigger setup skipped: %', SQLERRM;
END $$;

-- -----------------------------------------------------------------------------
-- SECTION 7: Row Level Security
-- -----------------------------------------------------------------------------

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

DROP POLICY IF EXISTS "Patients view own record" ON public.patients;
CREATE POLICY "Patients view own record" ON public.patients FOR SELECT TO authenticated
USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Patients update own record" ON public.patients;
CREATE POLICY "Patients update own record" ON public.patients FOR UPDATE TO authenticated
USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Doctors view assigned patients" ON public.patients;
CREATE POLICY "Doctors view assigned patients" ON public.patients FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.doctor_patient_relationships dpr
    JOIN public.doctors d ON d.id = dpr.doctor_id
    WHERE dpr.patient_id = patients.id AND d.user_id = auth.uid() AND dpr.status = 'active'
  )
  OR public.is_doctor(auth.uid())
);

DROP POLICY IF EXISTS "Super admin view all patients" ON public.patients;
CREATE POLICY "Super admin view all patients" ON public.patients FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'super_admin') OR public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Doctors manage own profile" ON public.doctors;
CREATE POLICY "Doctors manage own profile" ON public.doctors FOR ALL TO authenticated
USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Patients view assigned doctor" ON public.doctors;
CREATE POLICY "Patients view assigned doctor" ON public.doctors FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.doctor_patient_relationships dpr
    JOIN public.patients p ON p.id = dpr.patient_id
    WHERE dpr.doctor_id = doctors.id AND p.user_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "Super admin view all doctors" ON public.doctors;
CREATE POLICY "Super admin view all doctors" ON public.doctors FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'super_admin') OR public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Super admin manage doctors" ON public.doctors;
CREATE POLICY "Super admin manage doctors" ON public.doctors FOR UPDATE TO authenticated
USING (public.has_role(auth.uid(), 'super_admin') OR public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Doctors manage relationships" ON public.doctor_patient_relationships;
CREATE POLICY "Doctors manage relationships" ON public.doctor_patient_relationships FOR ALL TO authenticated
USING (
  EXISTS (SELECT 1 FROM public.doctors d WHERE d.id = doctor_patient_relationships.doctor_id AND d.user_id = auth.uid())
)
WITH CHECK (
  EXISTS (SELECT 1 FROM public.doctors d WHERE d.id = doctor_patient_relationships.doctor_id AND d.user_id = auth.uid())
);

DROP POLICY IF EXISTS "Patients view own relationships" ON public.doctor_patient_relationships;
CREATE POLICY "Patients view own relationships" ON public.doctor_patient_relationships FOR SELECT TO authenticated
USING (
  EXISTS (SELECT 1 FROM public.patients p WHERE p.id = doctor_patient_relationships.patient_id AND p.user_id = auth.uid())
);

DROP POLICY IF EXISTS "Patients manage own mood entries" ON public.mood_entries;
CREATE POLICY "Patients manage own mood entries" ON public.mood_entries FOR ALL TO authenticated
USING (patient_id = public.get_my_patient_id())
WITH CHECK (patient_id = public.get_my_patient_id());

DROP POLICY IF EXISTS "Doctors view patient mood entries" ON public.mood_entries;
CREATE POLICY "Doctors view patient mood entries" ON public.mood_entries FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.doctor_patient_relationships dpr
    JOIN public.doctors d ON d.id = dpr.doctor_id
    WHERE dpr.patient_id = mood_entries.patient_id AND d.user_id = auth.uid() AND dpr.status = 'active'
  )
);

DROP POLICY IF EXISTS "Patients view assigned assessments" ON public.assessments;
CREATE POLICY "Patients view assigned assessments" ON public.assessments FOR SELECT TO authenticated
USING (patient_id IN (SELECT id FROM public.patients WHERE user_id = auth.uid()));

DROP POLICY IF EXISTS "Patients update own assessments" ON public.assessments;
CREATE POLICY "Patients update own assessments" ON public.assessments FOR UPDATE TO authenticated
USING (patient_id IN (SELECT id FROM public.patients WHERE user_id = auth.uid()));

DROP POLICY IF EXISTS "Doctors manage assessments" ON public.assessments;
CREATE POLICY "Doctors manage assessments" ON public.assessments FOR ALL TO authenticated
USING (
  assigned_by = public.get_my_doctor_id()
  OR created_by = auth.uid()
  OR public.has_role(auth.uid(), 'admin')
);

DROP POLICY IF EXISTS "Doctors manage clinical notes" ON public.clinical_notes;
CREATE POLICY "Doctors manage clinical notes" ON public.clinical_notes FOR ALL TO authenticated
USING (doctor_id = public.get_my_doctor_id())
WITH CHECK (doctor_id = public.get_my_doctor_id());

DROP POLICY IF EXISTS "Patients view own alerts" ON public.crisis_alerts;
CREATE POLICY "Patients view own alerts" ON public.crisis_alerts FOR SELECT TO authenticated
USING (patient_id IN (SELECT id FROM public.patients WHERE user_id = auth.uid()));

DROP POLICY IF EXISTS "Doctors manage crisis alerts" ON public.crisis_alerts;
CREATE POLICY "Doctors manage crisis alerts" ON public.crisis_alerts FOR ALL TO authenticated
USING (
  doctor_id = public.get_my_doctor_id()
  OR EXISTS (
    SELECT 1 FROM public.doctor_patient_relationships dpr
    JOIN public.doctors d ON d.id = dpr.doctor_id
    WHERE dpr.patient_id = crisis_alerts.patient_id AND d.user_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "Patients view own appointments" ON public.appointments;
CREATE POLICY "Patients view own appointments" ON public.appointments FOR SELECT TO authenticated
USING (patient_id IN (SELECT id FROM public.patients WHERE user_id = auth.uid()));

DROP POLICY IF EXISTS "Doctors manage appointments" ON public.appointments;
CREATE POLICY "Doctors manage appointments" ON public.appointments FOR ALL TO authenticated
USING (doctor_id = public.get_my_doctor_id())
WITH CHECK (doctor_id = public.get_my_doctor_id());

DROP POLICY IF EXISTS "Patients view own recommendations" ON public.ai_recommendations;
CREATE POLICY "Patients view own recommendations" ON public.ai_recommendations FOR SELECT TO authenticated
USING (patient_id IN (SELECT id FROM public.patients WHERE user_id = auth.uid()));

DROP POLICY IF EXISTS "Doctors view patient recommendations" ON public.ai_recommendations;
CREATE POLICY "Doctors view patient recommendations" ON public.ai_recommendations FOR ALL TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.doctor_patient_relationships dpr
    JOIN public.doctors d ON d.id = dpr.doctor_id
    WHERE dpr.patient_id = ai_recommendations.patient_id AND d.user_id = auth.uid()
  )
);

-- -----------------------------------------------------------------------------
-- SECTION 8: Realtime publication (ignore if already added)
-- -----------------------------------------------------------------------------

DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.crisis_alerts;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.appointments;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- -----------------------------------------------------------------------------
-- SECTION 9: Indexes
-- -----------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_mood_entries_patient_date ON public.mood_entries(patient_id, entry_date DESC);
CREATE INDEX IF NOT EXISTS idx_crisis_alerts_doctor_status ON public.crisis_alerts(doctor_id, status);
CREATE INDEX IF NOT EXISTS idx_assessments_patient_status ON public.assessments(patient_id, status);
CREATE INDEX IF NOT EXISTS idx_patients_patient_id ON public.patients(patient_id);
CREATE INDEX IF NOT EXISTS idx_doctors_status ON public.doctors(status);
CREATE INDEX IF NOT EXISTS idx_doctors_email ON public.doctors(lower(email));
CREATE INDEX IF NOT EXISTS idx_patients_wellness_email ON public.patients(lower(wellness_contact_email));

-- -----------------------------------------------------------------------------
-- SECTION 10: Backfill existing users
-- -----------------------------------------------------------------------------

-- Convert legacy 'user' roles to 'patient'
UPDATE public.user_roles SET role = 'patient' WHERE role = 'user';

-- Backfill profiles for existing auth users
INSERT INTO public.profiles (user_id, full_name, email)
SELECT u.id,
       COALESCE(u.raw_user_meta_data->>'full_name', ''),
       u.email
FROM auth.users u
WHERE NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.user_id = u.id)
ON CONFLICT (user_id) DO NOTHING;

-- Backfill patient records
INSERT INTO public.patients (user_id, patient_id, name, email)
SELECT u.id,
       public.generate_patient_id(),
       COALESCE(u.raw_user_meta_data->>'full_name', ''),
       u.email
FROM auth.users u
JOIN public.user_roles ur ON ur.user_id = u.id AND ur.role = 'patient'
WHERE NOT EXISTS (SELECT 1 FROM public.patients p WHERE p.user_id = u.id)
ON CONFLICT (user_id) DO NOTHING;

-- Backfill doctor records
INSERT INTO public.doctors (user_id, name, email, clinic_name, specialty, status)
SELECT u.id,
       COALESCE(u.raw_user_meta_data->>'full_name', ''),
       u.email,
       COALESCE(u.raw_user_meta_data->>'clinic_name', 'Private Practice'),
       u.raw_user_meta_data->>'specialty',
       'pending'
FROM auth.users u
JOIN public.user_roles ur ON ur.user_id = u.id AND ur.role = 'doctor'
WHERE NOT EXISTS (SELECT 1 FROM public.doctors d WHERE d.user_id = u.id)
ON CONFLICT (user_id) DO NOTHING;

-- Link journal entries to patient records
UPDATE public.journal_entries je
SET patient_id = p.id
FROM public.patients p
WHERE je.user_id = p.user_id AND je.patient_id IS NULL;

-- Sync assigned_doctor_id from relationships
UPDATE public.patients p
SET assigned_doctor_id = dpr.doctor_id
FROM public.doctor_patient_relationships dpr
WHERE p.id = dpr.patient_id AND p.assigned_doctor_id IS NULL AND dpr.status = 'active';

-- -----------------------------------------------------------------------------
-- SECTION 11: Super admin for incognitoshimul@gmail.com
-- -----------------------------------------------------------------------------

UPDATE public.user_roles ur
SET role = 'super_admin'
FROM auth.users u
WHERE u.id = ur.user_id AND public.is_super_admin_email(u.email);

INSERT INTO public.user_roles (user_id, role)
SELECT u.id, 'super_admin'
FROM auth.users u
WHERE public.is_super_admin_email(u.email)
  AND NOT EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = u.id);

-- -----------------------------------------------------------------------------
-- SECTION 12: RPC grants + PostgREST schema reload
-- -----------------------------------------------------------------------------

GRANT EXECUTE ON FUNCTION public.approve_doctor(UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.suspend_doctor(UUID) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';

-- =============================================================================
-- Done. Run verification queries from scripts/SETUP_DATABASE.md
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Admin approval + handle_new_user (platform admins pending until approved)
-- -----------------------------------------------------------------------------
-- Admin must be approved by Super Admin; doctor approve/suspend = Super Admin only

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS approval_status TEXT NOT NULL DEFAULT 'active'
  CHECK (approval_status IN ('pending', 'active', 'suspended'));

COMMENT ON COLUMN public.profiles.approval_status IS 'Platform admins: pending until Super Admin approves. Patients/doctors use active + doctors.status.';

CREATE OR REPLACE FUNCTION public.approve_doctor(_doctor_uuid UUID)
RETURNS public.doctors
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  result public.doctors;
BEGIN
  IF NOT public.has_role(auth.uid(), 'super_admin') THEN
    RAISE EXCEPTION 'Only Super Admin can approve doctors';
  END IF;

  UPDATE public.doctors SET
    status = 'approved',
    doctor_id = COALESCE(doctor_id, public.generate_doctor_id()),
    doctor_code = COALESCE(doctor_code, public.generate_doctor_code()),
    updated_at = now()
  WHERE id = _doctor_uuid
  RETURNING * INTO result;

  INSERT INTO public.audit_logs (actor_id, action_type, entity_type, entity_id, details)
  VALUES (auth.uid(), 'approve_doctor', 'doctors', _doctor_uuid, jsonb_build_object('doctor_id', result.doctor_id));

  RETURN result;
END;
$$;

CREATE OR REPLACE FUNCTION public.suspend_doctor(_doctor_uuid UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'super_admin') THEN
    RAISE EXCEPTION 'Only Super Admin can suspend doctors';
  END IF;
  UPDATE public.doctors SET status = 'suspended', updated_at = now() WHERE id = _doctor_uuid;
  INSERT INTO public.audit_logs (actor_id, action_type, entity_type, entity_id, details)
  VALUES (auth.uid(), 'suspend_doctor', 'doctors', _doctor_uuid, '{}');
END;
$$;

CREATE OR REPLACE FUNCTION public.approve_platform_admin(_user_uuid UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'super_admin') THEN
    RAISE EXCEPTION 'Only Super Admin can approve admins';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = _user_uuid AND ur.role = 'admin'
  ) THEN
    RAISE EXCEPTION 'User is not a platform admin';
  END IF;

  UPDATE public.profiles
  SET approval_status = 'active', updated_at = now()
  WHERE user_id = _user_uuid;

  INSERT INTO public.audit_logs (actor_id, action_type, entity_type, entity_id, details)
  VALUES (auth.uid(), 'approve_platform_admin', 'profiles', _user_uuid, '{}');
END;
$$;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  signup_role TEXT;
  _patient_uuid UUID;
  _doctor_uuid UUID;
  _wellness_email TEXT;
  _assigned_doctor UUID;
  _role public.app_role;
  _approval_status TEXT := 'active';
BEGIN
  signup_role := COALESCE(NEW.raw_user_meta_data->>'role', 'patient');
  _wellness_email := NEW.raw_user_meta_data->>'wellness_contact_email';

  IF public.is_super_admin_email(NEW.email) THEN
    _role := 'super_admin';
  ELSIF signup_role = 'admin' THEN
    _role := 'admin';
    _approval_status := 'pending';
  ELSIF signup_role = 'doctor' THEN
    _role := 'doctor';
  ELSE
    _role := 'patient';
  END IF;

  INSERT INTO public.profiles (user_id, full_name, email, approval_status)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'full_name', ''), NEW.email, _approval_status)
  ON CONFLICT (user_id) DO UPDATE SET
    full_name = EXCLUDED.full_name,
    email = EXCLUDED.email,
    approval_status = CASE
      WHEN _role = 'admin' AND public.profiles.approval_status = 'active' THEN public.profiles.approval_status
      ELSE EXCLUDED.approval_status
    END;

  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, _role)
  ON CONFLICT (user_id) DO UPDATE SET role = EXCLUDED.role;

  IF _role = 'doctor' THEN
    INSERT INTO public.doctors (
      user_id, name, email, clinic_name, specialty, specialization,
      license_number, phone, status
    ) VALUES (
      NEW.id,
      COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
      NEW.email,
      COALESCE(NEW.raw_user_meta_data->>'clinic_name', 'Private Practice'),
      NEW.raw_user_meta_data->>'specialty',
      COALESCE(NEW.raw_user_meta_data->>'specialization', NEW.raw_user_meta_data->>'specialty'),
      NEW.raw_user_meta_data->>'license_number',
      NEW.raw_user_meta_data->>'phone',
      'pending'
    )
    ON CONFLICT (user_id) DO UPDATE SET
      name = EXCLUDED.name,
      email = EXCLUDED.email,
      clinic_name = EXCLUDED.clinic_name,
      specialization = EXCLUDED.specialization,
      license_number = EXCLUDED.license_number,
      phone = EXCLUDED.phone;

  ELSIF _role = 'patient' THEN
    INSERT INTO public.patients (user_id, patient_id, name, email, wellness_contact_email)
    VALUES (
      NEW.id,
      public.generate_patient_id(),
      COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
      NEW.email,
      lower(trim(_wellness_email))
    )
    ON CONFLICT (user_id) DO UPDATE SET
      name = EXCLUDED.name,
      email = EXCLUDED.email,
      wellness_contact_email = EXCLUDED.wellness_contact_email
    RETURNING id INTO _patient_uuid;

    IF _patient_uuid IS NOT NULL AND _wellness_email IS NOT NULL THEN
      _assigned_doctor := public.link_patient_to_doctor_by_email(_patient_uuid, _wellness_email);
    END IF;
  END IF;

  INSERT INTO public.streaks (user_id) VALUES (NEW.id) ON CONFLICT DO NOTHING;

  RETURN NEW;
END;
$$;

GRANT EXECUTE ON FUNCTION public.approve_doctor(UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.suspend_doctor(UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.approve_platform_admin(UUID) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
