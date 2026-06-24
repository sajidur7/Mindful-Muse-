-- Mindful Muse Clinical Platform v2
-- Wellness scores, medications, early warnings, clinics, goals, tags, consents, referrals

-- ─── Clinics (multi-doctor structure) ───
CREATE TABLE IF NOT EXISTS public.clinics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  address JSONB DEFAULT '{}',
  logo_url TEXT,
  subscription_tier TEXT NOT NULL DEFAULT 'professional'
    CHECK (subscription_tier IN ('free', 'professional', 'enterprise')),
  max_patients INT DEFAULT 20,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.doctors ADD COLUMN IF NOT EXISTS clinic_id UUID REFERENCES public.clinics(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS public.clinic_admins (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id UUID NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (clinic_id, user_id)
);

-- ─── Patient wellness & engagement scores ───
CREATE TABLE IF NOT EXISTS public.patient_wellness_scores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE UNIQUE,
  wellness_score INT NOT NULL DEFAULT 50 CHECK (wellness_score BETWEEN 0 AND 100),
  engagement_score INT NOT NULL DEFAULT 50 CHECK (engagement_score BETWEEN 0 AND 100),
  risk_level TEXT NOT NULL DEFAULT 'low' CHECK (risk_level IN ('low', 'medium', 'high', 'critical')),
  mood_component INT DEFAULT 0,
  journal_component INT DEFAULT 0,
  assessment_component INT DEFAULT 0,
  sleep_component INT DEFAULT 0,
  activity_component INT DEFAULT 0,
  computed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ─── Medications ───
CREATE TABLE IF NOT EXISTS public.patient_medications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  doctor_id UUID NOT NULL REFERENCES public.doctors(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  dosage TEXT NOT NULL,
  frequency TEXT NOT NULL DEFAULT 'Once Daily',
  instructions TEXT,
  start_date DATE NOT NULL DEFAULT CURRENT_DATE,
  end_date DATE,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.medication_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  medication_id UUID NOT NULL REFERENCES public.patient_medications(id) ON DELETE CASCADE,
  patient_id UUID NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  log_date DATE NOT NULL DEFAULT CURRENT_DATE,
  status TEXT NOT NULL CHECK (status IN ('taken', 'missed', 'skipped')),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (medication_id, log_date)
);

-- ─── Early warnings (proactive) ───
CREATE TABLE IF NOT EXISTS public.early_warnings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  doctor_id UUID REFERENCES public.doctors(id) ON DELETE SET NULL,
  warning_type TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'medium' CHECK (severity IN ('low', 'medium', 'high')),
  title TEXT NOT NULL,
  description TEXT,
  rule_triggered TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'acknowledged', 'resolved')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ─── AI weekly summaries ───
CREATE TABLE IF NOT EXISTS public.patient_weekly_summaries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  doctor_id UUID REFERENCES public.doctors(id) ON DELETE SET NULL,
  week_start DATE NOT NULL,
  summary_text TEXT NOT NULL,
  mood_change_pct NUMERIC(6,2),
  risk_level TEXT DEFAULT 'low',
  recommended_action TEXT,
  ai_generated BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (patient_id, week_start)
);

-- ─── Therapy goals ───
CREATE TABLE IF NOT EXISTS public.therapy_goals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  doctor_id UUID NOT NULL REFERENCES public.doctors(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  target_progress INT NOT NULL DEFAULT 100 CHECK (target_progress BETWEEN 1 AND 100),
  current_progress INT NOT NULL DEFAULT 0 CHECK (current_progress BETWEEN 0 AND 100),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'paused')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ─── Patient tags ───
CREATE TABLE IF NOT EXISTS public.patient_tags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  doctor_id UUID NOT NULL REFERENCES public.doctors(id) ON DELETE CASCADE,
  tag TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (patient_id, doctor_id, tag)
);

-- ─── Consent management ───
CREATE TABLE IF NOT EXISTS public.patient_consents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  doctor_id UUID NOT NULL REFERENCES public.doctors(id) ON DELETE CASCADE,
  consent_type TEXT NOT NULL DEFAULT 'data_sharing',
  granted BOOLEAN NOT NULL DEFAULT false,
  granted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (patient_id, doctor_id, consent_type)
);

