import { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Textarea } from '@/components/ui/textarea';
import { PatientLayout } from '@/layouts/PatientLayout';
import { usePatientProfile } from '@/hooks/useClinical';
import {
  fetchPatientCheckInToday,
  PatientApiError,
  savePatientCheckIn,
  type CheckInAnalysisResult,
  type ClinicalCheckInPayload,
} from '@/lib/patientApi';
import {
  CHECKIN_SECTIONS,
  HOPELESS_OPTIONS,
  OVERALL_MOOD_OPTIONS,
  OVERWHELMED_OPTIONS,
  SELF_HARM_OPTIONS,
  SIGNIFICANT_EMOTIONS,
} from '@/lib/clinicalCheckInConstants';
import { cn } from '@/lib/utils';
import { CheckCircle2, ChevronLeft, ChevronRight, Sparkles } from 'lucide-react';

const DUPLICATE_MESSAGE =
  'Try again tomorrow, or use Journal to write about your mood.';

type FormState = Partial<ClinicalCheckInPayload>;

const INITIAL: FormState = {
  panic_today: false,
  avoided_activities: false,
  interacted_today: false,
};

function isDuplicateCheckInError(err: unknown): boolean {
  if (err instanceof PatientApiError) {
    return err.status === 409 || err.code === 'check_in_duplicate';
  }
  const message = err instanceof Error ? err.message : '';
  return /already completed|duplicate|once per day|try again tomorrow/i.test(message);
}

function showDuplicateToast(navigate: (path: string) => void) {
  toast.info(DUPLICATE_MESSAGE, {
    action: { label: 'Journal', onClick: () => navigate('/journal') },
  });
}

function ScaleButtons({
  min,
  max,
  value,
  onChange,
  labels,
}: {
  min: number;
  max: number;
  value?: number;
  onChange: (v: number) => void;
  labels?: Record<number, string>;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {Array.from({ length: max - min + 1 }, (_, i) => min + i).map((n) => (
        <button
          key={n}
          type="button"
          onClick={() => onChange(n)}
          className={cn(
            'min-w-[2.5rem] px-3 py-2.5 rounded-xl border text-[14px] font-semibold transition-all',
            value === n
              ? 'border-[var(--nx-primary)] bg-[rgba(83,71,206,0.12)] text-[var(--nx-primary)]'
              : 'border-slate-200 text-[var(--nx-muted)] hover:border-slate-300',
          )}
        >
          {labels?.[n] ?? n}
        </button>
      ))}
    </div>
  );
}

function YesNoToggle({
  value,
  onChange,
  yesLabel = 'Yes',
  noLabel = 'No',
}: {
  value?: boolean;
  onChange: (v: boolean) => void;
  yesLabel?: string;
  noLabel?: string;
}) {
  return (
    <div className="flex gap-2">
      {[true, false].map((v) => (
        <button
          key={String(v)}
          type="button"
          onClick={() => onChange(v)}
          className={cn(
            'flex-1 py-3 rounded-xl border text-[14px] font-medium transition-all',
            value === v
              ? 'border-[var(--nx-primary)] bg-[rgba(83,71,206,0.12)] text-[var(--nx-primary)]'
              : 'border-slate-200 text-[var(--nx-muted)]',
          )}
        >
          {v ? yesLabel : noLabel}
        </button>
      ))}
    </div>
  );
}

function OptionGrid({
  options,
  value,
  onChange,
}: {
  options: readonly string[];
  value?: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
      {options.map((opt) => (
        <button
          key={opt}
          type="button"
          onClick={() => onChange(opt)}
          className={cn(
            'py-3 px-4 rounded-xl border text-[14px] font-medium text-left transition-all',
            value === opt
              ? 'border-[var(--nx-primary)] bg-[rgba(83,71,206,0.12)] text-[var(--nx-primary)]'
              : 'border-slate-200 text-[var(--nx-ink)] hover:border-slate-300',
          )}
        >
          {opt}
        </button>
      ))}
    </div>
  );
}

function DeltaBadge({ value, label }: { value: number | null; label: string }) {
  if (value == null) return null;
  const up = value > 0;
  const down = value < 0;
  return (
    <span className={cn(
      'text-[12px] font-medium',
      up && label === 'Stress' ? 'text-amber-600' : '',
      down && label === 'Mood' ? 'text-amber-600' : '',
      up && label === 'Mood' ? 'text-emerald-600' : '',
      down && label === 'Stress' ? 'text-emerald-600' : '',
      !up && !down ? 'text-[var(--nx-muted)]' : '',
    )}>
      {up ? '↑' : down ? '↓' : '→'} {label} {up ? '+' : ''}{value}%
    </span>
  );
}

