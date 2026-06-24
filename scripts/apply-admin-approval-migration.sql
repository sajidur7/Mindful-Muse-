-- Admin must be approved by Super Admin; doctor approve/suspend = Super Admin only

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS approval_status TEXT NOT NULL DEFAULT 'active'
  CHECK (approval_status IN ('pending', 'active', 'suspended'));

COMMENT ON COLUMN public.profiles.approval_status IS 'Platform admins: pending until Super Admin approves. Patients/doctors use active + doctors.status.';

CREATE OR REPLACE FUNCTION public.approve_doctor(_doctor_uuid UUID)
RETURNS public.doctors
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  result public.doctors;
BEGIN
  IF NOT public.has_role(auth.uid(), 'super_admin') THEN
    RAISE EXCEPTION 'Only Super Admin can approve doctors';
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

CREATE OR REPLACE FUNCTION public.suspend_doctor(_doctor_uuid UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'super_admin') THEN
    RAISE EXCEPTION 'Only Super Admin can suspend doctors';
  END IF;
  UPDATE public.doctors SET status = 'suspended', updated_at = now() WHERE id = _doctor_uuid;
  INSERT INTO public.audit_logs (actor_id, action_type, entity_type, entity_id, details)
  VALUES (auth.uid(), 'suspend_doctor', 'doctors', _doctor_uuid, '{}');
END;
$$;

CREATE OR REPLACE FUNCTION public.approve_platform_admin(_user_uuid UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'super_admin') THEN
    RAISE EXCEPTION 'Only Super Admin can approve admins';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = _user_uuid AND ur.role = 'admin'
  ) THEN
    RAISE EXCEPTION 'User is not a platform admin';
  END IF;

  UPDATE public.profiles
  SET approval_status = 'active', updated_at = now()
  WHERE user_id = _user_uuid;

  INSERT INTO public.audit_logs (actor_id, action_type, entity_type, entity_id, details)
  VALUES (auth.uid(), 'approve_platform_admin', 'profiles', _user_uuid, '{}');
END;
$$;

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
  _approval_status TEXT := 'active';
BEGIN
  signup_role := COALESCE(NEW.raw_user_meta_data->>'role', 'patient');
  _wellness_email := NEW.raw_user_meta_data->>'wellness_contact_email';

  IF public.is_super_admin_email(NEW.email) THEN
    _role := 'super_admin';
  ELSIF signup_role = 'admin' THEN
    _role := 'admin';
    _approval_status := 'pending';
  ELSIF signup_role = 'doctor' THEN
    _role := 'doctor';
  ELSE
    _role := 'patient';
  END IF;

  INSERT INTO public.profiles (user_id, full_name, email, approval_status)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'full_name', ''), NEW.email, _approval_status)
  ON CONFLICT (user_id) DO UPDATE SET
    full_name = EXCLUDED.full_name,
    email = EXCLUDED.email,
    approval_status = CASE
      WHEN _role = 'admin' AND public.profiles.approval_status = 'active' THEN public.profiles.approval_status
      ELSE EXCLUDED.approval_status
    END;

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
      phone = EXCLUDED.phone;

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

GRANT EXECUTE ON FUNCTION public.approve_doctor(UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.suspend_doctor(UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.approve_platform_admin(UUID) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
