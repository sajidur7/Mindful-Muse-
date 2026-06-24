-- Patient medications and adherence logs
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

ALTER TABLE public.patient_medications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.medication_logs ENABLE ROW LEVEL SECURITY;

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
USING (
  EXISTS (
    SELECT 1 FROM public.doctor_patient_relationships dpr
    JOIN public.doctors d ON d.id = dpr.doctor_id
    WHERE d.user_id = auth.uid() AND dpr.patient_id = medication_logs.patient_id AND dpr.status = 'active'
  )
);

CREATE INDEX IF NOT EXISTS idx_medications_patient ON public.patient_medications(patient_id, active);
