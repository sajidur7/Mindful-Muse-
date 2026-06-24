import { ReactNode } from 'react';
import { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

type MMPageHeaderProps = {
  label: string;
  title: string;
  description?: string;
  actions?: ReactNode;
};

export function MMPageHeader({ label, title, description, actions }: MMPageHeaderProps) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
      <div>
        <span className="seline-tag mb-2 inline-block text-[12px] uppercase tracking-wide">{label}</span>
        <h1 className="font-display text-[32px] lg:text-[40px] font-medium leading-[1.12] tracking-[-0.67px] text-cu-ink">{title}</h1>
        {description && <p className="text-[16px] text-cu-charcoal mt-2 leading-[1.54]">{description}</p>}
      </div>
      {actions && <div className="flex items-center gap-3">{actions}</div>}
    </div>
  );
}

export function MMCard({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('rounded-card border border-cu-cloud bg-cu-white shadow-none', className)}>
      {children}
    </div>
  );
}

export function MMCardHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <div className="px-6 pt-6 pb-3 flex items-start justify-between gap-3 border-b border-cu-cloud">
      <div>
        <h2 className="font-sans text-[18px] font-medium text-cu-ink tracking-[-0.01em]">{title}</h2>
        {subtitle && <p className="text-[14px] text-cu-charcoal mt-0.5">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function MMCardBody({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div className={cn('p-6', className)}>{children}</div>;
}

export function MMEmptyState({
  message,
  hint,
  icon: Icon,
}: {
  message: string;
  hint?: string;
  icon?: LucideIcon;
}) {
  return (
    <div className="text-center py-12 px-4">
      {Icon && <Icon className="h-8 w-8 text-cu-charcoal mx-auto mb-3" />}
      <p className="text-[16px] text-cu-charcoal">{message}</p>
      {hint && <p className="text-[14px] text-cu-charcoal mt-1 opacity-80">{hint}</p>}
    </div>
  );
}