function ResultsCard({ analysis }: { analysis: CheckInAnalysisResult }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-2xl border border-[rgba(83,71,206,0.25)] bg-white p-6 shadow-sm space-y-5"
    >
      <div className="text-center">
        <p className="text-[13px] text-[var(--nx-muted)] uppercase tracking-wide font-medium">Daily Wellness Score</p>
        <p className="nexus-display text-[48px] text-[var(--nx-primary)] leading-none mt-1">
          {analysis.wellnessScore}
          <span className="text-[20px] text-[var(--nx-muted)]">/100</span>
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        {[
          { label: 'Mood', value: analysis.labels.mood },
          { label: 'Stress', value: analysis.labels.stress },
          { label: 'Sleep', value: analysis.labels.sleep },
          { label: 'Risk', value: analysis.labels.risk },
        ].map(({ label, value }) => (
          <div key={label} className="rounded-xl bg-[var(--nx-page)] p-3">
            <p className="text-[11px] text-[var(--nx-muted)] uppercase">{label}</p>
            <p className="text-[15px] font-semibold text-[var(--nx-ink)] mt-0.5">{value}</p>
          </div>
        ))}
      </div>

      {(analysis.deltas.mood != null || analysis.deltas.stress != null) && (
        <div className="flex flex-wrap gap-3 justify-center">
          <DeltaBadge value={analysis.deltas.mood} label="Mood" />
          <DeltaBadge value={analysis.deltas.stress} label="Stress" />
          <DeltaBadge value={analysis.deltas.sleep} label="Sleep" />
        </div>
      )}

      <div className="rounded-xl border border-slate-100 bg-[rgba(83,71,206,0.04)] p-4">
        <p className="text-[12px] font-semibold text-[var(--nx-primary)] uppercase tracking-wide mb-2">Recommendation</p>
        <p className="text-[14px] text-[var(--nx-ink)] leading-relaxed">{analysis.recommendation}</p>
      </div>
    </motion.div>
  );
}

