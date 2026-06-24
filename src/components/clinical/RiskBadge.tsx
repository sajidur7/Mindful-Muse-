import { cn } from '@/lib/utils';

type RiskBadgeProps = {
  level: string;
  className?: string;
};

export function RiskBadge({ level, className }: RiskBadgeProps) {
  const normalized = level?.toLowerCase() || 'low';
  return (
    <span
      className={cn(
        'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium capitalize',
        normalized === 'critical' && 'bg-rose-50 text-rose-600',
        normalized === 'high' && 'bg-orange-50 text-orange-600',
        normalized === 'medium' && 'bg-amber-50 text-amber-600',
        normalized === 'low' && 'bg-emerald-50 text-emerald-600',
        className,
      )}
    >
      {normalized}
    </span>
  );
}
