CREATE POLICY "Admins can view all trusted contacts"
ON public.trusted_contacts
FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'admin'::app_role));