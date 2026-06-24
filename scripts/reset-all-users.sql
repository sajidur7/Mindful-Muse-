-- =============================================================================
-- Mindful Muse — FULL DATA RESET (delete all users & app data)
-- =============================================================================
-- ⚠️  DESTRUCTIVE: Permanently removes every account and all clinical/wellness
--     data. Schema, RLS policies, and triggers are kept intact.
--
-- Safe on partial schemas: skips tables that do not exist.
--
-- Next step: npm run seed:admin
-- =============================================================================

BEGIN;

-- Truncate every public data table (auto-discovers new tables; skips assessment_templates).
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT tablename
    FROM pg_tables
    WHERE schemaname = 'public'
      AND tablename <> 'assessment_templates'
    ORDER BY tablename
  LOOP
    EXECUTE format('TRUNCATE TABLE public.%I RESTART IDENTITY CASCADE', r.tablename);
    RAISE NOTICE 'Truncated public.%', r.tablename;
  END LOOP;
END $$;

-- Reference templates — clear and re-seed defaults
DO $$
BEGIN
  IF to_regclass('public.assessment_templates') IS NOT NULL THEN
    TRUNCATE TABLE public.assessment_templates RESTART IDENTITY CASCADE;
    INSERT INTO public.assessment_templates (assessment_type, title, description, question_count) VALUES
      ('phq9', 'PHQ-9', 'Patient Health Questionnaire — depression screening', 9),
      ('gad7', 'GAD-7', 'Generalized Anxiety Disorder scale', 7),
      ('burnout', 'Burnout Inventory', 'Work-related burnout screening', 12),
      ('stress', 'Perceived Stress Scale', 'Stress level assessment', 10),
      ('sleep', 'Sleep Quality Index', 'Sleep pattern evaluation', 8),
      ('ptsd', 'PTSD Screening', 'Post-traumatic stress screening', 10),
      ('mood_disorder', 'Mood Disorder Screening', 'Bipolar/mood spectrum screening', 15)
    ON CONFLICT (assessment_type) DO NOTHING;
    RAISE NOTICE 'Re-seeded assessment_templates';
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- Purge Supabase Auth (children BEFORE auth.users)
-- ---------------------------------------------------------------------------

DO $$
BEGIN
  IF to_regclass('auth.refresh_tokens') IS NOT NULL THEN
    DELETE FROM auth.refresh_tokens;
  END IF;

  IF to_regclass('auth.mfa_amr_claims') IS NOT NULL THEN
    DELETE FROM auth.mfa_amr_claims;
  END IF;

  IF to_regclass('auth.sessions') IS NOT NULL THEN
    DELETE FROM auth.sessions;
  END IF;

  IF to_regclass('auth.mfa_challenges') IS NOT NULL THEN
    DELETE FROM auth.mfa_challenges;
  END IF;

  IF to_regclass('auth.mfa_factors') IS NOT NULL THEN
    DELETE FROM auth.mfa_factors;
  END IF;

  IF to_regclass('auth.one_time_tokens') IS NOT NULL THEN
    DELETE FROM auth.one_time_tokens;
  END IF;

  IF to_regclass('auth.flow_state') IS NOT NULL THEN
    DELETE FROM auth.flow_state;
  END IF;

  IF to_regclass('auth.oauth_authorizations') IS NOT NULL THEN
    DELETE FROM auth.oauth_authorizations;
  END IF;

  IF to_regclass('auth.oauth_consents') IS NOT NULL THEN
    DELETE FROM auth.oauth_consents;
  END IF;

  IF to_regclass('auth.identities') IS NOT NULL THEN
    DELETE FROM auth.identities;
  END IF;

  IF to_regclass('auth.saml_relay_states') IS NOT NULL THEN
    DELETE FROM auth.saml_relay_states;
  END IF;

  IF to_regclass('auth.saml_providers') IS NOT NULL THEN
    DELETE FROM auth.saml_providers;
  END IF;

  IF to_regclass('auth.sso_domains') IS NOT NULL THEN
    DELETE FROM auth.sso_domains;
  END IF;

  DELETE FROM auth.users;

  RAISE NOTICE 'Auth purge complete.';
EXCEPTION
  WHEN OTHERS THEN
    RAISE EXCEPTION 'Auth purge failed: %. Ensure no public rows reference auth.users.', SQLERRM;
END $$;

COMMIT;
