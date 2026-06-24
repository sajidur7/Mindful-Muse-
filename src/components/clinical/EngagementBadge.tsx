import { cn } from '@/lib/utils';
import { AlertTriangle, Clock } from 'lucide-react';

type EngagementBadgeProps = {
  daysSinceCheckIn?: number | null;
  daysSinceActivity?: number | null;
  engagementFlag?: 'watch' | 'inactive' | null;
  className?: string;
};

export function formatEngagementLabel(daysSinceCheckIn?: number | null, daysSinceActivity?: number | null): string {
  if (daysSinceCheckIn == null && daysSinceActivity == null) return 'No activity recorded';
  const days = daysSinceCheckIn ?? daysSinceActivity ?? 0;
  if (days === 0) return 'Active today';
  if (days === 1) return 'Last check-in yesterday';
  if (daysSinceCheckIn != null) return `No check-in in ${days} days`;
  return `No activity in ${days} days`;
}

export function EngagementBadge({ daysSinceCheckIn, daysSinceActivity, engagementFlag, className }: EngagementBadgeProps) {
  const days = daysSinceCheckIn ?? daysSinceActivity;
  const isInactive = engagementFlag === 'inactive' || (days != null && days >= 90);
  const isWatch = engagementFlag === 'watch' || (days != null && days >= 60 && days < 90);

  if (days == null) {
    return (
      <span className={cn('inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-50 text-slate-600', className)}>
        <Clock className="h-3 w-3" /> No check-ins yet
      </span>
    );
  }

  if (days < 14) {
    return (
      <span className={cn('inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700', className)}>
        Active
      </span>
    );
  }

  if (isInactive) {
    return (
      <span className={cn('inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-rose-50 text-rose-700', className)}>
        <AlertTriangle className="h-3 w-3" />
        {formatEngagementLabel(daysSinceCheckIn, daysSinceActivity)}
      </span>
    );
  }

  if (isWatch) {
    return (
      <span className={cn('inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-700', className)}>
        <AlertTriangle className="h-3 w-3" />
        {formatEngagementLabel(daysSinceCheckIn, daysSinceActivity)}
      </span>
    );
  }

  return (
    <span className={cn('inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-50 text-slate-600', className)}>
      {formatEngagementLabel(daysSinceCheckIn, daysSinceActivity)}
    </span>
  );
}

export function AssessmentStatusBadge({ status, pendingCount }: { status?: string; pendingCount?: number }) {
  if (status === 'pending' || (pendingCount ?? 0) > 0) {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-700">
        {pendingCount ?? 0} pending
      </span>
    );
  }
  if (status === 'up_to_date') {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700">
        Up to date
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-50 text-slate-600">
      None assigned
    </span>
  );
}
