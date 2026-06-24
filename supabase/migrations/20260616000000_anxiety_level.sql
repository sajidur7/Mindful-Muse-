-- Add anxiety_level to daily mood check-ins

ALTER TABLE public.mood_entries
  ADD COLUMN IF NOT EXISTS anxiety_level INTEGER CHECK (anxiety_level BETWEEN 1 AND 5);

COMMENT ON COLUMN public.mood_entries.anxiety_level IS 'Patient-reported anxiety level (1-5) from daily check-in';