-- ─── Patient referrals / transfers ───
CREATE TABLE IF NOT EXISTS public.patient_referrals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  from_doctor_id UUID NOT NULL REFERENCES public.doctors(id) ON DELETE CASCADE,
  to_doctor_id UUID NOT NULL REFERENCES public.doctors(id) ON DELETE CASCADE,
  reason TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'completed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ─── AI suggested interventions ───
CREATE TABLE IF NOT EXISTS public.ai_interventions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  doctor_id UUID REFERENCES public.doctors(id) ON DELETE SET NULL,
  intervention_type TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'suggested' CHECK (status IN ('suggested', 'accepted', 'dismissed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ─── Assessment library templates ───
CREATE TABLE IF NOT EXISTS public.assessment_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assessment_type TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  description TEXT,
  question_count INT NOT NULL DEFAULT 9,
  active BOOLEAN NOT NULL DEFAULT true
);

INSERT INTO public.assessment_templates (assessment_type, title, description, question_count) VALUES
  ('phq9', 'PHQ-9', 'Patient Health Questionnaire — depression screening', 9),
  ('gad7', 'GAD-7', 'Generalized Anxiety Disorder scale', 7),
  ('burnout', 'Burnout Inventory', 'Work-related burnout screening', 12),
  ('stress', 'Perceived Stress Scale', 'Stress level assessment', 10),
  ('sleep', 'Sleep Quality Index', 'Sleep pattern evaluation', 8),
  ('ptsd', 'PTSD Screening', 'Post-traumatic stress screening', 10),
  ('mood_disorder', 'Mood Disorder Screening', 'Bipolar/mood spectrum screening', 15)
ON CONFLICT (assessment_type) DO NOTHING;

-- ─── Clinical audit trail ───
CREATE TABLE IF NOT EXISTS public.clinical_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID NOT NULL REFERENCES auth.users(id),
  patient_id UUID REFERENCES public.patients(id) ON DELETE SET NULL,
  action_type TEXT NOT NULL,
  entity_type TEXT,
  entity_id UUID,
  details JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ─── Fix manual patient linking (sync assigned_doctor_id) ───
CREATE OR REPLACE FUNCTION public.sync_patient_assigned_doctor()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status = 'active' THEN
    UPDATE public.patients SET assigned_doctor_id = NEW.doctor_id, updated_at = now()
    WHERE id = NEW.patient_id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_assigned_doctor ON public.doctor_patient_relationships;
CREATE TRIGGER trg_sync_assigned_doctor
  AFTER INSERT OR UPDATE OF status ON public.doctor_patient_relationships
  FOR EACH ROW EXECUTE FUNCTION public.sync_patient_assigned_doctor();

-- ─── RLS ───
ALTER TABLE public.clinics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patient_wellness_scores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patient_medications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.medication_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.early_warnings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patient_weekly_summaries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.therapy_goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patient_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patient_consents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patient_referrals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_interventions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assessment_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clinical_audit_logs ENABLE ROW LEVEL SECURITY;

-- Helper: doctor has active relationship with patient
CREATE OR REPLACE FUNCTION public.doctor_has_patient(_doctor_user_id UUID, _patient_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.doctors d
    JOIN public.doctor_patient_relationships dpr ON dpr.doctor_id = d.id AND dpr.status = 'active'
    WHERE d.user_id = _doctor_user_id AND dpr.patient_id = _patient_id
  );
$$;

-- Clinics: doctors in clinic can read
DROP POLICY IF EXISTS "Doctors read own clinic" ON public.clinics;
CREATE POLICY "Doctors read own clinic" ON public.clinics FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.doctors d WHERE d.clinic_id = clinics.id AND d.user_id = auth.uid()));

DROP POLICY IF EXISTS "Admins manage clinics" ON public.clinics;
CREATE POLICY "Admins manage clinics" ON public.clinics FOR ALL TO authenticated
USING (EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid() AND ur.role::text IN ('admin', 'super_admin')));

-- Wellness scores
DROP POLICY IF EXISTS "Patients read own wellness score" ON public.patient_wellness_scores;
CREATE POLICY "Patients read own wellness score" ON public.patient_wellness_scores FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.patients p WHERE p.user_id = auth.uid() AND p.id = patient_wellness_scores.patient_id));

DROP POLICY IF EXISTS "Doctors read patient wellness scores" ON public.patient_wellness_scores;
CREATE POLICY "Doctors read patient wellness scores" ON public.patient_wellness_scores FOR SELECT TO authenticated
USING (public.doctor_has_patient(auth.uid(), patient_id));

