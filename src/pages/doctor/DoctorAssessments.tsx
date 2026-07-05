import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import {
  BarChart3, Brain, CheckCircle, ClipboardList, Clock, Layers, Plus, Sparkles, Trash2, XCircle,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DoctorLayout } from '@/layouts/DoctorLayout';
import { MMCard, MMCardHeader, MMCardBody, MMEmptyState } from '@/components/design/MMPageHeader';
import { useDoctorProfile } from '@/hooks/useClinical';
import { useDoctorPatientsList, patientDisplayName } from '@/hooks/useDoctorPatientsList';
import { ASSESSMENT_LABELS } from '@/lib/clinicalConstants';
import {
  approveRecommendationApi,
  aiRecommendationPatientLabel,
  assignDoctorAssessmentApi,
  createCustomAssessmentTemplateApi,
  deferRecommendationApi,
  fetchAssessmentAnalytics,
  fetchAssessmentTemplates,
  fetchDoctorAssessments,
  fetchDoctorRecommendationsPending,
  fetchPendingAssessmentReviews,
  rejectRecommendationApi,
  type AiRecommendationRow,
  type AssessmentTemplateRow,
  type DoctorAssessmentRow,
  type DoctorCustomTemplateRow,
} from '@/lib/doctorApi';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';

const CATEGORY_COLORS: Record<string, string> = {
  Depression: 'bg-blue-50 text-blue-700',
  Anxiety: 'bg-purple-50 text-purple-700',
  Stress: 'bg-orange-50 text-orange-700',
  Burnout: 'bg-red-50 text-red-700',
  Sleep: 'bg-indigo-50 text-indigo-700',
  Wellbeing: 'bg-emerald-50 text-emerald-700',
  Reflection: 'bg-amber-50 text-amber-700',
  Trauma: 'bg-rose-50 text-rose-700',
  Mood: 'bg-violet-50 text-violet-700',
  Custom: 'bg-slate-100 text-slate-700',
};

function templateAssignLabel(t: AssessmentTemplateRow): string {
  const mins = t.estimated_minutes ?? 5;
  return `${t.title} · ${t.question_count} questions · ~${mins} min`;
}

