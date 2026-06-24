import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Activity, ClipboardCheck, FileText, Calendar, ArrowRight, TrendingUp,
  AlertCircle, Brain, BarChart3, MessageSquare,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PatientLayout } from '@/layouts/PatientLayout';
import { StatCard } from '@/components/clinical/StatCard';
import { PatientTimeline } from '@/components/clinical/PatientTimeline';
import { WellnessScoreCard } from '@/components/clinical/WellnessScoreCard';
import { usePatientProfile, usePatientTimeline } from '@/hooks/useClinical';
import { fetchPatientDashboard } from '@/lib/patientApi';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { MoodTrendPointTooltip } from '@/components/clinical/ClinicalChartTooltip';
import { moodLabel, yAxisTickScale10, yAxisTickScale5 } from '@/lib/moodLabels';

type MoodTrendPoint = {
  date: string;
  mood: number;
  moodLabel: string;
  stress: number | null;
  stressLabel: string | null;
  anxiety: number | null;
  anxietyLabel: string | null;
  sleep: number | null;
  sleepLabel: string | null;
  hoursSlept: number | null;
};

export default function PatientDashboard() {
  const { patient, refresh } = usePatientProfile();
  const { events, loading } = usePatientTimeline(patient?.id);
  const [stats, setStats] = useState({
    checkIns: 0,
    pendingAssessments: 0,
    weeklyMood: null as number | null,
    weeklyMoodLabel: null as string | null,
    stability: null as number | null,
    streak: 0,
  });
  const [moodTrend, setMoodTrend] = useState<MoodTrendPoint[]>([]);
  const [todayCheckIn, setTodayCheckIn] = useState(false);
  const [wellness, setWellness] = useState<any>(null);

  useEffect(() => {
    fetchPatientDashboard()
      .then(async (data) => {
        setStats(data.stats ?? stats);
        setMoodTrend(data.moodTrend ?? []);
        setTodayCheckIn(Boolean(data.todayCheckIn));
        setWellness(data.wellness ?? null);
        if (data.patient?.patient_id && !patient?.patient_id) {
          refresh();
        }
      })
      .catch(() => undefined);
  }, [patient?.id]);

  return (
    <PatientLayout>
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="space-y-8 pb-20 lg:pb-0">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-[12px] font-semibold text-[var(--nx-primary)] uppercase tracking-wide mb-1">Patient Dashboard</p>
            <h1 className="nexus-display text-[34px] tracking-tight text-[var(--nx-ink)]">Emotional Health Overview</h1>
            {patient?.patient_id && (
              <p className="text-[14px] font-mono text-muted-foreground mt-1">{patient.patient_id}</p>
            )}
          </div>
          {!todayCheckIn && (
            <Button asChild variant="outline" className="rounded-btn border-cu-cloud text-cu-ink bg-transparent hover:bg-[rgba(0,0,0,0.04)] hover:text-cu-ink">
              <Link to="/patient/check-in">Daily Check-In <ArrowRight className="ml-2 h-4 w-4" /></Link>
            </Button>
          )}
        </div>

        {wellness ? (
          <WellnessScoreCard compact score={wellness.wellness_score} engagementScore={wellness.engagement_score} riskLevel={wellness.risk_level} />
        ) : (
          <div className="flex items-center gap-4 p-4 rounded-card bg-cu-paper border border-dashed border-cu-cloud">
            <div className="flex-1">
              <p className="cu-eyebrow text-[12px]">Mental Wellness</p>
              <p className="text-[14px] text-[var(--nx-muted)] mt-1">Complete a check-in or journal entry to see your score.</p>
            </div>
            <Button asChild variant="outline" size="sm" className="rounded-btn shrink-0">
              <Link to="/patient/check-in">Check in</Link>
            </Button>
          </div>
        )}

        <div className="grid nexus-stat-grid-5 gap-4 w-full">
          <StatCard
            title="Weekly Mood"
            value={stats.weeklyMoodLabel ?? (stats.weeklyMood != null ? moodLabel(stats.weeklyMood) : '—')}
            icon={Activity}
            subtitle={stats.weeklyMood != null ? `${stats.weeklyMood}/5 average` : '7-day average'}
          />
          <StatCard
            title="Stability Score"
            value={stats.stability != null ? `${stats.stability}%` : '—'}
            icon={TrendingUp}
            subtitle={stats.stability != null ? 'Lower stress = higher score' : 'Based on stress (1–10)'}
          />
          <StatCard title="Journal Streak" value={stats.streak} icon={Brain} subtitle="Days active" />
          <StatCard title="Assessments" value={stats.pendingAssessments} icon={FileText} subtitle="Pending" variant={stats.pendingAssessments > 0 ? 'warning' : 'default'} />
          <StatCard title="Check-Ins" value={stats.checkIns} icon={Calendar} subtitle="This week" />
        </div>

        <div className="grid lg:grid-cols-3 gap-6">
          <Card className="lg:col-span-2 rounded-card shadow-cu-card border-0">
            <CardHeader>
              <CardTitle className="nexus-display text-[17px] flex items-center gap-2 text-[var(--nx-ink)]">
                <BarChart3 className="h-4 w-4 text-[var(--nx-primary)]" /> Mood & Stress Trends
              </CardTitle>
            </CardHeader>
            <CardContent>
              {moodTrend.length === 0 ? (
                <p className="text-center py-12 text-[var(--nx-muted)] text-[14px]">Complete check-ins to see trends.</p>
              ) : (
                <ResponsiveContainer width="100%" height={240}>
                  <LineChart data={moodTrend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis yAxisId="left" domain={[1, 5]} tick={{ fontSize: 9 }} ticks={[1, 2, 3, 4, 5]} tickFormatter={(v) => yAxisTickScale5(v, 'mood')} width={56} />
                    <YAxis yAxisId="right" orientation="right" domain={[1, 10]} tick={{ fontSize: 9 }} ticks={[2, 4, 6, 8, 10]} tickFormatter={yAxisTickScale10} width={56} />
                    <Tooltip content={<MoodTrendPointTooltip />} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Line yAxisId="left" type="monotone" dataKey="mood" stroke="#7b68ee" strokeWidth={2} dot={{ r: 3 }} name="Mood" connectNulls={false} />
                    <Line yAxisId="right" type="monotone" dataKey="stress" stroke="#5db8a6" strokeWidth={2} dot={{ r: 3 }} name="Stress" connectNulls={false} />
                    <Line yAxisId="right" type="monotone" dataKey="anxiety" stroke="#666666" strokeWidth={2} dot={{ r: 3 }} name="Anxiety" connectNulls={false} />
                    <Line yAxisId="left" type="monotone" dataKey="sleep" stroke="#94a3b8" strokeWidth={2} dot={{ r: 3 }} name="Sleep" connectNulls={false} />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          <div className="space-y-3">
            <p className="nexus-display text-[14px] text-[var(--nx-muted)]">Quick Actions</p>
            {[
              { to: '/patient/check-in', label: 'Daily Check-In', icon: ClipboardCheck },
              { to: '/journal/new', label: 'Write Journal', icon: FileText },
              { to: '/patient/assessments', label: 'Assessments', icon: FileText },
              { to: '/patient/messages', label: 'Doctor Messages', icon: MessageSquare },
            ].map(({ to, label, icon: Icon }) => (
              <Link key={to} to={to} className="flex items-center gap-3 p-4 rounded-card bg-cu-white hover:bg-cu-paper transition-colors no-underline text-inherit shadow-cu-card">
                <Icon className="h-5 w-5 text-[var(--nx-primary)]" />
                <span className="text-[14px] font-medium text-[var(--nx-ink)]">{label}</span>
              </Link>
            ))}
          </div>
        </div>

        <Card className="rounded-card shadow-cu-card border-0">
          <CardHeader>
            <CardTitle className="nexus-display text-[17px] flex items-center gap-2 text-[var(--nx-ink)]">
              <AlertCircle className="h-4 w-4 text-[var(--nx-primary)]" /> Recent Activity
            </CardTitle>
          </CardHeader>
          <CardContent>
            <PatientTimeline events={events.slice(0, 6)} loading={loading} />
          </CardContent>
        </Card>
      </motion.div>
    </PatientLayout>
  );
}
