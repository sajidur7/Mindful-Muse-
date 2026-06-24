import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { Calendar, MessageSquare, Sparkles, TrendingDown, TrendingUp, Minus } from 'lucide-react';
import { DoctorLayout } from '@/layouts/DoctorLayout';
import { MMCard, MMCardHeader, MMCardBody } from '@/components/design/MMPageHeader';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { ASSESSMENT_LABELS } from '@/lib/clinicalConstants';
import {
  fetchDoctorAssessmentDetail,
  reviewDoctorAssessmentApi,
  assignDoctorAssessmentApi,
} from '@/lib/doctorApi';
import { cn } from '@/lib/utils';

export default function DoctorAssessmentReview() {
  const { assessmentId } = useParams<{ assessmentId: string }>();
  const navigate = useNavigate();
  const [data, setData] = useState<Awaited<ReturnType<typeof fetchDoctorAssessmentDetail>> | null>(null);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!assessmentId) return;
    fetchDoctorAssessmentDetail(assessmentId)
      .then(setData)
      .catch((e) => {
        toast.error(e instanceof Error ? e.message : 'Failed to load');
        navigate('/doctor/assessments');
      });
  }, [assessmentId, navigate]);

  const a = data?.assessment;
  const chartData = (data?.history ?? []).map((h) => ({
    date: format(new Date(h.completed_at), 'MMM d'),
    score: Number(h.score),
  }));

  const submitReview = async () => {
    if (!assessmentId) return;
    setSubmitting(true);
    try {
      await reviewDoctorAssessmentApi(assessmentId, note || undefined);
      toast.success('Review saved');
      navigate('/doctor/assessments');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Review failed');
    } finally {
      setSubmitting(false);
    }
  };

  const assignFollowUp = async () => {
    if (!a?.patients?.id) return;
    try {
      await assignDoctorAssessmentApi({
        patient_id: a.patients.id,
        assessment_type: a.assessment_type,
        priority: 'medium',
        message: 'Follow-up assessment based on your recent results.',
      });
      toast.success('Follow-up assessment assigned');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Assign failed');
    }
  };

  if (!a) {
    return (
      <DoctorLayout title="Assessment Review" backTo="/doctor/assessments">
        <div className="py-24 text-center text-[var(--cu-slate)]">Loading…</div>
      </DoctorLayout>
    );
  }

  const TrendIcon = data?.trend == null ? Minus : data.trend > 0 ? TrendingUp : data.trend < 0 ? TrendingDown : Minus;
  const trendColor = data?.trend == null ? 'text-[var(--cu-slate)]' : data.trend > 0 ? 'text-red-600' : data.trend < 0 ? 'text-green-600' : 'text-[var(--cu-slate)]';

  return (
    <DoctorLayout title="Assessment Review" backTo="/doctor/assessments">
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="space-y-6 max-w-3xl">
        <MMCard>
          <MMCardHeader
            title={a.title}
            subtitle={`${a.patients?.name || a.patients?.email} · ${ASSESSMENT_LABELS[a.assessment_type] || a.assessment_type}`}
          />
          <MMCardBody className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="p-4 rounded-xl bg-[var(--cu-paper)]/50">
                <p className="text-[11px] text-[var(--cu-slate)] uppercase">Score</p>
                <p className="mm-display text-[32px] text-[var(--cu-ink)]">
                  {a.score}<span className="text-[16px] text-[var(--cu-slate)]">/{a.max_score ?? '—'}</span>
                </p>
              </div>
              <div className="p-4 rounded-xl bg-[var(--cu-paper)]/50">
                <p className="text-[11px] text-[var(--cu-slate)] uppercase">Severity</p>
                <p className="text-[18px] font-medium mt-1">{a.severity ?? '—'}</p>
              </div>
              <div className="p-4 rounded-xl bg-[var(--cu-paper)]/50">
                <p className="text-[11px] text-[var(--cu-slate)] uppercase">Completed</p>
                <p className="text-[14px] font-medium mt-1 flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" />
                  {a.completed_at ? format(new Date(a.completed_at), 'MMM d, yyyy') : '—'}
                </p>
              </div>
              <div className="p-4 rounded-xl bg-[var(--cu-paper)]/50">
                <p className="text-[11px] text-[var(--cu-slate)] uppercase">Trend</p>
                <p className={cn('text-[18px] font-medium mt-1 flex items-center gap-1', trendColor)}>
                  <TrendIcon className="h-4 w-4" />
                  {data?.trend != null ? `${data.trend > 0 ? '+' : ''}${data.trend} pts` : 'First score'}
                </p>
              </div>
            </div>

            {a.ai_summary && (
              <div className="p-4 rounded-xl border border-[var(--cu-cloud)] bg-white">
                <p className="text-[12px] font-semibold text-[var(--cu-brand)] flex items-center gap-1.5 mb-2">
                  <Sparkles className="h-3.5 w-3.5" /> AI Clinical Insight
                </p>
                <p className="text-[14px] text-[var(--cu-charcoal)] leading-relaxed">{a.ai_summary}</p>
              </div>
            )}

            {chartData.length > 1 && (
              <div>
                <p className="text-[13px] font-medium mb-3">Score Trend</p>
                <ResponsiveContainer width="100%" height={200}>
                  <LineChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Line type="monotone" dataKey="score" stroke="var(--cu-brand)" strokeWidth={2} dot={{ r: 4 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </MMCardBody>
        </MMCard>

        <MMCard>
          <MMCardHeader title="Clinical Actions" />
          <MMCardBody className="space-y-4">
            <div>
              <Label className="text-[13px] flex items-center gap-1.5"><MessageSquare className="h-3.5 w-3.5" /> Add Note</Label>
              <Textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Private clinical note about this result…"
                className="rounded-xl mt-1.5 min-h-[80px]"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={submitReview} disabled={submitting} className="mm-btn-primary disabled:opacity-50">
                {submitting ? 'Saving…' : 'Save Review'}
              </button>
              <button type="button" onClick={() => toast.message('Follow-up scheduling — integrate with calendar in a future release')} className="mm-btn-secondary">
                Schedule Follow-Up
              </button>
              <button type="button" onClick={assignFollowUp} className="mm-btn-secondary">Assign New Assessment</button>
              {a.patients?.id && (
                <Link to={`/doctor/patients/${a.patients.id}`} className="mm-btn-secondary no-underline">View Patient</Link>
              )}
            </div>
          </MMCardBody>
        </MMCard>
      </motion.div>
    </DoctorLayout>
  );
}
