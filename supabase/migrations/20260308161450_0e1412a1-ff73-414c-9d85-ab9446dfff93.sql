
CREATE OR REPLACE FUNCTION public.transfer_super_admin(target_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  caller_id uuid := auth.uid();
BEGIN
  -- Verify caller is super_admin
  IF NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = caller_id AND role = 'super_admin') THEN
    RAISE EXCEPTION 'Only super admin can transfer super admin role';
  END IF;

  -- Cannot transfer to self
  IF caller_id = target_user_id THEN
    RAISE EXCEPTION 'Cannot transfer super admin to yourself';
  END IF;

  -- Verify target user exists
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE user_id = target_user_id) THEN
    RAISE EXCEPTION 'Target user not found';
  END IF;

  -- Remove all roles from target user
  DELETE FROM public.user_roles WHERE user_id = target_user_id;

  -- Give target user super_admin role
  INSERT INTO public.user_roles (user_id, role) VALUES (target_user_id, 'super_admin');

  -- Demote caller from super_admin to admin
  DELETE FROM public.user_roles WHERE user_id = caller_id AND role = 'super_admin';
  INSERT INTO public.user_roles (user_id, role) VALUES (caller_id, 'admin');
END;
$$;
