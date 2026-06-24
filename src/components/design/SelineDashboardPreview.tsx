import { ReactNode } from 'react';

export function SelineDashboardPreview({ children }: { children: ReactNode }) {
  return (
    <div className="seline-preview-card p-6 lg:p-8 shadow-seline-preview">
      {children}
    </div>
  );
}
