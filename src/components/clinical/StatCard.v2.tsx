import { cn } from '@/lib/utils';
import { LucideIcon } from 'lucide-react';

type StatCardProps = {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: LucideIcon;
  variant?: 'default' | 'warning' | 'danger';
};

export function StatCard({ title, value, subtitle, icon: Icon, variant = 'default' }: StatCardProps) {
  return (
    <div
      className={cn(
        'rounded-[18px] border border-[#e0e0e0] bg-white p-5',
        variant === 'warning' && 'border-amber-300 bg-amber-50/40',
        variant === 'danger' && 'border-red-300 bg-red-50/40'
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[12px] text-[#646464] uppercase tracking-wide">{title}</p>
          <p className="mm-display text-[32px] mt-1 leading-none">{value}</p>
          {subtitle && <p className="text-[11px] text-[#7a7a7a] mt-2">{subtitle}</p>}
        </div>
        <div
          className={cn(
            'w-10 h-10 rounded-xl flex items-center justify-center shrink-0',
            variant === 'danger' ? 'bg-red-100 text-red-600' :
            variant === 'warning' ? 'bg-amber-100 text-amber-600' :
            'bg-[#7b68ee]/10 text-[#7b68ee]'
          )}
        >
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </div>
  );
}
