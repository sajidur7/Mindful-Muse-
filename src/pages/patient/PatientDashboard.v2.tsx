import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Activity, ClipboardCheck, FileText, Calendar, ArrowRight, TrendingUp,
  AlertCircle, Brain, BarChart3,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PatientLayout } from '@/layouts/PatientLayout';
import { StatCard } from '@/components/clinical/StatCard';
import { PatientTimeline } from '@/components/clinical/PatientTimeline';
import { usePatientProfile, usePatientTimeline } from '@/hooks/useClinical';
import { supabase } from '@/integrations/supabase/client';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { ClinicalChartTooltip } from '@/components/clinical/ClinicalChartTooltip';
import { moodLabel, yAxisTickScale5 } from '@/lib/moodLabels';

export default function PatientDashboard() {
  const { patient } = usePatientProfile();
  const { events, loading } = usePatientTimeline(patient?.id);
  const [stats, setStats] = useState({
    checkIns: 0, pendingAssessments: 0, weeklyMood: 0, stability: 0, streak: 0,
  });
  const [moodTrend, setMoodTrend] = useState<any[]>([]);
  const [todayCheckIn, setTodayCheckIn] = useState(false);

  useEffect(() => {
    if (!patient?.id) return;
    const today = new Date().toISOString().split('T')[0];

    Promise.all([
      supabase.from('mood_entries').select('*').eq('patient_id', patient.id).order('entry_date', { ascending: false }).limit(7),
      supabase.from('assessments').select('id', { count: 'exact' }).eq('patient_id', patient.id).eq('status', 'pending'),
      supabase.from('streaks').select('current_streak').eq('user_id', patient.user_id).maybeSingle(),
      supabase.from('mood_entries').select('id').eq('patient_id', patient.id).eq('entry_date', today).maybeSingle(),
    ]).then(([moods, assessments, streak, todayEntry]) => {
      const entries = moods.data || [];
      const avg = entries.length ? entries.reduce((s, m) => s + m.mood, 0) / entries.length : 0;
      const stressAvg = entries.length ? entries.reduce((s, m) => s + m.stress_level, 0) / entries.length : 0;
      setStats({
        checkIns: entries.length,
        pendingAssessments: assessments.count || 0,
        weeklyMood: Math.round(avg * 10) / 10,
        stability: Math.max(0, Math.round((5 - stressAvg) * 20)),
        streak: streak.data?.current_streak || 0,
      });
      setMoodTrend([...entries].reverse().map((m) => ({
        date: new Date(m.entry_date).toLocaleDateString('en', { weekday: 'short' }),
        mood: m.mood,
        stress: m.stress_level,
        sleep: m.sleep_quality,
      })));
      setTodayCheckIn(!!todayEntry.data);
    });
  }, [patient?.id, patient?.user_id]);

  return (
    <PatientLayout>
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="space-y-8 pb-20 lg:pb-0">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-[12px] font-semibold text-[#7b68ee] uppercase tracking-wide mb-1">Patient Dashboard</p>
            <h1 className="mm-display text-[34px] tracking-tight">Emotional Health Overview</h1>
            {patient?.patient_id && (
              <p className="text-[14px] font-mono text-muted-foreground mt-1">{patient.patient_id}</p>
            )}
          </div>
          {!todayCheckIn && (
            <Button asChild className="rounded-full bg-[#7b68ee] hover:bg-[#6647f0]">
              <Link to="/patient/check-in">Daily Check-In <ArrowRight className="ml-2 h-4 w-4" /></Link>
            </Button>
          )}
        </div>

        <div className="grid nexus-stat-grid-5 gap-4">
          <StatCard title="Weekly Mood" value={stats.weeklyMood ? moodLabel(stats.weeklyMood) : '—'} icon={Activity} subtitle={stats.weeklyMood ? `${stats.weeklyMood}/5 average` : '7-day average'} />
          <StatCard title="Stability Score" value={`${stats.stability}%`} icon={TrendingUp} subtitle="Based on stress" />
          <StatCard title="Journal Streak" value={stats.streak} icon={Brain} subtitle="Days active" />
          <StatCard title="Assessments" value={stats.pendingAssessments} icon={FileText} subtitle="Pending" variant={stats.pendingAssessments > 0 ? 'warning' : 'default'} />
          <StatCard title="Check-Ins" value={stats.checkIns} icon={Calendar} subtitle="This week" />
        </div>

        <div className="grid lg:grid-cols-3 gap-6">
          <Card className="lg:col-span-2 rounded-[18px] border-[#e0e0e0] shadow-none">
            <CardHeader>
              <CardTitle className="mm-display text-[17px] flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-[#7b68ee]" /> Mood & Stress Trends
              </CardTitle>
            </CardHeader>
            <CardContent>
              {moodTrend.length === 0 ? (
                <p className="text-center py-12 text-muted-foreground text-[14px]">Complete check-ins to see trends.</p>
              ) : (
                <ResponsiveContainer width="100%" height={220}>
                  <LineChart data={moodTrend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis domain={[1, 5]} tick={{ fontSize: 9 }} ticks={[1, 2, 3, 4, 5]} tickFormatter={(v) => yAxisTickScale5(v, 'mood')} width={56} />
                    <Tooltip content={<ClinicalChartTooltip scale={5} />} />
                    <Line type="monotone" dataKey="mood" stroke="#7b68ee" strokeWidth={2} dot={false} name="Mood" />
                    <Line type="monotone" dataKey="stress" stroke="#f97316" strokeWidth={2} dot={false} name="Stress" />
                    <Line type="monotone" dataKey="sleep" stroke="#8b5cf6" strokeWidth={2} dot={false} name="Sleep" />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          <div className="space-y-3">
            <p className="mm-display text-[14px] text-muted-foreground">Quick Actions</p>
            {[
              { to: '/patient/check-in', label: 'Daily Check-In', icon: ClipboardCheck },
              { to: '/journal/new', label: 'Write Journal', icon: FileText },
              { to: '/patient/assessments', label: 'Assessments', icon: FileText },
            ].map(({ to, label, icon: Icon }) => (
              <Link key={to} to={to} className="flex items-center gap-3 p-4 rounded-[18px] border border-[#e0e0e0] bg-white hover:bg-[#f5f5f7] transition-colors no-underline text-inherit">
                <Icon className="h-5 w-5 text-[#7b68ee]" />
                <span className="text-[14px] font-medium">{label}</span>
              </Link>
            ))}
          </div>
        </div>

        <Card className="rounded-[18px] border-[#e0e0e0] shadow-none">
          <CardHeader>
            <CardTitle className="mm-display text-[17px] flex items-center gap-2">
              <AlertCircle className="h-4 w-4 text-[#7b68ee]" /> Recent Activity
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
