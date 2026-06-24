import { Activity, Moon, Brain, BookOpen, Calendar } from 'lucide-react';
import { RiskBadge } from '@/components/clinical/RiskBadge';
import type { RiskLevel } from '@/types/clinical';

type Props = {
  score: number;
  engagementScore?: number;
  riskLevel: RiskLevel;
  components?: {
    mood?: number;
    journal?: number;
    assessment?: number;
    sleep?: number;
    activity?: number;
  };
  compact?: boolean;
};

export function WellnessScoreCard({ score, engagementScore, riskLevel, components, compact }: Props) {
  const color = score >= 70 ? 'var(--cu-success)' : score >= 50 ? 'var(--cu-warning)' : 'var(--cu-error)';

  if (compact) {
    return (
      <div className="flex items-center gap-4 p-4 rounded-card bg-cu-paper">
        <div className="relative w-16 h-16 flex-shrink-0">
          <svg viewBox="0 0 36 36" className="w-full h-full -rotate-90">
            <circle cx="18" cy="18" r="15.9" fill="none" stroke="var(--cu-cloud)" strokeWidth="3" />
            <circle cx="18" cy="18" r="15.9" fill="none" stroke={color} strokeWidth="3"
              strokeDasharray={`${score} 100`} strokeLinecap="round" />
          </svg>
          <span className="absolute inset-0 flex items-center justify-center text-[14px] font-semibold text-cu-ink">{score}</span>
        </div>
        <div>
          <p className="cu-eyebrow text-[12px]">Mental Wellness</p>
          <p className="nexus-display text-[22px]">{score}<span className="text-[14px] font-normal text-cu-slate">/100</span></p>
          <RiskBadge level={riskLevel} />
        </div>
      </div>
    );
  }

  const items = [
    { label: 'Mood', value: components?.mood, icon: Activity },
    { label: 'Journal', value: components?.journal, icon: BookOpen },
    { label: 'Assessments', value: components?.assessment, icon: Brain },
    { label: 'Sleep', value: components?.sleep, icon: Moon },
    { label: 'Activity', value: components?.activity, icon: Calendar },
  ];

  return (
    <div className="rounded-card border border-cu-cloud p-6 bg-cu-white shadow-none">
      <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
        <div>
          <p className="cu-eyebrow mb-1">Mental Wellness Score</p>
          <p className="nexus-display text-[42px] leading-none" style={{ color }}>{score}<span className="text-[18px] text-cu-slate font-normal">/100</span></p>
          {engagementScore != null && (
            <p className="text-[13px] text-cu-slate mt-2">Engagement: <strong>{engagementScore}%</strong></p>
          )}
        </div>
        <RiskBadge level={riskLevel} />
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {items.map(({ label, value, icon: Icon }) => (
          <div key={label} className="text-center p-3 rounded-card bg-cu-paper">
            <Icon className="h-4 w-4 mx-auto mb-1 text-cu-brand" />
            <p className="text-[18px] font-semibold text-cu-ink">{value ?? '—'}</p>
            <p className="text-[11px] text-cu-slate">{label}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export function WeeklySummaryCard({ summary, recommendedAction, moodChangePct }: {
  summary: string;
  recommendedAction?: string;
  moodChangePct?: number;
}) {
  return (
    <div className="rounded-card border border-cu-cloud p-6 bg-cu-paper">
      <p className="cu-eyebrow mb-3">AI Weekly Patient Summary</p>
      {moodChangePct != null && (
        <p className="text-[13px] mb-3">
          Mood trend: <strong className={moodChangePct >= 0 ? 'text-cu-success' : 'text-cu-error'}>
            {moodChangePct >= 0 ? '+' : ''}{moodChangePct}%
          </strong> vs prior week
        </p>
      )}
      <div className="text-[14px] text-cu-charcoal whitespace-pre-line leading-relaxed">{summary}</div>
      {recommendedAction && (
        <div className="mt-4 p-3 rounded-card bg-cu-paper">
          <p className="cu-eyebrow mb-1">Recommended Action</p>
          <p className="text-[14px] text-cu-ink">{recommendedAction}</p>
        </div>
      )}
    </div>
  );
}
