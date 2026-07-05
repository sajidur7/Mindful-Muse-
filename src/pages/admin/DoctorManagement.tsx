import { useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import { CheckCircle, Ban, Stethoscope, RotateCcw, ChevronDown, ChevronRight, XCircle, Users } from 'lucide-react';
import { SuperAdminLayout } from '@/layouts/SuperAdminLayout';
import { MMCard, MMEmptyState } from '@/components/design/MMPageHeader';
import { ClinicalFilterPills, ClinicalRecordCard } from '@/components/design/ClinicalRecordCard';
import { approveDoctor, suspendDoctor, reinstateDoctor, rejectDoctor } from '@/lib/clinicalAdminActions';
import { type AdminDoctor } from '@/lib/adminDoctorsApi';
import { matchesListSearch } from '@/lib/listSearch';
import { useAuth } from '@/hooks/useAuth';
import { useAdminDoctorsQuery } from '@/hooks/usePlatformQueries';

function statusBadge(status: string): { label: string; tone: 'success' | 'warning' | 'danger' | 'neutral' } {
  if (status === 'approved') return { label: 'Approved', tone: 'success' };
  if (status === 'pending') return { label: 'Pending', tone: 'warning' };
  if (status === 'suspended') return { label: 'Suspended', tone: 'danger' };
  return { label: status, tone: 'neutral' };
}

export default function DoctorManagement() {
  const { isAdmin } = useAuth();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<'all' | 'pending' | 'approved' | 'suspended'>('all');
  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const { data: doctors = [], isFetching, error } = useAdminDoctorsQuery(filter, { includePatients: true });

  useEffect(() => {
    if (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to load doctors');
    }
  }, [error]);

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin', 'doctors'] });
    void queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard-stats'] });
  };

  const approve = async (id: string) => {
    const result = await approveDoctor(id);
    if (result.error) { toast.error(result.error); return; }
    toast.success(`Approved! Doctor ID: ${result.doctor_id}, Code: ${result.doctor_code}`);
    invalidate();
  };

  const reject = async (id: string) => {
    const result = await rejectDoctor(id);
    if (result.error) { toast.error(result.error); return; }
    toast.success('Doctor registration rejected');
    invalidate();
  };

  const suspend = async (id: string) => {
    const result = await suspendDoctor(id);
    if (result.error) { toast.error(result.error); return; }
    toast.success('Doctor suspended');
    invalidate();
  };

  const reinstate = async (id: string) => {
    const result = await reinstateDoctor(id);
    if (result.error) { toast.error(result.error); return; }
    toast.success('Doctor reinstated');
    invalidate();
  };

  const filteredDoctors = useMemo(
    () =>
      doctors.filter((doc) =>
        matchesListSearch(search, [
          doc.name,
          doc.email,
          doc.doctor_id,
          doc.doctor_code,
          doc.specialization,
          doc.clinic_name,
          doc.phone,
        ]),
      ),
    [doctors, search],
  );

  const toggleExpanded = (id: string) => {
    setExpandedId((prev) => (prev === id ? null : id));
  };

  return (
    <SuperAdminLayout>
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
        <p className="text-[16px] text-cu-charcoal leading-[1.54]">
          Approve, reject, suspend, and manage doctor accounts. Expand a row to see linked patients.
        </p>

        <ClinicalFilterPills
          options={['all', 'pending', 'approved', 'suspended']}
          value={filter}
          onChange={(v) => setFilter(v as typeof filter)}
        />

        <input
          type="search"
          placeholder="Search by name, doctor ID (MM-D###), code, email, or clinic..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full max-w-md px-4 py-2.5 rounded-xl border border-slate-200 text-[14px] outline-none focus:border-[var(--nx-primary)] focus:ring-2 focus:ring-[rgba(83,71,206,0.15)]"
        />

        <div className="space-y-3">
          {doctors.length === 0 ? (
            <MMCard><MMEmptyState message="No doctors found." /></MMCard>
          ) : filteredDoctors.length === 0 ? (
            <MMCard>
              <MMEmptyState
                message="No doctors match your search."
                hint="Try a different name, doctor ID, code, or email."
              />
            </MMCard>
          ) : (
            filteredDoctors.map((doc) => {
              const patientCount = doc.patient_count ?? doc.patients?.length ?? 0;
              const isExpanded = expandedId === doc.id;

              return (
                <div key={doc.id} className="space-y-0">
                  <ClinicalRecordCard
                    icon={Stethoscope}
                    title={doc.name || doc.clinic_name || 'Unnamed Doctor'}
                    badge={statusBadge(doc.status)}
                    lines={[
                      `${doc.email || 'No email'} · ${doc.specialization || 'General'}`,
                      doc.clinic_name || 'Clinic',
                      `${patientCount} linked patient${patientCount === 1 ? '' : 's'}`,
                    ]}
                    monoLine={doc.doctor_id ? `${doc.doctor_id} · ${doc.doctor_code || '—'}` : undefined}
                    actions={
                      <>
                        {(doc.patients?.length ?? 0) > 0 && (
                          <button
                            type="button"
                            onClick={() => toggleExpanded(doc.id)}
                            className="mm-btn-secondary inline-flex items-center gap-1.5 text-[13px] py-2 px-4"
                          >
                            {isExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                            Patients
                          </button>
                        )}
                        {doc.status === 'pending' && isAdmin && (
                          <>
                            <button type="button" onClick={() => approve(doc.id)} className="mm-btn-primary inline-flex items-center gap-1.5 text-[13px] py-2 px-4">
                              <CheckCircle className="h-4 w-4" /> Approve
                            </button>
                            <button type="button" onClick={() => reject(doc.id)} className="mm-btn-secondary inline-flex items-center gap-1.5 text-[13px] py-2 px-4 text-rose-600 border-rose-200">
                              <XCircle className="h-4 w-4" /> Reject
                            </button>
                          </>
                        )}
                        {doc.status === 'approved' && isAdmin && (
                          <button type="button" onClick={() => suspend(doc.id)} className="mm-btn-secondary inline-flex items-center gap-1.5 text-[13px] py-2 px-4 text-rose-600 border-rose-200">
                            <Ban className="h-4 w-4" /> Suspend
                          </button>
                        )}
                        {doc.status === 'suspended' && isAdmin && (
                          <button type="button" onClick={() => reinstate(doc.id)} className="mm-btn-secondary inline-flex items-center gap-1.5 text-[13px] py-2 px-4">
                            <RotateCcw className="h-4 w-4" /> Reinstate
                          </button>
                        )}
                      </>
                    }
                  />

                  {isExpanded && (doc.patients?.length ?? 0) > 0 && (
                    <div className="ml-4 mr-1 -mt-1 mb-1 rounded-b-2xl border border-t-0 border-slate-100 bg-slate-50/80 px-4 py-3 space-y-2">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--nx-muted)] flex items-center gap-1.5">
                        <Users className="h-3.5 w-3.5" /> Linked Patients
                      </p>
                      {doc.patients!.map((p) => (
                        <div key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] pl-1">
                          <span className="font-medium text-[var(--nx-ink)]">{p.name || 'Patient'}</span>
                          <span className="font-mono text-[12px] text-[var(--nx-primary)]">{p.patient_id}</span>
                          {p.email && <span className="text-[12px] text-[var(--nx-muted)]">{p.email}</span>}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </motion.div>
    </SuperAdminLayout>
  );
}
