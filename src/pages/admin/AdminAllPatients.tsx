import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Users } from 'lucide-react';
import { toast } from 'sonner';
import { SuperAdminLayout } from '@/layouts/SuperAdminLayout';
import { MMCard, MMEmptyState } from '@/components/design/MMPageHeader';
import { ClinicalRecordCard } from '@/components/design/ClinicalRecordCard';
import { fetchAdminPatients, type AdminPatient } from '@/lib/adminPatientsApi';

export default function AdminAllPatients() {
  const [patients, setPatients] = useState<AdminPatient[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    fetchAdminPatients()
      .then((data) => {
        if (!cancelled) setPatients(data);
      })
      .catch((err) => {
        if (!cancelled) {
          toast.error(err instanceof Error ? err.message : 'Failed to load patients');
          setPatients([]);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const filtered = patients.filter((p) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      p.patient_id?.toLowerCase().includes(q) ||
      p.name?.toLowerCase().includes(q) ||
      p.email?.toLowerCase().includes(q) ||
      p.doctors?.name?.toLowerCase().includes(q)
    );
  });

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
            <MMCard><MMEmptyState message="No patients registered." /></MMCard>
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
