-- Allow PTSD and mood disorder assessment types; seed library metadata

ALTER TABLE public.assessments DROP CONSTRAINT IF EXISTS assessments_assessment_type_check;
ALTER TABLE public.assessments ADD CONSTRAINT assessments_assessment_type_check
  CHECK (assessment_type IN (
    'phq9', 'gad7', 'sleep', 'weekly_reflection', 'therapy_followup', 'custom',
    'stress', 'burnout', 'emotional_wellbeing', 'ptsd', 'mood_disorder'
  ));

INSERT INTO public.assessment_templates (assessment_type, title, description, question_count, category, estimated_minutes, purpose) VALUES
  ('ptsd', 'PTSD Screening', 'Post-traumatic stress screening', 10, 'Trauma', 5, 'Screen for post-traumatic stress symptoms'),
  ('mood_disorder', 'Mood Disorder Screening', 'Bipolar/mood spectrum screening', 15, 'Mood', 8, 'Identify mood elevation and depression patterns')
ON CONFLICT (assessment_type) DO UPDATE SET
  title = EXCLUDED.title,
  description = EXCLUDED.description,
  question_count = EXCLUDED.question_count,
  category = EXCLUDED.category,
  estimated_minutes = EXCLUDED.estimated_minutes,
  purpose = EXCLUDED.purpose,
  active = true;
