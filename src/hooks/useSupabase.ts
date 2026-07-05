import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { invokeFunction } from '@/lib/invokeFunction';
import { LIST_STALE_MS } from '@/lib/queryClient';

export function useProfile() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['profile', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('profiles').select('*').eq('user_id', user!.id).single();
      if (error) throw error;
      return data;
    },
    enabled: !!user,
  });
}

export function useUpdateProfile() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (updates: { full_name?: string; photo_url?: string }) => {
      const { error } = await supabase.from('profiles').update(updates).eq('user_id', user!.id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['profile'] }),
  });
}

export function useTrustedContact() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['trusted-contact', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('trusted_contacts').select('*').eq('user_id', user!.id).maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!user,
  });
}

export function useUpsertTrustedContact() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (contact: { trusted_email?: string; trusted_phone?: string }) => {
      const { error } = await supabase.from('trusted_contacts').upsert({
        user_id: user!.id,
        ...contact,
      }, { onConflict: 'user_id' });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['trusted-contact'] }),
  });
}

export function useJournalEntries() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['journal-entries', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('journal_entries')
        .select(`*, mood_analysis_results(*), journal_images(*)`)
        .eq('user_id', user!.id)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!user,
  });
}

export function useJournalEntry(id: string) {
  return useQuery({
    queryKey: ['journal-entry', id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('journal_entries')
        .select(`*, mood_analysis_results(*), journal_images(*)`)
        .eq('id', id)
        .single();
      if (error) throw error;
      return data;
    },
    enabled: !!id,
  });
}

export function useCreateJournalEntry() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (entry: { content: string; title?: string; is_draft?: boolean }) => {
      const { data, error } = await supabase
        .from('journal_entries')
        .insert({ ...entry, user_id: user!.id })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['journal-entries'] }),
  });
}

export function useDeleteJournalEntry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('journal_entries').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['journal-entries'] }),
  });
}

export function useSavedQuotes() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['saved-quotes', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('saved_quotes').select('*').eq('user_id', user!.id).order('created_at', { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!user,
  });
}

export function useSaveQuote() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (quote: { quote_text: string; source_mood?: string }) => {
      const { error } = await supabase.from('saved_quotes').insert({ ...quote, user_id: user!.id });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['saved-quotes'] }),
  });
}

export function useDeleteQuote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('saved_quotes').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['saved-quotes'] }),
  });
}

export function useStreak() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['streak', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('streaks').select('*').eq('user_id', user!.id).single();
      if (error) throw error;
      return data;
    },
    enabled: !!user,
  });
}

export function useUpdateStreak() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async () => {
      const today = new Date().toISOString().split('T')[0];
      const { data: streak } = await supabase.from('streaks').select('*').eq('user_id', user!.id).single();
      
      if (!streak) return;
      
      const lastDate = streak.last_entry_date;
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      const yesterdayStr = yesterday.toISOString().split('T')[0];
      
      let newCurrent = 1;
      if (lastDate === yesterdayStr) {
        newCurrent = (streak.current_streak || 0) + 1;
      } else if (lastDate === today) {
        return; // Already logged today
      }
      
      const newLongest = Math.max(newCurrent, streak.longest_streak || 0);
      
      const { error } = await supabase.from('streaks').update({
        current_streak: newCurrent,
        longest_streak: newLongest,
        last_entry_date: today,
      }).eq('user_id', user!.id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['streak'] }),
  });
}

// Admin hooks
export function useAdminUsers() {
  return useQuery({
    queryKey: ['admin', 'users'],
    queryFn: async () => {
      const [profilesResult, contactsResult] = await Promise.all([
        supabase
          .from('profiles')
          .select('id, user_id, full_name, email, is_blocked, created_at')
          .order('created_at', { ascending: false }),
        supabase.from('trusted_contacts').select('user_id, trusted_email, trusted_phone'),
      ]);
      if (profilesResult.error) throw profilesResult.error;
      if (contactsResult.error) throw contactsResult.error;

      const contactByUser = new Map(
        (contactsResult.data ?? []).map((c) => [c.user_id, c]),
      );

      return (profilesResult.data ?? []).map((profile) => {
        const contact = contactByUser.get(profile.user_id);
        return {
          ...profile,
          trusted_email: contact?.trusted_email ?? null,
          trusted_phone: contact?.trusted_phone ?? null,
        };
      });
    },
    staleTime: LIST_STALE_MS,
    placeholderData: (prev) => prev,
  });
}

export function useAdminUserRoles() {
  return useQuery({
    queryKey: ['admin', 'user-roles'],
    queryFn: async () => {
      const { data, error } = await supabase.from('user_roles').select('user_id, role');
      if (error) throw error;
      return data;
    },
    staleTime: LIST_STALE_MS,
    placeholderData: (prev) => prev,
  });
}

export function useSetUserRole() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ userId, role }: { userId: string; role: string }) => {
      // Delete existing non-super_admin roles
      await supabase.from('user_roles').delete().eq('user_id', userId).neq('role', 'super_admin');
      // Insert new role
      const { error } = await supabase.from('user_roles').insert({ user_id: userId, role: role as any });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'user-roles'] });
      qc.invalidateQueries({ queryKey: ['admin', 'users'] });
    },
  });
}

export function useTransferSuperAdmin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (targetUserId: string) => {
      const { error } = await supabase.rpc('transfer_super_admin', { target_user_id: targetUserId });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'user-roles'] });
      qc.invalidateQueries({ queryKey: ['admin', 'users'] });
    },
  });
}

export function useAdminAlerts() {
  return useQuery({
    queryKey: ['admin-alerts'],
    queryFn: async () => {
      const { data, error } = await supabase.from('alerts').select('*').order('created_at', { ascending: false });
      if (error) throw error;
      return data;
    },
  });
}

export function useAdminStats() {
  return useQuery({
    queryKey: ['admin-stats'],
    queryFn: async () => {
      const [profiles, entries, alerts] = await Promise.all([
        supabase.from('profiles').select('id, is_blocked', { count: 'exact' }),
        supabase.from('journal_entries').select('id', { count: 'exact' }),
        supabase.from('alerts').select('id, risk_level, status', { count: 'exact' }),
      ]);
      
      const totalUsers = profiles.count || 0;
      const blockedUsers = profiles.data?.filter(p => p.is_blocked).length || 0;
      const totalEntries = entries.count || 0;
      const totalAlerts = alerts.count || 0;
      const criticalAlerts = alerts.data?.filter(a => a.risk_level === 'critical').length || 0;
      const failedAlerts = alerts.data?.filter(a => a.status === 'failed').length || 0;
      
      return { totalUsers, blockedUsers, activeUsers: totalUsers - blockedUsers, totalEntries, totalAlerts, criticalAlerts, failedAlerts };
    },
  });
}

export function useBlockUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ userId, block }: { userId: string; block: boolean }) => {
      const { error } = await supabase.from('profiles').update({ is_blocked: block }).eq('user_id', userId);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'users'] }),
  });
}

export function useDeleteUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (userId: string) => {
      const { data, error } = await invokeFunction('delete-user', {
        body: { userId },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'users'] });
      qc.invalidateQueries({ queryKey: ['admin', 'user-roles'] });
      qc.invalidateQueries({ queryKey: ['admin-stats'] });
    },
  });
}
