/** Gleap product preview frame — lilac gradient border around dashboard mockup */
import { ReactNode } from 'react';

export function GleapProductPreview({ children }: { children: ReactNode }) {
  return (
    <div className="gleap-product-frame w-full">
      <div className="gleap-product-inner p-6 lg:p-8">
        {children}
      </div>
    </div>
  );
}