DROP POLICY IF EXISTS "System upsert wellness scores" ON public.patient_wellness_scores;
CREATE POLICY "System upsert wellness scores" ON public.patient_wellness_scores FOR ALL TO authenticated
USING (EXISTS (SELECT 1 FROM public.patients p WHERE p.user_id = auth.uid() AND p.id = patient_wellness_scores.patient_id)
    OR public.doctor_has_patient(auth.uid(), patient_id))
WITH CHECK (EXISTS (SELECT 1 FROM public.patients p WHERE p.user_id = auth.uid() AND p.id = patient_wellness_scores.patient_id)
    OR public.doctor_has_patient(auth.uid(), patient_id));

-- Medications
DROP POLICY IF EXISTS "Doctors manage medications" ON public.patient_medications;
CREATE POLICY "Doctors manage medications" ON public.patient_medications FOR ALL TO authenticated
USING (EXISTS (SELECT 1 FROM public.doctors d WHERE d.user_id = auth.uid() AND d.id = patient_medications.doctor_id))
WITH CHECK (EXISTS (SELECT 1 FROM public.doctors d WHERE d.user_id = auth.uid() AND d.id = patient_medications.doctor_id));

DROP POLICY IF EXISTS "Patients read medications" ON public.patient_medications;
CREATE POLICY "Patients read medications" ON public.patient_medications FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.patients p WHERE p.user_id = auth.uid() AND p.id = patient_medications.patient_id));

DROP POLICY IF EXISTS "Patients log medications" ON public.medication_logs;
CREATE POLICY "Patients log medications" ON public.medication_logs FOR ALL TO authenticated
USING (EXISTS (SELECT 1 FROM public.patients p WHERE p.user_id = auth.uid() AND p.id = medication_logs.patient_id))
WITH CHECK (EXISTS (SELECT 1 FROM public.patients p WHERE p.user_id = auth.uid() AND p.id = medication_logs.patient_id));

DROP POLICY IF EXISTS "Doctors read medication logs" ON public.medication_logs;
CREATE POLICY "Doctors read medication logs" ON public.medication_logs FOR SELECT TO authenticated
USING (public.doctor_has_patient(auth.uid(), patient_id));

-- Early warnings
DROP POLICY IF EXISTS "Doctors manage early warnings" ON public.early_warnings;
CREATE POLICY "Doctors manage early warnings" ON public.early_warnings FOR ALL TO authenticated
USING (EXISTS (SELECT 1 FROM public.doctors d WHERE d.user_id = auth.uid() AND d.id = early_warnings.doctor_id)
    OR public.doctor_has_patient(auth.uid(), patient_id))
WITH CHECK (public.doctor_has_patient(auth.uid(), patient_id)
    OR EXISTS (SELECT 1 FROM public.doctors d WHERE d.user_id = auth.uid() AND d.id = early_warnings.doctor_id));

DROP POLICY IF EXISTS "Patients read own warnings" ON public.early_warnings;
CREATE POLICY "Patients read own warnings" ON public.early_warnings FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.patients p WHERE p.user_id = auth.uid() AND p.id = early_warnings.patient_id));

-- Weekly summaries
DROP POLICY IF EXISTS "Doctors read weekly summaries" ON public.patient_weekly_summaries;
CREATE POLICY "Doctors read weekly summaries" ON public.patient_weekly_summaries FOR ALL TO authenticated
USING (public.doctor_has_patient(auth.uid(), patient_id))
WITH CHECK (public.doctor_has_patient(auth.uid(), patient_id));

DROP POLICY IF EXISTS "Patients read own summaries" ON public.patient_weekly_summaries;
CREATE POLICY "Patients read own summaries" ON public.patient_weekly_summaries FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.patients p WHERE p.user_id = auth.uid() AND p.id = patient_weekly_summaries.patient_id));

-- Goals, tags, consents, referrals, interventions
DROP POLICY IF EXISTS "Doctors manage goals" ON public.therapy_goals;
CREATE POLICY "Doctors manage goals" ON public.therapy_goals FOR ALL TO authenticated
USING (EXISTS (SELECT 1 FROM public.doctors d WHERE d.user_id = auth.uid() AND d.id = therapy_goals.doctor_id))
WITH CHECK (EXISTS (SELECT 1 FROM public.doctors d WHERE d.user_id = auth.uid() AND d.id = therapy_goals.doctor_id));

