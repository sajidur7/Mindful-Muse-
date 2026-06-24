-- Allow users to update delivery status on their own wellness alerts (after API sends/logs email).
CREATE POLICY "Users can update own alert status"
ON public.alerts
FOR UPDATE
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);
