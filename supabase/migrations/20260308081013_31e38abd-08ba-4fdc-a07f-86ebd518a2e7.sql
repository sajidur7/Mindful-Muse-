
-- Fix: mood_analysis_results INSERT policy - restrict to entry owner
DROP POLICY "Anyone can insert analysis" ON public.mood_analysis_results;
CREATE POLICY "Users can insert own analysis" ON public.mood_analysis_results FOR INSERT WITH CHECK (
  EXISTS (SELECT 1 FROM public.journal_entries WHERE id = journal_entry_id AND user_id = auth.uid())
);

-- Fix: alerts INSERT policy - restrict to authenticated users inserting for themselves
DROP POLICY "Anyone can insert alerts" ON public.alerts;
CREATE POLICY "Users can insert own alerts" ON public.alerts FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
