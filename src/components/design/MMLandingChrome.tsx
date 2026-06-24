import { Link } from 'react-router-dom';
import { Stethoscope, Check } from 'lucide-react';

export function MMGlobalNav() {
  return (
    <nav className="nexus-global-nav sticky top-0 z-50 shadow-cu-nav">
      <div className="max-w-[1200px] mx-auto w-full flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2.5 no-underline">
          <div className="nexus-logo-mark w-8 h-8 flex items-center justify-center">
            <Stethoscope className="h-4 w-4 text-white" />
          </div>
          <span className="font-display font-medium text-cu-ink text-[16px]">Mindful Muse</span>
        </Link>
        <div className="hidden md:flex items-center gap-8 text-[14px] font-medium text-cu-ink">
          <a href="#features" className="hover:text-cu-brand no-underline text-inherit transition-colors">Features</a>
          <a href="#patients" className="hover:text-cu-brand no-underline text-inherit transition-colors">For Patients</a>
          <a href="#doctors" className="hover:text-cu-brand no-underline text-inherit transition-colors">For Doctors</a>
          <a href="#security" className="hover:text-cu-brand no-underline text-inherit transition-colors">Security</a>
        </div>
        <div className="flex items-center gap-3">
          <Link to="/patient/login" className="text-[14px] text-cu-ink hover:text-cu-brand no-underline hidden sm:inline font-medium">
            Sign in
          </Link>
          <Link to="/patient/register" className="nexus-btn-primary text-[14px] min-h-10 px-4">Get Started</Link>
        </div>
      </div>
    </nav>
  );
}

export function MMSubNav() {
  return null;
}

export function MMLandingFooter() {
  return (
    <footer id="contact" className="cu-footer nexus-section !py-20">
      <div className="nexus-section-wide px-6">
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-10 mb-12">
          <div>
            <p className="text-[14px] font-medium mb-3 text-cu-ink">Platform</p>
            <ul className="space-y-2 text-[14px] text-cu-charcoal list-none p-0 m-0">
              <li><Link to="/patient/register" className="nexus-link-on-dark hover:text-cu-brand no-underline">Patient Registration</Link></li>
              <li><Link to="/doctor/register" className="nexus-link-on-dark hover:text-cu-brand no-underline">Doctor Registration</Link></li>
              <li><Link to="/admin/login" className="nexus-link-on-dark hover:text-cu-brand no-underline">Admin Portal</Link></li>
            </ul>
          </div>
          <div>
            <p className="text-[14px] font-medium mb-3 text-cu-ink">Resources</p>
            <ul className="space-y-2 text-[14px] text-cu-charcoal list-none p-0 m-0">
              <li><a href="#features" className="nexus-link-on-dark hover:text-cu-brand no-underline">Features</a></li>
              <li><a href="#security" className="nexus-link-on-dark hover:text-cu-brand no-underline">Security & Privacy</a></li>
            </ul>
          </div>
          <div>
            <p className="text-[14px] font-medium mb-3 text-cu-ink">Legal</p>
            <p className="text-[12px] text-cu-charcoal leading-relaxed">
              For educational and monitoring purposes. Does not provide medical diagnosis.
            </p>
          </div>
          <div>
            <p className="text-[14px] font-medium mb-3 text-cu-ink">Contact</p>
            <p className="text-[14px] text-cu-charcoal">support@mindfulmuse.health</p>
          </div>
        </div>
        <p className="text-[12px] text-cu-charcoal border-t border-cu-cloud pt-6">
          © {new Date().getFullYear()} Mindful Muse. HIPAA-inspired design approach. For clinical use under professional supervision.
        </p>
      </div>
    </footer>
  );
}

export function MMUtilityCard({ title, description, icon: Icon }: {
  title: string; description: string; icon: React.ComponentType<{ className?: string }>;
}) {
  return (
    <div className="nexus-utility-card h-full">
      <Icon className="h-5 w-5 text-cu-brand mb-4" strokeWidth={1.75} />
      <h3 className="font-sans text-[18px] font-medium mb-2 text-cu-ink tracking-[-0.01em]">{title}</h3>
      <p className="text-[16px] text-cu-charcoal leading-[1.54] m-0">{description}</p>
    </div>
  );
}

export function MMCheckItem({ children }: { children: React.ReactNode }) {
  return (
    <li className="text-[16px] text-cu-charcoal flex gap-2 items-start leading-[1.54]">
      <Check className="h-4 w-4 cu-check mt-1" strokeWidth={2} />
      <span>{children}</span>
    </li>
  );
}
