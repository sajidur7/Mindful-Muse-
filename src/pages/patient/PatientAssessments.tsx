import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { format } from 'date-fns';
import { Clock, User } from 'lucide-react';
import { PatientLayout } from '@/layouts/PatientLayout';
import { MMCard, MMEmptyState } from '@/components/design/MMPageHeader';
import { ASSESSMENT_LABELS } from '@/lib/clinicalConstants';
import { fetchPatientAssessments, PatientApiError } from '@/lib/patientApi';
import { useAuth } from '@/hooks/useAuth';
import { cn } from '@/lib/utils';

const ESTIMATED_MINUTES: Record<string, number> = {
  phq9: 5, gad7: 4, stress: 4, burnout: 4, sleep: 4,
  emotional_wellbeing: 4, weekly_reflection: 6, custom: 5,
  ptsd: 5, mood_disorder: 8,
};

type Assessment = {
  id: string;
  title: string;
  assessment_type: string;
  status: string;
  display_status?: string;
  score?: number | null;
  severity?: string | null;
  deadline?: string | null;
  assigned_by_name?: string | null;
  patient_message?: string | null;
  priority?: string | null;
  created_at: string;
};

function statusStyle(status: string) {
  if (status === 'completed') return 'bg-emerald-50 text-emerald-600';
  if (status === 'overdue') return 'bg-red-50 text-red-600';
  return 'bg-[rgba(83,71,206,0.1)] text-[var(--nx-primary)]';
}

function AssessmentCard({ a }: { a: Assessment }) {
  const displayStatus = a.display_status || a.status;
  const isActionable = displayStatus === 'pending' || displayStatus === 'in_progress' || displayStatus === 'overdue';
  const estMin = ESTIMATED_MINUTES[a.assessment_type] ?? 5;

  return (
    <MMCard key={a.id}>
      <div className="p-5 space-y-3">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="flex-1 min-w-0">
            <p className="text-[15px] font-medium">{a.title}</p>
            <p className="text-[13px] text-[var(--nx-muted)] mt-0.5">
              {ASSESSMENT_LABELS[a.assessment_type] || a.assessment_type}
            </p>
          </div>
          <span className={cn('text-[11px] px-2.5 py-1 rounded-full capitalize shrink-0', statusStyle(displayStatus))}>
            {displayStatus.replace('_', ' ')}
          </span>
        </div>

        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-[var(--nx-muted)]">
          {a.assigned_by_name && (
            <span className="flex items-center gap-1"><User className="h-3.5 w-3.5" />Assigned by {a.assigned_by_name}</span>
          )}
          {a.deadline && (
            <span className={cn(displayStatus === 'overdue' && 'text-red-600 font-medium')}>
              Due {format(new Date(a.deadline), 'MMM d, yyyy')}
            </span>
          )}
          <span className="flex items-center gap-1"><Clock className="h-3.5 w-3.5" />~{estMin} min</span>
          {a.priority && a.priority !== 'medium' && (
            <span className="capitalize font-medium text-[var(--nx-primary)]">{a.priority} priority</span>
          )}
        </div>

        {a.patient_message && (
          <p className="text-[13px] text-[var(--nx-ink)] bg-[rgba(83,71,206,0.06)] rounded-lg px-3 py-2">{a.patient_message}</p>
        )}

        <div className="flex items-center justify-between gap-3 pt-1">
          {a.score != null && a.status === 'completed' ? (
            <div>
              <span className="nexus-display text-[18px] text-[var(--nx-primary)]">Score: {a.score}</span>
              {a.severity && <span className="text-[12px] text-[var(--nx-muted)] ml-2">({a.severity})</span>}
            </div>
          ) : <span />}
          {isActionable && (
            <Link to={`/patient/assessments/${a.id}`} className="mm-btn-primary text-[14px] py-2 px-4 no-underline">
              {a.status === 'in_progress' ? 'Continue' : 'Start'}
            </Link>
          )}
        </div>
      </div>
    </MMCard>
  );
}

export default function PatientAssessments() {
  const { user } = useAuth();
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    setLoadError(null);
    fetchPatientAssessments()
      .then(({ assessments: rows }) => setAssessments((rows ?? []) as Assessment[]))
      .catch((err) => {
        setAssessments([]);
        setLoadError(err instanceof PatientApiError ? err.message : 'Could not load assessments');
      })
      .finally(() => setLoading(false));
  }, [user?.id]);

  const pending = assessments.filter((a) => {
    const s = a.display_status || a.status;
    return s === 'pending' || s === 'in_progress' || s === 'overdue';
  });
  const completed = assessments.filter((a) => (a.display_status || a.status) === 'completed');

  return (
    <PatientLayout>
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="space-y-6 pb-20 lg:pb-0">
        <p className="text-[16px] text-cu-charcoal leading-[1.54]">
          Complete clinical assessments assigned by your care provider.
        </p>

        {loading ? (
          <MMCard><MMEmptyState message="Loading assessments…" /></MMCard>
        ) : loadError ? (
          <MMCard><MMEmptyState message="Could not load assessments" hint={loadError} /></MMCard>
        ) : assessments.length === 0 ? (
          <MMCard><MMEmptyState message="No assessments assigned yet." hint="Your doctor will assign assessments when needed." /></MMCard>
        ) : (
          <>
            <section className="space-y-3">
              <h2 className="nexus-display text-[16px] text-[var(--nx-ink)]">
                Pending Assessments {pending.length > 0 && `(${pending.length})`}
              </h2>
              {pending.length === 0 ? (
                <MMCard><MMEmptyState message="No pending assessments." hint="You're all caught up!" /></MMCard>
              ) : (
                pending.map((a) => <AssessmentCard key={a.id} a={a} />)
              )}
            </section>

            <section className="space-y-3">
              <h2 className="nexus-display text-[16px] text-[var(--nx-ink)]">
                Completed Assessments {completed.length > 0 && `(${completed.length})`}
              </h2>
              {completed.length === 0 ? (
                <MMCard><MMEmptyState message="No completed assessments yet." /></MMCard>
              ) : (
                completed.map((a) => <AssessmentCard key={a.id} a={a} />)
              )}
            </section>
          </>
        )}
      </motion.div>
    </PatientLayout>
  );
}
