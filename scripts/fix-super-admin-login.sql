-- =============================================================================
-- Fix Super Admin login (Invalid login credentials)
-- =============================================================================
-- Run in Supabase Dashboard → SQL Editor, then run: npm run seed:admin
-- =============================================================================

DO $$
DECLARE
  v_email CONSTANT TEXT := 'incognitoshimul@gmail.com';
  v_user_id UUID;
BEGIN
  SELECT id INTO v_user_id FROM auth.users WHERE lower(email) = lower(v_email) LIMIT 1;

  IF v_user_id IS NULL THEN
    RAISE NOTICE 'No auth user for %. Run: npm run seed:admin', v_email;
    RETURN;
  END IF;

  DELETE FROM public.user_roles WHERE user_id = v_user_id;
  DELETE FROM public.profiles WHERE user_id = v_user_id;
  DELETE FROM public.streaks WHERE user_id = v_user_id;

  DELETE FROM auth.refresh_tokens WHERE user_id = v_user_id;
  DELETE FROM auth.sessions WHERE user_id = v_user_id;
  DELETE FROM auth.mfa_factors WHERE user_id = v_user_id;
  DELETE FROM auth.identities WHERE user_id = v_user_id;
  DELETE FROM auth.users WHERE id = v_user_id;

  RAISE NOTICE 'Removed broken Super Admin auth user. Now run: npm run seed:admin';
END $$;

-- SELECT count(*) FROM auth.users WHERE lower(email) = 'incognitoshimul@gmail.com';  -- expect 0
