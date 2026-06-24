-- Mindful Muse Final Role Structure
-- Super Admin | Doctor (approved) | Patient | Admin

-- Super admin email constant
CREATE OR REPLACE FUNCTION public.is_super_admin_email(_email TEXT)
RETURNS BOOLEAN LANGUAGE sql IMMUTABLE AS $$
  SELECT lower(trim(_email)) = 'incognitoshimul@gmail.com';
$$;

-- Doctor ID generators
CREATE OR REPLACE FUNCTION public.generate_doctor_id()
RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE
  seq INT;
  new_id TEXT;
BEGIN
  SELECT COALESCE(MAX(CAST(substring(doctor_id from 'MM-D(\d+)') AS INT)), 0) + 1
  INTO seq FROM public.doctors WHERE doctor_id ~ '^MM-D[0-9]+$';
  new_id := 'MM-D' || lpad(seq::text, 3, '0');
  RETURN new_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.generate_doctor_code()
RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE
  new_code TEXT;
  done BOOLEAN := false;
BEGIN
  WHILE NOT done LOOP
    new_code := 'DOC-' || lpad((floor(random() * 99999 + 1))::int::text, 5, '0');
    done := NOT EXISTS (SELECT 1 FROM public.doctors WHERE doctor_code = new_code);
  END LOOP;
  RETURN new_code;
END;
$$;

CREATE OR REPLACE FUNCTION public.generate_patient_id()
RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE
  seq INT;
BEGIN
  SELECT COALESCE(MAX(CAST(substring(patient_id from 'MM-P(\d+)') AS INT)), 0) + 1
  INTO seq FROM public.patients WHERE patient_id ~ '^MM-P[0-9]+$';
  RETURN 'MM-P' || lpad(seq::text, 4, '0');
END;
$$;

-- Extend doctors table
ALTER TABLE public.doctors ADD COLUMN IF NOT EXISTS doctor_id TEXT UNIQUE;
ALTER TABLE public.doctors ADD COLUMN IF NOT EXISTS doctor_code TEXT UNIQUE;
ALTER TABLE public.doctors ADD COLUMN IF NOT EXISTS name TEXT;
ALTER TABLE public.doctors ADD COLUMN IF NOT EXISTS email TEXT;
ALTER TABLE public.doctors ADD COLUMN IF NOT EXISTS specialization TEXT;
ALTER TABLE public.doctors ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'pending'
  CHECK (status IN ('pending', 'approved', 'suspended', 'rejected'));

-- Extend patients table
ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS name TEXT;
ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS email TEXT;
ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS wellness_contact_email TEXT;
ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS assigned_doctor_id UUID REFERENCES public.doctors(id);

-- Sync assigned_doctor_id from relationships if column exists on patients table from prior migration
UPDATE public.patients p
SET assigned_doctor_id = dpr.doctor_id
FROM public.doctor_patient_relationships dpr
WHERE p.id = dpr.patient_id AND p.assigned_doctor_id IS NULL AND dpr.status = 'active';

-- Link patient to doctor by wellness contact email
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
  _doctor_user_id UUID;
BEGIN
  IF _wellness_email IS NULL OR trim(_wellness_email) = '' THEN
    RETURN NULL;
  END IF;

  SELECT d.id, d.user_id INTO _doctor_id, _doctor_user_id
  FROM public.doctors d
  JOIN auth.users u ON u.id = d.user_id
  WHERE lower(trim(u.email)) = lower(trim(_wellness_email))
     OR lower(trim(d.email)) = lower(trim(_wellness_email))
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

-- Approve doctor (super admin)
CREATE OR REPLACE FUNCTION public.approve_doctor(_doctor_uuid UUID)
RETURNS public.doctors
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  result public.doctors;
BEGIN
  IF NOT public.has_role(auth.uid(), 'super_admin') AND NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  UPDATE public.doctors SET
    status = 'approved',
    doctor_id = COALESCE(doctor_id, public.generate_doctor_id()),
    doctor_code = COALESCE(doctor_code, public.generate_doctor_code()),
    updated_at = now()
  WHERE id = _doctor_uuid
  RETURNING * INTO result;

  INSERT INTO public.audit_logs (actor_id, action_type, entity_type, entity_id, details)
  VALUES (auth.uid(), 'approve_doctor', 'doctors', _doctor_uuid, jsonb_build_object('doctor_id', result.doctor_id));

  RETURN result;
END;
$$;

-- Suspend doctor
CREATE OR REPLACE FUNCTION public.suspend_doctor(_doctor_uuid UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'super_admin') AND NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;
  UPDATE public.doctors SET status = 'suspended', updated_at = now() WHERE id = _doctor_uuid;
  INSERT INTO public.audit_logs (actor_id, action_type, entity_type, entity_id, details)
  VALUES (auth.uid(), 'suspend_doctor', 'doctors', _doctor_uuid, '{}');
END;
$$;

-- Unified signup handler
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
BEGIN
  signup_role := COALESCE(NEW.raw_user_meta_data->>'role', 'patient');
  _wellness_email := NEW.raw_user_meta_data->>'wellness_contact_email';

  -- Super admin override by email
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
    INSERT INTO public.doctors (
      user_id, name, email, clinic_name, specialty, specialization,
      license_number, phone, status
    ) VALUES (
      NEW.id,
      COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
      NEW.email,
      COALESCE(NEW.raw_user_meta_data->>'clinic_name', 'Private Practice'),
      NEW.raw_user_meta_data->>'specialty',
      COALESCE(NEW.raw_user_meta_data->>'specialization', NEW.raw_user_meta_data->>'specialty'),
      NEW.raw_user_meta_data->>'license_number',
      NEW.raw_user_meta_data->>'phone',
      'pending'
    )
    ON CONFLICT (user_id) DO UPDATE SET
      name = EXCLUDED.name,
      email = EXCLUDED.email,
      clinic_name = EXCLUDED.clinic_name,
      specialization = EXCLUDED.specialization,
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

    IF _patient_uuid IS NOT NULL AND _wellness_email IS NOT NULL THEN
      _assigned_doctor := public.link_patient_to_doctor_by_email(_patient_uuid, _wellness_email);
    END IF;
  END IF;

  INSERT INTO public.streaks (user_id) VALUES (NEW.id) ON CONFLICT DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created_clinical ON auth.users;

-- Super admin RLS: super_admin sees all doctors
DROP POLICY IF EXISTS "Super admin view all doctors" ON public.doctors;
CREATE POLICY "Super admin view all doctors" ON public.doctors FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'super_admin') OR public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Super admin manage doctors" ON public.doctors;
CREATE POLICY "Super admin manage doctors" ON public.doctors FOR UPDATE TO authenticated
USING (public.has_role(auth.uid(), 'super_admin') OR public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Super admin view all patients" ON public.patients;
CREATE POLICY "Super admin view all patients" ON public.patients FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'super_admin') OR public.has_role(auth.uid(), 'admin'));

-- Doctors only see approved status for login check handled in app
CREATE INDEX IF NOT EXISTS idx_doctors_status ON public.doctors(status);
CREATE INDEX IF NOT EXISTS idx_doctors_email ON public.doctors(lower(email));
CREATE INDEX IF NOT EXISTS idx_patients_wellness_email ON public.patients(lower(wellness_contact_email));

-- Ensure super admin email gets role on existing account
UPDATE public.user_roles ur
SET role = 'super_admin'
FROM auth.users u
WHERE u.id = ur.user_id AND public.is_super_admin_email(u.email);
