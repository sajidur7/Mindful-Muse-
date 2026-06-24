import { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { AlertTriangle, CheckCircle, RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';
import { format } from 'date-fns';
import { toast } from 'sonner';
import { DoctorLayout } from '@/layouts/DoctorLayout';
import { MMCard, MMCardHeader, MMCardBody, MMEmptyState } from '@/components/design/MMPageHeader';
import { useDoctorProfile } from '@/hooks/useClinical';
import {
  fetchDoctorEarlyWarnings,
  fetchDoctorPatients,
  updateDoctorEarlyWarningApi,
  type DoctorEarlyWarningRow,
} from '@/lib/doctorApi';
import { computeEarlyWarnings } from '@/lib/clinicalPlatform';

export default function DoctorEarlyWarnings() {
  const { doctor } = useDoctorProfile();
  const [warnings, setWarnings] = useState<DoctorEarlyWarningRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);

  const load = useCallback(async () => {
    if (!doctor?.id) {
      setWarnings([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const data = await fetchDoctorEarlyWarnings();
      setWarnings(data.warnings ?? []);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to load early warnings');
      setWarnings([]);
    } finally {
      setLoading(false);
    }
  }, [doctor?.id]);

  useEffect(() => { void load(); }, [load]);

  const scanAllPatients = async () => {
    if (!doctor?.id) return;
    setScanning(true);
    try {
      const { patients } = await fetchDoctorPatients();
      const patientIds = (patients ?? []).map((r) => r.patient_id).filter(Boolean);
      if (!patientIds.length) {
        toast.message('No assigned patients to scan');
        return;
      }
      for (const patientId of patientIds) {
        await computeEarlyWarnings(patientId, doctor.id);
      }
      toast.success('Early warning scan complete');
      load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Scan failed');
    } finally {
      setScanning(false);
    }
  };

  const acknowledge = async (id: string) => {
    try {
      await updateDoctorEarlyWarningApi(id, 'acknowledged');
      load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Update failed');
    }
  };

  const resolve = async (id: string) => {
    try {
      await updateDoctorEarlyWarningApi(id, 'resolved');
      load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Update failed');
    }
  };

  const severityColor: Record<string, string> = {
    low: 'bg-blue-100 text-blue-700',
    medium: 'bg-amber-100 text-amber-700',
    high: 'bg-red-100 text-red-700',
  };

  return (
    <DoctorLayout
      headerActions={
        <button type="button" className="mm-btn-primary inline-flex items-center gap-2 text-[13px] py-1.5 px-3" onClick={scanAllPatients} disabled={scanning}>
          <RefreshCw className={`h-4 w-4 ${scanning ? 'animate-spin' : ''}`} />
          <span className="hidden sm:inline">Scan All Patients</span>
        </button>
      }
    >
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
        <p className="text-[16px] text-cu-charcoal leading-[1.54]">
          Detect risk patterns before crisis events.
        </p>

        <div className="grid sm:grid-cols-3 gap-4">
          {[
            { rule: '7 days negative mood', desc: 'Mood ≤ 2 for 5+ days in 7' },
            { rule: 'PHQ-9 elevated / +20%', desc: 'Depression score ≥ moderate-severe or worsening' },
            { rule: 'GAD-7, sleep, stress', desc: 'Anxiety ≥ moderate; poor sleep or elevated stress/burnout' },
            { rule: 'Sleep & inactivity', desc: 'Poor sleep 5 days or 14+ days inactive' },
          ].map((r) => (
            <div key={r.rule} className="p-4 rounded-xl bg-[#f5f5f7] border border-[#e0e0e0]">
              <AlertTriangle className="h-5 w-5 text-amber-500 mb-2" />
              <p className="font-medium text-[14px]">{r.rule}</p>
              <p className="text-[12px] text-[#646464]">{r.desc}</p>
            </div>
          ))}
        </div>

        <MMCard>
          <MMCardHeader title="Active Warnings" subtitle={`${warnings.filter((w) => w.status === 'active').length} active`} />
          <MMCardBody>
            {loading ? (
              <MMEmptyState message="Loading early warnings…" icon={AlertTriangle} />
            ) : warnings.length === 0 ? (
              <MMEmptyState message="No early warnings. Run a scan to evaluate your patients." icon={AlertTriangle} />
            ) : (
              <div className="space-y-3">
                {warnings.map((w) => (
                  <div key={w.id} className="p-4 rounded-xl border border-[#e0e0e0] flex flex-wrap justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${severityColor[w.severity] ?? severityColor.medium}`}>
                          {w.severity}
                        </span>
                        <span className="text-[12px] text-[#646464]">{format(new Date(w.created_at), 'MMM d, yyyy')}</span>
                      </div>
                      <p className="font-medium">{w.title}</p>
                      <p className="text-[13px] text-[#646464]">{w.description}</p>
                      {w.warning_type && (
                        <p className="text-[11px] text-[#888] mt-1">
                          Source: {w.warning_type.includes('phq9') || w.warning_type.includes('gad7') || w.warning_type.includes('sleep') || w.warning_type.includes('stress') || w.warning_type.includes('burnout')
                            ? 'Assessment'
                            : w.warning_type.includes('checkin') || w.warning_type.includes('mood') || w.warning_type.includes('sleep_deprivation')
                              ? 'Daily check-in'
                              : 'Clinical rule'}
                          {w.rule_triggered ? ` · ${w.rule_triggered}` : ''}
                        </p>
                      )}
                      <Link to={`/doctor/patients/${w.patient_id}`} className="text-[13px] text-[var(--cu-ink)] mt-1 inline-block">
                        {w.patients?.patient_id ?? 'View patient'} →
                      </Link>
                    </div>
                    {w.status === 'active' && (
                      <div className="flex gap-2">
                        <button type="button" className="mm-btn-secondary text-[12px] py-1.5 px-3" onClick={() => acknowledge(w.id)}>Acknowledge</button>
                        <button type="button" className="mm-btn-primary text-[12px] py-1.5 px-3 inline-flex items-center gap-1" onClick={() => resolve(w.id)}>
                          <CheckCircle className="h-3.5 w-3.5" /> Resolve
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </MMCardBody>
        </MMCard>
      </motion.div>
    </DoctorLayout>
  );
}
