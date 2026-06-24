
-- Match queue for users waiting to be matched
CREATE TABLE public.match_queue (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'waiting',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(user_id)
);
ALTER TABLE public.match_queue ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own queue entry" ON public.match_queue FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Matches between two users
CREATE TABLE public.matches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user1_id uuid NOT NULL,
  user2_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz
);
ALTER TABLE public.matches ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own matches" ON public.matches FOR SELECT TO authenticated
  USING (auth.uid() = user1_id OR auth.uid() = user2_id);
CREATE POLICY "Users can update own matches" ON public.matches FOR UPDATE TO authenticated
  USING (auth.uid() = user1_id OR auth.uid() = user2_id);
CREATE POLICY "Authenticated users can insert matches" ON public.matches FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user1_id OR auth.uid() = user2_id);

-- Chat messages within a match
CREATE TABLE public.match_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id uuid NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL,
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.match_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view messages in own matches" ON public.match_messages FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.matches WHERE matches.id = match_messages.match_id AND (matches.user1_id = auth.uid() OR matches.user2_id = auth.uid())));
CREATE POLICY "Users can send messages in own matches" ON public.match_messages FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = sender_id AND EXISTS (SELECT 1 FROM public.matches WHERE matches.id = match_messages.match_id AND (matches.user1_id = auth.uid() OR matches.user2_id = auth.uid()) AND matches.status = 'active'));

-- Enable realtime for messages and matches
ALTER PUBLICATION supabase_realtime ADD TABLE public.match_messages;
ALTER PUBLICATION supabase_realtime ADD TABLE public.matches;
ALTER PUBLICATION supabase_realtime ADD TABLE public.match_queue;

-- Function to find and create a match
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
  -- Find another waiting user (not self)
  SELECT user_id INTO v_partner_id
  FROM public.match_queue
  WHERE status = 'waiting' AND user_id != p_user_id
  ORDER BY created_at ASC
  LIMIT 1
  FOR UPDATE SKIP LOCKED;

  IF v_partner_id IS NULL THEN
    -- No match found, ensure user is in queue
    INSERT INTO public.match_queue (user_id, status)
    VALUES (p_user_id, 'waiting')
    ON CONFLICT (user_id) DO UPDATE SET status = 'waiting', created_at = now();
    RETURN NULL;
  END IF;

  -- Create the match
  INSERT INTO public.matches (user1_id, user2_id)
  VALUES (p_user_id, v_partner_id)
  RETURNING id INTO v_match_id;

  -- Remove both from queue
  DELETE FROM public.match_queue WHERE user_id IN (p_user_id, v_partner_id);

  RETURN v_match_id;
END;
$$;
