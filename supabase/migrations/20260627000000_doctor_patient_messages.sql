-- Two-way doctor ↔ patient messaging (replaces clinical_notes.visible_to_patient flow)
CREATE TABLE IF NOT EXISTS public.doctor_patient_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  doctor_id UUID NOT NULL REFERENCES public.doctors(id) ON DELETE CASCADE,
  patient_id UUID NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  sender_role TEXT NOT NULL CHECK (sender_role IN ('doctor', 'patient')),
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  read_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_dpm_patient_created
  ON public.doctor_patient_messages(patient_id, created_at);

CREATE INDEX IF NOT EXISTS idx_dpm_doctor_patient_created
  ON public.doctor_patient_messages(doctor_id, patient_id, created_at);

ALTER TABLE public.doctor_patient_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Doctors read patient messages" ON public.doctor_patient_messages;
CREATE POLICY "Doctors read patient messages" ON public.doctor_patient_messages
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.doctors d
      WHERE d.user_id = auth.uid() AND d.id = doctor_patient_messages.doctor_id
    )
  );

DROP POLICY IF EXISTS "Doctors send patient messages" ON public.doctor_patient_messages;
CREATE POLICY "Doctors send patient messages" ON public.doctor_patient_messages
  FOR INSERT TO authenticated
  WITH CHECK (
    sender_role = 'doctor'
    AND EXISTS (
      SELECT 1 FROM public.doctors d
      WHERE d.user_id = auth.uid() AND d.id = doctor_patient_messages.doctor_id
    )
  );

DROP POLICY IF EXISTS "Patients read own messages" ON public.doctor_patient_messages;
CREATE POLICY "Patients read own messages" ON public.doctor_patient_messages
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.patients p
      WHERE p.user_id = auth.uid() AND p.id = doctor_patient_messages.patient_id
    )
  );

DROP POLICY IF EXISTS "Patients send messages" ON public.doctor_patient_messages;
CREATE POLICY "Patients send messages" ON public.doctor_patient_messages
  FOR INSERT TO authenticated
  WITH CHECK (
    sender_role = 'patient'
    AND EXISTS (
      SELECT 1 FROM public.patients p
      WHERE p.user_id = auth.uid() AND p.id = doctor_patient_messages.patient_id
    )
  );
