-- Mindful Muse platform RLS — assigned-doctor-only, patient privacy, super admin access

-- Helper: doctor owns relationship (avoids RLS recursion)
CREATE OR REPLACE FUNCTION public.is_doctor_owner(_doctor_id UUID, _user_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.doctors d WHERE d.id = _doctor_id AND d.user_id = _user_id);
$$;

CREATE OR REPLACE FUNCTION public.patient_can_view_doctor(_doctor_id UUID, _user_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.doctor_patient_relationships dpr
    JOIN public.patients p ON p.id = dpr.patient_id
    WHERE dpr.doctor_id = _doctor_id AND p.user_id = _user_id AND dpr.status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION public.doctor_has_patient(_doctor_user_id UUID, _patient_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.doctors d
    JOIN public.doctor_patient_relationships dpr ON dpr.doctor_id = d.id AND dpr.status = 'active'
    WHERE d.user_id = _doctor_user_id AND dpr.patient_id = _patient_id
  ) OR EXISTS (
    SELECT 1 FROM public.doctors d
    JOIN public.patients p ON p.assigned_doctor_id = d.id
    WHERE d.user_id = _doctor_user_id AND p.id = _patient_id
  );
$$;

-- Doctors: only assigned patients (remove is_doctor() leak)
DROP POLICY IF EXISTS "Doctors view assigned patients" ON public.patients;
CREATE POLICY "Doctors view assigned patients" ON public.patients FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.doctor_patient_relationships dpr
    JOIN public.doctors d ON d.id = dpr.doctor_id
    WHERE dpr.patient_id = patients.id AND d.user_id = auth.uid() AND dpr.status = 'active'
  )
);

-- Self-read policies
DROP POLICY IF EXISTS "Doctors read own row" ON public.doctors;
CREATE POLICY "Doctors read own row" ON public.doctors FOR SELECT TO authenticated
USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users read own role" ON public.user_roles;
CREATE POLICY "Users read own role" ON public.user_roles FOR SELECT TO authenticated
USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users read own profile" ON public.profiles;
CREATE POLICY "Users read own profile" ON public.profiles FOR SELECT TO authenticated
USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Patients update own record" ON public.patients;
CREATE POLICY "Patients update own record" ON public.patients FOR UPDATE TO authenticated
USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- Relationships (no recursion)
DROP POLICY IF EXISTS "Doctors manage relationships" ON public.doctor_patient_relationships;
CREATE POLICY "Doctors manage relationships" ON public.doctor_patient_relationships FOR ALL TO authenticated
USING (public.is_doctor_owner(doctor_id, auth.uid()))
WITH CHECK (public.is_doctor_owner(doctor_id, auth.uid()));

DROP POLICY IF EXISTS "Patients view assigned doctor" ON public.doctors;
CREATE POLICY "Patients view assigned doctor" ON public.doctors FOR SELECT TO authenticated
USING (public.patient_can_view_doctor(id, auth.uid()));

-- Journals: doctors read assigned patient journals
DROP POLICY IF EXISTS "Doctors view assigned patient journals" ON public.journal_entries;
CREATE POLICY "Doctors view assigned patient journals" ON public.journal_entries FOR SELECT TO authenticated
USING (
  user_id = auth.uid()
  OR EXISTS (
    SELECT 1 FROM public.patients p
    JOIN public.doctor_patient_relationships dpr ON dpr.patient_id = p.id AND dpr.status = 'active'
    JOIN public.doctors d ON d.id = dpr.doctor_id
    WHERE d.user_id = auth.uid()
      AND (journal_entries.patient_id = p.id OR journal_entries.user_id = p.user_id)
  )
);

DROP POLICY IF EXISTS "Doctors view assigned mood analysis" ON public.mood_analysis_results;
CREATE POLICY "Doctors view assigned mood analysis" ON public.mood_analysis_results FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.journal_entries je
    JOIN public.patients p ON p.user_id = je.user_id OR p.id = je.patient_id
    JOIN public.doctor_patient_relationships dpr ON dpr.patient_id = p.id AND dpr.status = 'active'
    JOIN public.doctors d ON d.id = dpr.doctor_id
    WHERE mood_analysis_results.journal_entry_id = je.id AND d.user_id = auth.uid()
  )
);

-- AI recommendations: patients only see assigned assessments
DROP POLICY IF EXISTS "Patients view own recommendations" ON public.ai_recommendations;
DROP POLICY IF EXISTS "Patients view assigned recommendations only" ON public.ai_recommendations;
CREATE POLICY "Patients view assigned recommendations only" ON public.ai_recommendations FOR SELECT TO authenticated
USING (
  status = 'assigned'
  AND EXISTS (SELECT 1 FROM public.patients p WHERE p.user_id = auth.uid() AND p.id = ai_recommendations.patient_id)
);

-- Crisis alerts: doctor-only (patients cannot read)
DROP POLICY IF EXISTS "Patients view own alerts" ON public.crisis_alerts;
DROP POLICY IF EXISTS "Patients view own crisis alerts" ON public.crisis_alerts;

-- Super admin read all clinical tables
DROP POLICY IF EXISTS "Super admin view all crisis alerts" ON public.crisis_alerts;
CREATE POLICY "Super admin view all crisis alerts" ON public.crisis_alerts FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'super_admin') OR public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Super admin view all ai recommendations" ON public.ai_recommendations;
CREATE POLICY "Super admin view all ai recommendations" ON public.ai_recommendations FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'super_admin') OR public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Super admin view all assessments" ON public.assessments;
CREATE POLICY "Super admin view all assessments" ON public.assessments FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'super_admin') OR public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Super admin view all clinical notes" ON public.clinical_notes;
CREATE POLICY "Super admin view all clinical notes" ON public.clinical_notes FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'super_admin') OR public.has_role(auth.uid(), 'admin'));

-- Doctor specializations column
ALTER TABLE public.doctors ADD COLUMN IF NOT EXISTS specializations JSONB NOT NULL DEFAULT '[]'::jsonb;

-- Assessment description (used when doctor approves AI recommendations)
ALTER TABLE public.assessments ADD COLUMN IF NOT EXISTS description TEXT;
