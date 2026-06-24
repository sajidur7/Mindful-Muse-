-- =============================================================================
-- ONE-STEP Super Admin login fix
-- =============================================================================
-- Run this ENTIRE file once in Supabase Dashboard → SQL Editor → Run
--
-- Email:    incognitoshimul@gmail.com
-- Password: 12345678  (exactly 8 characters)
--
-- Then login at http://localhost:8090/admin/login (use incognito window)
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$
DECLARE
  v_email CONSTANT TEXT := 'incognitoshimul@gmail.com';
  v_password CONSTANT TEXT := '12345678';
  v_user_id UUID;
  v_instance_id UUID;
  v_hash TEXT;
BEGIN
  SELECT id INTO v_user_id FROM auth.users WHERE lower(email) = lower(v_email) LIMIT 1;

  v_hash := crypt(v_password, gen_salt('bf', 10));

  SELECT id INTO v_instance_id FROM auth.instances LIMIT 1;
  IF v_instance_id IS NULL THEN
    v_instance_id := '00000000-0000-0000-0000-000000000000'::uuid;
  END IF;

  IF v_user_id IS NULL THEN
    v_user_id := gen_random_uuid();

    INSERT INTO auth.users (
      instance_id, id, aud, role, email, encrypted_password,
      email_confirmed_at, confirmation_token, recovery_token,
      email_change_token_new, email_change,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at
    ) VALUES (
      v_instance_id, v_user_id, 'authenticated', 'authenticated', v_email, v_hash,
      NOW(), '', '', '', '',
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"full_name":"Super Admin","role":"super_admin"}'::jsonb,
      NOW(), NOW()
    );

    INSERT INTO auth.identities (
      id, user_id, provider_id, identity_data, provider,
      last_sign_in_at, created_at, updated_at
    ) VALUES (
      v_user_id, v_user_id, v_user_id::text,
      jsonb_build_object('sub', v_user_id::text, 'email', v_email, 'email_verified', true),
      'email', NOW(), NOW(), NOW()
    )
    ON CONFLICT DO NOTHING;

    RAISE NOTICE 'Created new Super Admin user %', v_user_id;
  ELSE
    UPDATE auth.users SET
      encrypted_password = v_hash,
      email_confirmed_at = COALESCE(email_confirmed_at, NOW()),
      confirmation_token = '',
      recovery_token = '',
      email_change_token_new = '',
      email_change = '',
      updated_at = NOW()
    WHERE id = v_user_id;

    DELETE FROM auth.identities WHERE user_id = v_user_id AND provider = 'email';

    INSERT INTO auth.identities (
      id, user_id, provider_id, identity_data, provider,
      last_sign_in_at, created_at, updated_at
    ) VALUES (
      v_user_id, v_user_id, v_user_id::text,
      jsonb_build_object('sub', v_user_id::text, 'email', v_email, 'email_verified', true),
      'email', NOW(), NOW(), NOW()
    );

    RAISE NOTICE 'Reset password for existing user %', v_user_id;
  END IF;

  INSERT INTO public.profiles (user_id, full_name, email, approval_status)
  VALUES (v_user_id, 'Super Admin', v_email, 'active')
  ON CONFLICT (user_id) DO UPDATE SET
    full_name = EXCLUDED.full_name,
    email = EXCLUDED.email,
    approval_status = 'active';

  INSERT INTO public.user_roles (user_id, role)
  VALUES (v_user_id, 'super_admin')
  ON CONFLICT (user_id) DO UPDATE SET role = 'super_admin';

  INSERT INTO public.streaks (user_id) VALUES (v_user_id) ON CONFLICT DO NOTHING;
END $$;

-- Verify (must show password_ok = true)
SELECT
  u.email,
  u.email_confirmed_at IS NOT NULL AS email_confirmed,
  (u.encrypted_password = crypt('12345678', u.encrypted_password)) AS password_ok,
  ur.role
FROM auth.users u
LEFT JOIN public.user_roles ur ON ur.user_id = u.id
WHERE lower(u.email) = 'incognitoshimul@gmail.com';