export default function DailyCheckIn() {
  const { refresh } = usePatientProfile();
  const navigate = useNavigate();
  const [form, setForm] = useState<FormState>(INITIAL);
  const [section, setSection] = useState(1);
  const [showRiskSection, setShowRiskSection] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [alreadyCheckedIn, setAlreadyCheckedIn] = useState(false);
  const [analysis, setAnalysis] = useState<CheckInAnalysisResult | null>(null);

  const totalSections = showRiskSection ? 7 : 6;
  const sectionMeta = CHECKIN_SECTIONS.find((s) => s.id === section);

  useEffect(() => {
    fetchPatientCheckInToday()
      .then((data) => {
        if (data.completed) {
          setAlreadyCheckedIn(true);
          if (data.analysis) setAnalysis(data.analysis as CheckInAnalysisResult);
        }
        setShowRiskSection(data.showRiskSection);
      })
      .catch(() => undefined)
      .finally(() => setLoadingStatus(false));
  }, []);

  const set = <K extends keyof ClinicalCheckInPayload>(key: K, val: ClinicalCheckInPayload[K]) => {
    setForm((prev) => ({ ...prev, [key]: val }));
  };

  const sectionComplete = useMemo(() => {
    switch (section) {
      case 1:
        return Boolean(form.overall_mood && form.emotional_stability && form.overwhelmed_frequency);
      case 2:
        return form.anxiety != null && form.stress != null && form.panic_today != null;
      case 3:
        return form.hours_slept != null && form.sleep_quality != null;
      case 4:
        return form.energy != null && form.motivation != null && form.avoided_activities != null;
      case 5:
        return form.social_connected != null && form.interacted_today != null;
      case 6:
        return Boolean(form.significant_emotion);
      case 7:
        return Boolean(form.hopeless && form.isolated != null && form.self_harm_thoughts);
      default:
        return false;
    }
  }, [section, form]);

  const progress = Math.round(((section - 1) / totalSections) * 100);

  const validateAll = (): string | null => {
    if (!form.overall_mood || !form.emotional_stability || !form.overwhelmed_frequency) return 'Complete emotional state section.';
    if (form.anxiety == null || form.stress == null) return 'Complete anxiety & stress section.';
    if (form.hours_slept == null || form.sleep_quality == null) return 'Complete sleep section.';
    if (form.energy == null || form.motivation == null) return 'Complete energy section.';
    if (form.social_connected == null) return 'Complete social wellbeing section.';
    if (!form.significant_emotion) return 'Select your most significant emotion.';
    if (showRiskSection && (!form.hopeless || form.isolated == null || !form.self_harm_thoughts)) {
      return 'Complete the risk screening section.';
    }
    return null;
  };

  const submit = async () => {
    if (alreadyCheckedIn) {
      showDuplicateToast(navigate);
      return;
    }
    const err = validateAll();
    if (err) {
      toast.error(err);
      return;
    }

    setSubmitting(true);
    try {
      const payload: ClinicalCheckInPayload = {
        overall_mood: form.overall_mood!,
        emotional_stability: form.emotional_stability!,
        overwhelmed_frequency: form.overwhelmed_frequency!,
        anxiety: form.anxiety!,
        stress: form.stress!,
        panic_today: form.panic_today ?? false,
        hours_slept: form.hours_slept!,
        sleep_quality: form.sleep_quality!,
        energy: form.energy!,
        motivation: form.motivation!,
        avoided_activities: form.avoided_activities ?? false,
        social_connected: form.social_connected!,
        interacted_today: form.interacted_today ?? false,
        significant_emotion: form.significant_emotion!,
        day_reflection: form.day_reflection?.trim() || null,
        hopeless: form.hopeless,
        isolated: form.isolated,
        self_harm_thoughts: form.self_harm_thoughts,
        show_risk_section: showRiskSection,
        risk_section_required: showRiskSection,
      };

      const result = await savePatientCheckIn(payload);
      setAnalysis(result.analysis);
      setAlreadyCheckedIn(true);
      toast.success('Daily check-in saved');
      refresh();
    } catch (e) {
      if (isDuplicateCheckInError(e)) {
        setAlreadyCheckedIn(true);
        showDuplicateToast(navigate);
        return;
      }
      toast.error(e instanceof PatientApiError ? e.message : 'Failed to save check-in');
    } finally {
      setSubmitting(false);
    }
  };

  const next = () => {
    if (!sectionComplete) {
      toast.error('Please answer all questions in this section.');
      return;
    }
    if (section < totalSections) setSection((s) => s + 1);
    else submit();
  };

  const prev = () => {
    if (section > 1) setSection((s) => s - 1);
  };

  if (loadingStatus) {
    return (
      <PatientLayout title="Daily Check-In">
        <div className="flex items-center justify-center py-24 text-[14px] text-[var(--nx-muted)]">
          Loading check-in…
        </div>
      </PatientLayout>
    );
  }

  if (alreadyCheckedIn) {
    return (
      <PatientLayout title="Daily Check-In">
        <div className="max-w-2xl mx-auto space-y-6 py-8 px-4">
          <div className="flex flex-col items-center text-center">
            <CheckCircle2 className="h-14 w-14 text-emerald-500 mb-3" />
            <h2 className="nexus-display text-[26px] text-[var(--nx-ink)]">
              {analysis ? 'Check-In Complete' : 'Already Checked In Today'}
            </h2>
            <p className="text-[14px] text-[var(--nx-muted)] mt-2 max-w-sm">
              {analysis ? 'Here is your wellness summary for today.' : DUPLICATE_MESSAGE}
            </p>
          </div>
          {analysis && <ResultsCard analysis={analysis} />}
          {!analysis && (
            <Link to="/journal" className="block text-center text-[14px] font-medium text-[var(--nx-primary)] hover:underline">
              Open Journal
            </Link>
          )}
          <button type="button" onClick={() => navigate('/patient/dashboard')} className="mm-btn-primary w-full">
            Go to Dashboard
          </button>
        </div>
      </PatientLayout>
    );
  }

  return (
    <PatientLayout title="Daily Check-In">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-2xl mx-auto space-y-5 pb-28 lg:pb-8 px-1"
      >
        <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[12px] font-medium text-[var(--nx-primary)] uppercase tracking-wide">
                Section {section} of {totalSections}
              </p>
              <h1 className="nexus-display text-[24px] sm:text-[28px] text-[var(--nx-ink)] mt-1">
                {sectionMeta?.title}
              </h1>
              <p className="text-[14px] text-[var(--nx-muted)] mt-1">{sectionMeta?.subtitle}</p>
            </div>
            <div className="hidden sm:flex w-11 h-11 rounded-card bg-cu-paper items-center justify-center shrink-0">
              <Sparkles className="h-5 w-5 text-cu-ink" />
            </div>
          </div>
          <div className="mt-4">
            <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
              <div className="h-full bg-cu-brand transition-all duration-300 rounded-full" style={{ width: `${progress}%` }} />
            </div>
            <p className="text-[12px] text-[var(--nx-muted)] mt-1.5">Under 2 minutes · one check-in per day</p>
          </div>
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={section}
            initial={{ opacity: 0, x: 12 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -12 }}
            className="rounded-2xl border border-slate-100 bg-white p-5 sm:p-6 shadow-sm space-y-5"
          >
            {section === 1 && (
              <>
                <div>
                  <p className="text-[14px] font-semibold text-[var(--nx-ink)] mb-3">Overall mood <span className="text-[var(--nx-danger-text)]">*</span></p>
                  <OptionGrid options={OVERALL_MOOD_OPTIONS} value={form.overall_mood} onChange={(v) => set('overall_mood', v)} />
                </div>
                <div>
                  <p className="text-[14px] font-semibold text-[var(--nx-ink)] mb-3">Emotional stability (1–5) <span className="text-[var(--nx-danger-text)]">*</span></p>
                  <ScaleButtons min={1} max={5} value={form.emotional_stability} onChange={(v) => set('emotional_stability', v)} />
                  <p className="text-[12px] text-[var(--nx-muted)] mt-2">1 = very unstable · 5 = very stable</p>
                </div>
                <div>
                  <p className="text-[14px] font-semibold text-[var(--nx-ink)] mb-3">How often overwhelmed? <span className="text-[var(--nx-danger-text)]">*</span></p>
                  <OptionGrid options={OVERWHELMED_OPTIONS} value={form.overwhelmed_frequency} onChange={(v) => set('overwhelmed_frequency', v)} />
                </div>
              </>
            )}

            {section === 2 && (
              <>
                <div>
                  <p className="text-[14px] font-semibold text-[var(--nx-ink)] mb-3">Anxiety level (1–10) <span className="text-[var(--nx-danger-text)]">*</span></p>
                  <ScaleButtons min={1} max={10} value={form.anxiety} onChange={(v) => set('anxiety', v)} />
                </div>
                <div>
                  <p className="text-[14px] font-semibold text-[var(--nx-ink)] mb-3">Stress level (1–10) <span className="text-[var(--nx-danger-text)]">*</span></p>
                  <ScaleButtons min={1} max={10} value={form.stress} onChange={(v) => set('stress', v)} />
                </div>
                <div>
                  <p className="text-[14px] font-semibold text-[var(--nx-ink)] mb-3">Panic or intense worry today? <span className="text-[var(--nx-danger-text)]">*</span></p>
                  <YesNoToggle value={form.panic_today} onChange={(v) => set('panic_today', v)} />
                </div>
              </>
            )}

            {section === 3 && (
              <>
                <div>
                  <p className="text-[14px] font-semibold text-[var(--nx-ink)] mb-3">Hours slept (0–12) <span className="text-[var(--nx-danger-text)]">*</span></p>
                  <input
                    type="number"
                    min={0}
                    max={12}
                    step={0.5}
                    value={form.hours_slept ?? ''}
                    onChange={(e) => set('hours_slept', Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-200 px-4 py-3 text-[15px]"
                    placeholder="e.g. 7"
                  />
                </div>
                <div>
                  <p className="text-[14px] font-semibold text-[var(--nx-ink)] mb-3">Sleep quality (1–5) <span className="text-[var(--nx-danger-text)]">*</span></p>
                  <ScaleButtons min={1} max={5} value={form.sleep_quality} onChange={(v) => set('sleep_quality', v)} />
                </div>
              </>
            )}

            {section === 4 && (
              <>
                <div>
                  <p className="text-[14px] font-semibold text-[var(--nx-ink)] mb-3">Energy (1–10) <span className="text-[var(--nx-danger-text)]">*</span></p>
                  <ScaleButtons min={1} max={10} value={form.energy} onChange={(v) => set('energy', v)} />
                </div>
                <div>
                  <p className="text-[14px] font-semibold text-[var(--nx-ink)] mb-3">Motivation (1–10) <span className="text-[var(--nx-danger-text)]">*</span></p>
                  <ScaleButtons min={1} max={10} value={form.motivation} onChange={(v) => set('motivation', v)} />
                </div>
                <div>
                  <p className="text-[14px] font-semibold text-[var(--nx-ink)] mb-3">Avoided enjoyable activities? <span className="text-[var(--nx-danger-text)]">*</span></p>
                  <YesNoToggle value={form.avoided_activities} onChange={(v) => set('avoided_activities', v)} />
                </div>
              </>
            )}

            {section === 5 && (
              <>
                <div>
                  <p className="text-[14px] font-semibold text-[var(--nx-ink)] mb-3">Connected to others (1–5) <span className="text-[var(--nx-danger-text)]">*</span></p>
                  <ScaleButtons min={1} max={5} value={form.social_connected} onChange={(v) => set('social_connected', v)} />
                </div>
                <div>
                  <p className="text-[14px] font-semibold text-[var(--nx-ink)] mb-3">Interacted with others today? <span className="text-[var(--nx-danger-text)]">*</span></p>
                  <YesNoToggle value={form.interacted_today} onChange={(v) => set('interacted_today', v)} />
                </div>
              </>
            )}

            {section === 6 && (
              <>
                <div>
                  <p className="text-[14px] font-semibold text-[var(--nx-ink)] mb-3">Most significant emotion <span className="text-[var(--nx-danger-text)]">*</span></p>
                  <OptionGrid options={SIGNIFICANT_EMOTIONS} value={form.significant_emotion} onChange={(v) => set('significant_emotion', v)} />
                </div>
                <div>
                  <p className="text-[14px] font-semibold text-[var(--nx-ink)] mb-1">
                    Share about your day <span className="text-[13px] font-normal text-[var(--nx-muted)]">(optional)</span>
                  </p>
                  <Textarea
                    value={form.day_reflection ?? ''}
                    onChange={(e) => set('day_reflection', e.target.value)}
                    placeholder="Anything you'd like to note…"
                    className="rounded-xl min-h-[100px] border-slate-200 resize-none text-[14px] mt-2"
                    maxLength={500}
                  />
                </div>
              </>
            )}

            {section === 7 && showRiskSection && (
              <>
                <p className="text-[13px] text-[var(--nx-muted)] bg-amber-50 border border-amber-100 rounded-xl p-3">
                  Based on recent check-ins, we&apos;d like to ask a few additional questions. Your answers help your care team support you.
                </p>
                <div>
                  <p className="text-[14px] font-semibold text-[var(--nx-ink)] mb-3">Feeling hopeless? <span className="text-[var(--nx-danger-text)]">*</span></p>
                  <OptionGrid options={HOPELESS_OPTIONS} value={form.hopeless} onChange={(v) => set('hopeless', v)} />
                </div>
                <div>
                  <p className="text-[14px] font-semibold text-[var(--nx-ink)] mb-3">Feeling isolated or disconnected? <span className="text-[var(--nx-danger-text)]">*</span></p>
                  <YesNoToggle value={form.isolated} onChange={(v) => set('isolated', v)} />
                </div>
                <div>
                  <p className="text-[14px] font-semibold text-[var(--nx-ink)] mb-3">Self-harm thoughts? <span className="text-[var(--nx-danger-text)]">*</span></p>
                  <OptionGrid options={SELF_HARM_OPTIONS} value={form.self_harm_thoughts} onChange={(v) => set('self_harm_thoughts', v)} />
                </div>
              </>
            )}
          </motion.div>
        </AnimatePresence>

        <div className="fixed bottom-16 inset-x-0 px-4 lg:static lg:px-0 z-30">
          <div className="max-w-2xl mx-auto flex gap-3">
            {section > 1 && (
              <button type="button" onClick={prev} className="mm-btn-secondary flex items-center gap-1 px-4">
                <ChevronLeft className="h-4 w-4" /> Back
              </button>
            )}
            <button
              type="button"
              onClick={next}
              disabled={submitting}
              className="mm-btn-primary flex-1 inline-flex items-center justify-center gap-1 disabled:opacity-50"
            >
              {submitting ? 'Saving…' : section < totalSections ? (
                <>Continue <ChevronRight className="h-4 w-4" /></>
              ) : (
                'Submit Check-In'
              )}
            </button>
          </div>
        </div>
      </motion.div>
    </PatientLayout>
  );
}
