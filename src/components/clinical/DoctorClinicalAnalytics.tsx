import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts';
import {
  Heart, Moon, BookOpen, Flame, CalendarCheck, FileText, AlertTriangle,
} from 'lucide-react';
import { MMCard, MMCardHeader, MMCardBody, MMEmptyState } from '@/components/design/MMPageHeader';
import { StatCard } from '@/components/clinical/StatCard';
import { MoodBadge } from '@/components/MoodBadge';
import { AssessmentStatusBadge } from '@/components/clinical/EngagementBadge';
import { fetchDoctorPatientAnalytics, type DoctorPatientAnalytics } from '@/lib/doctorApi';
import { ClinicalChartTooltip } from '@/components/clinical/ClinicalChartTooltip';
import {
  intensity5Label, moodLabel, sleepQualityLabel, yAxisTickScale5,
} from '@/lib/moodLabels';
import { MOOD_CONFIG, type Mood } from '@/types/journal';
import { cn } from '@/lib/utils';

type DayRange = 7 | 30 | 90;
const DAY_OPTIONS: DayRange[] = [7, 30, 90];

function scaleLabel(score: number, metric: 'mood' | 'sleep' | 'stress' | 'energy' = 'mood'): string {
  if (metric === 'mood') return moodLabel(score);
  if (metric === 'sleep') return sleepQualityLabel(score);
  return intensity5Label(score);
}

function trendWord(direction: string): string {
  if (direction === 'stable') return 'holding steady';
  return direction === 'up' ? 'trending up' : 'trending down';
}

function buildClinicalInsightCards(data: DoctorPatientAnalytics, days: DayRange) {
  const { insights, stats } = data;
  const cards: { text: string; tone: 'default' | 'success' | 'warning' }[] = [];

  if (insights.daysSinceLastCheckIn != null && insights.daysSinceLastCheckIn >= 60) {
    cards.push({
      text: `No check-in in ${insights.daysSinceLastCheckIn} days — consider reaching out to re-engage.`,
      tone: 'warning',
    });
  }

  if (insights.checkInDays === 0) {
    cards.push({ text: 'No check-ins recorded in this period.', tone: 'warning' });
    return cards;
  }

  cards.push({
    text: `Checked in ${insights.checkInDays} of the last ${days} days (${insights.engagementPercent}% engagement).`,
    tone: insights.engagementPercent >= 50 ? 'success' : 'default',
  });

  if (insights.streak >= 3) {
    cards.push({ text: `${insights.streak}-day check-in streak — good engagement pattern.`, tone: 'success' });
  }

  if (insights.moodTrendDirection !== 'stable' && Math.abs(insights.moodChangePercent) >= 8) {
    const dir = insights.moodTrendDirection === 'up' ? 'improved' : 'declined';
    cards.push({
      text: `Mood ${dir} about ${Math.abs(insights.moodChangePercent)}% compared to earlier in this period.`,
      tone: insights.moodTrendDirection === 'up' ? 'success' : 'warning',
    });
  }

  if (stats.avgStress >= 4) {
    cards.push({ text: 'Stress levels have been elevated during check-ins.', tone: 'warning' });
  }

  if (insights.highRiskCount > 0) {
    cards.push({
      text: `${insights.highRiskCount} journal ${insights.highRiskCount === 1 ? 'entry' : 'entries'} flagged as high risk.`,
      tone: 'warning',
    });
  }

  const elevatedTrends = data.assessments?.trends?.filter((t) =>
    ['Moderate', 'Moderately Severe', 'Severe', 'Elevated'].includes(t.latestSeverity),
  ) ?? [];
  for (const t of elevatedTrends.slice(0, 2)) {
    const trendNote = t.trend != null && t.trend !== 0
      ? ` (${t.trend > 0 ? '+' : ''}${t.trend} vs prior)`
      : '';
    cards.push({
      text: `Latest ${t.title}: ${t.latestSeverity} severity${trendNote}.`,
      tone: 'warning',
    });
  }

  return cards.slice(0, 5);
}

