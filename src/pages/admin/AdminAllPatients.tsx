import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Users } from 'lucide-react';
import { toast } from 'sonner';
import { SuperAdminLayout } from '@/layouts/SuperAdminLayout';
import { MMCard, MMEmptyState } from '@/components/design/MMPageHeader';
import { ClinicalRecordCard } from '@/components/design/ClinicalRecordCard';
import { type AdminPatient } from '@/lib/adminPatientsApi';
import { matchesListSearch } from '@/lib/listSearch';
import { useAdminPatientsQuery } from '@/hooks/usePlatformQueries';

export default function AdminAllPatients() {
  const [search, setSearch] = useState('');
  const { data: patients = [], isLoading, error } = useAdminPatientsQuery();

  useEffect(() => {
    if (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to load patients');
    }
  }, [error]);

  const filtered = useMemo(
    () =>
      patients.filter((p: AdminPatient) =>
        matchesListSearch(search, [
          p.patient_id,
          p.name,
          p.email,
          p.wellness_contact_email,
          p.doctors?.name,
          p.doctors?.doctor_id,
          p.doctors?.doctor_code,
          p.doctors?.email,
        ]),
      ),
    [patients, search],
  );

  const hasSearch = search.trim().length > 0;
  const loading = isLoading && !patients.length;

  return (
    <SuperAdminLayout>
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
        <p className="text-[16px] text-cu-charcoal leading-[1.54]">
          Platform-wide patient list with doctor assignments.
        </p>

        <input
          type="search"
          placeholder="Search by name, ID, or doctor..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full max-w-md px-4 py-2.5 rounded-xl border border-slate-200 text-[14px] outline-none focus:border-[var(--nx-primary)] focus:ring-2 focus:ring-[rgba(83,71,206,0.15)]"
        />

        <div className="space-y-3">
          {loading ? (
            <MMCard><MMEmptyState message="Loading patients…" /></MMCard>
          ) : filtered.length === 0 ? (
            <MMCard>
              <MMEmptyState
                message={hasSearch ? 'No patients match your search.' : 'No patients registered.'}
                hint={hasSearch ? 'Try a different name, patient ID (MM-P####), or doctor.' : undefined}
              />
            </MMCard>
          ) : filtered.map((p) => (
            <ClinicalRecordCard
              key={p.id}
              icon={Users}
              title={p.name || 'Patient'}
              badge={{ label: 'Active', tone: 'success' }}
              lines={[
                p.email || 'No email',
                `Assigned doctor: ${p.doctors?.name || '—'}`,
              ]}
              monoLine={`${p.patient_id}${p.doctors?.doctor_id ? ` · ${p.doctors.doctor_id}` : ''}`}
            />
          ))}
        </div>
      </motion.div>
    </SuperAdminLayout>
  );
}
