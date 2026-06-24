import { ReactNode } from 'react';
import { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

type ClinicalRecordCardProps = {
  icon: LucideIcon;
  title: string;
  badge?: { label: string; tone: 'success' | 'warning' | 'danger' | 'neutral' };
  lines: string[];
  monoLine?: string;
  actions?: ReactNode;
  className?: string;
};

const badgeStyles = {
  success: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  warning: 'bg-amber-50 text-amber-800 border-amber-200',
  danger: 'bg-rose-50 text-rose-700 border-rose-200',
  neutral: 'bg-slate-100 text-slate-600 border-slate-200',
};

export function ClinicalRecordCard({
  icon: Icon,
  title,
  badge,
  lines,
  monoLine,
  actions,
  className,
}: ClinicalRecordCardProps) {
  return (
    <article
      className={cn(
        'rounded-2xl border border-slate-100 bg-white shadow-sm overflow-hidden',
        className,
      )}
    >
      <div className="p-4 sm:p-5 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <div className="w-11 h-11 rounded-xl bg-[rgba(83,71,206,0.1)] text-[var(--nx-primary)] flex items-center justify-center shrink-0">
            <Icon className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-[15px] font-semibold text-[var(--nx-ink)] truncate max-w-full">
                {title}
              </h3>
              {badge && (
                <span
                  className={cn(
                    'text-[10px] font-medium px-2.5 py-0.5 rounded-full border capitalize shrink-0',
                    badgeStyles[badge.tone],
                  )}
                >
                  {badge.label}
                </span>
              )}
            </div>
            {lines.map((line) => (
              <p key={line} className="text-[13px] text-[var(--nx-muted)] break-words">
                {line}
              </p>
            ))}
            {monoLine && (
              <p className="text-[12px] font-mono text-[var(--nx-primary)] break-all">{monoLine}</p>
            )}
          </div>
        </div>

        {actions && (
          <div className="flex flex-wrap gap-2 w-full lg:w-auto lg:justify-end border-t border-slate-100 pt-3 lg:border-t-0 lg:pt-0 shrink-0">
            {actions}
          </div>
        )}
      </div>
    </article>
  );
}

export function ClinicalFilterPills({
  options,
  value,
  onChange,
}: {
  options: readonly string[];
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="flex gap-2 flex-wrap">
      {options.map((f) => (
        <button
          key={f}
          type="button"
          onClick={() => onChange(f)}
          className={cn(
            'px-4 py-2 rounded-full text-[13px] border cursor-pointer capitalize transition-colors',
            value === f
              ? 'bg-[var(--nx-primary)] text-white border-[var(--nx-primary)]'
              : 'bg-white text-[var(--nx-muted)] border-slate-200 hover:border-slate-300',
          )}
        >
          {f}
        </button>
      ))}
    </div>
  );
}
