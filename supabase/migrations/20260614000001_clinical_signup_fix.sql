-- Fix: integrate clinical signup with existing handle_new_user trigger
-- Run AFTER 20260614000000_clinical_platform.sql if signup creates duplicate roles

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  signup_role TEXT;
  new_patient_id UUID;
BEGIN
  signup_role := COALESCE(NEW.raw_user_meta_data->>'role', 'patient');

  INSERT INTO public.profiles (user_id, full_name, email)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
    NEW.email
  )
  ON CONFLICT (user_id) DO UPDATE SET
    full_name = EXCLUDED.full_name,
    email = EXCLUDED.email;

  IF signup_role = 'doctor' THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'doctor')
    ON CONFLICT (user_id) DO UPDATE SET role = 'doctor';

    INSERT INTO public.doctors (user_id, clinic_name, specialty)
    VALUES (
      NEW.id,
      COALESCE(NEW.raw_user_meta_data->>'clinic_name', 'Private Practice'),
      NEW.raw_user_meta_data->>'specialty'
    )
    ON CONFLICT (user_id) DO NOTHING;

  ELSE
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'patient')
    ON CONFLICT (user_id) DO UPDATE SET role = 'patient';

    INSERT INTO public.patients (user_id, patient_id)
    VALUES (NEW.id, public.generate_patient_id())
    ON CONFLICT (user_id) DO NOTHING
    RETURNING id INTO new_patient_id;
  END IF;

  INSERT INTO public.streaks (user_id) VALUES (NEW.id) ON CONFLICT DO NOTHING;

  RETURN NEW;
END;
$$;

-- Remove duplicate trigger if added by clinical migration
DROP TRIGGER IF EXISTS on_auth_user_created_clinical ON auth.users;
