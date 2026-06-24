import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  AreaChart, Area,
} from 'recharts';
import {
  Heart, Moon, Zap, BookOpen, Flame, CalendarCheck, Sparkles,
  TrendingDown, Lightbulb, ArrowRight,
} from 'lucide-react';
import { PatientLayout } from '@/layouts/PatientLayout';
import { MMCard, MMCardHeader, MMCardBody, MMEmptyState } from '@/components/design/MMPageHeader';
import { StatCard } from '@/components/clinical/StatCard';
import { MoodBadge } from '@/components/MoodBadge';
import { ClinicalChartTooltip } from '@/components/clinical/ClinicalChartTooltip';
import { fetchPatientAnalytics } from '@/lib/patientApi';
import {
  intensity5Label, moodLabel, sleepQualityLabel, yAxisTickScale5,
} from '@/lib/moodLabels';
import { MOOD_CONFIG, type Mood } from '@/types/journal';
import { cn } from '@/lib/utils';

type TrendDirection = 'up' | 'down' | 'stable';
type DayRange = 7 | 30 | 90;

type MoodPoint = {
  date: string;
  mood: number;
  energy: number;
  stress: number;
  anxiety: number | null;
  sleep: number;
};

type AnalyticsStats = {
  avgMood: number;
  avgStress: number;
  avgAnxiety: number;
  avgSleep: number;
  avgEnergy: number;
  journalSentiment: number;
  highRiskJournals: number;
};

type AnalyticsInsights = {
  checkInCount: number;
  checkInDays: number;
  daysInRange: number;
  missedDays: number;
  streak: number;
  engagementPercent: number;
  hasAnxietyData: boolean;
  moodTrendDirection: TrendDirection;
  moodChangePercent: number;
  sleepTrendDirection: TrendDirection;
  stressTrendDirection: TrendDirection;
  dominantCheckInMood: string | null;
  journalDominantMood: string | null;
  journalEntryCount: number;
  highRiskCount: number;
  tips: string[];
};

const DAY_OPTIONS: DayRange[] = [7, 30, 90];

function scaleLabel(score: number, metric: 'mood' | 'sleep' | 'stress' | 'anxiety' | 'energy' = 'mood'): string {
  if (metric === 'mood') return moodLabel(score);
  if (metric === 'sleep') return sleepQualityLabel(score);
  return intensity5Label(score);
}

function trendWord(direction: TrendDirection): string {
  if (direction === 'stable') return 'holding steady';
  return direction === 'up' ? 'trending up' : 'trending down';
}

function sentimentLabel(score: number): string {
  if (score > 0.2) return 'Mostly positive';
  if (score < -0.2) return 'More challenging';
  return 'Mixed or balanced';
}

function buildInsightCards(insights: AnalyticsInsights, stats: AnalyticsStats, days: DayRange) {
  const cards: { text: string; tone: 'default' | 'success' | 'warning' }[] = [];

  if (insights.checkInDays === 0) {
    cards.push({
      text: 'Start with a daily check-in to see how your mood, sleep, and energy change over time.',
      tone: 'default',
    });
    return cards;
  }

  if (insights.streak >= 2) {
    cards.push({
      text: `You're on a ${insights.streak}-day check-in streak — great consistency.`,
      tone: 'success',
    });
  }

  cards.push({
    text: `You checked in ${insights.checkInDays} of the last ${days} days (${insights.engagementPercent}% of days).`,
    tone: insights.engagementPercent >= 50 ? 'success' : 'default',
  });

  if (insights.moodTrendDirection !== 'stable' && Math.abs(insights.moodChangePercent) >= 8) {
    const dir = insights.moodTrendDirection === 'up' ? 'improved' : 'eased';
    cards.push({
      text: `Your mood ${dir} about ${Math.abs(insights.moodChangePercent)}% compared to earlier in this period.`,
      tone: insights.moodTrendDirection === 'up' ? 'success' : 'warning',
    });
  }

  if (insights.sleepTrendDirection === 'down') {
    cards.push({
      text: 'Sleep quality has been lower than earlier in this period.',
      tone: 'warning',
    });
  }

  if (stats.avgStress >= 4) {
    cards.push({
      text: 'Stress levels have been on the higher side lately — be gentle with yourself.',
      tone: 'warning',
    });
  }

  if (insights.journalEntryCount > 0 && insights.journalDominantMood) {
    const moodLabel = MOOD_CONFIG[insights.journalDominantMood as Mood]?.label ?? insights.journalDominantMood;
    cards.push({
      text: `Your journal entries often reflect feeling ${moodLabel.toLowerCase()} during this period.`,
      tone: 'default',
    });
  }

  return cards.slice(0, 4);
}

