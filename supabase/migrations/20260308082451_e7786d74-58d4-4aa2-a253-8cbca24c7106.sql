
-- Fix all RLS policies to be PERMISSIVE instead of RESTRICTIVE

-- profiles
DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
DROP POLICY IF EXISTS "Admins can view all profiles" ON public.profiles;
DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;

CREATE POLICY "Users can view own profile" ON public.profiles FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Admins can view all profiles" ON public.profiles FOR SELECT USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Users can insert own profile" ON public.profiles FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own profile" ON public.profiles FOR UPDATE USING (auth.uid() = user_id);

-- journal_entries
DROP POLICY IF EXISTS "Users can view own entries" ON public.journal_entries;
DROP POLICY IF EXISTS "Admins can view all entries" ON public.journal_entries;
DROP POLICY IF EXISTS "Users can create own entries" ON public.journal_entries;
DROP POLICY IF EXISTS "Users can update own entries" ON public.journal_entries;
DROP POLICY IF EXISTS "Users can delete own entries" ON public.journal_entries;

CREATE POLICY "Users can view own entries" ON public.journal_entries FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Admins can view all entries" ON public.journal_entries FOR SELECT USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Users can create own entries" ON public.journal_entries FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own entries" ON public.journal_entries FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own entries" ON public.journal_entries FOR DELETE USING (auth.uid() = user_id);

-- journal_images
DROP POLICY IF EXISTS "Users can view own images" ON public.journal_images;
DROP POLICY IF EXISTS "Users can insert own images" ON public.journal_images;
DROP POLICY IF EXISTS "Users can delete own images" ON public.journal_images;

CREATE POLICY "Users can view own images" ON public.journal_images FOR SELECT USING (EXISTS (SELECT 1 FROM journal_entries WHERE journal_entries.id = journal_images.journal_entry_id AND journal_entries.user_id = auth.uid()));
CREATE POLICY "Users can insert own images" ON public.journal_images FOR INSERT WITH CHECK (EXISTS (SELECT 1 FROM journal_entries WHERE journal_entries.id = journal_images.journal_entry_id AND journal_entries.user_id = auth.uid()));
CREATE POLICY "Users can delete own images" ON public.journal_images FOR DELETE USING (EXISTS (SELECT 1 FROM journal_entries WHERE journal_entries.id = journal_images.journal_entry_id AND journal_entries.user_id = auth.uid()));

-- mood_analysis_results
DROP POLICY IF EXISTS "Users can view own analysis" ON public.mood_analysis_results;
DROP POLICY IF EXISTS "Admins can view all analysis" ON public.mood_analysis_results;
DROP POLICY IF EXISTS "Users can insert own analysis" ON public.mood_analysis_results;

CREATE POLICY "Users can view own analysis" ON public.mood_analysis_results FOR SELECT USING (EXISTS (SELECT 1 FROM journal_entries WHERE journal_entries.id = mood_analysis_results.journal_entry_id AND journal_entries.user_id = auth.uid()));
CREATE POLICY "Admins can view all analysis" ON public.mood_analysis_results FOR SELECT USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Users can insert own analysis" ON public.mood_analysis_results FOR INSERT WITH CHECK (EXISTS (SELECT 1 FROM journal_entries WHERE journal_entries.id = mood_analysis_results.journal_entry_id AND journal_entries.user_id = auth.uid()));

-- alerts
DROP POLICY IF EXISTS "Users can view own alerts" ON public.alerts;
DROP POLICY IF EXISTS "Users can insert own alerts" ON public.alerts;
DROP POLICY IF EXISTS "Admins can view all alerts" ON public.alerts;
DROP POLICY IF EXISTS "Admins can update alerts" ON public.alerts;

CREATE POLICY "Users can view own alerts" ON public.alerts FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own alerts" ON public.alerts FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Admins can view all alerts" ON public.alerts FOR SELECT USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Admins can update alerts" ON public.alerts FOR UPDATE USING (has_role(auth.uid(), 'admin'::app_role));

-- admin_logs
DROP POLICY IF EXISTS "Admins can manage logs" ON public.admin_logs;
CREATE POLICY "Admins can manage logs" ON public.admin_logs FOR ALL USING (has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- saved_quotes
DROP POLICY IF EXISTS "Users can manage own quotes" ON public.saved_quotes;
CREATE POLICY "Users can manage own quotes" ON public.saved_quotes FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- streaks
DROP POLICY IF EXISTS "Users can manage own streak" ON public.streaks;
CREATE POLICY "Users can manage own streak" ON public.streaks FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- trusted_contacts
DROP POLICY IF EXISTS "Users can manage own trusted contact" ON public.trusted_contacts;
CREATE POLICY "Users can manage own trusted contact" ON public.trusted_contacts FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- user_roles
DROP POLICY IF EXISTS "Users can view own roles" ON public.user_roles;
DROP POLICY IF EXISTS "Admins can view all roles" ON public.user_roles;
DROP POLICY IF EXISTS "Admins can manage roles" ON public.user_roles;

CREATE POLICY "Users can view own roles" ON public.user_roles FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Admins can view all roles" ON public.user_roles FOR SELECT USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Admins can manage roles" ON public.user_roles FOR ALL USING (has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (has_role(auth.uid(), 'admin'::app_role));