export default function DoctorAssessments() {
  const { doctor } = useDoctorProfile();
  const { patients: patientOptions } = useDoctorPatientsList();
  const [assessments, setAssessments] = useState<DoctorAssessmentRow[]>([]);
  const [pendingRecs, setPendingRecs] = useState<AiRecommendationRow[]>([]);
  const [pendingReviews, setPendingReviews] = useState<DoctorAssessmentRow[]>([]);
  const [templates, setTemplates] = useState<AssessmentTemplateRow[]>([]);
  const [customTemplates, setCustomTemplates] = useState<DoctorCustomTemplateRow[]>([]);
  const [analytics, setAnalytics] = useState({
    completionRate: 0, pendingCount: 0, overdueCount: 0, completedThisWeek: 0, averagePhq9: null as number | null,
  });
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [assignForm, setAssignForm] = useState({
    patient_id: '',
    selection: 'phq9',
    priority: 'medium' as 'high' | 'medium' | 'low',
    due_date: '',
    message: '',
  });

  const [builderForm, setBuilderForm] = useState({ name: '', purpose: '', questions: [''] });

  const loadData = useCallback(async () => {
    if (!doctor?.id) return;
    setLoading(true);
    try {
      const [assessRes, pendingRes, templatesRes, analyticsRes, reviewsRes] = await Promise.all([
        fetchDoctorAssessments(),
        fetchDoctorRecommendationsPending(),
        fetchAssessmentTemplates(),
        fetchAssessmentAnalytics(),
        fetchPendingAssessmentReviews(),
      ]);
      setAssessments(assessRes.assessments ?? []);
      setPendingRecs(pendingRes.pendingRecommendations ?? []);
      setTemplates(templatesRes.templates ?? []);
      setCustomTemplates(templatesRes.customTemplates ?? []);
      setAnalytics(analyticsRes);
      setPendingReviews(reviewsRes.assessments ?? []);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to load assessments');
    } finally {
      setLoading(false);
    }
  }, [doctor?.id]);

  useEffect(() => { void loadData(); }, [loadData]);

  const assign = async () => {
    if (!doctor?.id || !assignForm.patient_id) {
      toast.error('Select a patient');
      return;
    }
    setSubmitting(true);
    try {
      const [kind, id] = assignForm.selection.includes(':') ? assignForm.selection.split(':') : [assignForm.selection, ''];
      await assignDoctorAssessmentApi({
        patient_id: assignForm.patient_id,
        assessment_type: kind === 'custom' ? 'custom' : assignForm.selection,
        custom_template_id: kind === 'custom' ? id : undefined,
        priority: assignForm.priority,
        due_date: assignForm.due_date || undefined,
        message: assignForm.message || undefined,
      });
      toast.success('Assessment assigned — patient will see it in their dashboard');
      setAssignForm({ patient_id: '', selection: 'phq9', priority: 'medium', due_date: '', message: '' });
      await loadData();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Assign failed');
    } finally {
      setSubmitting(false);
    }
  };

  const saveCustomTemplate = async () => {
    const questions = builderForm.questions.map((q) => q.trim()).filter(Boolean);
    if (!builderForm.name.trim() || questions.length < 1) {
      toast.error('Name and at least one question required');
      return;
    }
    setSubmitting(true);
    try {
      await createCustomAssessmentTemplateApi({
        name: builderForm.name.trim(),
        purpose: builderForm.purpose.trim() || undefined,
        questions,
      });
      toast.success('Custom template saved');
      setBuilderForm({ name: '', purpose: '', questions: [''] });
      await loadData();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Save failed');
    } finally {
      setSubmitting(false);
    }
  };

  const approveRec = async (rec: AiRecommendationRow) => {
    try {
      await approveRecommendationApi(rec.id);
      toast.success(`${ASSESSMENT_LABELS[rec.recommended_assessment_type] || rec.recommended_assessment_type} assigned`);
      await loadData();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Approve failed');
    }
  };

  const rejectRec = async (rec: AiRecommendationRow) => {
    try {
      await rejectRecommendationApi(rec.id);
      toast.success('Recommendation rejected');
      await loadData();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Reject failed');
    }
  };

  const deferRec = async (rec: AiRecommendationRow) => {
    try {
      await deferRecommendationApi(rec.id);
      toast.success('Saved for later');
      await loadData();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Defer failed');
    }
  };

  const allAssignable = [
    ...templates.filter((t) => t.assessment_type !== 'custom').map((t) => ({
      value: t.assessment_type,
      label: templateAssignLabel(t),
    })),
    ...customTemplates.map((ct) => ({
      value: `custom:${ct.id}`,
      label: `${ct.name} · Custom · ${ct.questions?.length ?? 0} questions`,
    })),
  ];

  return (
    <DoctorLayout>
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
        <p className="text-[16px] text-cu-charcoal leading-[1.54]">
          Clinical assessment library, AI-suggested screenings, assignment workflow, and completion analytics.
        </p>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: 'Completion Rate', value: `${analytics.completionRate}%`, icon: BarChart3 },
            { label: 'Pending', value: analytics.pendingCount, icon: ClipboardList },
            { label: 'Completed This Week', value: analytics.completedThisWeek, icon: CheckCircle },
            { label: 'Avg PHQ-9', value: analytics.averagePhq9 ?? '—', icon: Layers },
          ].map(({ label, value, icon: Icon }) => (
            <MMCard key={label}>
              <div className="p-4 flex items-center gap-3">
                <div className="h-9 w-9 rounded-xl bg-[var(--cu-paper)] flex items-center justify-center">
                  <Icon className="h-4 w-4 text-[var(--cu-brand)]" />
                </div>
                <div>
                  <p className="text-[11px] text-[var(--cu-slate)] uppercase tracking-wide">{label}</p>
                  <p className="mm-display text-[22px] text-[var(--cu-ink)]">{value}</p>
                </div>
              </div>
            </MMCard>
          ))}
        </div>

        <Tabs defaultValue="library">
          <TabsList className="rounded-xl bg-[#f5f5f7] p-1 flex-wrap h-auto">
            {['library', 'assign', 'ai', 'reviews', 'builder', 'recent'].map((v) => (
              <TabsTrigger key={v} value={v} className="rounded-lg data-[state=active]:bg-white capitalize">
                {v === 'ai' ? 'AI Recommended' : v === 'reviews' ? `Reviews${pendingReviews.length ? ` (${pendingReviews.length})` : ''}` : v}
              </TabsTrigger>
            ))}
          </TabsList>

          <TabsContent value="library" className="mt-4">
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {templates.map((t) => (
                <MMCard key={t.id}>
                  <div className="p-5 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-[15px] font-medium">{t.title}</p>
                      <span className={cn('text-[10px] px-2 py-0.5 rounded-full shrink-0', CATEGORY_COLORS[t.category ?? ''] ?? CATEGORY_COLORS.Custom)}>
                        {t.category ?? 'General'}
                      </span>
                    </div>
                    <p className="text-[13px] text-[var(--cu-slate)] leading-snug">{t.purpose ?? t.description}</p>
                    <div className="flex items-center gap-3 text-[12px] text-[#7a7a7a]">
                      <span className="flex items-center gap-1"><ClipboardList className="h-3.5 w-3.5" />{t.question_count} questions</span>
                      <span className="flex items-center gap-1"><Clock className="h-3.5 w-3.5" />~{t.estimated_minutes ?? 5} min</span>
                    </div>
                  </div>
                </MMCard>
              ))}
              {customTemplates.map((ct) => (
                <MMCard key={ct.id}>
                  <div className="p-5 space-y-3 border-l-4 border-[var(--cu-brand)]">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-[15px] font-medium">{ct.name}</p>
                      <span className={cn('text-[10px] px-2 py-0.5 rounded-full', CATEGORY_COLORS.Custom)}>Custom</span>
                    </div>
                    <p className="text-[13px] text-[var(--cu-slate)]">{ct.purpose ?? 'Your custom template'}</p>
                    <div className="flex items-center gap-3 text-[12px] text-[#7a7a7a]">
                      <span>{ct.questions?.length ?? 0} questions</span>
                      <span>~{ct.estimated_minutes ?? 5} min</span>
                    </div>
                  </div>
                </MMCard>
              ))}
            </div>
          </TabsContent>

          <TabsContent value="assign" className="mt-4">
            <MMCard>
              <MMCardHeader title="Assign Assessment" subtitle="Select template, patient, priority, and due date" />
              <MMCardBody className="grid sm:grid-cols-2 gap-4">
                <div>
                  <Label className="text-[13px]">Assessment</Label>
                  <Select value={assignForm.selection} onValueChange={(v) => setAssignForm({ ...assignForm, selection: v })}>
                    <SelectTrigger className="rounded-xl mt-1.5 border-[var(--cu-cloud)]"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {allAssignable.map((t) => (
                        <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="text-[13px]">Patient</Label>
                  <Select value={assignForm.patient_id} onValueChange={(v) => setAssignForm({ ...assignForm, patient_id: v })}>
                    <SelectTrigger className="rounded-xl mt-1.5 border-[var(--cu-cloud)]"><SelectValue placeholder="Select patient" /></SelectTrigger>
                    <SelectContent>
                      {patientOptions.map((p) => (
                        <SelectItem key={p.patientRecordId} value={p.patientRecordId}>{patientDisplayName(p)}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="text-[13px]">Priority</Label>
                  <Select value={assignForm.priority} onValueChange={(v) => setAssignForm({ ...assignForm, priority: v as 'high' | 'medium' | 'low' })}>
                    <SelectTrigger className="rounded-xl mt-1.5 border-[var(--cu-cloud)]"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {(['high', 'medium', 'low'] as const).map((p) => (
                        <SelectItem key={p} value={p} className="capitalize">{p}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="text-[13px]">Due Date</Label>
                  <Input type="date" value={assignForm.due_date} onChange={(e) => setAssignForm({ ...assignForm, due_date: e.target.value })} className="rounded-xl mt-1.5 border-[var(--cu-cloud)]" />
                </div>
                <div className="sm:col-span-2">
                  <Label className="text-[13px]">Message to Patient</Label>
                  <Textarea value={assignForm.message} onChange={(e) => setAssignForm({ ...assignForm, message: e.target.value })} placeholder="Optional note shown to the patient…" className="rounded-xl mt-1.5 border-[var(--cu-cloud)] min-h-[80px]" />
                </div>
                <div className="sm:col-span-2">
                  <button type="button" onClick={assign} disabled={submitting || !assignForm.patient_id} className="mm-btn-primary disabled:opacity-50">
                    {submitting ? 'Assigning…' : 'Assign Assessment'}
                  </button>
                </div>
              </MMCardBody>
            </MMCard>
          </TabsContent>

          <TabsContent value="ai" className="mt-4">
            <MMCard>
              <MMCardHeader title="AI Recommended" subtitle={`${pendingRecs.length} awaiting your approval`} />
              <MMCardBody>
                {pendingRecs.length === 0 ? (
                  <MMEmptyState message="No pending AI recommendations." icon={Sparkles} hint="Run analysis from a patient profile to generate suggestions." />
                ) : (
                  <div className="space-y-3">
                    {pendingRecs.map((rec) => (
                      <div key={rec.id} className="p-4 rounded-xl border border-[var(--cu-cloud)] bg-[var(--cu-paper)]/30">
                        <div className="space-y-1">
                          <p className="text-[15px] font-medium flex items-center gap-2">
                            <Brain className="h-4 w-4 text-[var(--cu-brand)] shrink-0" />
                            {ASSESSMENT_LABELS[rec.recommended_assessment_type] || rec.recommended_assessment_type}
                          </p>
                          <p className="text-[13px] text-[var(--cu-slate)]">{rec.reason}</p>
                          <p className="text-[12px] text-[#7a7a7a]">
                            <Link
                              to={`/doctor/patients/${rec.patient_id}`}
                              className="text-[var(--cu-brand)] hover:underline no-underline font-medium"
                            >
                              {aiRecommendationPatientLabel(rec)}
                            </Link>
                            {rec.confidence != null && ` · ${rec.confidence}% confidence`}
                          </p>
                        </div>
                        <div className="mt-3 flex flex-wrap gap-2">
                          <button type="button" onClick={() => approveRec(rec)} className="mm-btn-primary mm-btn-sm"><CheckCircle className="h-3.5 w-3.5" /> Approve</button>
                          <button type="button" onClick={() => rejectRec(rec)} className="mm-btn-secondary mm-btn-sm"><XCircle className="h-3.5 w-3.5" /> Reject</button>
                          <button type="button" onClick={() => deferRec(rec)} className="mm-btn-secondary mm-btn-sm">Assign Later</button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </MMCardBody>
            </MMCard>
          </TabsContent>

          <TabsContent value="reviews" className="mt-4">
            <MMCard>
              <MMCardHeader title="Pending Reviews" subtitle="Completed assessments awaiting your review" />
              <MMCardBody>
                {pendingReviews.length === 0 ? (
                  <MMEmptyState message="No assessments awaiting review." icon={CheckCircle} />
                ) : (
                  <div className="space-y-3">
                    {pendingReviews.map((a) => (
                      <Link key={a.id} to={`/doctor/assessments/${a.id}`} className="block p-4 rounded-xl border border-[var(--cu-cloud)] hover:border-[var(--cu-brand)] no-underline transition-colors">
                        <div className="flex justify-between gap-3">
                          <div>
                            <p className="text-[15px] font-medium text-[var(--cu-ink)]">{a.title}</p>
                            <p className="text-[13px] text-[var(--cu-slate)]">{a.patients?.name || a.patients?.email}</p>
                            {a.ai_summary && <p className="text-[12px] text-[#7a7a7a] mt-1 line-clamp-2">{a.ai_summary}</p>}
                          </div>
                          <div className="text-right shrink-0">
                            {a.score != null && <p className="mm-display text-[24px] text-[var(--cu-ink)]">{a.score}</p>}
                            {a.severity && <p className="text-[11px] text-[var(--cu-slate)]">{a.severity}</p>}
                          </div>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </MMCardBody>
            </MMCard>
          </TabsContent>

          <TabsContent value="builder" className="mt-4">
            <MMCard>
              <MMCardHeader title="Custom Assessment Builder" subtitle="Create reusable templates for your patients" />
              <MMCardBody className="space-y-4">
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <Label className="text-[13px]">Template Name</Label>
                    <Input value={builderForm.name} onChange={(e) => setBuilderForm({ ...builderForm, name: e.target.value })} className="rounded-xl mt-1.5" placeholder="e.g. Post-session check-in" />
                  </div>
                  <div>
                    <Label className="text-[13px]">Purpose</Label>
                    <Input value={builderForm.purpose} onChange={(e) => setBuilderForm({ ...builderForm, purpose: e.target.value })} className="rounded-xl mt-1.5" placeholder="Brief clinical purpose" />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label className="text-[13px]">Questions</Label>
                  {builderForm.questions.map((q, i) => (
                    <div key={i} className="flex gap-2">
                      <Input value={q} onChange={(e) => {
                        const next = [...builderForm.questions];
                        next[i] = e.target.value;
                        setBuilderForm({ ...builderForm, questions: next });
                      }} placeholder={`Question ${i + 1}`} className="rounded-xl" />
                      {builderForm.questions.length > 1 && (
                        <button type="button" onClick={() => setBuilderForm({ ...builderForm, questions: builderForm.questions.filter((_, j) => j !== i) })} className="mm-btn-secondary px-3">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  ))}
                  <button type="button" onClick={() => setBuilderForm({ ...builderForm, questions: [...builderForm.questions, ''] })} className="mm-btn-secondary mm-btn-sm inline-flex items-center gap-1">
                    <Plus className="h-3.5 w-3.5" /> Add Question
                  </button>
                </div>
                <button type="button" onClick={saveCustomTemplate} disabled={submitting} className="mm-btn-primary disabled:opacity-50">Save Template</button>
              </MMCardBody>
            </MMCard>
          </TabsContent>

          <TabsContent value="recent" className="mt-4">
            <MMCard>
              <MMCardHeader title="Recently Assigned" subtitle="Assessments you have assigned to patients" />
              <MMCardBody>
                {loading ? (
                  <p className="text-[13px] text-[var(--cu-slate)]">Loading…</p>
                ) : assessments.length === 0 ? (
                  <MMEmptyState message="No assessments assigned yet." icon={ClipboardList} />
                ) : (
                  <div className="space-y-2">
                    {assessments.map((a) => (
                      <div key={a.id} className="p-4 rounded-xl border border-[var(--cu-cloud)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <p className="text-[15px] font-medium">{a.title}</p>
                          <p className="text-[13px] text-[var(--cu-slate)] mt-0.5">
                            {a.patients?.name || a.patients?.email} · <span className="font-mono">{a.patients?.patient_id}</span>
                          </p>
                          <p className="text-[12px] text-[#7a7a7a] mt-1">
                            {ASSESSMENT_LABELS[a.assessment_type] || a.assessment_type}
                            {a.priority && ` · ${a.priority} priority`}
                            {a.deadline && ` · Due ${format(new Date(a.deadline), 'MMM d, yyyy')}`}
                          </p>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <span className={cn('text-[11px] px-2.5 py-1 rounded-full capitalize',
                            a.status === 'completed' ? 'bg-green-100 text-green-800' : a.status === 'pending' ? 'bg-amber-100 text-amber-800' : 'bg-[var(--cu-paper)] text-[var(--cu-slate)]',
                          )}>{a.status}</span>
                          {a.status === 'completed' && (
                            <Link to={`/doctor/assessments/${a.id}`} className="text-[13px] text-[var(--cu-brand)] font-medium hover:underline">Review</Link>
                          )}
                          {a.score != null && <span className="mm-display text-[20px] text-[var(--cu-ink)]">{a.score}</span>}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </MMCardBody>
            </MMCard>
          </TabsContent>
        </Tabs>
      </motion.div>
    </DoctorLayout>
  );
}
