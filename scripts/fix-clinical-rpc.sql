-- =============================================================================
-- Fix missing RPC functions — RUN THIS ENTIRE FILE in Supabase SQL Editor
-- =============================================================================
-- Fixes: "Could not find the function public.suspend_doctor(_doctor_uuid)"
-- Safe to re-run. Creates prerequisites if missing.
-- =============================================================================

-- Prerequisite: has_role (skip if exists from setup-clinical-database.sql)
DO $$ BEGIN
  CREATE TYPE public.app_role AS ENUM ('admin', 'user', 'super_admin', 'patient', 'doctor');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role public.app_role)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  );
$$;

CREATE OR REPLACE FUNCTION public.generate_doctor_id()
RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE seq INT;
BEGIN
  SELECT COALESCE(MAX(CAST(substring(doctor_id from 'MM-D(\d+)') AS INT)), 0) + 1
  INTO seq FROM public.doctors WHERE doctor_id ~ '^MM-D[0-9]+$';
  RETURN 'MM-D' || lpad(seq::text, 3, '0');
END;
$$;

CREATE OR REPLACE FUNCTION public.generate_doctor_code()
RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE new_code TEXT; done BOOLEAN := false;
BEGIN
  WHILE NOT done LOOP
    new_code := 'DOC-' || lpad((floor(random() * 99999 + 1))::int::text, 5, '0');
    done := NOT EXISTS (SELECT 1 FROM public.doctors WHERE doctor_code = new_code);
  END LOOP;
  RETURN new_code;
END;
$$;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS approval_status TEXT NOT NULL DEFAULT 'active';

DO $$ BEGIN
  ALTER TABLE public.profiles
    ADD CONSTRAINT profiles_approval_status_check
    CHECK (approval_status IN ('pending', 'active', 'suspended'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE OR REPLACE FUNCTION public.approve_doctor(_doctor_uuid UUID)
RETURNS public.doctors
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE result public.doctors;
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

  IF result.id IS NULL THEN
    RAISE EXCEPTION 'Doctor not found: %', _doctor_uuid;
  END IF;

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

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Doctor not found: %', _doctor_uuid;
  END IF;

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
    SELECT 1 FROM public.user_roles ur WHERE ur.user_id = _user_uuid AND ur.role = 'admin'
  ) THEN
    RAISE EXCEPTION 'User is not a platform admin';
  END IF;

  UPDATE public.profiles SET approval_status = 'active', updated_at = now() WHERE user_id = _user_uuid;

  INSERT INTO public.audit_logs (actor_id, action_type, entity_type, entity_id, details)
  VALUES (auth.uid(), 'approve_platform_admin', 'profiles', _user_uuid, '{}');
END;
$$;

GRANT EXECUTE ON FUNCTION public.approve_doctor(UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.suspend_doctor(UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.approve_platform_admin(UUID) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';

-- Should return 3 rows:
SELECT proname AS installed_function
FROM pg_proc p
JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE n.nspname = 'public'
  AND proname IN ('approve_doctor', 'suspend_doctor', 'approve_platform_admin');
