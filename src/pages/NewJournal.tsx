import { useState } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { ImagePlus, Sparkles, X, MessageCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';
import { useCreateJournalEntry, useUpdateStreak } from '@/hooks/useSupabase';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { invokeFunction } from '@/lib/invokeFunction';
import { createClinicalCrisisAlert, checkAiAssessmentRecommendations } from '@/lib/clinicalAlerts';
import { buildJournalCrisisSummary } from '@/lib/crisisAlertSummaries';
import { WellnessPageFrame } from '@/components/patient/WellnessPageFrame';

export default function NewJournal() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [content, setContent] = useState('');
  const [imageFiles, setImageFiles] = useState<File[]>([]);
  const [imagePreviews, setImagePreviews] = useState<string[]>([]);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const createEntry = useCreateJournalEntry();
  const updateStreak = useUpdateStreak();

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    files.forEach((file) => {
      setImageFiles((prev) => [...prev, file]);
      const reader = new FileReader();
      reader.onload = (ev) => setImagePreviews((prev) => [...prev, ev.target?.result as string]);
      reader.readAsDataURL(file);
    });
  };

  const removeImage = (index: number) => {
    setImageFiles((prev) => prev.filter((_, i) => i !== index));
    setImagePreviews((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSaveAndAnalyze = async () => {
    if (!content.trim()) {
      toast.error('Write something before saving');
      return;
    }
    setIsAnalyzing(true);
    try {
      const entry = await createEntry.mutateAsync({ content });

      const uploadImages = async () => {
        const imageUrls: string[] = [];
        await Promise.all(
          imageFiles.map(async (file) => {
            const filePath = `${user!.id}/${entry.id}/${Date.now()}-${file.name}`;
            const { error: uploadError } = await supabase.storage.from('journal-images').upload(filePath, file);
            if (uploadError) return;
            const { data: urlData } = supabase.storage.from('journal-images').getPublicUrl(filePath);
            imageUrls.push(urlData.publicUrl);
            await supabase.from('journal_images').insert({ journal_entry_id: entry.id, image_url: urlData.publicUrl });
          }),
        );
        return imageUrls;
      };

      const pendingImageHints = imageFiles.length > 0 ? Array.from({ length: imageFiles.length }, () => 'attached') : [];

      const [imageUrls, , analysisResult, patientResult] = await Promise.all([
        uploadImages(),
        updateStreak.mutateAsync(),
        invokeFunction('analyze-mood', { body: { content, imageUrls: pendingImageHints } }),
        supabase.from('patients').select('id').eq('user_id', user!.id).maybeSingle(),
      ]);

      const { data: analysisData, error: fnError } = analysisResult;
      const patientRecord = patientResult.data;

      if (fnError || !analysisData) {
        toast.error('AI analysis failed — entry saved without analysis');
        navigate(`/journal/${entry.id}`);
        return;
      }

      await supabase.from('mood_analysis_results').insert({
        journal_entry_id: entry.id,
        primary_mood: analysisData.primary_mood,
        confidence: analysisData.confidence,
        intensity: analysisData.intensity,
        risk_level: analysisData.risk_level,
        sentiment_score: analysisData.sentiment_score,
        recommendation: Array.isArray(analysisData.recommendations)
          ? analysisData.recommendations.join('|||')
          : (analysisData.recommendation || ''),
        quote: analysisData.quote,
        ai_summary: null,
        secondary_cues: analysisData.secondary_cues,
        image_category: analysisData.image_category || null,
      });

      if (analysisData.entry_category) {
        await supabase.from('journal_entries').update({ category: analysisData.entry_category }).eq('id', entry.id);
      }

      if (patientRecord?.id) {
        await supabase.from('journal_entries').update({ patient_id: patientRecord.id }).eq('id', entry.id);
      }

      if (analysisData.risk_level === 'critical' || analysisData.risk_level === 'high') {
        const alertSummary = buildJournalCrisisSummary({
          riskLevel: analysisData.risk_level,
          primaryMood: analysisData.primary_mood,
          riskReason: analysisData.risk_reason,
          secondaryCues: analysisData.secondary_cues,
          contentSnippet: content.trim(),
        });
        await createClinicalCrisisAlert({
          userId: user!.id,
          journalEntryId: entry.id,
          riskLevel: analysisData.risk_level,
          primaryMood: analysisData.primary_mood,
          summary: alertSummary,
        });
        toast.warning("If you're in crisis: Kaan Pete Roi 01779-554391 · Emergency 999", { duration: 10000 });
      }

      if (patientRecord?.id) void checkAiAssessmentRecommendations(patientRecord.id);

      toast.success('Journal saved & analyzed!');
      navigate(`/journal/${entry.id}`);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to save journal');
    } finally {
      setIsAnalyzing(false);
    }
  };

  return (
    <WellnessPageFrame title="New Entry" subtitle="Write a journal entry, or choose an option below.">
      <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }}>
        <Textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Start writing… How are you feeling? What happened today?"
          className="min-h-[240px] text-base leading-relaxed resize-none rounded-2xl border-border/50 bg-card shadow-soft p-5 w-full"
        />
      </motion.div>

      {imagePreviews.length > 0 && (
        <div className="flex gap-3 flex-wrap">
          {imagePreviews.map((img, i) => (
            <div key={i} className="relative w-20 h-20 rounded-xl overflow-hidden shadow-soft">
              <img src={img} alt="Attached" className="w-full h-full object-cover" />
              <button type="button" onClick={() => removeImage(i)} className="absolute top-1 right-1 bg-foreground/60 rounded-full p-0.5">
                <X className="h-3 w-3 text-primary-foreground" />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-3">
        <label className="flex-1">
          <input type="file" accept="image/*" multiple onChange={handleImageUpload} className="hidden" />
          <Button variant="outline" className="w-full h-12" asChild>
            <span><ImagePlus className="h-4 w-4 mr-2 inline" />Add Image</span>
          </Button>
        </label>
        <Button className="flex-1 h-12 nexus-btn-primary border-0" onClick={handleSaveAndAnalyze} disabled={isAnalyzing}>
          <Sparkles className="h-4 w-4 mr-2" />
          {isAnalyzing ? 'Analyzing…' : 'Save & Analyze'}
        </Button>
      </div>

      <button
        type="button"
        onClick={() => navigate('/patient/ai-chat')}
        className="w-full rounded-2xl border border-border/50 bg-card p-4 text-left hover:border-primary/30 transition-colors"
      >
        <MessageCircle className="h-5 w-5 text-primary mb-2" />
        <p className="font-medium text-sm">Talk to AI instead</p>
        <p className="text-xs text-muted-foreground mt-1">Light supportive chat — not saved as a journal</p>
      </button>

      <p className="text-xs text-center text-muted-foreground">
        Your journal is private. AI analysis helps understand your emotions.
      </p>
    </WellnessPageFrame>
  );
}
