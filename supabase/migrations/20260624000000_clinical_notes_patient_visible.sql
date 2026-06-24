-- Patient-visible doctor messages on clinical_notes
-- Idempotent: safe to re-run in Supabase SQL Editor if the column is missing.
ALTER TABLE public.clinical_notes
  ADD COLUMN IF NOT EXISTS visible_to_patient BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_clinical_notes_patient_visible
  ON public.clinical_notes (patient_id, created_at DESC)
  WHERE visible_to_patient = true;

-- Patients may read notes explicitly shared with them
DROP POLICY IF EXISTS "Patients view shared clinical notes" ON public.clinical_notes;
CREATE POLICY "Patients view shared clinical notes" ON public.clinical_notes
  FOR SELECT TO authenticated
  USING (
    visible_to_patient = true
    AND patient_id IN (SELECT id FROM public.patients WHERE user_id = auth.uid())
  );

-- Refresh PostgREST schema cache so API clients see the new column immediately
NOTIFY pgrst, 'reload schema';
