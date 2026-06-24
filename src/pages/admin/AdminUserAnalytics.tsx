import { useParams, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { MOOD_COLORS, type Mood, MOOD_CONFIG } from '@/types/journal';
import { ArrowLeft, Flame, Trophy, BarChart3, Activity, Calendar, FileText } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';

export default function AdminUserAnalytics() {
  const { userId } = useParams<{ userId: string }>();
  const navigate = useNavigate();

  const { data: profile } = useQuery({
    queryKey: ['admin-user-profile', userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('user_id', userId!)
        .single();
      if (error) throw error;
      return data;
    },
    enabled: !!userId,
  });

  const { data: entries = [] } = useQuery({
    queryKey: ['admin-user-entries', userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('journal_entries')
        .select(`*, mood_analysis_results(*)`)
        .eq('user_id', userId!)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!userId,
  });

  const { data: streak } = useQuery({
    queryKey: ['admin-user-streak', userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('streaks')
        .select('*')
        .eq('user_id', userId!)
        .single();
      if (error) throw error;
      return data;
    },
    enabled: !!userId,
  });

  // Compute mood distribution
  const distribution: Record<string, number> = {};
  entries.forEach(e => {
    const analysis = Array.isArray(e.mood_analysis_results) ? e.mood_analysis_results[0] : e.mood_analysis_results;
    if (analysis?.primary_mood) {
      distribution[analysis.primary_mood] = (distribution[analysis.primary_mood] || 0) + 1;
    }
  });

  // Trend data
  const trendData = entries.slice().reverse().slice(-14).map(e => {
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

  // Risk analysis
  const riskEntries = entries.filter(e => {
    const analysis = Array.isArray(e.mood_analysis_results) ? e.mood_analysis_results[0] : e.mood_analysis_results;
    return analysis?.risk_level === 'high' || analysis?.risk_level === 'critical';
  });

  return (
    <div className="space-y-6">
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-4">
        <Button variant="ghost" size="icon" onClick={() => navigate('/admin/users')}>
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div className="min-w-0">
          <h1 className="text-lg sm:text-xl font-sans font-semibold truncate">{profile?.full_name || 'User'} Analytics</h1>
          <p className="text-sm text-muted-foreground truncate">{profile?.email}</p>
        </div>
      </motion.div>

      <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="card-journal p-3 sm:p-4">
          <Flame className="h-4 sm:h-5 w-4 sm:w-5 text-mood-anxious mb-2" />
          <p className="text-xl sm:text-2xl font-bold">{streak?.current_streak ?? 0}</p>
          <p className="text-xs text-muted-foreground">Current Streak</p>
        </div>
        <div className="card-journal p-3 sm:p-4">
          <Trophy className="h-4 sm:h-5 w-4 sm:w-5 text-mood-happy mb-2" />
          <p className="text-xl sm:text-2xl font-bold">{streak?.longest_streak ?? 0}</p>
          <p className="text-xs text-muted-foreground">Longest Streak</p>
        </div>
        <div className="card-journal p-3 sm:p-4">
          <BarChart3 className="h-4 sm:h-5 w-4 sm:w-5 text-primary mb-2" />
          <p className="text-xl sm:text-2xl font-bold">{entries.length}</p>
          <p className="text-xs text-muted-foreground">Total Entries</p>
        </div>
        <div className="card-journal p-3 sm:p-4">
          <Activity className="h-4 sm:h-5 w-4 sm:w-5 text-mood-hopeful mb-2" />
          {mostFrequentMood ? (
            <p className="text-sm sm:text-lg font-bold">{MOOD_CONFIG[mostFrequentMood].emoji} {MOOD_CONFIG[mostFrequentMood].label}</p>
          ) : (
            <p className="text-sm text-muted-foreground">—</p>
          )}
          <p className="text-xs text-muted-foreground">Most Frequent</p>
        </div>
      </motion.div>

      {riskEntries.length > 0 && (
        <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }} className="card-journal p-4 sm:p-5 border-destructive/30">
          <h3 className="font-sans font-semibold text-destructive mb-3 text-sm sm:text-base">⚠️ High Risk Entries ({riskEntries.length})</h3>
          <div className="space-y-2">
            {riskEntries.slice(0, 5).map(entry => {
              const analysis = Array.isArray(entry.mood_analysis_results) ? entry.mood_analysis_results[0] : entry.mood_analysis_results;
              return (
                <div key={entry.id} className="p-3 bg-destructive/5 rounded-lg">
                  <div className="flex items-start justify-between gap-2 mb-1">
                    <p className="text-xs text-muted-foreground flex items-center gap-1">
                      <Calendar className="h-3 w-3" />
                      {new Date(entry.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                    </p>
                    <span className={`text-xs px-2 py-0.5 rounded-full shrink-0 ${analysis?.risk_level === 'critical' ? 'bg-destructive text-destructive-foreground' : 'bg-destructive/20 text-destructive'}`}>
                      {analysis?.risk_level}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-foreground line-clamp-3">{entry.content}</p>
                </div>
              );
            })}
          </div>
        </motion.div>
      )}

      <div className="grid lg:grid-cols-2 gap-4">
        {trendData.length > 0 && (
          <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="card-journal p-4 sm:p-5">
            <h3 className="font-sans font-semibold mb-4 text-sm sm:text-base">Mood Trend (Last 14 entries)</h3>
            <ResponsiveContainer width="100%" height={180}>
              <AreaChart data={trendData}>
                <defs>
                  <linearGradient id="moodGradAdmin" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="hsl(203, 97%, 49%)" stopOpacity={0.3} />
                    <stop offset="100%" stopColor="hsl(203, 97%, 49%)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="date" tick={{ fontSize: 9 }} axisLine={false} tickLine={false} interval="preserveStartEnd" />
                <YAxis hide domain={[0, 100]} />
                <Tooltip contentStyle={{ borderRadius: '12px', border: '1px solid hsl(var(--border))', fontSize: '12px' }} />
                <Area type="monotone" dataKey="score" stroke="hsl(203, 97%, 49%)" strokeWidth={2.5} fill="url(#moodGradAdmin)" />
              </AreaChart>
            </ResponsiveContainer>
          </motion.div>
        )}

        {pieData.length > 0 && (
          <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }} className="card-journal p-4 sm:p-5">
            <h3 className="font-sans font-semibold mb-4 text-sm sm:text-base">Mood Distribution</h3>
            <div className="flex items-center gap-4">
              <ResponsiveContainer width={100} height={100} className="shrink-0">
                <PieChart>
                  <Pie data={pieData} cx="50%" cy="50%" innerRadius={25} outerRadius={45} paddingAngle={4} dataKey="value">
                    {pieData.map((entry, i) => <Cell key={i} fill={entry.color} />)}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
              <div className="flex-1 space-y-1.5 min-w-0">
                {pieData.slice(0, 5).map(d => (
                  <div key={d.name} className="flex items-center gap-2 text-xs">
                    <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: d.color }} />
                    <span className="truncate">{d.name}</span>
                    <span className="ml-auto text-muted-foreground">{d.value}</span>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </div>

      <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }} className="card-journal p-4 sm:p-5">
        <h3 className="font-sans font-semibold mb-4 flex items-center gap-2 text-sm sm:text-base">
          <FileText className="h-4 w-4" /> Recent Entries
        </h3>
        <div className="space-y-3">
          {entries.slice(0, 10).map(entry => {
            const analysis = Array.isArray(entry.mood_analysis_results) ? entry.mood_analysis_results[0] : entry.mood_analysis_results;
            return (
              <div key={entry.id} className="p-3 bg-muted/30 rounded-lg">
                <div className="flex items-start justify-between gap-2 mb-2">
                  <p className="text-xs text-muted-foreground flex items-center gap-1">
                    <Calendar className="h-3 w-3" />
                    {new Date(entry.created_at).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}
                  </p>
                  {analysis?.primary_mood && (
                    <span className="text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary shrink-0">
                      {MOOD_CONFIG[analysis.primary_mood as Mood]?.label || analysis.primary_mood}
                    </span>
                  )}
                </div>
                <p className="text-xs sm:text-sm text-foreground line-clamp-3">{entry.content}</p>
              </div>
            );
          })}
          {entries.length === 0 && (
            <p className="text-center text-muted-foreground py-8 text-sm">No journal entries yet</p>
          )}
        </div>
      </motion.div>
    </div>
  );
}
