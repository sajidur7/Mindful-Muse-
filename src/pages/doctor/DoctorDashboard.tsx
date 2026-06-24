import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Users, AlertTriangle, FileText, Activity, UserCheck } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DoctorLayout } from '@/layouts/DoctorLayout';
import { StatCard } from '@/components/clinical/StatCard';
import { RiskBadge } from '@/components/clinical/RiskBadge';
import { AssessmentStatusBadge, EngagementBadge } from '@/components/clinical/EngagementBadge';
import { useDoctorProfile } from '@/hooks/useClinical';
import { fetchDoctorPatients, fetchDoctorDashboardStats, type DoctorPatientListItem } from '@/lib/doctorApi';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { moodLabel } from '@/lib/moodLabels';
import { cn } from '@/lib/utils';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, LineChart, Line,
} from 'recharts';

function MoodDistributionTooltip({ active, payload }: { active?: boolean; payload?: Array<{ payload?: { name: string; count: number } }> }) {
  if (!active || !payload?.length) return null;
  const item = payload[0]?.payload;
  if (!item) return null;
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-sm text-[12px]">
      <p className="font-medium text-[var(--nx-ink)]">{item.name}</p>
      <p className="text-[var(--nx-muted)]">{item.count} check-in{item.count !== 1 ? 's' : ''}</p>
    </div>
  );
}

const RISK_COLORS: Record<string, string> = {
  low: '#22c55e',
  medium: '#f59e0b',
  high: '#ef4444',
  critical: '#991b1b',
};

