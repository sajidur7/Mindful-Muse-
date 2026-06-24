import { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Pill, CheckCircle, XCircle } from 'lucide-react';
import { format } from 'date-fns';
import { toast } from 'sonner';
import { PatientLayout } from '@/layouts/PatientLayout';
import { MMCard, MMCardBody, MMEmptyState } from '@/components/design/MMPageHeader';
import {
  fetchPatientMedications,
  logPatientMedication,
  type PatientMedication,
} from '@/lib/patientApi';

export default function PatientMedications() {
  const [medications, setMedications] = useState<PatientMedication[]>([]);
  const [todayLogs, setTodayLogs] = useState<Record<string, string>>({});
  const [logDate, setLogDate] = useState(new Date().toISOString().split('T')[0]);
  const [loading, setLoading] = useState(true);
  const [loggingId, setLoggingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchPatientMedications();
      setMedications(data.medications ?? []);
      setTodayLogs(data.todayLogs ?? {});
      setLogDate(data.logDate ?? new Date().toISOString().split('T')[0]);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to load medications');
      setMedications([]);
      setTodayLogs({});
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const logMed = async (medicationId: string, status: 'taken' | 'missed') => {
    setLoggingId(medicationId);
    try {
      await logPatientMedication(medicationId, status);
      toast.success(status === 'taken' ? 'Marked as taken' : 'Marked as missed');
      setTodayLogs((prev) => ({ ...prev, [medicationId]: status }));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to log medication');
    } finally {
      setLoggingId(null);
    }
  };

  const displayDate = logDate ? format(new Date(`${logDate}T12:00:00`), 'MMMM d, yyyy') : format(new Date(), 'MMMM d, yyyy');

  return (
    <PatientLayout>
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="space-y-6 pb-20">
        <p className="text-[14px] text-[#646464]">
          Track daily adherence — {displayDate}
        </p>

        {loading ? (
          <p className="text-[14px] text-[#646464]">Loading medications…</p>
        ) : medications.length === 0 ? (
          <MMCard><MMEmptyState message="No medications prescribed yet." icon={Pill} /></MMCard>
        ) : (
          medications.map((m) => (
            <MMCard key={m.id}>
              <MMCardBody>
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex gap-3">
                    <div className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center">
                      <Pill className="h-5 w-5 text-blue-600" />
                    </div>
                    <div>
                      <p className="font-semibold text-[16px]">{m.name}</p>
                      <p className="text-[14px] text-[#646464]">{m.dosage} · {m.frequency}</p>
                      {m.instructions && <p className="text-[13px] mt-1">{m.instructions}</p>}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    {todayLogs[m.id] === 'taken' ? (
                      <span className="text-emerald-600 text-[13px] font-medium flex items-center gap-1"><CheckCircle className="h-4 w-4" /> Taken</span>
                    ) : todayLogs[m.id] === 'missed' ? (
                      <span className="text-red-600 text-[13px] font-medium flex items-center gap-1"><XCircle className="h-4 w-4" /> Missed</span>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="mm-btn-primary text-[12px] py-1.5 px-3"
                          disabled={loggingId === m.id}
                          onClick={() => logMed(m.id, 'taken')}
                        >
                          Taken
                        </button>
                        <button
                          type="button"
                          className="mm-btn-secondary text-[12px] py-1.5 px-3"
                          disabled={loggingId === m.id}
                          onClick={() => logMed(m.id, 'missed')}
                        >
                          Missed
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </MMCardBody>
            </MMCard>
          ))
        )}
      </motion.div>
    </PatientLayout>
  );
}
