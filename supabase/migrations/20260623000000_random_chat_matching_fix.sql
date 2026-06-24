-- Fix random chat matching: return existing active match, patient-only queue, prevent re-queue after match

DROP POLICY IF EXISTS "Users can manage own queue entry" ON public.match_queue;
DROP POLICY IF EXISTS "Patients manage own queue entry" ON public.match_queue;

CREATE POLICY "Patients manage own queue entry" ON public.match_queue
  FOR ALL TO authenticated
  USING (auth.uid() = user_id AND public.has_role(auth.uid(), 'patient'))
  WITH CHECK (auth.uid() = user_id AND public.has_role(auth.uid(), 'patient'));

CREATE OR REPLACE FUNCTION public.find_random_match(p_user_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_partner_id uuid;
  v_match_id uuid;
BEGIN
  IF NOT public.has_role(p_user_id, 'patient') THEN
    RAISE EXCEPTION 'Only patients can use random chat';
  END IF;

  -- Caller may already have been matched while waiting (do not re-enter queue)
  SELECT id INTO v_match_id
  FROM public.matches
  WHERE status = 'active'
    AND (user1_id = p_user_id OR user2_id = p_user_id)
  ORDER BY created_at DESC
  LIMIT 1;

  IF v_match_id IS NOT NULL THEN
    DELETE FROM public.match_queue WHERE user_id = p_user_id;
    RETURN v_match_id;
  END IF;

  SELECT mq.user_id INTO v_partner_id
  FROM public.match_queue mq
  INNER JOIN public.user_roles ur ON ur.user_id = mq.user_id AND ur.role = 'patient'
  WHERE mq.status = 'waiting'
    AND mq.user_id != p_user_id
    AND NOT EXISTS (
      SELECT 1 FROM public.matches m
      WHERE m.status = 'active'
        AND (m.user1_id = mq.user_id OR m.user2_id = mq.user_id)
    )
  ORDER BY mq.created_at ASC
  LIMIT 1
  FOR UPDATE SKIP LOCKED;

  IF v_partner_id IS NULL THEN
    INSERT INTO public.match_queue (user_id, status)
    VALUES (p_user_id, 'waiting')
    ON CONFLICT (user_id) DO UPDATE SET status = 'waiting', created_at = now();
    RETURN NULL;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.matches
    WHERE status = 'active'
      AND (user1_id = v_partner_id OR user2_id = v_partner_id)
  ) THEN
    DELETE FROM public.match_queue WHERE user_id = v_partner_id;
    INSERT INTO public.match_queue (user_id, status)
    VALUES (p_user_id, 'waiting')
    ON CONFLICT (user_id) DO UPDATE SET status = 'waiting', created_at = now();
    RETURN NULL;
  END IF;

  INSERT INTO public.matches (user1_id, user2_id)
  VALUES (p_user_id, v_partner_id)
  RETURNING id INTO v_match_id;

  DELETE FROM public.match_queue WHERE user_id IN (p_user_id, v_partner_id);

  RETURN v_match_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.find_random_match(uuid) TO authenticated;