export default function DoctorDashboard() {
  const { user } = useAuth();
  const { doctor } = useDoctorProfile();
  const [stats, setStats] = useState({
    patients: 0, activePatients: 0, activeAlerts: 0,
    pendingAssessments: 0, highRisk: 0, earlyWarnings: 0,
  });
  const [recentAlerts, setRecentAlerts] = useState<any[]>([]);
  const [assignedPatients, setAssignedPatients] = useState<DoctorPatientListItem[]>([]);
  const [moodDistribution, setMoodDistribution] = useState<{ name: string; count: number }[]>([]);
  const [riskDistribution, setRiskDistribution] = useState<{ name: string; value: number; fill: string }[]>([]);
  const [activityData, setActivityData] = useState<{ day: string; checkIns: number }[]>([]);

  useEffect(() => {
    if (!user) return;

    const load = async () => {
      let patientIds: string[] = [];
      let doctorId = doctor?.id as string | undefined;
      let enrichedPatients: DoctorPatientListItem[] = [];

      try {
        const api = await fetchDoctorPatients();
        patientIds = (api.patients ?? []).map((r) => r.patient_id);
        doctorId = doctorId ?? api.doctor_id;
        enrichedPatients = (api.patients ?? []).filter((rel) => rel.patients);
        setAssignedPatients(enrichedPatients);
      } catch {
        if (!doctor?.id) return;
        doctorId = doctor.id;
        const { data: relationships } = await supabase
          .from('doctor_patient_relationships')
          .select('patient_id')
          .eq('doctor_id', doctor.id)
          .eq('status', 'active');
        patientIds = relationships?.map((r) => r.patient_id) || [];
      }

      if (!patientIds.length) {
        setStats((s) => ({ ...s, patients: 0, activePatients: 0, highRisk: 0, pendingAssessments: 0, earlyWarnings: 0 }));
        setRecentAlerts([]);
        setAssignedPatients([]);
        setMoodDistribution([]);
        setRiskDistribution([]);
        setActivityData([]);
        return;
      }

      const emptyId = '00000000-0000-0000-0000-000000000000';
      const idFilter = patientIds.length ? patientIds : [emptyId];

      const [alerts, assessments, highRiskAlerts, dashboardStats, warnings] = await Promise.all([
        doctorId
          ? supabase.from('crisis_alerts').select('*').eq('doctor_id', doctorId).in('status', ['pending', 'sent']).order('created_at', { ascending: false }).limit(5)
          : Promise.resolve({ data: [] as any[] }),
        supabase.from('assessments').select('id', { count: 'exact' }).in('patient_id', idFilter).eq('status', 'pending'),
        doctorId
          ? supabase.from('crisis_alerts').select('id', { count: 'exact' }).eq('doctor_id', doctorId).in('risk_level', ['high', 'critical']).in('status', ['pending', 'sent'])
          : Promise.resolve({ count: 0 }),
        fetchDoctorDashboardStats().catch(() => ({
          moodDistribution: [
            { name: 'Very Low', count: 0 },
            { name: 'Low', count: 0 },
            { name: 'Neutral', count: 0 },
            { name: 'Good', count: 0 },
            { name: 'Excellent', count: 0 },
          ],
          activityData: [] as { day: string; date: string; checkIns: number }[],
          activePatients: 0,
          totalCheckIns: 0,
        })),
        doctorId
          ? supabase.from('early_warnings').select('id', { count: 'exact' }).eq('doctor_id', doctorId).eq('status', 'active')
          : Promise.resolve({ count: 0 }),
      ]);

      const allRiskAlerts = doctorId
        ? await supabase.from('crisis_alerts').select('risk_level').eq('doctor_id', doctorId).in('status', ['pending', 'sent'])
        : { data: [] as { risk_level: string }[] };

      const riskCounts: Record<string, number> = { low: 0, medium: 0, high: 0, critical: 0 };
      allRiskAlerts.data?.forEach((a) => {
        if (a.risk_level in riskCounts) riskCounts[a.risk_level]++;
      });

      const moodBuckets = dashboardStats.moodDistribution;
      const activity = dashboardStats.activityData.length
        ? dashboardStats.activityData
        : (() => {
            const days: { day: string; checkIns: number }[] = [];
            for (let i = 6; i >= 0; i--) {
              const d = new Date();
              d.setDate(d.getDate() - i);
              days.push({
                day: d.toLocaleDateString('en', { weekday: 'short' }),
                checkIns: 0,
              });
            }
            return days;
          })();

      setStats({
        patients: patientIds.length,
        activePatients: dashboardStats.activePatients,
        activeAlerts: alerts.data?.length || 0,
        pendingAssessments: assessments.count || 0,
        highRisk: highRiskAlerts.count || 0,
        earlyWarnings: warnings.count || 0,
      });
      setRecentAlerts(alerts.data || []);
      setMoodDistribution(moodBuckets);
      setRiskDistribution(
        Object.entries(riskCounts)
          .filter(([, v]) => v > 0)
          .map(([name, value]) => ({ name: name.charAt(0).toUpperCase() + name.slice(1), value, fill: RISK_COLORS[name] }))
      );
      setActivityData(activity);
    };

    load();
  }, [user?.id, doctor?.id]);

  const patientsNeedingAttention = assignedPatients.filter((p) => p.needs_attention);

  return (
    <DoctorLayout>
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="space-y-8">
        <p className="text-[14px] text-[var(--nx-muted)]">
          Monitor patient emotional health, crisis indicators, and assessment progress.
        </p>

        <div className="grid nexus-stat-grid-6 gap-4">
          <StatCard title="Total Patients" value={stats.patients} icon={Users} />
          <StatCard title="Active Patients" value={stats.activePatients} icon={UserCheck} subtitle="Checked in this week" />
          <StatCard title="High Risk" value={stats.highRisk} icon={Activity} variant={stats.highRisk > 0 ? 'danger' : 'default'} />
          <StatCard title="Active Alerts" value={stats.activeAlerts} icon={AlertTriangle} variant={stats.activeAlerts > 0 ? 'danger' : 'default'} />
          <StatCard title="Pending Assessments" value={stats.pendingAssessments} icon={FileText} variant={stats.pendingAssessments > 0 ? 'warning' : 'default'} />
          <StatCard title="Early Warnings" value={stats.earlyWarnings} icon={Activity} variant={stats.earlyWarnings > 0 ? 'warning' : 'default'} />
        </div>

        {patientsNeedingAttention.length > 0 && (
          <Card className="rounded-2xl border-amber-200 bg-amber-50/50 shadow-sm">
            <CardHeader>
              <CardTitle className="nexus-display text-[17px] text-[var(--nx-ink)] flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                Patients Needing Attention ({patientsNeedingAttention.length})
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap gap-2">
                {patientsNeedingAttention.slice(0, 6).map((p) => (
                  <Link
                    key={p.patient_id}
                    to={`/doctor/patients/${p.patient_id}`}
                    className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-white border border-amber-200 no-underline text-inherit hover:border-amber-300 transition-colors"
                  >
                    <span className="font-mono text-[12px] text-[var(--nx-primary)]">{p.patients?.patient_id}</span>
                    <span className="text-[13px] font-medium">{p.patients?.name || 'Patient'}</span>
                    {p.wellness?.risk_level && (p.wellness.risk_level === 'high' || p.wellness.risk_level === 'critical') && (
                      <RiskBadge level={p.wellness.risk_level} />
                    )}
                    <EngagementBadge
                      daysSinceCheckIn={p.days_since_last_check_in}
                      engagementFlag={p.engagement_flag}
                    />
                  </Link>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        <Card className="rounded-2xl border-slate-100 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="nexus-display text-[17px] text-[var(--nx-ink)]">Assigned Patients</CardTitle>
            <Link to="/doctor/patients" className="text-[13px] text-[var(--nx-primary)] no-underline hover:underline font-medium">View all</Link>
          </CardHeader>
          <CardContent>
            {assignedPatients.length === 0 ? (
              <p className="text-[var(--nx-muted)] text-[14px] py-8 text-center">No assigned patients yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-[13px]">
                  <thead>
                    <tr className="text-left text-[var(--nx-muted)] border-b border-slate-100">
                      <th className="pb-2 pr-4 font-medium">Patient ID</th>
                      <th className="pb-2 pr-4 font-medium">Name</th>
                      <th className="pb-2 pr-4 font-medium hidden sm:table-cell">Email</th>
                      <th className="pb-2 pr-4 font-medium">Risk</th>
                      <th className="pb-2 pr-4 font-medium">Latest Mood</th>
                      <th className="pb-2 pr-4 font-medium hidden md:table-cell">Last Check-In</th>
                      <th className="pb-2 pr-4 font-medium">Engagement</th>
                      <th className="pb-2 font-medium">Assessments</th>
                    </tr>
                  </thead>
                  <tbody>
                    {assignedPatients.slice(0, 8).map((p) => (
                      <tr key={p.patient_id} className={cn(
                        'border-b border-slate-50 last:border-0 hover:bg-[var(--nx-page)]',
                        p.needs_attention && 'bg-amber-50/40',
                      )}>
                        <td className="py-3 pr-4">
                          <Link to={`/doctor/patients/${p.patient_id}`} className="font-mono text-[var(--nx-primary)] no-underline hover:underline">
                            {p.patients?.patient_id}
                          </Link>
                        </td>
                        <td className="py-3 pr-4">{p.patients?.name || '—'}</td>
                        <td className="py-3 pr-4 hidden sm:table-cell text-[var(--nx-muted)]">{p.patients?.email || '—'}</td>
                        <td className="py-3 pr-4">
                          {p.wellness?.risk_level ? <RiskBadge level={p.wellness.risk_level as 'low' | 'medium' | 'high' | 'critical'} /> : '—'}
                        </td>
                        <td className="py-3 pr-4">{p.latest_mood != null ? moodLabel(p.latest_mood) : '—'}</td>
                        <td className="py-3 pr-4 hidden md:table-cell text-[var(--nx-muted)]">
                          {p.last_check_in_date
                            ? new Date(p.last_check_in_date).toLocaleDateString('en', { month: 'short', day: 'numeric', year: 'numeric' })
                            : 'Never'}
                        </td>
                        <td className="py-3 pr-4">
                          <EngagementBadge
                            daysSinceCheckIn={p.days_since_last_check_in}
                            daysSinceActivity={p.days_since_activity}
                            engagementFlag={p.engagement_flag}
                          />
                        </td>
                        <td className="py-3">
                          <AssessmentStatusBadge status={p.assessment_status} pendingCount={p.pending_assessments} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        <div className="grid lg:grid-cols-2 gap-6">
          <Card className="rounded-2xl border-slate-100 shadow-sm">
            <CardHeader><CardTitle className="nexus-display text-[17px] text-[var(--nx-ink)]">Mood Distribution (7 days)</CardTitle></CardHeader>
            <CardContent>
              {moodDistribution.every((m) => m.count === 0) ? (
                <p className="text-center py-12 text-[var(--nx-muted)] text-[14px]">No mood data yet.</p>
              ) : (
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={moodDistribution}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                    <XAxis dataKey="name" tick={{ fontSize: 10 }} interval={0} angle={-20} textAnchor="end" height={50} />
                    <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                    <Tooltip content={<MoodDistributionTooltip />} />
                    <Bar dataKey="count" fill="#5347CE" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          <Card className="rounded-2xl border-slate-100 shadow-sm">
            <CardHeader><CardTitle className="nexus-display text-[17px] text-[var(--nx-ink)]">Risk Distribution</CardTitle></CardHeader>
            <CardContent>
              {riskDistribution.length === 0 ? (
                <p className="text-center py-12 text-[var(--nx-muted)] text-[14px]">No active risk alerts.</p>
              ) : (
                <ResponsiveContainer width="100%" height={220}>
                  <PieChart>
                    <Pie data={riskDistribution} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80} label>
                      {riskDistribution.map((entry, i) => (
                        <Cell key={i} fill={entry.fill} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          <Card className="rounded-2xl border-slate-100 shadow-sm lg:col-span-2">
            <CardHeader><CardTitle className="nexus-display text-[17px] text-[var(--nx-ink)]">Patient Activity (Check-Ins)</CardTitle></CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={200}>
                <LineChart data={activityData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Line type="monotone" dataKey="checkIns" stroke="#5347CE" strokeWidth={2} dot={{ r: 4 }} name="Check-Ins" />
                </LineChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </div>

        <div className="grid lg:grid-cols-2 gap-6">
          <Card className="rounded-2xl border-slate-100 shadow-sm">
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="nexus-display text-[17px] text-[var(--nx-ink)]">Recent Crisis Alerts</CardTitle>
              <Link to="/doctor/alerts" className="text-[13px] text-[var(--nx-primary)] no-underline hover:underline font-medium">View all</Link>
            </CardHeader>
            <CardContent>
              {recentAlerts.length === 0 ? (
                <p className="text-[var(--nx-muted)] text-[14px] py-8 text-center">No active alerts.</p>
              ) : (
                recentAlerts.map((a) => (
                  <div key={a.id} className="flex items-center justify-between py-3 border-b border-slate-100 last:border-0">
                    <div>
                      <p className="text-[14px] font-medium text-[var(--nx-ink)]">{a.summary || 'Crisis alert'}</p>
                      <p className="text-[11px] text-[var(--nx-muted)]">{new Date(a.created_at).toLocaleString()}</p>
                    </div>
                    <RiskBadge level={a.risk_level} />
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card className="rounded-2xl border-slate-100 shadow-sm">
            <CardHeader><CardTitle className="nexus-display text-[17px] text-[var(--nx-ink)]">Quick Actions</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {[
                { to: '/doctor/patients', label: 'Manage Patients' },
                { to: '/doctor/assessments', label: 'Assign Assessment' },
                { to: '/doctor/recommendations', label: 'AI Recommendations' },
                { to: '/doctor/early-warnings', label: 'Early Warning System' },
              ].map(({ to, label }) => (
                <Link
                  key={to}
                  to={to}
                  className="block p-4 rounded-xl border border-slate-100 hover:bg-[var(--nx-page)] text-[14px] font-medium no-underline text-[var(--nx-ink)] transition-colors"
                >
                  {label}
                </Link>
              ))}
            </CardContent>
          </Card>
        </div>
      </motion.div>
    </DoctorLayout>
  );
}
