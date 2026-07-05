-- Allow ptsd and mood_disorder assessment types (seeded in assessment_templates)

ALTER TABLE public.assessments DROP CONSTRAINT IF EXISTS assessments_assessment_type_check;
ALTER TABLE public.assessments ADD CONSTRAINT assessments_assessment_type_check
  CHECK (assessment_type IN (
    'phq9', 'gad7', 'sleep', 'weekly_reflection', 'therapy_followup', 'custom',
    'stress', 'burnout', 'emotional_wellbeing', 'ptsd', 'mood_disorder'
  ));
