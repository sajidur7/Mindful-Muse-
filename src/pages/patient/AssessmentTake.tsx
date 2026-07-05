import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { Clock, User, TrendingDown, TrendingUp, Minus } from 'lucide-react';
import { PatientLayout } from '@/layouts/PatientLayout';
import {
  fetchPatientAssessmentDetail,
  PatientApiError,
  startPatientAssessment,
  submitPatientAssessment,
} from '@/lib/patientApi';
import { LIKERT_OPTIONS, ASSESSMENT_LABELS } from '@/lib/clinicalConstants';
import { cn } from '@/lib/utils';
import { CheckCircle2 } from 'lucide-react';

const ESTIMATED_MINUTES: Record<string, number> = {
  phq9: 5, gad7: 4, stress: 4, burnout: 4, sleep: 4,
  emotional_wellbeing: 4, weekly_reflection: 6, custom: 5, ptsd: 5, mood_disorder: 8,
};

const MAX_SCORES: Record<string, number> = {
  phq9: 27, gad7: 21, stress: 15, burnout: 15, sleep: 15,
  emotional_wellbeing: 15, weekly_reflection: 15, ptsd: 30, mood_disorder: 45,
};

export default function AssessmentTake() {
  const { assessmentId } = useParams<{ assessmentId: string }>();
  const navigate = useNavigate();
  const [assessment, setAssessment] = useState<any>(null);
  const [questions, setQuestions] = useState<string[]>([]);
  const [answers, setAnswers] = useState<number[]>([]);
  const [step, setStep] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [result, setResult] = useState<{
    score: number; severity: string; maxScore?: number; trend?: number | null;
  } | null>(null);
  const [history, setHistory] = useState<Array<{ date: string; score: number }>>([]);

  useEffect(() => {
    if (!assessmentId) return;

    fetchPatientAssessmentDetail(assessmentId)
      .then(async ({ assessment: data, questions: qs }) => {
        if (data.status === 'completed') {
          toast.info('This assessment is already completed');
          navigate('/patient/assessments');
          return;
        }
        setAssessment(data);
        setQuestions(qs);
        setAnswers(new Array(qs.length).fill(-1));
        try {
          await startPatientAssessment(assessmentId);
        } catch (startErr) {
          const msg = startErr instanceof PatientApiError ? startErr.message : 'Could not start assessment';
          toast.error(msg);
          if (startErr instanceof PatientApiError && startErr.status === 401) {
            navigate('/patient/login');
          }
        }
      })
      .catch((e) => {
        toast.error(e instanceof PatientApiError ? e.message : 'Assessment not found');
        if (e instanceof PatientApiError && e.status === 401) {
          navigate('/patient/login');
        } else {
          navigate('/patient/assessments');
        }
      });
  }, [assessmentId, navigate]);

  const selectAnswer = (value: number) => {
    const next = [...answers];
    next[step] = value;
    setAnswers(next);
  };

  const next = () => {
    if (answers[step] < 0) {
      toast.error('Please select an answer');
      return;
    }
    if (step < questions.length - 1) setStep(step + 1);
  };

  const submit = async () => {
    if (submitting || done) return;
    if (answers.some((a) => a < 0)) {
      toast.error('Please answer all questions');
      return;
    }
    if (!assessmentId || !assessment) return;

    setSubmitting(true);
    try {
      const res = await submitPatientAssessment(assessmentId, answers);
      const maxScore = res.maxScore ?? MAX_SCORES[assessment.assessment_type] ?? questions.length * 3;
      setResult({ score: res.score, severity: res.severity, maxScore, trend: res.trend });
      if (res.trend != null) {
        setHistory([
          { date: 'Previous', score: res.score - res.trend },
          { date: 'Today', score: res.score },
        ]);
      }
      setDone(true);
      toast.success('Assessment submitted');
    } catch (e) {
      const msg = e instanceof PatientApiError ? e.message : 'Failed to submit';
      toast.error(msg);
      if (e instanceof PatientApiError && e.status === 401) {
        navigate('/patient/login');
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (done && result) {
    const TrendIcon = result.trend == null ? Minus : result.trend > 0 ? TrendingUp : result.trend < 0 ? TrendingDown : Minus;
    const trendLabel = result.trend != null
      ? `${result.trend > 0 ? '+' : ''}${result.trend} points vs previous`
      : 'First completion — no prior score';

    return (
      <PatientLayout title="Assessment Complete" backTo="/patient/assessments">
        <div className="max-w-lg mx-auto py-8 space-y-6">
          <div className="text-center">
            <CheckCircle2 className="h-16 w-16 text-green-500 mx-auto mb-4" />
            <h2 className="mm-display text-[28px]">Assessment Complete</h2>
            <p className="text-[14px] text-[var(--cu-slate)] mt-2">
              {ASSESSMENT_LABELS[assessment?.assessment_type] || 'Assessment'}
            </p>
          </div>

          <div className="p-6 rounded-[18px] border border-[var(--cu-cloud)] bg-white text-center">
            <p className="text-[12px] text-[var(--cu-slate)] uppercase tracking-wide">Score</p>
            <p className="mm-display text-[48px] text-[var(--cu-ink)]">
              {result.score}<span className="text-[20px] text-[var(--cu-slate)]">/{result.maxScore}</span>
            </p>
            <p className="text-[14px] mt-2">Severity: <strong>{result.severity}</strong></p>
            <p className="text-[12px] text-[var(--cu-slate)] mt-2 flex items-center justify-center gap-1">
              <TrendIcon className="h-3.5 w-3.5" />{trendLabel}
            </p>
            <p className="text-[11px] text-[#7a7a7a] mt-3">
              Completed {format(new Date(), 'MMM d, yyyy')}
            </p>
          </div>

          {history.length > 1 && (
            <div className="p-4 rounded-[18px] border border-[var(--cu-cloud)] bg-white">
              <p className="text-[13px] font-medium mb-3">Your Trend</p>
              <ResponsiveContainer width="100%" height={140}>
                <LineChart data={history}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Line type="monotone" dataKey="score" stroke="var(--nx-primary)" strokeWidth={2} dot={{ r: 4 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}

          <p className="text-[11px] text-[#7a7a7a] text-center">
            Results are shared with your assigned doctor. For monitoring purposes only — not a medical diagnosis.
          </p>
          <button type="button" onClick={() => navigate('/patient/assessments')} className="mm-btn-primary w-full">
            Back to Assessments
          </button>
        </div>
      </PatientLayout>
    );
  }

  if (!assessment || questions.length === 0) {
    return (
      <PatientLayout title="Assessment" backTo="/patient/assessments">
        <div className="flex items-center justify-center py-24 text-[var(--cu-slate)]">Loading assessment...</div>
      </PatientLayout>
    );
  }

  const progress = ((step + 1) / questions.length) * 100;
  const estMin = ESTIMATED_MINUTES[assessment.assessment_type] ?? 5;

  return (
    <PatientLayout title={assessment.title} backTo="/patient/assessments">
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="max-w-xl mx-auto space-y-6 pb-20 lg:pb-0">
        <div className="p-4 rounded-xl border border-[var(--cu-cloud)] bg-[var(--cu-paper)]/30 space-y-2">
          <p className="text-[12px] font-semibold text-[var(--cu-ink)] uppercase tracking-wide">
            {ASSESSMENT_LABELS[assessment.assessment_type] || assessment.title}
          </p>
          <div className="flex flex-wrap gap-3 text-[12px] text-[var(--cu-slate)]">
            {assessment.assigned_by_name && (
              <span className="flex items-center gap-1"><User className="h-3.5 w-3.5" />{assessment.assigned_by_name}</span>
            )}
            {assessment.deadline && (
              <span>Due {format(new Date(assessment.deadline), 'MMM d, yyyy')}</span>
            )}
            <span className="flex items-center gap-1"><Clock className="h-3.5 w-3.5" />~{estMin} min</span>
          </div>
          {assessment.patient_message && (
            <p className="text-[13px] text-[var(--cu-charcoal)]">{assessment.patient_message}</p>
          )}
        </div>

        <div>
          <div className="mt-2 h-1.5 bg-[var(--cu-cloud)] rounded-full overflow-hidden">
            <div className="h-full bg-[var(--cu-ink)] transition-all" style={{ width: `${progress}%` }} />
          </div>
          <p className="text-[12px] text-[var(--cu-slate)] mt-2">Question {step + 1} of {questions.length}</p>
        </div>

        <div className="mm-utility-card">
          <p className="text-[17px] font-medium leading-snug mb-6">{questions[step]}</p>
          <div className="space-y-2">
            {LIKERT_OPTIONS.map(({ value, label }) => (
              <button
                key={value}
                type="button"
                onClick={() => selectAnswer(value)}
                className={cn(
                  'w-full text-left px-4 py-3 rounded-xl border text-[14px] transition-colors cursor-pointer',
                  answers[step] === value
                    ? 'border-[var(--cu-ink)] bg-[var(--cu-ink)]/5 text-[var(--cu-ink)]'
                    : 'border-[var(--cu-cloud)] hover:bg-[var(--cu-paper)]'
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex gap-3">
          {step > 0 && (
            <button type="button" onClick={() => setStep(step - 1)} className="mm-btn-secondary flex-1">Previous</button>
          )}
          {step < questions.length - 1 ? (
            <button type="button" onClick={next} className="mm-btn-primary flex-1">Next</button>
          ) : (
            <button type="button" onClick={submit} disabled={submitting} className="mm-btn-primary flex-1 disabled:opacity-50">
              {submitting ? 'Submitting...' : 'Submit Assessment'}
            </button>
          )}
        </div>
      </motion.div>
    </PatientLayout>
  );
}
