-- Mindful Muse 2.0 — linking, patient IDs, specializations, security

-- ─── Doctor specializations (structured multi-select, max 5) ───
ALTER TABLE public.doctors ADD COLUMN IF NOT EXISTS specializations JSONB NOT NULL DEFAULT '[]'::jsonb;

-- ─── Unique patient ID generation (MM-P0001) with lock ───
CREATE OR REPLACE FUNCTION public.generate_patient_id()
RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE
  seq INT;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('mm_patient_id_seq'));
  SELECT COALESCE(MAX(CAST(substring(patient_id from 'MM-P(\d+)') AS INT)), 0) + 1
  INTO seq FROM public.patients WHERE patient_id ~ '^MM-P[0-9]+$';
  RETURN 'MM-P' || lpad(seq::text, 4, '0');
END;
$$;

-- ─── Link patient to APPROVED doctor only ───
CREATE OR REPLACE FUNCTION public.link_patient_to_doctor_by_email(
  _patient_record_id UUID,
  _wellness_email TEXT
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _doctor_id UUID;
BEGIN
  IF _wellness_email IS NULL OR trim(_wellness_email) = '' THEN
    RETURN NULL;
  END IF;

  SELECT d.id INTO _doctor_id
  FROM public.doctors d
  LEFT JOIN auth.users u ON u.id = d.user_id
  WHERE d.status = 'approved'
    AND (
      lower(trim(COALESCE(d.email, ''))) = lower(trim(_wellness_email))
      OR lower(trim(u.email)) = lower(trim(_wellness_email))
    )
  LIMIT 1;

  IF _doctor_id IS NULL THEN
    RETURN NULL;
  END IF;

  UPDATE public.patients
  SET assigned_doctor_id = _doctor_id,
      wellness_contact_email = lower(trim(_wellness_email))
  WHERE id = _patient_record_id;

  INSERT INTO public.doctor_patient_relationships (doctor_id, patient_id, status)
  VALUES (_doctor_id, _patient_record_id, 'active')
  ON CONFLICT (doctor_id, patient_id) DO UPDATE SET status = 'active';

  RETURN _doctor_id;
END;
$$;

-- ─── Validate doctor email exists and is approved (for registration) ───
CREATE OR REPLACE FUNCTION public.validate_doctor_email_for_patient(_email TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.doctors d
    LEFT JOIN auth.users u ON u.id = d.user_id
    WHERE d.status = 'approved'
      AND (
        lower(trim(COALESCE(d.email, ''))) = lower(trim(_email))
        OR lower(trim(u.email)) = lower(trim(_email))
      )
  );
$$;

-- ─── Auto-set patient_id on journal entries ───
CREATE OR REPLACE FUNCTION public.sync_journal_patient_id()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.patient_id IS NULL THEN
    SELECT id INTO NEW.patient_id FROM public.patients WHERE user_id = NEW.user_id LIMIT 1;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_journal_patient_id ON public.journal_entries;
CREATE TRIGGER trg_sync_journal_patient_id
  BEFORE INSERT OR UPDATE OF user_id ON public.journal_entries
  FOR EACH ROW EXECUTE FUNCTION public.sync_journal_patient_id();

-- ─── Store doctor specializations from signup metadata ───
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  signup_role TEXT;
  _patient_uuid UUID;
  _doctor_uuid UUID;
  _wellness_email TEXT;
  _assigned_doctor UUID;
  _role public.app_role;
  _specs JSONB;
BEGIN
  signup_role := COALESCE(NEW.raw_user_meta_data->>'role', 'patient');
  _wellness_email := NEW.raw_user_meta_data->>'wellness_contact_email';

  IF public.is_super_admin_email(NEW.email) THEN
    _role := 'super_admin';
  ELSIF signup_role = 'admin' THEN
    _role := 'admin';
  ELSIF signup_role = 'doctor' THEN
    _role := 'doctor';
  ELSE
    _role := 'patient';
  END IF;

  INSERT INTO public.profiles (user_id, full_name, email)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'full_name', ''), NEW.email)
  ON CONFLICT (user_id) DO UPDATE SET full_name = EXCLUDED.full_name, email = EXCLUDED.email;

  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, _role)
  ON CONFLICT (user_id) DO UPDATE SET role = EXCLUDED.role;

  IF _role = 'doctor' THEN
    _specs := COALESCE(NEW.raw_user_meta_data->'specializations', '[]'::jsonb);
    IF jsonb_typeof(_specs) <> 'array' THEN
      IF NEW.raw_user_meta_data->>'specializations' IS NOT NULL THEN
        BEGIN
          _specs := (NEW.raw_user_meta_data->>'specializations')::jsonb;
        EXCEPTION WHEN OTHERS THEN
          _specs := '[]'::jsonb;
        END;
      ELSE
        _specs := '[]'::jsonb;
      END IF;
    END IF;

    INSERT INTO public.doctors (
      user_id, name, email, clinic_name, specialty, specialization, specializations,
      license_number, phone, status
    ) VALUES (
      NEW.id,
      COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
      NEW.email,
      COALESCE(NEW.raw_user_meta_data->>'clinic_name', 'Private Practice'),
      NEW.raw_user_meta_data->>'specialty',
      COALESCE(
        NEW.raw_user_meta_data->>'specialization',
        NEW.raw_user_meta_data->>'specialty',
        (_specs->>0)
      ),
      _specs,
      NEW.raw_user_meta_data->>'license_number',
      NEW.raw_user_meta_data->>'phone',
      'pending'
    )
    ON CONFLICT (user_id) DO UPDATE SET
      name = EXCLUDED.name,
      email = EXCLUDED.email,
      clinic_name = EXCLUDED.clinic_name,
      specialization = EXCLUDED.specialization,
      specializations = EXCLUDED.specializations,
      license_number = EXCLUDED.license_number,
      phone = EXCLUDED.phone
    RETURNING id INTO _doctor_uuid;

  ELSIF _role = 'patient' THEN
    INSERT INTO public.patients (user_id, patient_id, name, email, wellness_contact_email)
    VALUES (
      NEW.id,
      public.generate_patient_id(),
      COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
      NEW.email,
      lower(trim(_wellness_email))
    )
    ON CONFLICT (user_id) DO UPDATE SET
      name = EXCLUDED.name,
      email = EXCLUDED.email,
      wellness_contact_email = EXCLUDED.wellness_contact_email
    RETURNING id INTO _patient_uuid;

    IF _patient_uuid IS NOT NULL AND _wellness_email IS NOT NULL AND trim(_wellness_email) <> '' THEN
      _assigned_doctor := public.link_patient_to_doctor_by_email(_patient_uuid, _wellness_email);
    END IF;
  END IF;

  INSERT INTO public.streaks (user_id) VALUES (NEW.id) ON CONFLICT DO NOTHING;

  RETURN NEW;
