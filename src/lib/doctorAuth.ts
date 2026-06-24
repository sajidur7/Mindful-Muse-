import { supabase } from '@/integrations/supabase/client';
import { fetchDoctorMe, type DoctorMeResponse } from '@/lib/doctorApi';

export type DoctorApprovalInfo = {
  status: string | null;
  doctor: DoctorMeResponse['doctor'];
};

/** Normalize doctor approval status from API / DB (approved vs legacy active). */
export function normalizeDoctorStatus(status: string | null | undefined): string | null {
  if (!status) return null;
  const s = status.trim().toLowerCase();
  if (s === 'active') return 'approved';
  return s;
}

export function isDoctorApprovedStatus(status: string | null | undefined): boolean {
  return normalizeDoctorStatus(status) === 'approved';
}

async function readDoctorFromSupabase(userId: string): Promise<DoctorApprovalInfo> {
  const { data: doc } = await supabase
    .from('doctors')
    .select('status, doctor_id, doctor_code, id, user_id, email')
    .eq('user_id', userId)
    .maybeSingle();

  return {
    status: normalizeDoctorStatus(doc?.status ?? null),
    doctor: doc
      ? {
          status: normalizeDoctorStatus(doc.status) ?? undefined,
          doctor_id: doc.doctor_id ?? undefined,
          doctor_code: doc.doctor_code ?? undefined,
        }
      : null,
  };
}

/**
 * Authoritative doctor approval check — prefers GET /doctor/me (service role),
 * then Supabase self-read. Optional accessToken avoids post-login session races.
 */
export async function resolveDoctorApprovalStatus(options?: {
  userId?: string;
  accessToken?: string;
}): Promise<DoctorApprovalInfo> {
  let accessToken = options?.accessToken;
  if (!accessToken) {
    const { data } = await supabase.auth.getSession();
    accessToken = data.session?.access_token;
  }

  if (accessToken) {
    try {
      const me = await fetchDoctorMe(accessToken);
      const status = normalizeDoctorStatus(me.doctor?.status ?? null);
      if (status || me.doctor) {
        return {
          status: status ?? 'pending',
          doctor: me.doctor
            ? { ...me.doctor, status: status ?? me.doctor.status }
            : null,
        };
      }
    } catch (err) {
      console.warn('resolveDoctorApprovalStatus API:', err instanceof Error ? err.message : err);
    }
  }

  const userId = options?.userId ?? (await supabase.auth.getUser()).data.user?.id;
  if (userId) {
    return readDoctorFromSupabase(userId);
  }

  return { status: null, doctor: null };
}
