import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { Sparkles, Flame, Smile, TrendingUp, PenLine } from 'lucide-react';
import { useJournalEntries, useStreak } from '@/hooks/useSupabase';
import { useAuth } from '@/hooks/useAuth';
import { MoodBadge } from '@/components/MoodBadge';
import { WeeklyReflection } from '@/components/WeeklyReflection';
import { Button } from '@/components/ui/button';
import type { Mood } from '@/types/journal';

export default function Dashboard() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { data: entries = [] } = useJournalEntries();
  const { data: streak } = useStreak();

  const latestAnalysis = entries[0]?.mood_analysis_results?.[0] ?? entries[0]?.mood_analysis_results;
  const latestMood = latestAnalysis?.primary_mood as Mood | undefined;
  const latestQuote = latestAnalysis?.quote;
  const displayName = user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'Friend';

  return (
    <div className="pt-8 space-y-6">
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex items-center justify-between">
        <div className="space-y-1">
          <p className="text-muted-foreground text-sm">Welcome back,</p>
          <h1 className="text-2xl font-sans font-semibold">{displayName} 👋</h1>
        </div>
        <Button onClick={() => navigate('/journal/new')} className="gradient-primary border-0 shadow-glow gap-1.5">
          <PenLine className="h-4 w-4" /> New Entry
        </Button>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="gradient-primary rounded-2xl p-6 text-primary-foreground cursor-pointer"
        onClick={() => navigate('/journal/new')}
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-sans font-semibold text-lg">Write Today's Journal</h2>
            <p className="text-primary-foreground/80 text-sm mt-1">How are you feeling right now?</p>
          </div>
          <Sparkles className="h-8 w-8 opacity-80" />
        </div>
      </motion.div>

      <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="grid grid-cols-3 gap-3">
        <div className="card-journal p-4 text-center">
          <Flame className="h-5 w-5 text-mood-anxious mx-auto mb-1" />
          <p className="text-xl font-bold">{streak?.current_streak ?? 0}</p>
          <p className="text-[11px] text-muted-foreground">Day Streak</p>
        </div>
        <div className="card-journal p-4 text-center">
          <Smile className="h-5 w-5 text-primary mx-auto mb-1" />
          {latestMood ? <MoodBadge mood={latestMood} /> : <p className="text-sm text-muted-foreground">—</p>}
          <p className="text-[11px] text-muted-foreground mt-1">Latest Mood</p>
        </div>
        <div className="card-journal p-4 text-center">
          <TrendingUp className="h-5 w-5 text-mood-hopeful mx-auto mb-1" />
          <p className="text-xl font-bold">{entries.length}</p>
          <p className="text-[11px] text-muted-foreground">Entries</p>
        </div>
      </motion.div>

      <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}>
        <WeeklyReflection />
      </motion.div>


      <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 }}>
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-sans font-semibold">Recent Entries</h3>
          <Button variant="ghost" size="sm" onClick={() => navigate('/history')} className="text-primary text-xs">View All</Button>
        </div>
        {entries.length === 0 ? (
          <div className="card-journal p-8 text-center">
            <p className="text-muted-foreground text-sm">No entries yet. Start journaling!</p>
          </div>
        ) : (
          <div className="space-y-3">
            {entries.slice(0, 3).map((entry) => {
              const analysis = Array.isArray(entry.mood_analysis_results) ? entry.mood_analysis_results[0] : entry.mood_analysis_results;
              return (
                <div key={entry.id} className="card-journal p-4 cursor-pointer" onClick={() => navigate(`/journal/${entry.id}`)}>
                  <p className="text-sm line-clamp-2">{entry.content}</p>
                  <div className="flex items-center gap-2 mt-2">
                    <span className="text-[11px] text-muted-foreground">
                      {new Date(entry.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                    </span>
                    {analysis?.primary_mood && <MoodBadge mood={analysis.primary_mood as Mood} />}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </motion.div>
    </div>
  );
}