END;
$$;

-- ─── Crisis alerts: only assigned doctor ───
DROP POLICY IF EXISTS "Doctors view assigned crisis alerts" ON public.crisis_alerts;
CREATE POLICY "Doctors view assigned crisis alerts" ON public.crisis_alerts
FOR ALL TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.doctors d
    WHERE d.user_id = auth.uid() AND d.id = crisis_alerts.doctor_id
  )
  OR public.has_role(auth.uid(), 'super_admin')
  OR public.has_role(auth.uid(), 'admin')
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.doctors d
    WHERE d.user_id = auth.uid() AND d.id = crisis_alerts.doctor_id
  )
  OR public.has_role(auth.uid(), 'super_admin')
);

-- Patients see own alerts only
DROP POLICY IF EXISTS "Patients view own crisis alerts" ON public.crisis_alerts;
CREATE POLICY "Patients view own crisis alerts" ON public.crisis_alerts
FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.patients p
    WHERE p.user_id = auth.uid() AND p.id = crisis_alerts.patient_id
  )
);

-- AI recommendations: doctors review only their patients; patients cannot see pending AI recs
DROP POLICY IF EXISTS "Doctors manage patient AI recommendations" ON public.ai_recommendations;
CREATE POLICY "Doctors manage patient AI recommendations" ON public.ai_recommendations
FOR ALL TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.doctors d
    JOIN public.doctor_patient_relationships dpr ON dpr.doctor_id = d.id AND dpr.status = 'active'
    WHERE d.user_id = auth.uid() AND dpr.patient_id = ai_recommendations.patient_id
  )
  OR public.has_role(auth.uid(), 'super_admin')
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.doctors d
    JOIN public.doctor_patient_relationships dpr ON dpr.doctor_id = d.id AND dpr.status = 'active'
    WHERE d.user_id = auth.uid() AND dpr.patient_id = ai_recommendations.patient_id
  )
  OR public.has_role(auth.uid(), 'super_admin')
);

DROP POLICY IF EXISTS "Patients view own recommendations" ON public.ai_recommendations;
CREATE POLICY "Patients view assigned recommendations only" ON public.ai_recommendations
FOR SELECT TO authenticated
USING (
  status = 'assigned'
  AND EXISTS (
    SELECT 1 FROM public.patients p
    WHERE p.user_id = auth.uid() AND p.id = ai_recommendations.patient_id
  )
);

-- ─── Doctor self-read RLS (fixes approved doctor stuck on pending page) ───
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.doctors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own role" ON public.user_roles;
CREATE POLICY "Users read own role" ON public.user_roles
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Doctors read own row" ON public.doctors;
CREATE POLICY "Doctors read own row" ON public.doctors
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users read own profile" ON public.profiles;
CREATE POLICY "Users read own profile" ON public.profiles
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Patients update own record" ON public.patients;
CREATE POLICY "Patients update own record" ON public.patients
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());
