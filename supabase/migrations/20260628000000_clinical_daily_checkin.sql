-- Clinical Daily Check-In upgrade — extend mood_entries with multi-section form data
-- Keeps one-per-day constraint; adds JSONB + indexed scalar columns for queries.

ALTER TABLE public.mood_entries
  ADD COLUMN IF NOT EXISTS clinical_responses JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS check_in_analysis JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS wellness_score INTEGER CHECK (wellness_score IS NULL OR wellness_score BETWEEN 0 AND 100),
  ADD COLUMN IF NOT EXISTS risk_level TEXT CHECK (risk_level IS NULL OR risk_level IN ('low', 'medium', 'high', 'critical')),
  ADD COLUMN IF NOT EXISTS hours_slept NUMERIC(4,1) CHECK (hours_slept IS NULL OR (hours_slept >= 0 AND hours_slept <= 12)),
  ADD COLUMN IF NOT EXISTS anxiety_score INTEGER CHECK (anxiety_score IS NULL OR (anxiety_score >= 1 AND anxiety_score <= 10)),
  ADD COLUMN IF NOT EXISTS stress_score INTEGER CHECK (stress_score IS NULL OR (stress_score >= 1 AND stress_score <= 10)),
  ADD COLUMN IF NOT EXISTS energy_score INTEGER CHECK (energy_score IS NULL OR (energy_score >= 1 AND energy_score <= 10)),
  ADD COLUMN IF NOT EXISTS is_clinical BOOLEAN NOT NULL DEFAULT false;

COMMENT ON COLUMN public.mood_entries.clinical_responses IS 'Full clinical check-in form payload (sections 1–7)';
COMMENT ON COLUMN public.mood_entries.check_in_analysis IS 'Computed wellness score, labels, recommendation, deltas';
COMMENT ON COLUMN public.mood_entries.wellness_score IS 'Daily wellness score 0–100 from clinical check-in';
COMMENT ON COLUMN public.mood_entries.is_clinical IS 'True when submitted via clinical multi-section check-in';

CREATE INDEX IF NOT EXISTS idx_mood_entries_wellness ON public.mood_entries(patient_id, wellness_score DESC NULLS LAST);
CREATE INDEX IF NOT EXISTS idx_mood_entries_risk ON public.mood_entries(patient_id, risk_level) WHERE risk_level IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_mood_entries_clinical ON public.mood_entries(patient_id, entry_date DESC) WHERE is_clinical = true;
