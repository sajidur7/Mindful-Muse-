import { useQuery } from '@tanstack/react-query';
import { DASHBOARD_STALE_MS, LIST_STALE_MS } from '@/lib/queryClient';
import { fetchPatientDashboard } from '@/lib/patientApi';
import {
  fetchDoctorPatients,
  fetchDoctorDashboardStats,
  type DoctorPatientListItem,
} from '@/lib/doctorApi';
import { fetchAdminDoctors } from '@/lib/adminDoctorsApi';
import { fetchAdminPatients } from '@/lib/adminPatientsApi';
import { countPendingAdmins, fetchAdminAccounts } from '@/lib/adminAdminsApi';
import { supabase } from '@/integrations/supabase/client';

export type DoctorPatientRow = DoctorPatientListItem & {
  patients: NonNullable<DoctorPatientListItem['patients']> & {
    profiles?: { full_name?: string; email?: string };
  };
};

/** Normalize doctor patient API rows for list UIs (name/email search fields). */
export function mapDoctorPatientRows(apiPatients: DoctorPatientListItem[]): DoctorPatientRow[] {
  return apiPatients
    .filter((rel): rel is DoctorPatientRow => Boolean(rel.patients))
    .map((rel) => ({
      ...rel,
      patients: {
        ...rel.patients!,
        profiles: {
          full_name: rel.patients!.name ?? undefined,
          email: rel.patients!.email ?? undefined,
        },
      },
    }));
}

export function usePatientDashboardQuery(patientId: string | undefined) {
  return useQuery({
    queryKey: ['patient', 'dashboard', patientId],
    queryFn: fetchPatientDashboard,
    enabled: Boolean(patientId),
    staleTime: DASHBOARD_STALE_MS,
    placeholderData: (prev) => prev,
  });
}

export function useDoctorPatientsQuery(doctorId: string | undefined) {
  return useQuery({
    queryKey: ['doctor', 'patients', doctorId],
    queryFn: fetchDoctorPatients,
    enabled: Boolean(doctorId),
    staleTime: LIST_STALE_MS,
    placeholderData: (prev) => prev,
  });
}

export function useDoctorDashboardStatsQuery(doctorId: string | undefined) {
  return useQuery({
    queryKey: ['doctor', 'dashboard-stats', doctorId],
    queryFn: fetchDoctorDashboardStats,
    enabled: Boolean(doctorId),
    staleTime: DASHBOARD_STALE_MS,
    placeholderData: (prev) => prev,
  });
}

export function useAdminDoctorsQuery(
  status: 'all' | 'pending' | 'approved' | 'suspended',
  options?: { includePatients?: boolean },
) {
  return useQuery({
    queryKey: ['admin', 'doctors', status, options?.includePatients ?? false],
    queryFn: () => fetchAdminDoctors(status, options),
    staleTime: LIST_STALE_MS,
    placeholderData: (prev) => prev,
  });
}

export function useAdminPatientsQuery() {
  return useQuery({
    queryKey: ['admin', 'patients'],
    queryFn: fetchAdminPatients,
    staleTime: LIST_STALE_MS,
    placeholderData: (prev) => prev,
  });
}

export function useAdminAccountsQuery() {
  return useQuery({
    queryKey: ['admin', 'accounts'],
    queryFn: fetchAdminAccounts,
    staleTime: LIST_STALE_MS,
    placeholderData: (prev) => prev,
  });
}

export function useSuperAdminStatsQuery() {
  return useQuery({
    queryKey: ['admin', 'dashboard-stats'],
    queryFn: async () => {
      const [approvedDocs, pendingDocs, patients, pendingAdmins] = await Promise.all([
        fetchAdminDoctors('approved', { includePatients: true }),
        fetchAdminDoctors('pending'),
        supabase.from('patients').select('id', { count: 'exact', head: true }),
        countPendingAdmins(),
      ]);
      return {
        doctors: approvedDocs,
        stats: {
          doctors: approvedDocs.length,
          pendingDoctors: pendingDocs.length,
          pendingAdmins,
          patients: patients.count ?? 0,
        },
      };
    },
    staleTime: DASHBOARD_STALE_MS,
    placeholderData: (prev) => prev,
  });
}
