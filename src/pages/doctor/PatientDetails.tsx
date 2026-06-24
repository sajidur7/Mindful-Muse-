import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Printer, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DoctorLayout } from '@/layouts/DoctorLayout';
import { MMCard, MMCardHeader, MMCardBody, MMEmptyState } from '@/components/design/MMPageHeader';
import { PatientTimeline } from '@/components/clinical/PatientTimeline';
import { DoctorClinicalAnalytics } from '@/components/clinical/DoctorClinicalAnalytics';
import { RiskBadge } from '@/components/clinical/RiskBadge';
import { DoctorCheckInSummaryCard } from '@/components/clinical/DoctorCheckInSummaryCard';
import { WellnessScoreCard, WeeklySummaryCard } from '@/components/clinical/WellnessScoreCard';
import { useDoctorProfile, usePatientTimeline } from '@/hooks/useClinical';
import { fetchPatientReportDataWithAi, printPatientReport } from '@/lib/generatePatientReport';
import { fetchDoctorPatientClinicalData, fetchPatientAssessmentHistory } from '@/lib/doctorApi';
import {
  computeWellnessScore, generateWeeklySummary, computeEarlyWarnings,
  PATIENT_TAG_PRESETS, logClinicalAudit,
} from '@/lib/clinicalPlatform';
import { supabase } from '@/integrations/supabase/client';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { ClinicalChartTooltip } from '@/components/clinical/ClinicalChartTooltip';
import { moodLabel, yAxisTickScale5 } from '@/lib/moodLabels';
import { format } from 'date-fns';