DROP POLICY IF EXISTS "Patients read goals" ON public.therapy_goals;
CREATE POLICY "Patients read goals" ON public.therapy_goals FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.patients p WHERE p.user_id = auth.uid() AND p.id = therapy_goals.patient_id));

DROP POLICY IF EXISTS "Doctors manage tags" ON public.patient_tags;
CREATE POLICY "Doctors manage tags" ON public.patient_tags FOR ALL TO authenticated
USING (EXISTS (SELECT 1 FROM public.doctors d WHERE d.user_id = auth.uid() AND d.id = patient_tags.doctor_id))
WITH CHECK (EXISTS (SELECT 1 FROM public.doctors d WHERE d.user_id = auth.uid() AND d.id = patient_tags.doctor_id));

DROP POLICY IF EXISTS "Patients read tags" ON public.patient_tags;
CREATE POLICY "Patients read tags" ON public.patient_tags FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.patients p WHERE p.user_id = auth.uid() AND p.id = patient_tags.patient_id));

DROP POLICY IF EXISTS "Consent read write" ON public.patient_consents;
CREATE POLICY "Consent read write" ON public.patient_consents FOR ALL TO authenticated
USING (EXISTS (SELECT 1 FROM public.patients p WHERE p.user_id = auth.uid() AND p.id = patient_consents.patient_id)
    OR EXISTS (SELECT 1 FROM public.doctors d WHERE d.user_id = auth.uid() AND d.id = patient_consents.doctor_id))
WITH CHECK (EXISTS (SELECT 1 FROM public.patients p WHERE p.user_id = auth.uid() AND p.id = patient_consents.patient_id)
    OR EXISTS (SELECT 1 FROM public.doctors d WHERE d.user_id = auth.uid() AND d.id = patient_consents.doctor_id));

DROP POLICY IF EXISTS "Doctors manage referrals" ON public.patient_referrals;
CREATE POLICY "Doctors manage referrals" ON public.patient_referrals FOR ALL TO authenticated
USING (EXISTS (SELECT 1 FROM public.doctors d WHERE d.user_id = auth.uid() AND (d.id = patient_referrals.from_doctor_id OR d.id = patient_referrals.to_doctor_id)))
WITH CHECK (EXISTS (SELECT 1 FROM public.doctors d WHERE d.user_id = auth.uid() AND d.id = patient_referrals.from_doctor_id));

DROP POLICY IF EXISTS "Doctors manage interventions" ON public.ai_interventions;
CREATE POLICY "Doctors manage interventions" ON public.ai_interventions FOR ALL TO authenticated
USING (public.doctor_has_patient(auth.uid(), patient_id))
WITH CHECK (public.doctor_has_patient(auth.uid(), patient_id));

DROP POLICY IF EXISTS "Anyone read assessment templates" ON public.assessment_templates;
CREATE POLICY "Anyone read assessment templates" ON public.assessment_templates FOR SELECT TO authenticated USING (active = true);

DROP POLICY IF EXISTS "Doctors read audit logs" ON public.clinical_audit_logs;
CREATE POLICY "Doctors read audit logs" ON public.clinical_audit_logs FOR SELECT TO authenticated
USING (actor_id = auth.uid() OR public.doctor_has_patient(auth.uid(), patient_id));

DROP POLICY IF EXISTS "Authenticated insert audit logs" ON public.clinical_audit_logs;
CREATE POLICY "Authenticated insert audit logs" ON public.clinical_audit_logs FOR INSERT TO authenticated
WITH CHECK (actor_id = auth.uid());

-- Seed default clinic for existing doctors
INSERT INTO public.clinics (name, subscription_tier, max_patients)
SELECT 'MindCare Clinic', 'professional', 999
WHERE NOT EXISTS (SELECT 1 FROM public.clinics WHERE name = 'MindCare Clinic');

UPDATE public.doctors d
SET clinic_id = c.id
FROM public.clinics c
WHERE d.clinic_id IS NULL AND c.name = 'MindCare Clinic';

CREATE INDEX IF NOT EXISTS idx_early_warnings_doctor ON public.early_warnings(doctor_id, status);
CREATE INDEX IF NOT EXISTS idx_medications_patient ON public.patient_medications(patient_id, active);
CREATE INDEX IF NOT EXISTS idx_weekly_summaries_patient ON public.patient_weekly_summaries(patient_id, week_start DESC);
