-- Game sessions table
CREATE TABLE public.game_sessions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  match_id UUID REFERENCES public.matches(id) ON DELETE CASCADE NOT NULL,
  game_type TEXT NOT NULL CHECK (game_type IN ('draw_guess', 'bottle_round')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'completed')),
  current_round INTEGER NOT NULL DEFAULT 1,
  max_rounds INTEGER NOT NULL DEFAULT 3,
  drawer_id UUID,
  current_word TEXT,
  score_player1 INTEGER NOT NULL DEFAULT 0,
  score_player2 INTEGER NOT NULL DEFAULT 0,
  game_data JSONB DEFAULT '{}',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Game invites table
CREATE TABLE public.game_invites (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  match_id UUID REFERENCES public.matches(id) ON DELETE CASCADE NOT NULL,
  sender_id UUID NOT NULL,
  game_type TEXT NOT NULL CHECK (game_type IN ('draw_guess', 'bottle_round')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined')),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Chat reports table
CREATE TABLE public.chat_reports (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  match_id UUID REFERENCES public.matches(id) ON DELETE CASCADE NOT NULL,
  reporter_id UUID NOT NULL,
  reported_user_id UUID NOT NULL,
  reason TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.game_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_invites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_reports ENABLE ROW LEVEL SECURITY;

-- Enable realtime for game tables
ALTER PUBLICATION supabase_realtime ADD TABLE public.game_sessions;
ALTER PUBLICATION supabase_realtime ADD TABLE public.game_invites;

-- RLS policies for game_sessions
CREATE POLICY "Users can view game sessions in own matches"
ON public.game_sessions FOR SELECT
TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.matches
  WHERE matches.id = game_sessions.match_id
  AND (matches.user1_id = auth.uid() OR matches.user2_id = auth.uid())
));

CREATE POLICY "Users can insert game sessions in own matches"
ON public.game_sessions FOR INSERT
TO authenticated
WITH CHECK (EXISTS (
  SELECT 1 FROM public.matches
  WHERE matches.id = game_sessions.match_id
  AND (matches.user1_id = auth.uid() OR matches.user2_id = auth.uid())
));

CREATE POLICY "Users can update game sessions in own matches"
ON public.game_sessions FOR UPDATE
TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.matches
  WHERE matches.id = game_sessions.match_id
  AND (matches.user1_id = auth.uid() OR matches.user2_id = auth.uid())
));

-- RLS policies for game_invites
CREATE POLICY "Users can view invites in own matches"
ON public.game_invites FOR SELECT
TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.matches
  WHERE matches.id = game_invites.match_id
  AND (matches.user1_id = auth.uid() OR matches.user2_id = auth.uid())
));

CREATE POLICY "Users can insert invites in own matches"
ON public.game_invites FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = sender_id
  AND EXISTS (
    SELECT 1 FROM public.matches
    WHERE matches.id = game_invites.match_id
    AND (matches.user1_id = auth.uid() OR matches.user2_id = auth.uid())
  )
);

CREATE POLICY "Users can update invites in own matches"
ON public.game_invites FOR UPDATE
TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.matches
  WHERE matches.id = game_invites.match_id
  AND (matches.user1_id = auth.uid() OR matches.user2_id = auth.uid())
));

-- RLS policies for chat_reports
CREATE POLICY "Users can insert reports"
ON public.chat_reports FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = reporter_id);

CREATE POLICY "Admins can view all reports"
ON public.chat_reports FOR SELECT
TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role));