export default function PatientDetails() {
  const { patientId } = useParams<{ patientId: string }>();
  const { doctor } = useDoctorProfile();
  const { events, loading } = usePatientTimeline(patientId, { asDoctor: true });
  const [patient, setPatient] = useState<any>(null);
  const [moodData, setMoodData] = useState<any[]>([]);
  const [journals, setJournals] = useState<any[]>([]);
  const [wellness, setWellness] = useState<any>(null);
  const [weeklySummary, setWeeklySummary] = useState<any>(null);
  const [tags, setTags] = useState<string[]>([]);
  const [interventions, setInterventions] = useState<any[]>([]);
  const [assessments, setAssessments] = useState<any[]>([]);
  const [phq9History, setPhq9History] = useState<Array<{ date: string; score: number }>>([]);
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    if (!patientId) return;
    fetchDoctorPatientClinicalData(patientId)
      .then((data) => {
        setPatient(data.patient);
        setMoodData((data.moodData ?? []).map((m: any) => ({
          date: format(new Date(m.date), 'MMM d'),
          mood: m.mood,
          stress: m.stress,
          anxiety: m.anxiety,
          sleep: m.sleep,
        })));
        setJournals(data.journals ?? []);
        setWellness(data.wellness);
        setWeeklySummary(data.weeklySummary);
        setTags(data.tags ?? []);
        setInterventions(data.interventions ?? []);
        setAssessments(data.assessments ?? []);
      })
      .catch((e) => toast.error(e instanceof Error ? e.message : 'Failed to load patient'));
    fetchPatientAssessmentHistory(patientId, 'phq9')
      .then(({ history }) => setPhq9History(
        (history ?? []).map((h) => ({
          date: format(new Date(h.completed_at), 'MMM d'),
          score: Number(h.score),
        })),
      ))
      .catch(() => setPhq9History([]));
    logClinicalAudit({ patientId, actionType: 'viewed_patient_profile' });
  }, [patientId]);

  const refreshWellness = async () => {
    if (!patientId || !doctor?.id) return;
    setGenerating(true);
    try {
      const scores = await computeWellnessScore(patientId);
      setWellness(scores);
      if (scores) {
        await computeEarlyWarnings(patientId, doctor.id);
        toast.success('Wellness score updated');
      } else {
        toast.message('No check-in or journal data yet — score unavailable');
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed');
    } finally {
      setGenerating(false);
    }
  };

  const generateSummary = async () => {
    if (!patientId || !doctor?.id) return;
    setGenerating(true);
    try {
      const { summary } = await generateWeeklySummary(patientId, doctor.id);
      setWeeklySummary(summary);
      toast.success('Weekly summary generated');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed');
    } finally {
      setGenerating(false);
    }
  };

  const toggleTag = async (tag: string) => {
    if (!patientId || !doctor?.id) return;
    if (tags.includes(tag)) {
      await supabase.from('patient_tags').delete().eq('patient_id', patientId).eq('doctor_id', doctor.id).eq('tag', tag);
      setTags((t) => t.filter((x) => x !== tag));
    } else {
      await supabase.from('patient_tags').insert({ patient_id: patientId, doctor_id: doctor.id, tag });
      setTags((t) => [...t, tag]);
    }
  };

  return (
    <DoctorLayout title={patient?.name || patient?.email || 'Patient Details'}>
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
        <div className="flex items-center gap-4 flex-wrap">
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap gap-2">
              <p className="text-[var(--cu-ink)] font-mono text-[13px]">{patient?.patient_id}</p>
              {tags.map((t) => <span key={t} className="text-[11px] px-2 py-0.5 rounded-full bg-[#f5f5f7]">{t}</span>)}
            </div>
          </div>
          <div className="flex gap-2 flex-wrap">
            <button type="button" className="mm-btn-secondary text-[13px] py-2 px-3 inline-flex items-center gap-1" onClick={refreshWellness} disabled={generating}>
              <Sparkles className="h-4 w-4" /> Refresh Score
            </button>
            {patientId && doctor?.id && (
              <button type="button" className="mm-btn-secondary inline-flex items-center gap-2 text-[14px] py-2 px-4"
                onClick={async () => {
                  const data = await fetchPatientReportDataWithAi(patientId, doctor.id);
                  if (!data) { toast.error('Could not generate report'); return; }
                  printPatientReport(data);
                  toast.success('AI report opened — Print to save as PDF');
                }}>
                <Printer className="h-4 w-4" /> AI Report
              </button>
            )}
          </div>
        </div>

        {wellness && (
          <WellnessScoreCard
            score={wellness.wellness_score}
            engagementScore={wellness.engagement_score}
            riskLevel={wellness.risk_level}
            components={{
              mood: wellness.mood_component, journal: wellness.journal_component,
              assessment: wellness.assessment_component, sleep: wellness.sleep_component, activity: wellness.activity_component,
            }}
          />
        )}

        {weeklySummary ? (
          <WeeklySummaryCard summary={weeklySummary.summary_text} recommendedAction={weeklySummary.recommended_action} moodChangePct={weeklySummary.mood_change_pct} />
        ) : (
          <button type="button" className="mm-btn-secondary w-full" onClick={generateSummary} disabled={generating}>Generate AI Weekly Summary</button>
        )}

        {patientId && <DoctorCheckInSummaryCard patientRecordId={patientId} />}

        {patientId && <DoctorClinicalAnalytics patientRecordId={patientId} />}

        {phq9History.length > 0 && (
          <MMCard>
            <MMCardHeader title="PHQ-9 Score Trend" subtitle="Depression screening scores over time" />
            <MMCardBody>
              <ResponsiveContainer width="100%" height={220}>
                <LineChart data={phq9History}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis domain={[0, 27]} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Line type="monotone" dataKey="score" stroke="var(--cu-brand)" strokeWidth={2} dot={{ r: 4 }} name="PHQ-9" />
                </LineChart>
              </ResponsiveContainer>
            </MMCardBody>
          </MMCard>
        )}

        <Tabs defaultValue="overview">
          <TabsList className="rounded-xl bg-[#f5f5f7] p-1 flex-wrap h-auto">
            {['overview', 'journals', 'care', 'timeline'].map((v) => (
              <TabsTrigger key={v} value={v} className="rounded-lg data-[state=active]:bg-white capitalize">{v}</TabsTrigger>
            ))}
          </TabsList>

          <TabsContent value="overview" className="space-y-4 mt-4">
            <MMCard>
              <MMCardHeader title="Mood, Stress & Anxiety Trends" />
              <MMCardBody>
                {moodData.length === 0 ? <MMEmptyState message="No check-in data yet." /> : (
                  <ResponsiveContainer width="100%" height={260}>
                    <LineChart data={moodData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                      <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                      <YAxis domain={[1, 5]} tick={{ fontSize: 9 }} ticks={[1, 2, 3, 4, 5]} tickFormatter={(v) => yAxisTickScale5(v, 'mood')} width={56} />
                      <Tooltip content={<ClinicalChartTooltip scale={5} metricScales={{ stress: 5, anxiety: 5, sleep: 5 }} />} />
                      <Line type="monotone" dataKey="mood" stroke="var(--cu-ink)" strokeWidth={2} dot={false} name="Mood" />
                      <Line type="monotone" dataKey="stress" stroke="#f97316" strokeWidth={2} dot={false} name="Stress" />
                      <Line type="monotone" dataKey="sleep" stroke="#8b5cf6" strokeWidth={2} dot={false} name="Sleep" />
                    </LineChart>
                  </ResponsiveContainer>
                )}
              </MMCardBody>
            </MMCard>
            {assessments.filter((a) => a.status === 'completed').length > 0 && (
              <MMCard>
                <MMCardHeader title="Assessment History" subtitle="Latest completed screenings" />
                <MMCardBody className="space-y-2">
                  {assessments.filter((a) => a.status === 'completed').slice(0, 8).map((a) => (
                    <div key={a.id} className="flex flex-wrap justify-between gap-2 p-3 rounded-xl border border-[#e0e0e0]">
                      <div>
                        <p className="text-[14px] font-medium">{a.title || a.assessment_type}</p>
                        <p className="text-[12px] text-[#646464]">{a.severity ?? '—'} · {a.completed_at ? format(new Date(a.completed_at), 'MMM d, yyyy') : ''}</p>
                      </div>
                      <p className="text-[14px] font-semibold">{a.score ?? '—'}</p>
                    </div>
                  ))}
                </MMCardBody>
              </MMCard>
            )}
            <MMCard>
              <MMCardHeader title="Patient Tags" />
              <MMCardBody className="flex flex-wrap gap-2">
                {PATIENT_TAG_PRESETS.map((tag) => (
                  <button key={tag} type="button" onClick={() => toggleTag(tag)}
                    className={`text-[12px] px-3 py-1.5 rounded-full border ${tags.includes(tag) ? 'bg-[var(--cu-ink)] text-white border-[var(--cu-ink)]' : 'border-[#e0e0e0]'}`}>
                    {tag}
                  </button>
                ))}
              </MMCardBody>
            </MMCard>
          </TabsContent>

          <TabsContent value="journals" className="space-y-3 mt-4">
            {journals.length === 0 ? <MMCard><MMEmptyState message="No journal entries." /></MMCard> : journals.map((j) => {
              const analysis = Array.isArray(j.mood_analysis_results) ? j.mood_analysis_results[0] : j.mood_analysis_results;
              return (
                <MMCard key={j.id}><MMCardBody>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <p className="text-[15px] font-medium">{j.title || 'Journal Entry'}</p>
                    {analysis?.risk_level && <RiskBadge level={analysis.risk_level} />}
                  </div>
                  <p className="text-[14px] text-[#646464] line-clamp-3">{j.content}</p>
                </MMCardBody></MMCard>
              );
            })}
          </TabsContent>

          <TabsContent value="care" className="space-y-4 mt-4">
            {interventions.length === 0 ? <MMEmptyState message="No suggested interventions." /> : interventions.map((i) => (
              <MMCard key={i.id}><MMCardBody>
                <p className="font-medium">{i.title}</p>
                <p className="text-[13px] text-[#646464]">{i.description}</p>
              </MMCardBody></MMCard>
            ))}
          </TabsContent>

          <TabsContent value="timeline" className="mt-4">
            <MMCard><MMCardHeader title="Patient Timeline" /><MMCardBody><PatientTimeline events={events} loading={loading} /></MMCardBody></MMCard>
          </TabsContent>
        </Tabs>
      </motion.div>
    </DoctorLayout>
  );
}