export function DoctorClinicalAnalytics({ patientRecordId }: { patientRecordId: string }) {
  const [days, setDays] = useState<DayRange>(30);
  const [data, setData] = useState<DoctorPatientAnalytics | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (range: DayRange) => {
    setLoading(true);
    try {
      const result = await fetchDoctorPatientAnalytics(patientRecordId, range);
      setData(result);
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [patientRecordId]);

  useEffect(() => { void load(days); }, [days, load]);

  const hasData = (data?.moodData?.length ?? 0) > 0;
  const insightCards = useMemo(
    () => (data ? buildClinicalInsightCards(data, days) : []),
    [data, days],
  );

  const snapshotSummary = useMemo(() => {
    if (!data || !hasData) return 'Clinical overview will appear once the patient completes daily check-ins.';
    const { stats, insights } = data;
    const parts = [
      stats.avgMood ? `Average mood: ${scaleLabel(stats.avgMood).toLowerCase()}` : '',
      insights.sleepTrendDirection ? `sleep ${trendWord(insights.sleepTrendDirection)}` : '',
      stats.avgStress >= 3.5 ? 'stress elevated' : 'stress manageable',
    ].filter(Boolean);
    return parts.join(', ') + '.';
  }, [data, hasData]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="font-sans text-[18px] font-medium text-cu-ink">Clinical Analytics</h2>
          <p className="text-[13px] text-cu-charcoal mt-0.5">Patient wellness trends over the last {days} days</p>
        </div>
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
      </div>

      <MMCard className="overflow-hidden">
        <div className="relative px-6 pt-6 pb-5 bg-gradient-to-br from-cu-brand/8 via-cu-white to-cu-paper">
          <p className="text-[14px] text-cu-charcoal leading-relaxed">
            {loading ? 'Loading clinical trends…' : snapshotSummary}
          </p>
          {!loading && data?.insights && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4">
              <div className="rounded-xl bg-cu-white/80 border border-cu-cloud px-3 py-2.5">
                <p className="text-[11px] text-cu-slate">Check-in streak</p>
                <p className="text-[18px] font-medium text-cu-ink flex items-center gap-1.5 mt-0.5">
                  <Flame className="h-4 w-4 text-cu-warning" />
                  {data.insights.streak} days
                </p>
              </div>
              <div className="rounded-xl bg-cu-white/80 border border-cu-cloud px-3 py-2.5">
                <p className="text-[11px] text-cu-slate">Days tracked</p>
                <p className="text-[18px] font-medium text-cu-ink flex items-center gap-1.5 mt-0.5">
                  <CalendarCheck className="h-4 w-4 text-cu-brand" />
                  {data.insights.checkInDays}/{data.insights.daysInRange}
                </p>
              </div>
              <div className="rounded-xl bg-cu-white/80 border border-cu-cloud px-3 py-2.5">
                <p className="text-[11px] text-cu-slate">Assessments</p>
                <p className="mt-1">
                  <AssessmentStatusBadge status={data.assessments?.status} pendingCount={data.assessments?.pending} />
                </p>
              </div>
              <div className="rounded-xl bg-cu-white/80 border border-cu-cloud px-3 py-2.5">
                <p className="text-[11px] text-cu-slate">Journal entries</p>
                <p className="text-[18px] font-medium text-cu-ink flex items-center gap-1.5 mt-0.5">
                  <BookOpen className="h-4 w-4 text-cu-brand" />
                  {data.insights.journalEntryCount}
                </p>
              </div>
            </div>
          )}
        </div>
      </MMCard>

      {!loading && insightCards.length > 0 && (
        <div className="grid sm:grid-cols-2 gap-3">
          {insightCards.map((card) => (
            <div
              key={card.text}
              className={cn(
                'rounded-card border px-4 py-3 text-[14px] leading-relaxed',
                card.tone === 'success' && 'border-cu-success/30 bg-cu-success/8 text-cu-ink',
                card.tone === 'warning' && 'border-cu-warning/30 bg-cu-warning/8 text-cu-ink',
                card.tone === 'default' && 'border-cu-cloud bg-cu-white text-cu-charcoal',
              )}
            >
              {card.text}
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Average mood"
          value={hasData && data ? scaleLabel(data.stats.avgMood) : '—'}
          icon={Heart}
          subtitle={hasData && data ? `${moodLabel(data.stats.avgMood)} (${data.stats.avgMood}/5)` : 'No check-ins'}
        />
        <StatCard
          title="Average stress"
          value={hasData && data ? scaleLabel(data.stats.avgStress, 'stress') : '—'}
          icon={AlertTriangle}
          variant={data && data.stats.avgStress >= 4 ? 'warning' : 'default'}
          subtitle={hasData ? 'Lower is better' : undefined}
        />
        <StatCard
          title="Sleep quality"
          value={hasData && data ? scaleLabel(data.stats.avgSleep, 'sleep') : '—'}
          icon={Moon}
          subtitle={data ? `Sleep ${trendWord(data.insights.sleepTrendDirection)}` : undefined}
        />
        <StatCard
          title="Assessments"
          value={data?.assessments?.completed ?? 0}
          icon={FileText}
          subtitle={
            data?.assessments?.pending
              ? `${data.assessments.pending} pending`
              : data?.assessments?.status === 'up_to_date'
                ? 'All complete'
                : 'None assigned'
          }
        />
      </div>

      {!loading && data?.assessments?.trends && data.assessments.trends.length > 0 && (
        <MMCard>
          <MMCardHeader title="Assessment results" subtitle="Latest completed screening scores" />
          <MMCardBody className="space-y-2">
            {data.assessments.trends.map((t) => (
              <div key={t.assessment_type} className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl border border-cu-cloud">
                <div>
                  <p className="text-[14px] font-medium text-cu-ink">{t.title}</p>
                  <p className="text-[12px] text-cu-slate">{t.latestSeverity} severity</p>
                </div>
                <div className="text-right">
                  <p className="text-[14px] font-medium">{t.latestScore}</p>
                  {t.trend != null && t.trend !== 0 && (
                    <p className={`text-[11px] ${t.trend > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>
                      {t.trend > 0 ? '+' : ''}{t.trend} vs prior
                    </p>
                  )}
                </div>
              </div>
            ))}
          </MMCardBody>
        </MMCard>
      )}

      <MMCard>
        <MMCardHeader title="Check-in trends" subtitle="Mood, stress, sleep, and energy — word labels on axes and tooltips" />
        <MMCardBody>
          {loading ? (
            <MMEmptyState message="Loading trends…" />
          ) : !hasData ? (
            <MMEmptyState message="No check-in data in this period" hint="Patient has not completed check-ins recently." />
          ) : (
            <ResponsiveContainer width="100%" height={260}>
              <LineChart data={data?.moodData ?? []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis domain={[1, 5]} tick={{ fontSize: 9 }} ticks={[1, 2, 3, 4, 5]} tickFormatter={(v) => yAxisTickScale5(v, 'mood')} width={56} />
                <Tooltip content={<ClinicalChartTooltip scale={5} />} />
                <Line type="monotone" dataKey="mood" stroke="#5347CE" strokeWidth={2} dot={false} name="Mood" />
                <Line type="monotone" dataKey="stress" stroke="#4896FE" strokeWidth={2} dot={false} name="Stress" />
                <Line type="monotone" dataKey="sleep" stroke="#16C8C7" strokeWidth={2} dot={false} name="Sleep" />
                <Line type="monotone" dataKey="energy" stroke="#887CFD" strokeWidth={2} dot={false} name="Energy" />
              </LineChart>
            </ResponsiveContainer>
          )}
        </MMCardBody>
      </MMCard>

      <MMCard>
        <MMCardHeader title="Journal themes" subtitle="AI-detected mood patterns from journal entries — not a diagnosis" />
        <MMCardBody>
          {loading ? (
            <MMEmptyState message="Loading journal insights…" />
          ) : !data?.insights.journalEntryCount ? (
            <MMEmptyState message="No journal entries in this period" />
          ) : (
            <div className="flex flex-wrap items-center gap-4">
              {data.insights.journalDominantMood && (
                <div>
                  <p className="text-[11px] text-cu-slate mb-1.5">Dominant mood in journals</p>
                  <MoodBadge mood={data.insights.journalDominantMood as Mood} size="md" />
                </div>
              )}
              <div>
                <p className="text-[11px] text-cu-slate mb-1.5">High-risk entries</p>
                <p className="text-[15px] font-medium text-cu-ink">{data.insights.highRiskCount}</p>
              </div>
              <div>
                <p className="text-[11px] text-cu-slate mb-1.5">Entries in period</p>
                <p className="text-[15px] font-medium text-cu-ink">{data.insights.journalEntryCount}</p>
              </div>
            </div>
          )}
        </MMCardBody>
      </MMCard>
    </div>
  );
}
