-- Run in Supabase SQL Editor if migrations haven't been pushed.
CREATE POLICY "Users can update own alert status"
ON public.alerts
FOR UPDATE
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);
