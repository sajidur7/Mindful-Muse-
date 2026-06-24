import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useJournalEntries } from '@/hooks/useSupabase';
import { MoodBadge } from '@/components/MoodBadge';
import type { Mood } from '@/types/journal';
import { WellnessPageFrame } from '@/components/patient/WellnessPageFrame';
import { MMCard, MMCardBody, MMEmptyState } from '@/components/design/MMPageHeader';
import { cn } from '@/lib/utils';
import {
  Plane, BookOpen, Briefcase, Heart, Users, Sparkles, Palette,
  UtensilsCrossed, Dumbbell, Trees, Film, Sun, DollarSign, Home,
  MessageCircle, MoreHorizontal, Filter, ChevronRight,
} from 'lucide-react';

const CATEGORIES = [
  { value: 'travel', label: 'Travel', icon: Plane },
  { value: 'education', label: 'Education', icon: BookOpen },
  { value: 'work', label: 'Work', icon: Briefcase },
  { value: 'health', label: 'Health', icon: Heart },
  { value: 'relationships', label: 'Relationships', icon: Users },
  { value: 'personal_growth', label: 'Growth', icon: Sparkles },
  { value: 'creativity', label: 'Creativity', icon: Palette },
  { value: 'food', label: 'Food', icon: UtensilsCrossed },
  { value: 'fitness', label: 'Fitness', icon: Dumbbell },
  { value: 'nature', label: 'Nature', icon: Trees },
  { value: 'entertainment', label: 'Fun', icon: Film },
  { value: 'spirituality', label: 'Spirituality', icon: Sun },
  { value: 'finance', label: 'Finance', icon: DollarSign },
  { value: 'family', label: 'Family', icon: Home },
  { value: 'social', label: 'Social', icon: MessageCircle },
  { value: 'other', label: 'Other', icon: MoreHorizontal },
] as const;

type JournalEntry = {
  id: string;
  content: string;
  category: string | null;
  created_at: string;
  mood_analysis_results?: { primary_mood?: string; sentiment_score?: number } | { primary_mood?: string; sentiment_score?: number }[];
  journal_images?: { image_url: string }[];
};

const entryCardClass = cn(
  'overflow-hidden cursor-pointer transition-all duration-200 shadow-cu-card',
  'hover:shadow-cu-lg hover:border-primary/25 hover:bg-cu-paper/40',
  'active:scale-[0.995] active:shadow-cu-sm',
  'group-focus-visible:border-primary/30 group-focus-visible:ring-2 group-focus-visible:ring-primary/20',
);

function JournalHistoryCard({ entry }: { entry: JournalEntry }) {
  const analysis = Array.isArray(entry.mood_analysis_results)
    ? entry.mood_analysis_results[0]
    : entry.mood_analysis_results;
  const images = Array.isArray(entry.journal_images) ? entry.journal_images : [];
  const CategoryIcon = CATEGORIES.find((c) => c.value === entry.category)?.icon;

  return (
    <Link
      to={`/journal/${entry.id}`}
      className="block no-underline text-inherit group rounded-card focus-visible:outline-none"
      aria-label={`View journal entry from ${new Date(entry.created_at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`}
    >
      <MMCard className={entryCardClass}>
        <MMCardBody className="p-5">
          <div className="flex items-start gap-3">
            <div className="flex-1 min-w-0">
              <p className="text-[15px] leading-relaxed text-cu-ink line-clamp-3 group-hover:text-cu-carbon transition-colors">
                {entry.content}
              </p>
              <div className="flex items-center gap-2 mt-3 flex-wrap">
                {analysis?.primary_mood && <MoodBadge mood={analysis.primary_mood as Mood} />}
                {entry.category && CategoryIcon && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-accent text-accent-foreground text-[11px] font-medium">
                    <CategoryIcon className="h-3 w-3" />
                    {CATEGORIES.find((c) => c.value === entry.category)?.label}
                  </span>
                )}
                {analysis?.sentiment_score != null && (
                  <span className="text-[11px] text-muted-foreground tabular-nums">
                    {Number(analysis.sentiment_score) > 0 ? '+' : ''}
                    {Number(analysis.sentiment_score).toFixed(2)}
                  </span>
                )}
                <span className="text-[11px] text-muted-foreground">
                  {new Date(entry.created_at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {images.length > 0 && (
                <div className="w-14 h-14 rounded-xl overflow-hidden border border-cu-cloud">
                  <img src={images[0].image_url} alt="" className="w-full h-full object-cover" />
                </div>
              )}
              <ChevronRight className="h-4 w-4 text-muted-foreground/60 group-hover:text-primary group-hover:translate-x-0.5 transition-all" />
            </div>
          </div>
        </MMCardBody>
      </MMCard>
    </Link>
  );
}

export default function History() {
  const { data: entries = [], isLoading } = useJournalEntries();
  const [activeCategory, setActiveCategory] = useState<string | null>(null);

  const filtered = activeCategory
    ? entries.filter((e: JournalEntry) => e.category === activeCategory)
    : entries;

  const usedCategories = new Set(entries.map((e: JournalEntry) => e.category).filter(Boolean));

  const grouped: Record<string, JournalEntry[]> = {};
  filtered.forEach((entry: JournalEntry) => {
    const date = new Date(entry.created_at).toLocaleDateString('en-US', {
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    });
    if (!grouped[date]) grouped[date] = [];
    grouped[date].push(entry);
  });

  return (
    <WellnessPageFrame title="Journal History" subtitle="Your emotional journey">
      {usedCategories.size > 0 && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}>
          <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-hide">
            <button
              type="button"
              onClick={() => setActiveCategory(null)}
              className={cn(
                'flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors',
                activeCategory === null
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-muted text-muted-foreground hover:bg-muted/80',
              )}
            >
              <Filter className="h-3 w-3" />
              All
            </button>
            {CATEGORIES.filter((c) => usedCategories.has(c.value)).map((cat) => {
              const Icon = cat.icon;
              return (
                <button
                  key={cat.value}
                  type="button"
                  onClick={() => setActiveCategory(activeCategory === cat.value ? null : cat.value)}
                  className={cn(
                    'flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors',
                    activeCategory === cat.value
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-muted text-muted-foreground hover:bg-muted/80',
                  )}
                >
                  <Icon className="h-3 w-3" />
                  {cat.label}
                </button>
              );
            })}
          </div>
        </motion.div>
      )}

      {isLoading ? (
        <div className="flex justify-center py-12">
          <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        </div>
      ) : entries.length === 0 ? (
        <MMCard className="shadow-cu-card">
          <MMEmptyState message="No entries yet" hint="Write your first journal to start tracking your journey." />
        </MMCard>
      ) : filtered.length === 0 ? (
        <MMCard className="shadow-cu-card">
          <MMEmptyState message="No entries in this category" hint="Try a different filter or write a new entry." />
        </MMCard>
      ) : (
        Object.entries(grouped).map(([date, dayEntries], groupIdx) => (
          <motion.div
            key={date}
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: groupIdx * 0.1 }}
          >
            <h3 className="text-xs font-semibold text-muted-foreground mb-3 uppercase tracking-wider">{date}</h3>
            <div className="space-y-3">
              {dayEntries.map((entry) => (
                <JournalHistoryCard key={entry.id} entry={entry} />
              ))}
            </div>
          </motion.div>
        ))
      )}
    </WellnessPageFrame>
  );
}
