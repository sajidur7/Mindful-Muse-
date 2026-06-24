import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { fetchDoctorPatients, fetchDoctorMe } from '@/lib/doctorApi';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';

export type DoctorPatientOption = {
  patientRecordId: string;
  patientCode: string;
  name: string;
  email: string;
};

function mapPatientRows(
  rows: Array<{ patient_id: string; patients?: { patient_id?: string; name?: string | null; email?: string | null } | null }>,
): DoctorPatientOption[] {
  return rows
    .filter((rel) => rel.patients)
    .map((rel) => ({
      patientRecordId: rel.patient_id,
      patientCode: rel.patients!.patient_id ?? '',
      name: rel.patients!.name || rel.patients!.email || 'Patient',
      email: rel.patients!.email || '',
    }));
}

export function useDoctorPatientsList() {
  const { user } = useAuth();
  const [patients, setPatients] = useState<DoctorPatientOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async (options?: { silent?: boolean }) => {
    if (!user) {
      setPatients([]);
      setLoading(false);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);

    const loadFromApi = async (attempt = 0): Promise<boolean> => {
      try {
        const api = await fetchDoctorPatients();
        setPatients(mapPatientRows(api.patients ?? []));
        return true;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to load patients';
        if (attempt === 0) {
          try {
            await fetchDoctorMe();
            return loadFromApi(1);
          } catch {
            // profile sync failed; fall through to supabase fallback
          }
        }
        console.warn('fetchDoctorPatients failed:', err);

        const { data: doctor } = await supabase
          .from('doctors')
          .select('id')
          .eq('user_id', user.id)
          .maybeSingle();

        if (doctor?.id) {
          const { data: rels, error: relError } = await supabase
            .from('doctor_patient_relationships')
            .select('patient_id, patients(id, patient_id, name, email)')
            .eq('doctor_id', doctor.id)
            .eq('status', 'active');

          if (!relError && rels?.length) {
            setPatients(mapPatientRows(rels));
            if (!options?.silent) {
              toast.message('Loaded patients from backup source');
            }
            return true;
          }
        }

        setPatients([]);
        setError(message);
        if (!options?.silent) {
          toast.error(message);
        }
        return false;
      }
    };

    try {
      await loadFromApi();
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => { void refresh({ silent: true }); }, [refresh]);

  return { patients, loading, error, refresh };
}

export function patientDisplayName(p: DoctorPatientOption) {
  return `${p.name}${p.patientCode ? ` (${p.patientCode})` : ''}`;
}
