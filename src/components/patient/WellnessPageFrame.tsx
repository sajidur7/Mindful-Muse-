import { ReactNode } from 'react';
import { PatientLayout } from '@/layouts/PatientLayout';

type Props = {
  title: string;
  subtitle?: string;
  backTo?: string;
  actions?: ReactNode;
  children: ReactNode;
  wide?: boolean;
};

/** Patient wellness pages: sidebar shell + contained width; title/back live in the layout header. */
export function WellnessPageFrame({ title, subtitle, backTo, actions, children, wide }: Props) {
  return (
    <PatientLayout title={title} backTo={backTo} headerActions={actions}>
      <div className={`mx-auto w-full space-y-6 ${wide ? 'max-w-3xl' : 'max-w-2xl'}`}>
        {subtitle ? (
          <p className="text-[14px] text-cu-charcoal leading-relaxed">{subtitle}</p>
        ) : null}
        {children}
      </div>
    </PatientLayout>
  );
}
