import { useState } from 'react';
import { motion } from 'framer-motion';
import { Brain, RefreshCw, Sparkles, TrendingUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { invokeFunction } from '@/lib/invokeFunction';
import { useQuery } from '@tanstack/react-query';
import { MoodBadge } from './MoodBadge';
import type { Mood } from '@/types/journal';

interface ReflectionData {
  summary: string;
  hasEntries: boolean;
  stats?: {
    totalEntries: number;
    dominantMood: string;
    avgSentiment: number;
    moodBreakdown: Record<string, number>;
  };
}

export function WeeklyReflection() {
  const [isRefreshing, setIsRefreshing] = useState(false);

  const { data, isLoading, error, refetch } = useQuery<ReflectionData>({
    queryKey: ['weekly-reflection'],
    queryFn: async () => {
      const { data, error } = await invokeFunction('weekly-reflection');
      if (error) throw error;
      return data;
    },
    staleTime: 1000 * 60 * 60, // Cache for 1 hour
    retry: 1,
  });

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await refetch();
    setIsRefreshing(false);
  };

  if (isLoading) {
    return (
      <div className="card-journal p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Skeleton className="h-5 w-5 rounded-full" />
          <Skeleton className="h-5 w-32" />
        </div>
        <Skeleton className="h-16 w-full" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="card-journal p-5">
        <p className="text-sm text-muted-foreground">Unable to load weekly reflection.</p>
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      className="relative overflow-hidden rounded-2xl bg-primary/10 border border-border/50 p-5 shadow-soft"
    >
      {/* Decorative background */}
      <div className="absolute top-0 right-0 w-32 h-32 bg-primary/5 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2" />
      
      <div className="relative">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-primary/10">
              <Brain className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h3 className="font-sans font-semibold text-sm">Weekly Reflection</h3>
              <p className="text-[11px] text-muted-foreground">AI-powered emotional summary</p>
            </div>
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={handleRefresh}
            disabled={isRefreshing}
          >
            <RefreshCw className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`} />
          </Button>
        </div>

        <div className="space-y-4">
          <div className="flex items-start gap-2">
            <Sparkles className="h-4 w-4 text-primary mt-0.5 shrink-0" />
            <p className="text-sm leading-relaxed">{data?.summary}</p>
          </div>

          {data?.hasEntries && data?.stats && (
            <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-border/50">
              <div className="flex items-center gap-1.5">
                <TrendingUp className="h-3.5 w-3.5 text-muted-foreground" />
                <span className="text-xs text-muted-foreground">
                  {data.stats.totalEntries} entries
                </span>
              </div>
              {data.stats.dominantMood && (
                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-muted-foreground">Dominant:</span>
                  <MoodBadge mood={data.stats.dominantMood as Mood} />
                </div>
              )}
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-muted-foreground">Sentiment:</span>
                <span className={`text-xs font-medium ${
                  data.stats.avgSentiment > 0.2 ? 'text-mood-happy' :
                  data.stats.avgSentiment < -0.2 ? 'text-mood-sad' : 'text-muted-foreground'
                }`}>
                  {data.stats.avgSentiment > 0.2 ? 'Positive' :
                   data.stats.avgSentiment < -0.2 ? 'Challenging' : 'Balanced'}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}
