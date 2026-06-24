import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { LucideIcon } from 'lucide-react';

type MMAuthShellProps = {
  title: string;
  description: string;
  portalLabel: string;
  backLink?: string;
  icon: LucideIcon;
  variant?: 'clinical' | 'admin';
  children: React.ReactNode;
};

export function MMAuthShell({
  title,
  description,
  portalLabel,
  backLink = '/',
  icon: Icon,
  children,
}: MMAuthShellProps) {
  return (
    <div className="nexus-body min-h-screen cu-canvas">
      <nav className="nexus-global-nav sticky top-0 z-50 shadow-cu-nav">
        <div className="max-w-[1200px] mx-auto w-full flex items-center justify-between">
          <Link to={backLink} className="flex items-center gap-2.5 no-underline">
            <div className="nexus-logo-mark w-8 h-8 flex items-center justify-center">
              <Icon className="h-4 w-4 text-white" />
            </div>
            <span className="font-medium text-[14px] text-cu-ink">Mindful Muse</span>
          </Link>
          <Link to={backLink} className="text-[14px] no-underline text-cu-brand hover:underline font-medium">
            Back to Home
          </Link>
        </div>
      </nav>

      <div className="relative flex items-center justify-center px-4 py-12 lg:py-20">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.32, ease: 'ease' }}
          className="w-full max-w-[440px]"
        >
          <div className="text-center mb-8">
            <span className="seline-tag mb-4 inline-block">{portalLabel}</span>
            <h1 className="font-display text-[36px] lg:text-[44px] font-medium text-cu-ink leading-[1.12] tracking-[-1.1px]">
              {title}
            </h1>
            <p className="text-[16px] text-cu-charcoal mt-3 leading-[1.54]">{description}</p>
          </div>

          <div className="cu-card text-cu-charcoal !p-6">
            {children}
          </div>

          <p className="text-center text-[12px] text-cu-charcoal mt-6 leading-relaxed">
            For educational and monitoring purposes. Does not provide medical diagnosis.
          </p>
        </motion.div>
      </div>
    </div>
  );
}
