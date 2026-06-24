import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Users, AlertTriangle, FileText, Activity, UserCheck } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DoctorLayout } from '@/layouts/DoctorLayout';
import { StatCard } from '@/components/clinical/StatCard';
import { RiskBadge } from '@/components/clinical/RiskBadge';
import { useDoctorProfile } from '@/hooks/useClinical';
import { supabase } from '@/integrations/supabase/client';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, LineChart, Line,
} from 'recharts';

function MoodDistributionTooltip({ active, payload }: { active?: boolean; payload?: Array<{ payload?: { name: string; count: number } }> }) {
  if (!active || !payload?.length) return null;
  const item = payload[0]?.payload;
  if (!item) return null;
  return (
    <div className="rounded-xl border border-[#e0e0e0] bg-white px-3 py-2 shadow-sm text-[12px]">
      <p className="font-medium">{item.name}</p>
      <p className="text-muted-foreground">{item.count} check-in{item.count !== 1 ? 's' : ''}</p>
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
  const { doctor } = useDoctorProfile();
  const [stats, setStats] = useState({
    patients: 0, activePatients: 0, activeAlerts: 0,
    pendingAssessments: 0, highRisk: 0,
  });
  const [recentAlerts, setRecentAlerts] = useState<any[]>([]);
  const [moodDistribution, setMoodDistribution] = useState<{ name: string; count: number }[]>([]);
  const [riskDistribution, setRiskDistribution] = useState<{ name: string; value: number; fill: string }[]>([]);
  const [activityData, setActivityData] = useState<{ day: string; checkIns: number }[]>([]);

  useEffect(() => {
    if (!doctor?.id) return;

    const load = async () => {
      const { data: relationships } = await supabase
        .from('doctor_patient_relationships')
        .select('patient_id')
        .eq('doctor_id', doctor.id)
        .eq('status', 'active');

      const patientIds = relationships?.map((r) => r.patient_id) || [];
      const weekAgo = new Date();
      weekAgo.setDate(weekAgo.getDate() - 7);
      const weekAgoStr = weekAgo.toISOString().split('T')[0];

      const [alerts, assessments, highRiskAlerts, moods, activeMoods] = await Promise.all([
        supabase.from('crisis_alerts').select('*').eq('doctor_id', doctor.id).in('status', ['pending', 'sent']).order('created_at', { ascending: false }).limit(5),
        supabase.from('assessments').select('id', { count: 'exact' }).in('patient_id', patientIds.length ? patientIds : ['00000000-0000-0000-0000-000000000000']).eq('status', 'pending'),
        supabase.from('crisis_alerts').select('id', { count: 'exact' }).eq('doctor_id', doctor.id).in('risk_level', ['high', 'critical']).in('status', ['pending', 'sent']),
        supabase.from('mood_entries').select('mood, entry_date').in('patient_id', patientIds.length ? patientIds : ['00000000-0000-0000-0000-000000000000']).gte('entry_date', weekAgoStr),
        supabase.from('mood_entries').select('patient_id').in('patient_id', patientIds.length ? patientIds : ['00000000-0000-0000-0000-000000000000']).gte('entry_date', weekAgoStr),
      ]);

      const allRiskAlerts = await supabase
        .from('crisis_alerts')
        .select('risk_level')
        .eq('doctor_id', doctor.id)
        .in('status', ['pending', 'sent']);

      const riskCounts: Record<string, number> = { low: 0, medium: 0, high: 0, critical: 0 };
      allRiskAlerts.data?.forEach((a) => {
        if (a.risk_level in riskCounts) riskCounts[a.risk_level]++;
      });

      const moodBuckets = [0, 0, 0, 0, 0];
      moods.data?.forEach((m) => { if (m.mood >= 1 && m.mood <= 5) moodBuckets[m.mood - 1]++; });

      const activePatientSet = new Set(activeMoods.data?.map((m) => m.patient_id));

      const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
      const activity = days.map((day, i) => {
        const d = new Date();
        d.setDate(d.getDate() - (6 - i));
        const dateStr = d.toISOString().split('T')[0];
        const count = moods.data?.filter((m) => m.entry_date === dateStr).length || 0;
        return { day, checkIns: count };
      });

      setStats({
        patients: patientIds.length,
        activePatients: activePatientSet.size,
        activeAlerts: alerts.data?.length || 0,
        pendingAssessments: assessments.count || 0,
        highRisk: highRiskAlerts.count || 0,
      });
      setRecentAlerts(alerts.data || []);
      setMoodDistribution([
        { name: 'Very Low', count: moodBuckets[0] },
        { name: 'Low', count: moodBuckets[1] },
        { name: 'Neutral', count: moodBuckets[2] },
        { name: 'Good', count: moodBuckets[3] },
        { name: 'Excellent', count: moodBuckets[4] },
      ]);
      setRiskDistribution(
        Object.entries(riskCounts)
          .filter(([, v]) => v > 0)
          .map(([name, value]) => ({ name: name.charAt(0).toUpperCase() + name.slice(1), value, fill: RISK_COLORS[name] }))
      );
      setActivityData(activity);
    };

    load();
  }, [doctor?.id]);

  return (
    <DoctorLayout>
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="space-y-8">
        <div>
          <p className="text-[12px] font-semibold text-[#7b68ee] uppercase tracking-wide mb-1">Clinical Monitoring Center</p>
          <h1 className="mm-display text-[34px] tracking-tight">Doctor Dashboard</h1>
          <p className="text-[14px] text-[#646464] mt-1">
            Monitor patient emotional health, crisis indicators, and assessment progress.
          </p>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
          <StatCard title="Total Patients" value={stats.patients} icon={Users} />
          <StatCard title="Active Patients" value={stats.activePatients} icon={UserCheck} subtitle="Checked in this week" />
          <StatCard title="High Risk" value={stats.highRisk} icon={Activity} variant={stats.highRisk > 0 ? 'danger' : 'default'} />
          <StatCard title="Active Alerts" value={stats.activeAlerts} icon={AlertTriangle} variant={stats.activeAlerts > 0 ? 'danger' : 'default'} />
          <StatCard title="Pending Assessments" value={stats.pendingAssessments} icon={FileText} variant={stats.pendingAssessments > 0 ? 'warning' : 'default'} />
        </div>

        <div className="grid lg:grid-cols-2 gap-6">
          <Card className="rounded-[18px] border-[#e0e0e0] shadow-none">
            <CardHeader><CardTitle className="mm-display text-[17px]">Mood Distribution (7 days)</CardTitle></CardHeader>
            <CardContent>
              {moodDistribution.every((m) => m.count === 0) ? (
                <p className="text-center py-12 text-[#646464] text-[14px]">No mood data yet.</p>
              ) : (
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={moodDistribution}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                    <XAxis dataKey="name" tick={{ fontSize: 10 }} interval={0} angle={-20} textAnchor="end" height={50} />
                    <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                    <Tooltip content={<MoodDistributionTooltip />} />
                    <Bar dataKey="count" fill="#7b68ee" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          <Card className="rounded-[18px] border-[#e0e0e0] shadow-none">
            <CardHeader><CardTitle className="mm-display text-[17px]">Risk Distribution</CardTitle></CardHeader>
            <CardContent>
              {riskDistribution.length === 0 ? (
                <p className="text-center py-12 text-[#646464] text-[14px]">No active risk alerts.</p>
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

          <Card className="rounded-[18px] border-[#e0e0e0] shadow-none lg:col-span-2">
            <CardHeader><CardTitle className="mm-display text-[17px]">Patient Activity (Check-Ins)</CardTitle></CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={200}>
                <LineChart data={activityData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                  <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Line type="monotone" dataKey="checkIns" stroke="#7b68ee" strokeWidth={2} dot={{ r: 4 }} name="Check-Ins" />
                </LineChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </div>

        <div className="grid lg:grid-cols-2 gap-6">
          <Card className="rounded-[18px] border-[#e0e0e0] shadow-none">
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="mm-display text-[17px]">Recent Crisis Alerts</CardTitle>
              <Link to="/doctor/alerts" className="text-[13px] text-[#7b68ee] no-underline hover:underline">View all</Link>
            </CardHeader>
            <CardContent>
              {recentAlerts.length === 0 ? (
                <p className="text-[#646464] text-[14px] py-8 text-center">No active alerts.</p>
              ) : (
                recentAlerts.map((a) => (
                  <div key={a.id} className="flex items-center justify-between py-3 border-b border-[#f0f0f0] last:border-0">
                    <div>
                      <p className="text-[14px] font-medium">{a.summary || 'Crisis alert'}</p>
                      <p className="text-[11px] text-[#646464]">{new Date(a.created_at).toLocaleString()}</p>
                    </div>
                    <RiskBadge level={a.risk_level} />
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card className="rounded-[18px] border-[#e0e0e0] shadow-none">
            <CardHeader><CardTitle className="mm-display text-[17px]">Quick Actions</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {[
                { to: '/doctor/patients', label: 'Manage Patients' },
                { to: '/doctor/assessments', label: 'Assign Assessment' },
              ].map(({ to, label }) => (
                <Link
                  key={to}
                  to={to}
                  className="block p-4 rounded-[14px] border border-[#e0e0e0] hover:bg-[#f5f5f7] text-[14px] font-medium no-underline text-inherit transition-colors"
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
