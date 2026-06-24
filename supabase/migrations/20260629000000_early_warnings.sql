-- Early warnings (proactive risk detection) — was in scripts/clinical-platform-v2.sql only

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

ALTER TABLE public.early_warnings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Doctors manage early warnings" ON public.early_warnings;
CREATE POLICY "Doctors manage early warnings" ON public.early_warnings FOR ALL TO authenticated
USING (EXISTS (SELECT 1 FROM public.doctors d WHERE d.user_id = auth.uid() AND d.id = early_warnings.doctor_id)
    OR public.doctor_has_patient(auth.uid(), patient_id))
WITH CHECK (public.doctor_has_patient(auth.uid(), patient_id)
    OR EXISTS (SELECT 1 FROM public.doctors d WHERE d.user_id = auth.uid() AND d.id = early_warnings.doctor_id));

DROP POLICY IF EXISTS "Patients read own warnings" ON public.early_warnings;
CREATE POLICY "Patients read own warnings" ON public.early_warnings FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.patients p WHERE p.user_id = auth.uid() AND p.id = early_warnings.patient_id));

CREATE INDEX IF NOT EXISTS idx_early_warnings_doctor ON public.early_warnings(doctor_id, status);
CREATE INDEX IF NOT EXISTS idx_early_warnings_patient ON public.early_warnings(patient_id, status);
