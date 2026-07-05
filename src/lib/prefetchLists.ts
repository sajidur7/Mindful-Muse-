import { queryClient } from '@/lib/queryClient';
import { LIST_STALE_MS } from '@/lib/queryClient';
import { fetchDoctorPatients } from '@/lib/doctorApi';
import { fetchAdminDoctors } from '@/lib/adminDoctorsApi';
import { fetchAdminPatients } from '@/lib/adminPatientsApi';
import { fetchAdminAccounts } from '@/lib/adminAdminsApi';
import { supabase } from '@/integrations/supabase/client';

async function fetchAdminUsers() {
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
}

/** Prefetch list data on sidebar hover so navigation feels instant. */
export function prefetchListRoute(to: string, context?: { doctorId?: string; userId?: string }) {
  const doctorKey = context?.doctorId ?? context?.userId;

  switch (to) {
    case '/doctor/patients':
      if (!doctorKey) return;
      void queryClient.prefetchQuery({
        queryKey: ['doctor', 'patients', doctorKey],
        queryFn: fetchDoctorPatients,
        staleTime: LIST_STALE_MS,
      });
      break;
    case '/admin/doctors':
      void queryClient.prefetchQuery({
        queryKey: ['admin', 'doctors', 'all', true],
        queryFn: () => fetchAdminDoctors('all', { includePatients: true }),
        staleTime: LIST_STALE_MS,
      });
      break;
    case '/admin/patients':
      void queryClient.prefetchQuery({
        queryKey: ['admin', 'patients'],
        queryFn: fetchAdminPatients,
        staleTime: LIST_STALE_MS,
      });
      break;
    case '/admin/admins':
      void queryClient.prefetchQuery({
        queryKey: ['admin', 'accounts'],
        queryFn: fetchAdminAccounts,
        staleTime: LIST_STALE_MS,
      });
      break;
    case '/admin/users':
      void queryClient.prefetchQuery({
        queryKey: ['admin', 'users'],
        queryFn: fetchAdminUsers,
        staleTime: LIST_STALE_MS,
      });
      break;
    default:
      break;
  }
}
