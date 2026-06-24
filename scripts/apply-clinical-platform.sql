-- Apply clinical platform migration manually in Supabase SQL Editor
-- File: supabase/migrations/20260614000000_clinical_platform.sql

-- After applying, verify:
-- SELECT * FROM patients LIMIT 1;
-- SELECT * FROM doctors LIMIT 1;

-- Convert existing 'user' roles to 'patient'
UPDATE public.user_roles SET role = 'patient' WHERE role = 'user';

-- Create patient records for existing users without one
INSERT INTO public.patients (user_id, patient_id)
SELECT u.id, public.generate_patient_id()
FROM auth.users u
JOIN public.user_roles ur ON ur.user_id = u.id AND ur.role = 'patient'
WHERE NOT EXISTS (SELECT 1 FROM public.patients p WHERE p.user_id = u.id)
ON CONFLICT DO NOTHING;

-- Link journal entries to patient records
UPDATE public.journal_entries je
SET patient_id = p.id
FROM public.patients p
WHERE je.user_id = p.user_id AND je.patient_id IS NULL;
