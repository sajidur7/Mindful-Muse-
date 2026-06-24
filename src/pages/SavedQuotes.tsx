import { motion } from 'framer-motion';
import { Trash2, Quote } from 'lucide-react';
import { useSavedQuotes, useDeleteQuote } from '@/hooks/useSupabase';
import { MoodBadge } from '@/components/MoodBadge';
import { toast } from 'sonner';
import type { Mood } from '@/types/journal';
import { WellnessPageFrame } from '@/components/patient/WellnessPageFrame';

export default function SavedQuotes() {
  const { data: quotes = [], isLoading } = useSavedQuotes();
  const deleteQuote = useDeleteQuote();

  const handleDelete = async (id: string) => {
    await deleteQuote.mutateAsync(id);
    toast.success('Quote removed');
  };

  return (
    <WellnessPageFrame title="Saved Quotes" subtitle="Words that moved you">

      {isLoading ? (
        <div className="flex justify-center py-12"><div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" /></div>
      ) : quotes.length === 0 ? (
        <div className="card-journal p-8 text-center"><p className="text-muted-foreground text-sm">No saved quotes yet</p></div>
      ) : (
        <div className="space-y-3">
          {quotes.map((quote, i) => (
            <motion.div
              key={quote.id}
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.1 }}
              className="card-journal p-5"
            >
              <Quote className="h-5 w-5 text-primary/40 mb-2" />
              <p className="text-sm italic leading-relaxed">{quote.quote_text}</p>
              <div className="flex items-center justify-between mt-3">
                <div className="flex items-center gap-2">
                  {quote.source_mood && <MoodBadge mood={quote.source_mood as Mood} />}
                  <span className="text-[11px] text-muted-foreground">
                    {new Date(quote.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                  </span>
                </div>
                <button onClick={() => handleDelete(quote.id)} className="p-1.5 rounded-full hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </motion.div>
          ))}
        </div>
      )}
    </WellnessPageFrame>
  );
}
