import { cn } from '@/lib/utils';
import { LucideIcon, TrendingDown, TrendingUp } from 'lucide-react';

type StatCardProps = {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: LucideIcon;
  variant?: 'default' | 'warning' | 'danger' | 'success';
  change?: string;
  changeDirection?: 'up' | 'down' | 'neutral';
};

export function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
  variant = 'default',
  change,
  changeDirection = 'neutral',
}: StatCardProps) {
  return (
    <div
      className={cn(
        'rounded-card border border-cu-cloud bg-cu-white p-6 shadow-none',
        variant === 'warning' && 'bg-cu-warning/10',
        variant === 'danger' && 'bg-cu-error/10',
        variant === 'success' && 'bg-cu-success/10',
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="cu-eyebrow text-[12px]">{title}</p>
          <p className="nexus-display text-[28px] lg:text-[32px] mt-1 leading-none text-cu-ink">{value}</p>
          {(subtitle || change) && (
            <div className="flex flex-wrap items-center gap-2 mt-2">
              {change && (
                <span
                  className={cn(
                    'inline-flex items-center gap-0.5 text-[11px] font-medium px-2 py-0.5 rounded-pill',
                    changeDirection === 'up' && 'bg-cu-success/15 text-cu-success',
                    changeDirection === 'down' && 'bg-cu-error/15 text-cu-error',
                    changeDirection === 'neutral' && 'bg-cu-paper text-cu-slate',
                  )}
                >
                  {changeDirection === 'up' && <TrendingUp className="h-3 w-3" />}
                  {changeDirection === 'down' && <TrendingDown className="h-3 w-3" />}
                  {change}
                </span>
              )}
              {subtitle && <p className="text-[11px] text-cu-slate">{subtitle}</p>}
            </div>
          )}
        </div>
        <div
          className={cn(
            'w-10 h-10 rounded-card flex items-center justify-center shrink-0 bg-cu-paper',
            variant === 'danger' && 'bg-cu-error/15 text-cu-error',
            variant === 'warning' && 'bg-cu-warning/15 text-cu-warning',
            variant === 'success' && 'bg-cu-success/15 text-cu-success',
            variant === 'default' && 'text-cu-brand',
          )}
        >
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </div>
  );
}
