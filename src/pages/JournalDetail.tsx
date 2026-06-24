import { useParams, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Shield, Trash2, Waves, Wind, Heart, Music, Footprints, BookOpen, Smile, Sun, Coffee } from 'lucide-react';
import { useJournalEntry, useDeleteJournalEntry, useSaveQuote } from '@/hooks/useSupabase';
import { MoodBadge } from '@/components/MoodBadge';
import { GiftBoxQuote } from '@/components/GiftBoxQuote';
import { Progress } from '@/components/ui/progress';
import { toast } from 'sonner';
import type { Mood } from '@/types/journal';
import { PatientLayout } from '@/layouts/PatientLayout';

const recommendationIcons = [Footprints, Wind, Heart, Music, BookOpen, Waves, Smile, Sun, Coffee];

function getRecommendationIcon(index: number) {
  const Icon = recommendationIcons[index % recommendationIcons.length];
  return <Icon className="h-4 w-4 text-primary flex-shrink-0 mt-0.5" />;
}

function parseRecommendations(rec: string | null): string[] {
  if (!rec) return [];
  if (rec.includes('|||')) return rec.split('|||').filter(Boolean);
  const numbered = rec.match(/\d+\.\s+[^.]+/g);
  if (numbered && numbered.length > 1) return numbered.map(s => s.replace(/^\d+\.\s+/, '').trim());
  return [rec];
}

export default function JournalDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data: entry, isLoading } = useJournalEntry(id || '');
  const deleteEntry = useDeleteJournalEntry();
  const saveQuote = useSaveQuote();

  const handleDelete = async () => {
    if (!entry || !confirm('Delete this entry?')) return;
    await deleteEntry.mutateAsync(entry.id);
    toast.success('Entry deleted');
    navigate('/history');
  };

  if (isLoading) {
    return (
      <PatientLayout title="Journal Entry" backTo="/history">
        <div className="max-w-2xl mx-auto pt-8 flex justify-center">
          <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        </div>
      </PatientLayout>
    );
  }

  if (!entry) {
    return (
      <PatientLayout title="Journal Entry" backTo="/history">
        <div className="max-w-2xl mx-auto pt-8 text-center text-muted-foreground">Entry not found</div>
      </PatientLayout>
    );
  }

  const entryDateLabel = new Date(entry.created_at).toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });

  const deleteAction = (
    <button
      type="button"
      onClick={handleDelete}
      className="p-2 rounded-btn text-cu-slate hover:bg-destructive/10 hover:text-destructive bg-transparent border-0 cursor-pointer transition-colors"
      aria-label="Delete entry"
    >
      <Trash2 className="h-4 w-4" />
    </button>
  );

  const analysis = Array.isArray(entry.mood_analysis_results) ? entry.mood_analysis_results[0] : entry.mood_analysis_results;
  const images = Array.isArray(entry.journal_images) ? entry.journal_images : [];
  const recommendations = analysis ? parseRecommendations(analysis.recommendation) : [];

  const riskColorMap: Record<string, string> = {
    low: 'text-mood-hopeful',
    medium: 'text-mood-anxious',
    high: 'text-mood-angry',
    critical: 'text-destructive',
  };

  const handleSaveQuote = async () => {
    if (!analysis?.quote) return;
    await saveQuote.mutateAsync({ quote_text: analysis.quote, source_mood: analysis.primary_mood });
    toast.success('Quote saved!');
  };

  return (
    <PatientLayout title={entryDateLabel} backTo="/history" headerActions={deleteAction}>
      <div className="max-w-2xl mx-auto w-full space-y-6">
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="card-journal p-5">
        <p className="text-base leading-relaxed">{entry.content}</p>
      </motion.div>

      {images.length > 0 && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }} className="flex gap-3 overflow-x-auto pb-2">
          {images.map((img) => (
            <img key={img.id} src={img.image_url} alt="" className="w-40 h-40 rounded-xl object-cover flex-shrink-0 shadow-soft" />
          ))}
        </motion.div>
      )}

      {analysis && (
        <>
          {/* Gift Box Quote - First thing after analysis */}
          {analysis.quote && (
            <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.1, type: 'spring' }}>
              <GiftBoxQuote quote={analysis.quote} onSaveQuote={handleSaveQuote} />
            </motion.div>
          )}

          {/* Mood Analysis Card */}
          <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
            <h3 className="font-sans font-semibold mb-3">Mood Analysis</h3>
            <div className="card-journal p-5 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Primary Mood</span>
                <MoodBadge mood={analysis.primary_mood as Mood} size="md" />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-sm text-muted-foreground">AI Confidence</span>
                  <span className="text-sm font-medium">{analysis.confidence}%</span>
                </div>
                <Progress value={Number(analysis.confidence)} className="h-2" />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Mood Intensity</span>
                <span className="text-sm font-medium">{analysis.intensity}/10</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Risk Level</span>
                <span className={`text-sm font-medium capitalize ${riskColorMap[analysis.risk_level] || ''}`}>
                  <Shield className="h-3.5 w-3.5 inline mr-1" />{analysis.risk_level}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Sentiment</span>
                <span className="text-sm font-medium">
                  {Number(analysis.sentiment_score) > 0 ? '+' : ''}{Number(analysis.sentiment_score).toFixed(2)}
                </span>
              </div>
              {analysis.secondary_cues && analysis.secondary_cues.length > 0 && (
                <div>
                  <span className="text-sm text-muted-foreground">Emotional Cues</span>
                  <div className="flex gap-2 mt-1.5 flex-wrap">
                    {analysis.secondary_cues.map((cue: string) => (
                      <span key={cue} className="px-2.5 py-0.5 rounded-full bg-accent text-accent-foreground text-xs">{cue}</span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </motion.div>

          {/* Recommendations as List with Icons */}
          {recommendations.length > 0 && (
            <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}>
              <h3 className="font-sans font-semibold mb-3">Recommendations</h3>
              <div className="card-journal p-5 space-y-3">
                {recommendations.map((rec, i) => (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.35 + i * 0.08 }}
                    className="flex items-start gap-3 p-3 rounded-xl bg-accent/50 hover:bg-accent transition-colors"
                  >
                    {getRecommendationIcon(i)}
                    <span className="text-sm leading-relaxed">{rec}</span>
                  </motion.div>
                ))}
              </div>
            </motion.div>
          )}
        </>
      )}
      </div>
    </PatientLayout>
  );
}
