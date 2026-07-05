import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import { formatDistanceToNow } from 'date-fns';
import { AlertTriangle } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { DoctorLayout } from '@/layouts/DoctorLayout';
import { MMCard, MMCardBody, MMEmptyState } from '@/components/design/MMPageHeader';
import { RiskBadge } from '@/components/clinical/RiskBadge';
import { useDoctorProfile } from '@/hooks/useClinical';
import {
  fetchDoctorCrisisAlerts,
  updateDoctorCrisisAlertApi,
  type DoctorCrisisAlertRow,
} from '@/lib/doctorApi';
import { cn } from '@/lib/utils';

export default function CrisisAlerts() {
  const { doctor } = useDoctorProfile();
  const queryClient = useQueryClient();
  const [alerts, setAlerts] = useState<DoctorCrisisAlertRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'resolved'>('all');

  const load = useCallback(async () => {
    if (!doctor?.id) {
      setAlerts([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const data = await fetchDoctorCrisisAlerts();
      setAlerts(data.alerts ?? []);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to load crisis alerts');
      setAlerts([]);
    } finally {
      setLoading(false);
    }
  }, [doctor?.id]);

  useEffect(() => { void load(); }, [load]);

  const invalidateDoctorLists = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['doctor', 'patients'] });
    void queryClient.invalidateQueries({ queryKey: ['doctor', 'dashboard-stats'] });
  }, [queryClient]);

  const acknowledge = async (id: string) => {
    try {
      await updateDoctorCrisisAlertApi(id, 'acknowledged');
      toast.success('Alert acknowledged');
      invalidateDoctorLists();
      load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Update failed');
    }
  };

  const resolve = async (id: string) => {
    try {
      await updateDoctorCrisisAlertApi(id, 'resolved');
      toast.success('Alert resolved');
      invalidateDoctorLists();
      load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Update failed');
    }
  };

  const filtered = alerts.filter((a) => {
    if (statusFilter === 'all') return true;
    if (statusFilter === 'pending') return ['pending', 'sent', 'acknowledged'].includes(a.status);
    return a.status === 'resolved';
  });

  const pendingCount = alerts.filter((a) => ['pending', 'sent', 'acknowledged'].includes(a.status)).length;

  return (
    <DoctorLayout
      headerActions={pendingCount > 0 ? (
        <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-red-50 border border-red-200 text-[13px] text-red-700">
          <AlertTriangle className="h-4 w-4" /> {pendingCount} active
        </span>
      ) : undefined}
    >
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
        <p className="text-[16px] text-cu-charcoal leading-[1.54]">
          High-risk indicators from your assigned patients only.
        </p>

        <div className="flex gap-2 flex-wrap">
          {(['all', 'pending', 'resolved'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setStatusFilter(f)}
              className={cn(
                'px-4 py-2 rounded-full text-[13px] border cursor-pointer capitalize transition-colors',
                statusFilter === f
                  ? 'bg-[rgba(0,0,0,0.06)] text-cu-ink border-cu-cloud'
                  : 'bg-white text-cu-slate border-[var(--cu-cloud)] hover:border-cu-cloud'
              )}
            >
              {f}
            </button>
          ))}
        </div>

        {loading ? (
          <MMCard><MMEmptyState message="Loading crisis alerts…" /></MMCard>
        ) : filtered.length === 0 ? (
          <MMCard><MMEmptyState message="No crisis alerts for your patients." /></MMCard>
        ) : (
          filtered.map((a) => (
            <MMCard
              key={a.id}
              className={cn(
                'overflow-hidden',
                ['high', 'critical'].includes(a.risk_level) && a.status === 'pending' && 'border-red-300'
              )}
            >
              <div className={cn(
                'px-5 py-3 flex items-center gap-2 border-b border-[#f0f0f0]',
                a.risk_level === 'critical' ? 'bg-red-50' : 'bg-amber-50'
              )}>
                <AlertTriangle className={cn('h-5 w-5', a.risk_level === 'critical' ? 'text-red-600' : 'text-amber-600')} />
                <span className="font-semibold text-[14px]">
                  {a.risk_level === 'critical' ? 'Critical Risk Alert' : 'Risk Alert'}
                </span>
                <RiskBadge level={a.risk_level} className="ml-auto" />
              </div>
              <MMCardBody className="space-y-4">
                <div className="grid sm:grid-cols-2 gap-4 text-[14px]">
                  <div>
                    <p className="text-[11px] text-[var(--cu-slate)] uppercase tracking-wide mb-1">Patient</p>
                    <p className="font-semibold">{a.patients?.name || 'Unknown'}</p>
                    <Link to={`/doctor/patients/${a.patient_id}`} className="font-mono text-[var(--cu-ink)] text-[13px] no-underline hover:underline">
                      {a.patients?.patient_id}
                    </Link>
                  </div>
                  <div>
                    <p className="text-[11px] text-[var(--cu-slate)] uppercase tracking-wide mb-1">Created</p>
                    <p className="font-medium">{formatDistanceToNow(new Date(a.created_at), { addSuffix: true })}</p>
                    <p className="text-[12px] text-[var(--cu-slate)] capitalize mt-0.5">Status: {a.status}</p>
                  </div>
                </div>
                {a.summary && (
                  <div className="bg-[var(--cu-paper)] rounded-xl p-4 text-[14px]">
                    <p className="text-[11px] text-[var(--cu-slate)] uppercase tracking-wide mb-1">Analysis</p>
                    <p>{a.summary}</p>
                  </div>
                )}
                <div className="flex gap-2 flex-wrap">
                  {a.status === 'pending' && (
                    <button type="button" onClick={() => acknowledge(a.id)} className="mm-btn-secondary text-[14px] py-2 px-4">
                      Acknowledge
                    </button>
                  )}
                  {a.status !== 'resolved' && (
                    <button type="button" onClick={() => resolve(a.id)} className="mm-btn-primary text-[14px] py-2 px-4">
                      Mark Resolved
                    </button>
                  )}
                </div>
              </MMCardBody>
            </MMCard>
          ))
        )}
      </motion.div>
    </DoctorLayout>
  );
}
