
-- Fix RLS policies: change from RESTRICTIVE to PERMISSIVE
-- Profiles
DROP POLICY "Users can view own profile" ON public.profiles;
DROP POLICY "Admins can view all profiles" ON public.profiles;
DROP POLICY "Users can insert own profile" ON public.profiles;
DROP POLICY "Users can update own profile" ON public.profiles;

CREATE POLICY "Users can view own profile" ON public.profiles FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Admins can view all profiles" ON public.profiles FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Users can insert own profile" ON public.profiles FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own profile" ON public.profiles FOR UPDATE USING (auth.uid() = user_id);

-- Journal entries
DROP POLICY "Users can view own entries" ON public.journal_entries;
DROP POLICY "Admins can view all entries" ON public.journal_entries;
DROP POLICY "Users can create own entries" ON public.journal_entries;
DROP POLICY "Users can update own entries" ON public.journal_entries;
DROP POLICY "Users can delete own entries" ON public.journal_entries;

CREATE POLICY "Users can view own entries" ON public.journal_entries FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Admins can view all entries" ON public.journal_entries FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Users can create own entries" ON public.journal_entries FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own entries" ON public.journal_entries FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own entries" ON public.journal_entries FOR DELETE USING (auth.uid() = user_id);

-- Journal images
DROP POLICY "Users can view own images" ON public.journal_images;
DROP POLICY "Users can insert own images" ON public.journal_images;
DROP POLICY "Users can delete own images" ON public.journal_images;

CREATE POLICY "Users can view own images" ON public.journal_images FOR SELECT USING (EXISTS (SELECT 1 FROM public.journal_entries WHERE id = journal_entry_id AND user_id = auth.uid()));
CREATE POLICY "Users can insert own images" ON public.journal_images FOR INSERT WITH CHECK (EXISTS (SELECT 1 FROM public.journal_entries WHERE id = journal_entry_id AND user_id = auth.uid()));
CREATE POLICY "Users can delete own images" ON public.journal_images FOR DELETE USING (EXISTS (SELECT 1 FROM public.journal_entries WHERE id = journal_entry_id AND user_id = auth.uid()));

-- Mood analysis
DROP POLICY "Users can view own analysis" ON public.mood_analysis_results;
DROP POLICY "Admins can view all analysis" ON public.mood_analysis_results;
DROP POLICY "Users can insert own analysis" ON public.mood_analysis_results;

CREATE POLICY "Users can view own analysis" ON public.mood_analysis_results FOR SELECT USING (EXISTS (SELECT 1 FROM public.journal_entries WHERE id = journal_entry_id AND user_id = auth.uid()));
CREATE POLICY "Admins can view all analysis" ON public.mood_analysis_results FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Users can insert own analysis" ON public.mood_analysis_results FOR INSERT WITH CHECK (EXISTS (SELECT 1 FROM public.journal_entries WHERE id = journal_entry_id AND user_id = auth.uid()));

-- Saved quotes
DROP POLICY "Users can manage own quotes" ON public.saved_quotes;
CREATE POLICY "Users can manage own quotes" ON public.saved_quotes FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Streaks
DROP POLICY "Users can manage own streak" ON public.streaks;
CREATE POLICY "Users can manage own streak" ON public.streaks FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Trusted contacts
DROP POLICY "Users can manage own trusted contact" ON public.trusted_contacts;
CREATE POLICY "Users can manage own trusted contact" ON public.trusted_contacts FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- User roles
DROP POLICY "Users can view own roles" ON public.user_roles;
DROP POLICY "Admins can view all roles" ON public.user_roles;
DROP POLICY "Admins can manage roles" ON public.user_roles;

CREATE POLICY "Users can view own roles" ON public.user_roles FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Admins can view all roles" ON public.user_roles FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can manage roles" ON public.user_roles FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- Alerts
DROP POLICY "Users can view own alerts" ON public.alerts;
DROP POLICY "Users can insert own alerts" ON public.alerts;
DROP POLICY "Admins can view all alerts" ON public.alerts;
DROP POLICY "Admins can update alerts" ON public.alerts;

CREATE POLICY "Users can view own alerts" ON public.alerts FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own alerts" ON public.alerts FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Admins can view all alerts" ON public.alerts FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can update alerts" ON public.alerts FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- Admin logs
DROP POLICY "Admins can manage logs" ON public.admin_logs;
CREATE POLICY "Admins can manage logs" ON public.admin_logs FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
