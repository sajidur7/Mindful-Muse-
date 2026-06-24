import { useState } from 'react';
import { motion } from 'framer-motion';
import { useJournalEntries, useStreak } from '@/hooks/useSupabase';
import { MOOD_COLORS, type Mood, MOOD_CONFIG } from '@/types/journal';
import { Flame, Trophy, BarChart3, Activity } from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';

type Period = 'weekly' | 'monthly' | 'yearly';

export default function Analytics() {
  const [period, setPeriod] = useState<Period>('weekly');
  const { data: entries = [] } = useJournalEntries();
  const { data: streak } = useStreak();

  // Compute mood distribution
  const distribution: Record<string, number> = {};
  entries.forEach(e => {
    const analysis = Array.isArray(e.mood_analysis_results) ? e.mood_analysis_results[0] : e.mood_analysis_results;
    if (analysis?.primary_mood) {
      distribution[analysis.primary_mood] = (distribution[analysis.primary_mood] || 0) + 1;
    }
  });

  // Trend data
  const trendData = entries.slice().reverse().map(e => {
    const analysis = Array.isArray(e.mood_analysis_results) ? e.mood_analysis_results[0] : e.mood_analysis_results;
    return {
      date: new Date(e.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      score: analysis ? ((Number(analysis.sentiment_score) + 1) / 2) * 100 : 50,
    };
  });

  const pieData = Object.entries(distribution).map(([mood, count]) => ({
    name: MOOD_CONFIG[mood as Mood]?.label || mood,
    value: count,
    color: MOOD_COLORS[mood as Mood] || 'hsl(210, 15%, 60%)',
  }));

  const mostFrequentMood = Object.entries(distribution).sort((a, b) => b[1] - a[1])[0]?.[0] as Mood | undefined;

  return (
    <div className="pt-8 space-y-6">
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
        <h1 className="text-2xl font-sans font-semibold">Analytics</h1>
        <p className="text-sm text-muted-foreground mt-1">Your emotional patterns</p>
      </motion.div>

      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.1 }} className="flex gap-2">
        {(['weekly', 'monthly', 'yearly'] as Period[]).map(p => (
          <button
            key={p}
            onClick={() => setPeriod(p)}
            className={`px-4 py-2 rounded-full text-sm font-medium transition-all ${period === p ? 'gradient-primary text-primary-foreground shadow-glow' : 'bg-card text-muted-foreground border border-border/50'}`}
          >
            {p.charAt(0).toUpperCase() + p.slice(1)}
          </button>
        ))}
      </motion.div>

      <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }} className="grid grid-cols-2 gap-3">
        <div className="card-journal p-4">
          <Flame className="h-5 w-5 text-mood-anxious mb-2" />
          <p className="text-2xl font-bold">{streak?.current_streak ?? 0}</p>
          <p className="text-xs text-muted-foreground">Current Streak</p>
        </div>
        <div className="card-journal p-4">
          <Trophy className="h-5 w-5 text-mood-happy mb-2" />
          <p className="text-2xl font-bold">{streak?.longest_streak ?? 0}</p>
          <p className="text-xs text-muted-foreground">Longest Streak</p>
        </div>
        <div className="card-journal p-4">
          <BarChart3 className="h-5 w-5 text-primary mb-2" />
          <p className="text-2xl font-bold">{entries.length}</p>
          <p className="text-xs text-muted-foreground">Total Entries</p>
        </div>
        <div className="card-journal p-4">
          <Activity className="h-5 w-5 text-mood-hopeful mb-2" />
          {mostFrequentMood ? (
            <p className="text-lg font-bold">{MOOD_CONFIG[mostFrequentMood].emoji} {MOOD_CONFIG[mostFrequentMood].label}</p>
          ) : (
            <p className="text-sm text-muted-foreground">—</p>
          )}
          <p className="text-xs text-muted-foreground">Most Frequent</p>
        </div>
      </motion.div>

      {trendData.length > 0 && (
        <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="card-journal p-5">
          <h3 className="font-sans font-semibold mb-4">Mood Trend</h3>
          <div style={{ width: '100%', height: 200 }}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendData} margin={{ top: 5, right: 5, left: 5, bottom: 5 }}>
                <defs>
                  <linearGradient id="moodGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="hsl(203, 97%, 49%)" stopOpacity={0.3} />
                    <stop offset="100%" stopColor="hsl(203, 97%, 49%)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="date" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis hide domain={[0, 100]} />
                <Tooltip contentStyle={{ borderRadius: '12px', border: '1px solid hsl(216, 30%, 90%)', boxShadow: '0 4px 24px -4px rgba(0,0,0,0.08)', fontSize: '12px' }} />
                <Area type="monotone" dataKey="score" stroke="hsl(203, 97%, 49%)" strokeWidth={2.5} fill="url(#moodGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </motion.div>
      )}

      {pieData.length > 0 && (
        <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }} className="card-journal p-5">
          <h3 className="font-sans font-semibold mb-4">Mood Distribution</h3>
          <div className="flex items-center gap-4">
            <ResponsiveContainer width={140} height={140}>
              <PieChart>
                <Pie data={pieData} cx="50%" cy="50%" innerRadius={35} outerRadius={60} paddingAngle={4} dataKey="value">
                  {pieData.map((entry, i) => <Cell key={i} fill={entry.color} />)}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
            <div className="flex-1 space-y-2">
              {pieData.map(d => (
                <div key={d.name} className="flex items-center gap-2 text-sm">
                  <div className="w-3 h-3 rounded-full" style={{ backgroundColor: d.color }} />
                  <span>{d.name}</span>
                  <span className="ml-auto text-muted-foreground">{d.value}</span>
                </div>
              ))}
            </div>
          </div>
        </motion.div>
      )}
    </div>
  );
}
