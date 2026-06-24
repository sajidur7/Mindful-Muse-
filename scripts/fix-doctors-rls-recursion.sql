-- Fix infinite recursion in RLS on doctor_patient_relationships (and related policies).
-- Run in Supabase SQL Editor if migrations are not applied automatically.
-- See also: supabase/migrations/20260625000000_fix_dpr_rls_recursion.sql

CREATE OR REPLACE FUNCTION public.is_doctor_owner(_doctor_id UUID, _user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.doctors d
    WHERE d.id = _doctor_id AND d.user_id = _user_id
  );
$$;

CREATE OR REPLACE FUNCTION public.patient_can_view_doctor(_doctor_id UUID, _user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.doctor_patient_relationships dpr
    JOIN public.patients p ON p.id = dpr.patient_id
    WHERE dpr.doctor_id = _doctor_id AND p.user_id = _user_id
  );
$$;

DROP POLICY IF EXISTS "Patients view assigned doctor" ON public.doctors;
CREATE POLICY "Patients view assigned doctor" ON public.doctors
FOR SELECT TO authenticated
USING (public.patient_can_view_doctor(id, auth.uid()));

DROP POLICY IF EXISTS "Doctors manage relationships" ON public.doctor_patient_relationships;
CREATE POLICY "Doctors manage relationships" ON public.doctor_patient_relationships
FOR ALL TO authenticated
USING (public.is_doctor_owner(doctor_id, auth.uid()))
WITH CHECK (public.is_doctor_owner(doctor_id, auth.uid()));

DROP POLICY IF EXISTS "Doctors view patient mood entries" ON public.mood_entries;
CREATE POLICY "Doctors view patient mood entries" ON public.mood_entries
FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.doctor_patient_relationships dpr
    JOIN public.patients p ON p.id = dpr.patient_id
    WHERE dpr.patient_id = mood_entries.patient_id
      AND public.is_doctor_owner(dpr.doctor_id, auth.uid())
  )
);

DROP POLICY IF EXISTS "Doctors manage crisis alerts" ON public.crisis_alerts;
CREATE POLICY "Doctors manage crisis alerts" ON public.crisis_alerts
FOR ALL TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.doctor_patient_relationships dpr
    JOIN public.patients p ON p.id = dpr.patient_id
    WHERE dpr.patient_id = crisis_alerts.patient_id
      AND public.is_doctor_owner(dpr.doctor_id, auth.uid())
  )
);

DROP POLICY IF EXISTS "Doctors view patient recommendations" ON public.ai_recommendations;
CREATE POLICY "Doctors view patient recommendations" ON public.ai_recommendations
FOR ALL TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.doctor_patient_relationships dpr
    JOIN public.patients p ON p.id = dpr.patient_id
    WHERE dpr.patient_id = ai_recommendations.patient_id
      AND public.is_doctor_owner(dpr.doctor_id, auth.uid())
  )
);

DROP POLICY IF EXISTS "Doctors view assigned patients" ON public.patients;
CREATE POLICY "Doctors view assigned patients" ON public.patients
FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.doctor_patient_relationships dpr
    WHERE dpr.patient_id = patients.id
      AND public.is_doctor_owner(dpr.doctor_id, auth.uid())
  )
);
