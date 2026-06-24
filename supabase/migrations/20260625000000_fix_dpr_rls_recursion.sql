-- Fix infinite recursion in RLS on doctor_patient_relationships.
-- Cycle: doctors policy → doctor_patient_relationships → doctors subquery → repeat.
-- Use SECURITY DEFINER helpers instead of inline subqueries on doctors/dpr.

CREATE OR REPLACE FUNCTION public.get_my_doctor_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id FROM public.doctors WHERE user_id = auth.uid() LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.get_my_patient_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id FROM public.patients WHERE user_id = auth.uid() LIMIT 1;
$$;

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
    WHERE dpr.doctor_id = _doctor_id
      AND p.user_id = _user_id
      AND dpr.status = 'active'
  );
$$;

-- doctor_patient_relationships (break the recursion)
DROP POLICY IF EXISTS "Doctors manage relationships" ON public.doctor_patient_relationships;
CREATE POLICY "Doctors manage relationships" ON public.doctor_patient_relationships
FOR ALL TO authenticated
USING (public.is_doctor_owner(doctor_id, auth.uid()))
WITH CHECK (public.is_doctor_owner(doctor_id, auth.uid()));

DROP POLICY IF EXISTS "Patients view own relationships" ON public.doctor_patient_relationships;
CREATE POLICY "Patients view own relationships" ON public.doctor_patient_relationships
FOR SELECT TO authenticated
USING (patient_id = public.get_my_patient_id());

DROP POLICY IF EXISTS "Super admin view all relationships" ON public.doctor_patient_relationships;
CREATE POLICY "Super admin view all relationships" ON public.doctor_patient_relationships
FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'super_admin') OR public.has_role(auth.uid(), 'admin'));

-- doctors (avoid joining dpr directly)
DROP POLICY IF EXISTS "Patients view assigned doctor" ON public.doctors;
CREATE POLICY "Patients view assigned doctor" ON public.doctors
FOR SELECT TO authenticated
USING (public.patient_can_view_doctor(id, auth.uid()));

-- patients (avoid joining doctors in dpr subquery)
DROP POLICY IF EXISTS "Doctors view assigned patients" ON public.patients;
CREATE POLICY "Doctors view assigned patients" ON public.patients
FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.doctor_patient_relationships dpr
    WHERE dpr.patient_id = patients.id
      AND dpr.status = 'active'
      AND public.is_doctor_owner(dpr.doctor_id, auth.uid())
  )
);

-- mood_entries / crisis_alerts / ai_recommendations referencing dpr
DROP POLICY IF EXISTS "Doctors view patient mood entries" ON public.mood_entries;
CREATE POLICY "Doctors view patient mood entries" ON public.mood_entries
FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.doctor_patient_relationships dpr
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
    WHERE dpr.patient_id = ai_recommendations.patient_id
      AND public.is_doctor_owner(dpr.doctor_id, auth.uid())
  )
);

DROP POLICY IF EXISTS "Doctors view assigned patient journals" ON public.journal_entries;
CREATE POLICY "Doctors view assigned patient journals" ON public.journal_entries
FOR SELECT TO authenticated
USING (
  user_id = auth.uid()
  OR EXISTS (
    SELECT 1 FROM public.patients p
    JOIN public.doctor_patient_relationships dpr
      ON dpr.patient_id = p.id AND dpr.status = 'active'
    WHERE public.is_doctor_owner(dpr.doctor_id, auth.uid())
      AND (journal_entries.patient_id = p.id OR journal_entries.user_id = p.user_id)
  )
);

DROP POLICY IF EXISTS "Doctors view assigned mood analysis" ON public.mood_analysis_results;
CREATE POLICY "Doctors view assigned mood analysis" ON public.mood_analysis_results
FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.journal_entries je
    JOIN public.patients p ON p.user_id = je.user_id OR p.id = je.patient_id
    JOIN public.doctor_patient_relationships dpr
      ON dpr.patient_id = p.id AND dpr.status = 'active'
    WHERE mood_analysis_results.journal_entry_id = je.id
      AND public.is_doctor_owner(dpr.doctor_id, auth.uid())
  )
);
