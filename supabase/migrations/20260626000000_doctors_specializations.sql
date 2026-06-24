-- Add multi-select specializations JSONB column (signup + doctor settings).
-- Safe to run if 20260622000000_platform_rls_fixes.sql was not applied yet.

ALTER TABLE public.doctors
  ADD COLUMN IF NOT EXISTS specializations JSONB NOT NULL DEFAULT '[]'::jsonb;

-- Backfill from legacy singular specialization column where present.
UPDATE public.doctors
SET specializations = jsonb_build_array(specialization)
WHERE specialization IS NOT NULL
  AND trim(specialization) <> ''
  AND (specializations IS NULL OR specializations = '[]'::jsonb);
