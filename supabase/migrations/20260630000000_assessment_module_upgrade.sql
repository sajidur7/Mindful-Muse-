-- Assessment module upgrade: templates metadata, assignment fields, custom templates, AI workflow statuses

-- Extend assessment_templates with clinical metadata
ALTER TABLE public.assessment_templates
  ADD COLUMN IF NOT EXISTS category TEXT,
  ADD COLUMN IF NOT EXISTS estimated_minutes INT DEFAULT 5,
  ADD COLUMN IF NOT EXISTS purpose TEXT;

-- Doctor-owned custom assessment templates
CREATE TABLE IF NOT EXISTS public.doctor_custom_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  doctor_id UUID NOT NULL REFERENCES public.doctors(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  purpose TEXT,
  questions JSONB NOT NULL DEFAULT '[]',
  estimated_minutes INT DEFAULT 5,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_doctor_custom_templates_doctor ON public.doctor_custom_templates(doctor_id);

-- Extend assessments for enhanced assignment + results
ALTER TABLE public.assessments
  ADD COLUMN IF NOT EXISTS priority TEXT DEFAULT 'medium' CHECK (priority IN ('high', 'medium', 'low')),
  ADD COLUMN IF NOT EXISTS patient_message TEXT,
  ADD COLUMN IF NOT EXISTS severity TEXT,
  ADD COLUMN IF NOT EXISTS max_score INTEGER,
  ADD COLUMN IF NOT EXISTS ai_summary TEXT,
  ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS doctor_note TEXT,
  ADD COLUMN IF NOT EXISTS custom_template_id UUID REFERENCES public.doctor_custom_templates(id) ON DELETE SET NULL;

-- Relax assessment_type constraint for new template types
ALTER TABLE public.assessments DROP CONSTRAINT IF EXISTS assessments_assessment_type_check;
ALTER TABLE public.assessments ADD CONSTRAINT assessments_assessment_type_check
  CHECK (assessment_type IN (
    'phq9', 'gad7', 'sleep', 'weekly_reflection', 'therapy_followup', 'custom',
    'stress', 'burnout', 'emotional_wellbeing'
  ));

-- AI recommendation workflow statuses
ALTER TABLE public.ai_recommendations DROP CONSTRAINT IF EXISTS ai_recommendations_status_check;
UPDATE public.ai_recommendations SET status = 'pending_approval' WHERE status = 'pending';
UPDATE public.ai_recommendations SET status = 'rejected' WHERE status = 'dismissed';
UPDATE public.ai_recommendations SET status = 'approved' WHERE status = 'assigned';
ALTER TABLE public.ai_recommendations ADD CONSTRAINT ai_recommendations_status_check
  CHECK (status IN ('pending_approval', 'approved', 'rejected', 'deferred', 'pending', 'reviewed', 'assigned', 'dismissed'));

-- Seed / update standard assessment templates
INSERT INTO public.assessment_templates (assessment_type, title, description, question_count, category, estimated_minutes, purpose) VALUES
  ('phq9', 'PHQ-9', 'Patient Health Questionnaire — depression screening', 9, 'Depression', 5, 'Screen for depressive symptoms and monitor severity over time'),
  ('gad7', 'GAD-7', 'Generalized Anxiety Disorder scale', 7, 'Anxiety', 4, 'Measure generalized anxiety severity'),
  ('stress', 'Perceived Stress Scale', 'Stress level assessment', 5, 'Stress', 4, 'Evaluate perceived stress in daily life'),
  ('burnout', 'Burnout Inventory', 'Work-related burnout screening', 5, 'Burnout', 4, 'Identify emotional exhaustion and burnout risk'),
  ('sleep', 'Sleep Quality Index', 'Sleep pattern evaluation', 5, 'Sleep', 4, 'Assess sleep quality and disturbances'),
  ('emotional_wellbeing', 'Emotional Wellbeing', 'Holistic emotional health check', 5, 'Wellbeing', 4, 'Broad emotional wellness screening'),
  ('weekly_reflection', 'Weekly Reflection', 'Structured weekly self-reflection', 5, 'Reflection', 6, 'Guide patient reflection on the past week'),
  ('custom', 'Custom Assessment', 'Doctor-defined questionnaire', 0, 'Custom', 5, 'Tailored questions for individual patient needs')
ON CONFLICT (assessment_type) DO UPDATE SET
  title = EXCLUDED.title,
  description = EXCLUDED.description,
  question_count = EXCLUDED.question_count,
  category = EXCLUDED.category,
  estimated_minutes = EXCLUDED.estimated_minutes,
  purpose = EXCLUDED.purpose;

ALTER TABLE public.doctor_custom_templates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Doctors manage own custom templates" ON public.doctor_custom_templates;
CREATE POLICY "Doctors manage own custom templates" ON public.doctor_custom_templates
  FOR ALL TO authenticated
  USING (doctor_id IN (SELECT id FROM public.doctors WHERE user_id = auth.uid()))
  WITH CHECK (doctor_id IN (SELECT id FROM public.doctors WHERE user_id = auth.uid()));

CREATE INDEX IF NOT EXISTS idx_assessments_patient_type_completed ON public.assessments(patient_id, assessment_type, completed_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_recommendations_status ON public.ai_recommendations(status);
