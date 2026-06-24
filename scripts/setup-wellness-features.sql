-- Wellness features: journal analysis, saved quotes, anonymous patient chat (FIFO)
-- Safe to run multiple times on existing projects.

-- Journal images
CREATE TABLE IF NOT EXISTS public.journal_images (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  journal_entry_id UUID NOT NULL REFERENCES public.journal_entries(id) ON DELETE CASCADE,
  image_url TEXT NOT NULL,
  ai_category TEXT,
  ai_image_summary TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Mood analysis from AI
CREATE TABLE IF NOT EXISTS public.mood_analysis_results (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  journal_entry_id UUID NOT NULL UNIQUE REFERENCES public.journal_entries(id) ON DELETE CASCADE,
  primary_mood TEXT NOT NULL,
  confidence NUMERIC NOT NULL DEFAULT 0,
  intensity NUMERIC NOT NULL DEFAULT 0,
  risk_level TEXT NOT NULL DEFAULT 'low',
  sentiment_score NUMERIC NOT NULL DEFAULT 0,
  recommendation TEXT,
  quote TEXT,
  ai_summary TEXT,
  secondary_cues TEXT[],
  image_category TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Saved quotes
CREATE TABLE IF NOT EXISTS public.saved_quotes (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  quote_text TEXT NOT NULL,
  source_mood TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Random chat (patient-only FIFO matching)
CREATE TABLE IF NOT EXISTS public.match_queue (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  status TEXT NOT NULL DEFAULT 'waiting',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id)
);

CREATE TABLE IF NOT EXISTS public.matches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user1_id UUID NOT NULL,
  user2_id UUID NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.match_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id UUID NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL,
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.journal_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mood_analysis_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saved_quotes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.match_queue ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.match_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own journal images" ON public.journal_images;
CREATE POLICY "Users can view own journal images" ON public.journal_images FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.journal_entries je WHERE je.id = journal_entry_id AND je.user_id = auth.uid()));
DROP POLICY IF EXISTS "Users can insert own journal images" ON public.journal_images;
CREATE POLICY "Users can insert own journal images" ON public.journal_images FOR INSERT TO authenticated
WITH CHECK (EXISTS (SELECT 1 FROM public.journal_entries je WHERE je.id = journal_entry_id AND je.user_id = auth.uid()));

DROP POLICY IF EXISTS "Users can view own analysis" ON public.mood_analysis_results;
CREATE POLICY "Users can view own analysis" ON public.mood_analysis_results FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.journal_entries je WHERE je.id = journal_entry_id AND je.user_id = auth.uid()));
DROP POLICY IF EXISTS "Users can insert own analysis" ON public.mood_analysis_results;
CREATE POLICY "Users can insert own analysis" ON public.mood_analysis_results FOR INSERT TO authenticated
WITH CHECK (EXISTS (SELECT 1 FROM public.journal_entries je WHERE je.id = journal_entry_id AND je.user_id = auth.uid()));

DROP POLICY IF EXISTS "Users can manage own quotes" ON public.saved_quotes;
CREATE POLICY "Users can manage own quotes" ON public.saved_quotes FOR ALL TO authenticated
USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Patients manage own queue entry" ON public.match_queue;
CREATE POLICY "Patients manage own queue entry" ON public.match_queue FOR ALL TO authenticated
USING (auth.uid() = user_id AND public.has_role(auth.uid(), 'patient'))
WITH CHECK (auth.uid() = user_id AND public.has_role(auth.uid(), 'patient'));

DROP POLICY IF EXISTS "Users can view own matches" ON public.matches;
CREATE POLICY "Users can view own matches" ON public.matches FOR SELECT TO authenticated
USING (auth.uid() = user1_id OR auth.uid() = user2_id);
DROP POLICY IF EXISTS "Users can update own matches" ON public.matches;
CREATE POLICY "Users can update own matches" ON public.matches FOR UPDATE TO authenticated
USING (auth.uid() = user1_id OR auth.uid() = user2_id);
DROP POLICY IF EXISTS "Authenticated users can insert matches" ON public.matches;
CREATE POLICY "Authenticated users can insert matches" ON public.matches FOR INSERT TO authenticated
WITH CHECK (auth.uid() = user1_id OR auth.uid() = user2_id);

DROP POLICY IF EXISTS "Users can view messages in own matches" ON public.match_messages;
CREATE POLICY "Users can view messages in own matches" ON public.match_messages FOR SELECT TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.matches m
  WHERE m.id = match_messages.match_id
    AND (m.user1_id = auth.uid() OR m.user2_id = auth.uid())
));
DROP POLICY IF EXISTS "Users can send messages in own matches" ON public.match_messages;
CREATE POLICY "Users can send messages in own matches" ON public.match_messages FOR INSERT TO authenticated
WITH CHECK (
  auth.uid() = sender_id
  AND EXISTS (
    SELECT 1 FROM public.matches m
    WHERE m.id = match_messages.match_id
      AND (m.user1_id = auth.uid() OR m.user2_id = auth.uid())
      AND m.status = 'active'
  )
);

-- Storage buckets
INSERT INTO storage.buckets (id, name, public) VALUES ('journal-images', 'journal-images', true)
ON CONFLICT (id) DO NOTHING;
INSERT INTO storage.buckets (id, name, public) VALUES ('chat-images', 'chat-images', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Anyone can view journal images" ON storage.objects;
CREATE POLICY "Anyone can view journal images" ON storage.objects FOR SELECT
USING (bucket_id = 'journal-images');
DROP POLICY IF EXISTS "Authenticated upload journal images" ON storage.objects;
CREATE POLICY "Authenticated upload journal images" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'journal-images');

DROP POLICY IF EXISTS "Anyone can view chat images" ON storage.objects;
CREATE POLICY "Anyone can view chat images" ON storage.objects FOR SELECT
USING (bucket_id = 'chat-images');
DROP POLICY IF EXISTS "Authenticated upload chat images" ON storage.objects;
CREATE POLICY "Authenticated upload chat images" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'chat-images');

-- Realtime (ignore if already added)
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.match_messages;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.matches;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.match_queue;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- FIFO match: patients only, oldest queue entry first (see migration 20260623000000)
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
