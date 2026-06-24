import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import { ChevronRight, Filter, MessageSquare } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { DoctorLayout } from '@/layouts/DoctorLayout';
import { MMCard, MMEmptyState } from '@/components/design/MMPageHeader';
import { RiskBadge } from '@/components/clinical/RiskBadge';
import { useDoctorProfile } from '@/hooks/useClinical';
import { fetchDoctorPatients, fetchDoctorMe, type DoctorPatientListItem } from '@/lib/doctorApi';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { cn } from '@/lib/utils';
import { AssessmentStatusBadge, EngagementBadge } from '@/components/clinical/EngagementBadge';
import { DoctorCheckInSummaryInline } from '@/components/clinical/DoctorCheckInSummaryCard';
import { moodLabel } from '@/lib/moodLabels';
type PatientRow = DoctorPatientListItem & {
  patients: NonNullable<DoctorPatientListItem['patients']> & {
    profiles?: { full_name?: string; email?: string };
  };
};

type FilterKey = 'all' | 'high_risk' | 'active' | 'inactive' | 'new' | 'pending_assessments';

export default function PatientManagement() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { doctor, loading: doctorLoading } = useDoctorProfile();
  const [patients, setPatients] = useState<PatientRow[]>([]);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterKey>('all');
  const [listLoading, setListLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const loadPatients = useCallback(async (options?: { silent?: boolean }) => {
    if (!user) {
      setPatients([]);
      setListLoading(false);
      setLoadError(null);
      return;
    }

    setListLoading(true);
    setLoadError(null);
    let rows: PatientRow[] = [];

    const mapApiRows = (apiPatients: DoctorPatientListItem[]) =>
      apiPatients
        .filter((rel): rel is PatientRow => Boolean(rel.patients))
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

    const loadFromFallback = async () => {
      const doctorId = doctor?.id;
      if (!doctorId) return false;

      const { data: rels, error: relError } = await supabase
        .from('doctor_patient_relationships')
        .select('patient_id, status, created_at, patients(id, patient_id, user_id, name, email)')
        .eq('doctor_id', doctorId)
        .eq('status', 'active');

      if (relError || !rels?.length) return false;
      rows = rels.map((rel) => ({
        ...rel,
        patients: rel.patients
          ? {
              ...rel.patients,
              profiles: {
                full_name: rel.patients.name ?? undefined,
                email: rel.patients.email ?? undefined,
              },
            }
          : rel.patients,
      })) as PatientRow[];
      return true;
    };

    try {
      const api = await fetchDoctorPatients();
      rows = mapApiRows(api.patients ?? []);
    } catch (err) {
      console.warn('fetchDoctorPatients failed:', err);
      const message = err instanceof Error ? err.message : 'Failed to load patients';

      try {
        await fetchDoctorMe();
        const retry = await fetchDoctorPatients();
        rows = mapApiRows(retry.patients ?? []);
      } catch (retryErr) {
        const retryMessage = retryErr instanceof Error ? retryErr.message : message;
        const fallbackOk = await loadFromFallback();
        if (!fallbackOk) {
          setLoadError(retryMessage);
          if (!options?.silent) {
            toast.error(retryMessage);
          }
        } else if (!options?.silent) {
          toast.message('Loaded patients from backup source');
        }
      }
    }

    setPatients(rows);
    setListLoading(false);
  }, [user, doctor?.id]);

  useEffect(() => {
    if (!user || doctorLoading) return;
    void loadPatients({ silent: true });
  }, [user, doctor?.id, doctorLoading, loadPatients]);

  const weekAgo = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 7);
    return d;
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return patients.filter((rel) => {
      const name = rel.patients?.profiles?.full_name?.toLowerCase() ?? '';
      const email = rel.patients?.profiles?.email?.toLowerCase() ?? '';
      const id = rel.patients?.patient_id?.toLowerCase() ?? '';
      const matchesQuery = !q || name.includes(q) || email.includes(q) || id.includes(q) || id === q.toUpperCase();

      if (!matchesQuery) return false;

      switch (filter) {
        case 'high_risk':
          return rel.wellness?.risk_level === 'high' || rel.wellness?.risk_level === 'critical';
        case 'active':
          return (rel.days_since_last_check_in ?? 999) < 14;
        case 'inactive':
          return (rel.days_since_activity ?? 0) >= 60 || rel.engagement_flag != null;
        case 'new':
          return new Date(rel.created_at) >= weekAgo;
        case 'pending_assessments':
          return (rel.pending_assessments ?? 0) > 0;
        default:
          return true;
      }
    });
  }, [patients, query, filter, weekAgo]);

  const filters: { key: FilterKey; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'high_risk', label: 'High Risk' },
    { key: 'active', label: 'Active' },
    { key: 'inactive', label: 'Inactive (60d+)' },
    { key: 'new', label: 'New' },
    { key: 'pending_assessments', label: 'Pending Assessments' },
  ];

  return (
    <DoctorLayout>
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
        <p className="text-[16px] text-cu-charcoal leading-[1.54]">
          Search by Patient ID, name, or email. Filter by risk and assessment status.
        </p>

        <div className="space-y-3">
          <Input
            placeholder="Search Patient ID, name, or email…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="rounded-input border-cu-cloud w-full"
          />

          <div className="flex flex-wrap gap-2 items-center">
            <Filter className="h-4 w-4 text-cu-charcoal shrink-0 hidden sm:block" aria-hidden />
            {filters.map(({ key, label }) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={cn(
                  'shrink-0 whitespace-nowrap inline-flex items-center px-3 py-1.5 rounded-pill text-[12px] font-medium border transition-colors',
                  filter === key
                    ? 'bg-cu-brand text-white border-cu-brand'
                    : 'bg-cu-white text-cu-charcoal border-cu-cloud hover:border-cu-brand hover:text-cu-ink',
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          {listLoading ? (
            <MMCard><MMEmptyState message="Loading patients…" /></MMCard>
          ) : filtered.length === 0 ? (
            <MMCard>
              <MMEmptyState
                message={loadError ? 'Could not load patients.' : 'No patients found.'}
                hint={
                  loadError
                    ? `${loadError} Refresh the page or try again shortly.`
                    : 'Patients appear here automatically when they register using your approved doctor email as their wellness contact.'
                }
              />
              {loadError && (
                <div className="px-5 pb-5">
                  <button
                    type="button"
                    onClick={() => void loadPatients()}
                    className="nexus-btn-primary text-[13px]"
                  >
                    Retry
                  </button>
                </div>
              )}
            </MMCard>
          ) : (
            filtered.map((rel) => (
              <MMCard
                key={rel.patient_id}
                className={cn(
                  'hover:bg-cu-canvas transition-colors',
                  rel.needs_attention && 'border-amber-200 bg-amber-50/30',
                )}
              >
                <div className="p-5 flex items-center justify-between gap-4">
                  <Link
                    to={`/doctor/patients/${rel.patient_id}`}
                    className="min-w-0 flex-1 no-underline text-inherit"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-[15px] font-medium">{rel.patients?.profiles?.full_name || rel.patients?.name || 'Patient'}</p>
                      {rel.needs_attention && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-medium uppercase tracking-wide">
                          Needs attention
                        </span>
                      )}
                    </div>
                    <p className="text-[13px] font-mono text-cu-brand mt-0.5">{rel.patients?.patient_id}</p>
                    <p className="text-[12px] text-cu-charcoal mt-1">{rel.patients?.profiles?.email || rel.patients?.email}</p>
                    <div className="flex flex-wrap gap-2 mt-2">
                      {rel.wellness?.risk_level && (
                        <RiskBadge level={rel.wellness.risk_level as 'low' | 'medium' | 'high' | 'critical'} />
                      )}
                      {rel.latest_mood != null && (
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-cu-wash text-cu-ink font-medium">
                          Mood {moodLabel(rel.latest_mood)}
                        </span>
                      )}
                      <EngagementBadge
                        daysSinceCheckIn={rel.days_since_last_check_in}
                        daysSinceActivity={rel.days_since_activity}
                        engagementFlag={rel.engagement_flag}
                      />
                      <AssessmentStatusBadge status={rel.assessment_status} pendingCount={rel.pending_assessments} />
                    </div>
                    {rel.last_check_in_date && (
                      <p className="text-[11px] text-cu-slate mt-2">
                        Last check-in: {new Date(rel.last_check_in_date).toLocaleDateString('en', { month: 'short', day: 'numeric', year: 'numeric' })}
                      </p>
                    )}
                    <DoctorCheckInSummaryInline patientRecordId={rel.patient_id} />
                  </Link>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => navigate(`/doctor/patients/${rel.patient_id}/messages`)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-input border border-cu-cloud text-[13px] font-medium text-cu-ink hover:border-cu-brand hover:text-cu-brand transition-colors"
                    >
                      <MessageSquare className="h-4 w-4" />
                      Message
                    </button>
                    <Link to={`/doctor/patients/${rel.patient_id}`} className="text-cu-charcoal">
                      <ChevronRight className="h-5 w-5" />
                    </Link>
                  </div>
                </div>
              </MMCard>
            ))
          )}
        </div>

      </motion.div>
    </DoctorLayout>
  );
}