function buildAssessmentInsightCards(trends: Array<{ title: string; latestSeverity: string; trend: number | null }>) {
  const cards: { text: string; tone: 'default' | 'success' | 'warning' }[] = [];
  for (const t of trends) {
    if (!['Moderate', 'Moderately Severe', 'Severe', 'Elevated'].includes(t.latestSeverity)) continue;
    const trendNote = t.trend != null && t.trend !== 0
      ? ` (${t.trend > 0 ? 'up from last time' : 'improved since last time'})`
      : '';
    cards.push({
      text: `Your latest ${t.title} result was ${t.latestSeverity.toLowerCase()}${trendNote}.`,
      tone: 'warning',
    });
  }
  return cards.slice(0, 2);
}

function ChartTooltip({ active, payload, label }: { active?: boolean; payload?: Array<{ name?: string; value?: number; color?: string }>; label?: string }) {
  return (
    <ClinicalChartTooltip
      active={active}
      payload={payload}
      label={label}
      scale={5}
      metricScales={{ stress: 5, anxiety: 5, energy: 5, sleep: 5, mood: 5 }}
    />
  );
}

export default function PatientAnalytics() {
  const [days, setDays] = useState<DayRange>(30);
  const [moodData, setMoodData] = useState<MoodPoint[]>([]);
  const [stats, setStats] = useState<AnalyticsStats>({
    avgMood: 0, avgStress: 0, avgAnxiety: 0, avgSleep: 0, avgEnergy: 0,
    journalSentiment: 0, highRiskJournals: 0,
  });
  const [insights, setInsights] = useState<AnalyticsInsights | null>(null);
  const [assessmentTrends, setAssessmentTrends] = useState<Array<{
    assessment_type: string;
    title: string;
    latestScore: number;
    latestSeverity: string;
    trend: number | null;
    completed_at: string;
  }>>([]);
  const [loading, setLoading] = useState(true);

  const loadAnalytics = useCallback(async (range: DayRange) => {
    setLoading(true);
    try {
      const data = await fetchPatientAnalytics(range);
      setMoodData(data.moodData ?? []);
      setStats(data.stats ?? {
        avgMood: 0, avgStress: 0, avgAnxiety: 0, avgSleep: 0, avgEnergy: 0,
        journalSentiment: 0, highRiskJournals: 0,
      });
      setInsights(data.insights ?? null);
      setAssessmentTrends(data.assessments?.trends ?? []);
    } catch {
      setMoodData([]);
      setInsights(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAnalytics(days);
  }, [days, loadAnalytics]);

  const hasData = moodData.length > 0;
  const hasAnxietyData = insights?.hasAnxietyData ?? moodData.some((d) => d.anxiety != null);
  const insightCards = useMemo(
    () => [
      ...(insights ? buildInsightCards(insights, stats, days) : []),
      ...buildAssessmentInsightCards(assessmentTrends),
    ].slice(0, 5),
    [insights, stats, days, assessmentTrends],
  );

  const snapshotSummary = useMemo(() => {
    if (!hasData || !insights) {
      return 'Your personal wellness overview will appear here once you complete a few daily check-ins.';
    }
    const moodPhrase = stats.avgMood ? `Overall mood: ${scaleLabel(stats.avgMood).toLowerCase()}` : '';
    const sleepPhrase = stats.avgSleep ? `sleep ${trendWord(insights.sleepTrendDirection)}` : '';
    const stressPhrase = stats.avgStress >= 3.5 ? 'stress has been noticeable' : 'stress has been manageable';
    return [moodPhrase, sleepPhrase, stressPhrase].filter(Boolean).join(', ') + '.';
  }, [hasData, insights, stats]);

  const timeRangeToggle = (
    <div className="inline-flex rounded-pill border border-cu-cloud bg-cu-paper p-1 gap-0.5">
      {DAY_OPTIONS.map((option) => (
        <button
          key={option}
          type="button"
          onClick={() => setDays(option)}
          className={cn(
            'px-3 py-1.5 rounded-pill text-[12px] font-medium transition-colors',
            days === option ? 'bg-cu-brand text-white' : 'text-cu-charcoal hover:text-cu-ink',
          )}
        >
          {option}d
        </button>
      ))}
    </div>
  );

  return (
    <PatientLayout headerActions={timeRangeToggle}>
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="space-y-6 pb-20 lg:pb-0">
        <p className="text-[16px] text-cu-charcoal leading-[1.54]">
          See how you&apos;ve been feeling over the last {days} days — based on your daily check-ins and journal entries.
        </p>

        {/* Hero wellness snapshot */}
        <MMCard className="overflow-hidden">
          <div className="relative px-6 pt-6 pb-5 bg-gradient-to-br from-cu-brand/8 via-cu-white to-cu-paper">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-card bg-cu-brand/10 flex items-center justify-center shrink-0">
                <Sparkles className="h-5 w-5 text-cu-brand" />
              </div>
              <div className="min-w-0">
                <h2 className="font-sans text-[18px] font-medium text-cu-ink tracking-[-0.01em]">
                  Your wellness snapshot
                </h2>
                <p className="text-[14px] text-cu-charcoal mt-1 leading-relaxed">
                  {loading ? 'Loading your trends…' : snapshotSummary}
                </p>
              </div>
            </div>

            {!loading && insights && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5">
                <div className="rounded-xl bg-cu-white/80 border border-cu-cloud px-3 py-2.5">
                  <p className="text-[11px] text-cu-slate">Check-in streak</p>
                  <p className="text-[20px] font-medium text-cu-ink flex items-center gap-1.5 mt-0.5">
                    <Flame className="h-4 w-4 text-cu-warning" />
                    {insights.streak} {insights.streak === 1 ? 'day' : 'days'}
                  </p>
                </div>
                <div className="rounded-xl bg-cu-white/80 border border-cu-cloud px-3 py-2.5">
                  <p className="text-[11px] text-cu-slate">Days tracked</p>
                  <p className="text-[20px] font-medium text-cu-ink flex items-center gap-1.5 mt-0.5">
                    <CalendarCheck className="h-4 w-4 text-cu-brand" />
                    {insights.checkInDays}/{insights.daysInRange}
                  </p>
                </div>
                <div className="rounded-xl bg-cu-white/80 border border-cu-cloud px-3 py-2.5">
                  <p className="text-[11px] text-cu-slate">Overall mood</p>
                  <p className="text-[20px] font-medium text-cu-ink mt-0.5">
                    {hasData ? scaleLabel(stats.avgMood) : '—'}
                  </p>
                </div>
                <div className="rounded-xl bg-cu-white/80 border border-cu-cloud px-3 py-2.5">
                  <p className="text-[11px] text-cu-slate">Journal entries</p>
                  <p className="text-[20px] font-medium text-cu-ink flex items-center gap-1.5 mt-0.5">
                    <BookOpen className="h-4 w-4 text-cu-brand" />
                    {insights.journalEntryCount}
                  </p>
                </div>
              </div>
            )}
          </div>
        </MMCard>

        {/* Insight cards */}
        {!loading && insightCards.length > 0 && (
          <div className="grid sm:grid-cols-2 gap-3">
            {insightCards.map((card, i) => (
              <motion.div
                key={card.text}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.05 }}
                className={cn(
                  'rounded-card border px-4 py-3 text-[14px] leading-relaxed',
                  card.tone === 'success' && 'border-cu-success/30 bg-cu-success/8 text-cu-ink',
                  card.tone === 'warning' && 'border-cu-warning/30 bg-cu-warning/8 text-cu-ink',
                  card.tone === 'default' && 'border-cu-cloud bg-cu-white text-cu-charcoal',
                )}
              >
                {card.text}
              </motion.div>
            ))}
          </div>
        )}

        {/* Average scores — patient-friendly labels */}
        <div>
          <h3 className="text-[14px] font-medium text-cu-ink mb-3">Your averages this period</h3>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              title="How you've felt"
              value={hasData ? scaleLabel(stats.avgMood) : '—'}
              icon={Heart}
              subtitle={hasData ? `${stats.avgMood}/5 scale` : 'No check-ins yet'}
              variant={stats.avgMood >= 4 ? 'success' : stats.avgMood > 0 && stats.avgMood <= 2 ? 'warning' : 'default'}
            />
            <StatCard
              title="Stress level"
              value={hasData ? scaleLabel(stats.avgStress, 'stress') : '—'}
              icon={TrendingDown}
              subtitle={hasData ? `${intensity5Label(stats.avgStress)} stress` : undefined}
              variant={stats.avgStress >= 4 ? 'warning' : 'default'}
            />
            <StatCard
              title="Sleep quality"
              value={hasData ? scaleLabel(stats.avgSleep, 'sleep') : '—'}
              icon={Moon}
              subtitle={insights ? `Sleep ${trendWord(insights.sleepTrendDirection)}` : 'Quality score'}
            />
            <StatCard
              title="Energy level"
              value={hasData ? scaleLabel(stats.avgEnergy, 'energy') : '—'}
              icon={Zap}
              subtitle={hasData ? `${intensity5Label(stats.avgEnergy)} energy` : undefined}
            />
          </div>
        </div>

        {/* Assessment trends */}
        {!loading && assessmentTrends.length > 0 && (
          <MMCard>
            <MMCardHeader title="Your assessment results" subtitle="Latest screening scores from your doctor" />
            <MMCardBody className="space-y-2">
              {assessmentTrends.map((t) => (
                <div key={t.assessment_type} className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl border border-cu-cloud">
                  <div>
                    <p className="text-[14px] font-medium text-cu-ink">{t.title}</p>
                    <p className="text-[12px] text-cu-slate">{t.latestSeverity} severity</p>
                  </div>
                  <div className="text-right">
                    <p className="text-[14px] font-medium">{t.latestScore}</p>
                    {t.trend != null && t.trend !== 0 && (
                      <p className={`text-[11px] ${t.trend > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>
                        {t.trend > 0 ? 'Higher' : 'Lower'} than last time ({t.trend > 0 ? '+' : ''}{t.trend})
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </MMCardBody>
          </MMCard>
        )}

        {/* Daily check-in trends */}
        <MMCard>
          <MMCardHeader
            title="Daily check-in trends"
            subtitle="Each line is rated from Very Low to Very High (or Excellent for sleep)."
          />
          <MMCardBody>
            {loading ? (
              <MMEmptyState message="Loading your trends…" />
            ) : !hasData ? (
              <MMEmptyState
                message="No check-in data yet"
                hint="Complete a daily check-in to start seeing your mood, sleep, and energy patterns."
                icon={Heart}
              />
            ) : (
              <ResponsiveContainer width="100%" height={280}>
                <LineChart data={moodData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis domain={[1, 5]} tick={{ fontSize: 9 }} ticks={[1, 2, 3, 4, 5]} tickFormatter={(v) => yAxisTickScale5(v, 'mood')} width={56} />
                  <Tooltip content={<ChartTooltip />} />
                  <Line type="monotone" dataKey="mood" stroke="#5347CE" strokeWidth={2} dot={false} name="Mood" />
                  <Line type="monotone" dataKey="stress" stroke="#4896FE" strokeWidth={2} dot={false} name="Stress" />
                  <Line type="monotone" dataKey="sleep" stroke="#16C8C7" strokeWidth={2} dot={false} name="Sleep" />
                  <Line type="monotone" dataKey="energy" stroke="#887CFD" strokeWidth={2} dot={false} name="Energy" />
                </LineChart>
              </ResponsiveContainer>
            )}
          </MMCardBody>
        </MMCard>

        {/* Anxiety trend */}
        <MMCard>
          <MMCardHeader
            title="Anxiety over time"
            subtitle={hasAnxietyData ? 'From your check-in anxiety ratings' : 'Uses stress as an estimate until you rate anxiety in check-ins'}
          />
          <MMCardBody>
            {!hasAnxietyData && hasData ? (
              <p className="text-[13px] text-cu-charcoal mb-4 p-3 bg-cu-warning/10 rounded-xl border border-cu-warning/20">
                Rate anxiety during daily check-ins to see your own anxiety trend here.
              </p>
            ) : null}
            {loading || !hasData ? (
              <MMEmptyState
                message={loading ? 'Loading…' : 'Start with a daily check-in to see trends.'}
                hint={!loading ? 'Your first check-in takes about 2 minutes.' : undefined}
              />
            ) : (
              <ResponsiveContainer width="100%" height={220}>
                <AreaChart data={moodData.map((d) => ({
                  ...d,
                  anxietyDisplay: d.anxiety ?? d.stress,
                }))}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis domain={[1, 5]} tick={{ fontSize: 9 }} ticks={[1, 2, 3, 4, 5]} tickFormatter={(v) => yAxisTickScale5(v, 'mood')} width={56} />
                  <Tooltip content={<ChartTooltip />} />
                  <Area type="monotone" dataKey="anxietyDisplay" stroke="#887CFD" fill="#887CFD" fillOpacity={0.15} strokeWidth={2} name="Anxiety" />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </MMCardBody>
        </MMCard>

        {/* From your journal */}
        <MMCard>
          <MMCardHeader
            title="From your journal"
            subtitle="Themes picked up from your journal entries by AI — not a diagnosis."
            action={
              insights && insights.journalEntryCount > 0 ? (
                <Link to="/history" className="text-[12px] text-cu-brand hover:underline inline-flex items-center gap-1">
                  View entries <ArrowRight className="h-3 w-3" />
                </Link>
              ) : undefined
            }
          />
          <MMCardBody>
            {loading ? (
              <MMEmptyState message="Loading journal insights…" />
            ) : !insights?.journalEntryCount ? (
              <MMEmptyState
                message="No journal entries in this period"
                hint="Writing in your journal helps you reflect — and unlocks mood themes here."
                icon={BookOpen}
              />
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-4">
                  {insights.journalDominantMood && (
                    <div>
                      <p className="text-[11px] text-cu-slate mb-1.5">Most common mood in entries</p>
                      <MoodBadge mood={insights.journalDominantMood as Mood} size="md" />
                    </div>
                  )}
                  <div>
                    <p className="text-[11px] text-cu-slate mb-1.5">Overall tone</p>
                    <p className="text-[15px] font-medium text-cu-ink">{sentimentLabel(stats.journalSentiment)}</p>
                  </div>
                  <div>
                    <p className="text-[11px] text-cu-slate mb-1.5">Entries analyzed</p>
                    <p className="text-[15px] font-medium text-cu-ink">{insights.journalEntryCount}</p>
                  </div>
                </div>
                {insights.highRiskCount > 0 && (
                  <p className="text-[13px] text-cu-charcoal p-3 rounded-xl bg-cu-warning/10 border border-cu-warning/20">
                    {insights.highRiskCount} {insights.highRiskCount === 1 ? 'entry' : 'entries'} flagged for extra support.
                    If you&apos;re struggling, reach out to someone you trust or your care team.
                  </p>
                )}
              </div>
            )}
          </MMCardBody>
        </MMCard>

        {/* Wellness tips */}
        {!loading && insights?.tips && insights.tips.length > 0 && (
          <MMCard>
            <MMCardHeader title="Gentle reminders" subtitle="General wellness ideas — not medical advice." />
            <MMCardBody className="space-y-3">
              {insights.tips.map((tip) => (
                <div key={tip} className="flex items-start gap-3 text-[14px] text-cu-charcoal leading-relaxed">
                  <Lightbulb className="h-4 w-4 text-cu-brand shrink-0 mt-0.5" />
                  <p>{tip}</p>
                </div>
              ))}
            </MMCardBody>
          </MMCard>
        )}

        {!loading && !hasData && (
          <div className="text-center">
            <Link
              to="/patient/check-in"
              className="inline-flex items-center gap-2 rounded-pill bg-cu-brand text-white px-5 py-2.5 text-[14px] font-medium hover:opacity-90 transition-opacity"
            >
              Start your first check-in <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        )}

        <p className="text-[11px] text-[#7a7a7a] text-center leading-relaxed">
          For educational and monitoring purposes only. This page does not provide medical diagnosis or treatment.
        </p>
      </motion.div>
    </PatientLayout>
  );
}
