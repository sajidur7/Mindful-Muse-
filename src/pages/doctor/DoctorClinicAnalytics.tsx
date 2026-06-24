import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Users, AlertTriangle, Activity, FileText, TrendingUp } from 'lucide-react';
import { Link } from 'react-router-dom';
import { DoctorLayout } from '@/layouts/DoctorLayout';
import { MMCard, MMCardHeader, MMCardBody } from '@/components/design/MMPageHeader';
import { StatCard } from '@/components/clinical/StatCard';
import { useDoctorProfile } from '@/hooks/useClinical';
import { fetchClinicAnalytics } from '@/lib/clinicalPlatform';
import { supabase } from '@/integrations/supabase/client';

export default function DoctorClinicAnalytics() {
  const { doctor } = useDoctorProfile();
  const [analytics, setAnalytics] = useState<any>(null);
  const [clinicDoctors, setClinicDoctors] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!doctor?.id) return;
    fetchClinicAnalytics(doctor.id)
      .then((data) => {
        setAnalytics(data.analytics);
        setClinicDoctors(data.clinicDoctors ?? []);
      })
      .catch(() => {
        // Fallback if API fails — compute basic stats client-side
        supabase.from('doctor_patient_relationships')
          .select('patient_id', { count: 'exact' })
          .eq('doctor_id', doctor.id).eq('status', 'active')
          .then(({ count }) => setAnalytics({ totalPatients: count ?? 0 }));
      })
      .finally(() => setLoading(false));
  }, [doctor?.id]);

  const clinicName = doctor?.clinic?.name ?? doctor?.clinic_name ?? 'Your Clinic';

  return (
    <DoctorLayout title={clinicName}>
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
        <p className="text-[16px] text-cu-charcoal leading-[1.54]">
          Population health metrics across your patient panel.
        </p>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard title="Total Patients" value={analytics?.totalPatients ?? '—'} icon={Users} />
          <StatCard title="High Risk" value={analytics?.highRiskPatients ?? '—'} icon={AlertTriangle} variant="danger" />
          <StatCard title="Avg Wellness" value={analytics?.averageWellnessScore != null ? `${analytics.averageWellnessScore}/100` : '—'} icon={Activity} />
          <StatCard title="Avg PHQ-9" value={analytics?.averagePhq9 ?? '—'} icon={TrendingUp} />
          <StatCard title="Avg Mood" value={analytics?.averageMoodScore ?? '—'} icon={Activity} subtitle="1–5 scale" />
          <StatCard title="Assessment Completion" value={analytics?.assessmentCompletionRate != null ? `${analytics.assessmentCompletionRate}%` : '—'} icon={FileText} />
          <StatCard title="Active Alerts" value={analytics?.activeAlerts ?? '—'} icon={AlertTriangle} variant="warning" />
          <StatCard title="Early Warnings" value={analytics?.earlyWarnings ?? '—'} icon={AlertTriangle} />
        </div>

        {clinicDoctors.length > 1 && (
          <MMCard>
            <MMCardHeader title="Multi-Doctor Clinic" subtitle={`${clinicDoctors.length} clinicians at ${clinicName}`} />
            <MMCardBody>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {clinicDoctors.map((d) => (
                  <div key={d.id} className="p-4 rounded-xl border border-[#e0e0e0]">
                    <p className="font-medium">{d.name || d.doctor_id}</p>
                    <p className="text-[13px] text-[#646464]">{d.specialty || 'General'} · {d.doctor_id}</p>
                    <span className={`text-[11px] px-2 py-0.5 rounded-full mt-2 inline-block ${d.status === 'approved' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                      {d.status}
                    </span>
                  </div>
                ))}
              </div>
            </MMCardBody>
          </MMCard>
        )}

        <div className="flex gap-3 flex-wrap">
          <Link to="/doctor/early-warnings" className="mm-btn-secondary">Early Warning System →</Link>
          <Link to="/doctor/reports" className="mm-btn-secondary">Generate Reports →</Link>
        </div>

        {loading && <p className="text-[#646464] text-sm">Loading analytics…</p>}
      </motion.div>
    </DoctorLayout>
  );
}
