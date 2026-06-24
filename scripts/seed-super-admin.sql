-- =============================================================================
-- Mindful Muse — Seed Super Admin (single user)
-- =============================================================================
-- Creates ONLY incognitoshimul@gmail.com / password 12345678 with super_admin.
-- Run AFTER scripts/reset-all-users.sql in Supabase Dashboard → SQL Editor.
--
-- The on_auth_user_created trigger (handle_new_user) fires on auth.users INSERT
-- and assigns super_admin via is_super_admin_email().
--
-- Alternative (if SQL login fails): Supabase Dashboard → Authentication → Users
-- → Add user → email incognitoshimul@gmail.com, password 12345678, Auto-confirm.
-- Then run scripts/ensure-super-admin.sql to guarantee the role row.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$
DECLARE
  v_email CONSTANT TEXT := 'incognitoshimul@gmail.com';
  v_password CONSTANT TEXT := '12345678';
  v_user_id UUID := gen_random_uuid();
  v_instance_id UUID;
  v_encrypted_pw TEXT;
  v_existing_id UUID;
  v_user_count INT;
BEGIN
  SELECT id INTO v_existing_id
  FROM auth.users
  WHERE lower(email) = lower(v_email)
  LIMIT 1;

  IF v_existing_id IS NOT NULL THEN
    RAISE EXCEPTION
      'User % already exists (id %). Run reset-all-users.sql first.',
      v_email, v_existing_id;
  END IF;

  SELECT count(*)::int INTO v_user_count FROM auth.users;
  IF v_user_count > 0 THEN
    RAISE EXCEPTION
      'Expected zero auth.users before seeding (found %). Run reset-all-users.sql first.',
      v_user_count;
  END IF;

  -- Use the project's real instance_id when available (required for GoTrue login).
  SELECT id INTO v_instance_id FROM auth.instances LIMIT 1;
  IF v_instance_id IS NULL THEN
    v_instance_id := '00000000-0000-0000-0000-000000000000'::uuid;
  END IF;

  v_encrypted_pw := crypt(v_password, gen_salt('bf'));

  INSERT INTO auth.users (
    instance_id,
    id,
    aud,
    role,
    email,
    encrypted_password,
    email_confirmed_at,
    confirmation_token,
    recovery_token,
    email_change_token_new,
    email_change,
    raw_app_meta_data,
    raw_user_meta_data,
    created_at,
    updated_at
  ) VALUES (
    v_instance_id,
    v_user_id,
    'authenticated',
    'authenticated',
    v_email,
    v_encrypted_pw,
    NOW(),
    '',
    '',
    '',
    '',
    '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object('full_name', 'Super Admin', 'role', 'super_admin'),
    NOW(),
    NOW()
  );

  INSERT INTO auth.identities (
    id,
    user_id,
    provider_id,
    identity_data,
    provider,
    last_sign_in_at,
    created_at,
    updated_at
  ) VALUES (
    v_user_id,
    v_user_id,
    v_user_id::text,
    jsonb_build_object(
      'sub', v_user_id::text,
      'email', v_email,
      'email_verified', true,
      'phone_verified', false
    ),
    'email',
    NOW(),
    NOW(),
    NOW()
  );

  RAISE NOTICE 'Super admin seeded: % (id %)', v_email, v_user_id;
END $$;

-- handle_new_user trigger should have created profile + user_roles + streaks.
-- Belt-and-suspenders in case trigger was missing or skipped:

INSERT INTO public.profiles (user_id, full_name, email, approval_status)
SELECT u.id, COALESCE(u.raw_user_meta_data->>'full_name', 'Super Admin'), u.email, 'active'
FROM auth.users u
WHERE lower(u.email) = 'incognitoshimul@gmail.com'
ON CONFLICT (user_id) DO UPDATE
  SET full_name = EXCLUDED.full_name, email = EXCLUDED.email, approval_status = 'active';

INSERT INTO public.user_roles (user_id, role)
SELECT u.id, 'super_admin'::public.app_role
FROM auth.users u
WHERE lower(u.email) = 'incognitoshimul@gmail.com'
ON CONFLICT (user_id) DO UPDATE SET role = 'super_admin';

INSERT INTO public.streaks (user_id)
SELECT u.id FROM auth.users u WHERE lower(u.email) = 'incognitoshimul@gmail.com'
ON CONFLICT (user_id) DO NOTHING;

-- ---------------------------------------------------------------------------
-- Verification (expect 1 row each, role = super_admin)
-- ---------------------------------------------------------------------------
-- SELECT u.id, u.email, ur.role
-- FROM auth.users u
-- JOIN public.user_roles ur ON ur.user_id = u.id;
--
-- SELECT count(*) AS total_auth_users FROM auth.users;  -- expect 1
