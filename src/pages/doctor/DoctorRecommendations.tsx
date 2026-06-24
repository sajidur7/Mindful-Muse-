import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Brain, CheckCircle, XCircle, Sparkles, Clock, ChevronDown, ChevronUp, Pencil } from 'lucide-react';
import { toast } from 'sonner';
import { DoctorLayout } from '@/layouts/DoctorLayout';
import { MMCard, MMCardHeader, MMCardBody, MMEmptyState } from '@/components/design/MMPageHeader';
import { useDoctorPatientsList, patientDisplayName } from '@/hooks/useDoctorPatientsList';
import {
  approveRecommendationApi,
  aiRecommendationPatientLabel,
  evaluatePatientRecommendationsApi,
  fetchDoctorRecommendationsPending,
  rejectRecommendationApi,
  type AiRecommendationRow,
} from '@/lib/doctorApi';
import { ASSESSMENT_LABELS } from '@/lib/clinicalConstants';
import { useDoctorProfile } from '@/hooks/useClinical';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';

const MODIFY_TYPES = ['phq9', 'gad7', 'sleep', 'stress', 'burnout'] as const;

export default function DoctorRecommendations() {
  const { doctor } = useDoctorProfile();
  const { patients } = useDoctorPatientsList();
  const [selectedPatient, setSelectedPatient] = useState('');
  const [recommendations, setRecommendations] = useState<Array<{ type: string; title: string; reason: string; confidence: number }>>([]);
  const [pendingRecs, setPendingRecs] = useState<AiRecommendationRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [modifyingId, setModifyingId] = useState<string | null>(null);
  const [modifyForms, setModifyForms] = useState<Record<string, { assessmentType: string; reason: string }>>({});

  const loadPending = async () => {
    try {
      const data = await fetchDoctorRecommendationsPending();
      setPendingRecs(data.pendingRecommendations ?? []);
    } catch {
      setPendingRecs([]);
    }
  };

  useEffect(() => { void loadPending(); }, [doctor?.id]);

  const runRecommend = async () => {
    if (!selectedPatient || !doctor?.id) return;
    setLoading(true);
    try {
      const result = await evaluatePatientRecommendationsApi(selectedPatient);
      setRecommendations(result.recommendations ?? []);
      setPendingRecs(result.pendingRecommendations ?? []);
      const count = result.recommendations?.length ?? 0;
      const created = result.created ?? 0;
      if (count === 0) {
        toast.info('No new assessment signals detected — patient data looks stable or matching assessments are already assigned');
      } else if (created === 0) {
        toast.info(`${count} signal${count > 1 ? 's' : ''} detected — recommendations already pending your review`);
      } else {
        toast.success(`${created} new assessment suggestion${created > 1 ? 's' : ''} queued for your review`);
      }
      await loadPending();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed');
    } finally {
      setLoading(false);
    }
  };

  const getModifyForm = (rec: AiRecommendationRow) => {
    if (modifyForms[rec.id]) return modifyForms[rec.id];
    return {
      assessmentType: rec.recommended_assessment_type,
      reason: rec.reason || '',
    };
  };

  const toggleModify = (rec: AiRecommendationRow) => {
    if (modifyingId === rec.id) {
      setModifyingId(null);
      return;
    }
    setModifyingId(rec.id);
    setModifyForms((prev) => ({
      ...prev,
      [rec.id]: {
        assessmentType: rec.recommended_assessment_type,
        reason: rec.reason || '',
      },
    }));
  };

  const approveRecommendation = async (rec: AiRecommendationRow, assessmentType?: string, reason?: string) => {
    const form = getModifyForm(rec);
    const type = assessmentType ?? form.assessmentType;
    const reasonText = reason ?? form.reason;
    try {
      await approveRecommendationApi(rec.id, type, reasonText);
      toast.success(`${ASSESSMENT_LABELS[type] || type} assigned to patient`);
      setModifyingId(null);
      await loadPending();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Approve failed');
    }
  };

  const rejectRecommendation = async (rec: AiRecommendationRow) => {
    try {
      await rejectRecommendationApi(rec.id);
      toast.success('Recommendation dismissed');
      setModifyingId(null);
      await loadPending();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Reject failed');
    }
  };

  const confidenceBadge = (confidence: number | null | undefined) => {
    if (confidence == null) return null;
    const color = confidence >= 85 ? 'text-green-700 bg-green-50' : confidence >= 70 ? 'text-amber-700 bg-amber-50' : 'text-[var(--cu-slate)] bg-[var(--cu-paper)]';
    return (
      <span className={`text-[11px] px-2 py-0.5 rounded-full font-medium ${color}`}>
        {confidence}% confidence
      </span>
    );
  };

  return (
    <DoctorLayout>
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
        <p className="text-[16px] text-cu-charcoal leading-[1.54]">
          AI analyzes check-ins, journals, and analytics to suggest multiple assessments — you approve before patients receive them.
        </p>

        <MMCard>
          <MMCardHeader title="Generate AI Analysis" subtitle="Evaluate mood trends, stress, sleep, and journal risk signals" />
          <MMCardBody>
            <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,20rem)_auto] gap-2 sm:gap-3 sm:items-end max-w-xl">
              <div className="w-full">
                <Label className="text-[13px]">Patient</Label>
                <Select value={selectedPatient} onValueChange={setSelectedPatient}>
                  <SelectTrigger className="w-full mt-1.5 rounded-xl border-cu-cloud bg-cu-white h-10 text-[14px]">
                    <SelectValue placeholder="Select patient" />
                  </SelectTrigger>
                  <SelectContent>
                    {patients.map((p) => (
                      <SelectItem key={p.patientRecordId} value={p.patientRecordId}>
                        {patientDisplayName(p)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <button
                type="button"
                className="nexus-btn-primary shrink-0 self-start sm:self-auto disabled:opacity-50"
                onClick={runRecommend}
                disabled={loading || !selectedPatient}
              >
                <Sparkles className="h-4 w-4" /> {loading ? 'Analyzing…' : 'Analyze Patient'}
              </button>
            </div>
          </MMCardBody>
        </MMCard>

        <MMCard>
          <MMCardHeader title="Pending AI Recommendations" subtitle={`${pendingRecs.length} awaiting your review`} />
          <MMCardBody>
            {pendingRecs.length === 0 ? (
              <MMEmptyState message="No pending recommendations. Select a patient and run Analyze to generate suggestions." icon={Sparkles} />
            ) : (
              <div className="space-y-3">
                {pendingRecs.map((rec) => {
                  const form = getModifyForm(rec);
                  const isOpen = modifyingId === rec.id;
                  return (
                    <div key={rec.id} className="p-4 rounded-card border border-cu-cloud">
                      <div className="space-y-1.5">
                        <p className="font-medium flex items-center gap-2">
                          <Brain className="h-4 w-4 text-cu-brand shrink-0" />
                          {ASSESSMENT_LABELS[rec.recommended_assessment_type] || rec.recommended_assessment_type}
                        </p>
                        <p className="text-[13px] text-cu-charcoal">{rec.reason}</p>
                        <div className="flex flex-wrap items-center gap-2 text-[12px] text-cu-charcoal">
                          <Link
                            to={`/doctor/patients/${rec.patient_id}`}
                            className="text-cu-brand hover:underline no-underline font-medium"
                          >
                            {aiRecommendationPatientLabel(rec)}
                          </Link>
                          {confidenceBadge(rec.confidence)}
                        </div>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          type="button"
                          className="nexus-btn-secondary nexus-btn-sm"
                          onClick={() => toggleModify(rec)}
                        >
                          {isOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <Pencil className="h-3.5 w-3.5" />}
                          {isOpen ? 'Close' : 'Modify'}
                        </button>
                        {!isOpen && (
                          <button
                            type="button"
                            className="nexus-btn-primary nexus-btn-sm"
                            onClick={() => approveRecommendation(rec)}
                          >
                            <CheckCircle className="h-3.5 w-3.5" /> Approve
                          </button>
                        )}
                        <button
                          type="button"
                          className="nexus-btn-secondary nexus-btn-sm"
                          onClick={() => rejectRecommendation(rec)}
                        >
                          <XCircle className="h-3.5 w-3.5" /> Reject
                        </button>
                        <button
                          type="button"
                          className="nexus-btn-tertiary nexus-btn-sm"
                          onClick={() => toast.info('Recommendation kept pending — review when ready')}
                        >
                          <Clock className="h-3.5 w-3.5" /> Assign Later
                        </button>
                      </div>
                      {isOpen && (
                        <div className="mt-4 pt-4 border-t border-cu-cloud space-y-3">
                          <div>
                            <Label className="text-[13px]">Assessment type</Label>
                            <Select
                              value={form.assessmentType}
                              onValueChange={(v) => setModifyForms((prev) => ({
                                ...prev,
                                [rec.id]: { ...form, assessmentType: v },
                              }))}
                            >
                              <SelectTrigger className="w-full mt-1.5 rounded-xl border-cu-cloud bg-cu-white h-10 text-[14px]">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {MODIFY_TYPES.map((t) => (
                                  <SelectItem key={t} value={t}>{ASSESSMENT_LABELS[t] || t}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <div>
                            <Label className="text-[13px]">Reason / notes for patient</Label>
                            <Textarea
                              value={form.reason}
                              onChange={(e) => setModifyForms((prev) => ({
                                ...prev,
                                [rec.id]: { ...form, reason: e.target.value },
                              }))}
                              className="mt-1.5 rounded-xl border-cu-cloud"
                              rows={3}
                            />
                          </div>
                          <button
                            type="button"
                            className="nexus-btn-primary nexus-btn-sm"
                            onClick={() => approveRecommendation(rec, form.assessmentType, form.reason)}
                          >
                            <CheckCircle className="h-3.5 w-3.5" /> Approve with changes
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </MMCardBody>
        </MMCard>

        {recommendations.length > 0 && (
          <MMCard>
            <MMCardHeader title="Latest Analysis Results" subtitle={`${recommendations.length} signal${recommendations.length > 1 ? 's' : ''} detected`} />
            <MMCardBody className="space-y-3">
              {recommendations.map((r) => (
                <div key={r.type} className="p-4 rounded-card border border-cu-cloud">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="font-medium">{r.title}</p>
                    {confidenceBadge(r.confidence)}
                  </div>
                  <p className="text-[13px] text-cu-charcoal mt-1">{r.reason}</p>
                </div>
              ))}
            </MMCardBody>
          </MMCard>
        )}

      </motion.div>
    </DoctorLayout>
  );
}
