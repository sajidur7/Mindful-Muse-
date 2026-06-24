-- Ensure super admin account has super_admin role
-- Run after migrations if incognitoshimul@gmail.com already exists

UPDATE public.user_roles ur
SET role = 'super_admin'
FROM auth.users u
WHERE u.id = ur.user_id
  AND lower(u.email) = 'incognitoshimul@gmail.com';

-- If user exists but no role row
INSERT INTO public.user_roles (user_id, role)
SELECT u.id, 'super_admin'
FROM auth.users u
WHERE lower(u.email) = 'incognitoshimul@gmail.com'
  AND NOT EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = u.id);
