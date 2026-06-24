import { ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, BookOpen, BarChart3, FileText, User, LogOut, Stethoscope,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { usePatientProfile } from '@/hooks/useClinical';
import { cn } from '@/lib/utils';

const navItems = [
  { to: '/patient/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/journal/new', label: 'Journal', icon: BookOpen },
  { to: '/patient/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/patient/assessments', label: 'Assessments', icon: FileText },
  { to: '/patient/profile', label: 'Profile', icon: User },
];

export function PatientLayout({ children }: { children: ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { signOut } = useAuth();
  const { patient } = usePatientProfile();

  return (
    <div className="mm-body min-h-screen bg-[#f5f5f7] flex">
      <aside className="hidden lg:flex w-60 flex-col bg-[#1d1d1f] text-white">
        <div className="h-[44px] flex items-center px-5 border-b border-white/10">
          <Link to="/" className="flex items-center gap-2 text-white no-underline text-[12px]">
            <Stethoscope className="h-4 w-4" />
            <span className="font-semibold">Mindful Muse</span>
          </Link>
        </div>
        <div className="px-5 py-4 border-b border-white/10">
          <p className="text-[10px] uppercase tracking-wider text-white/50 mb-1">Patient Portal</p>
          {patient?.patient_id && (
            <p className="font-mono text-[13px] text-[#2997ff]">{patient.patient_id}</p>
          )}
        </div>
        <nav className="flex-1 p-3 space-y-0.5">
          {navItems.map(({ to, label, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              className={cn(
                'flex items-center gap-3 px-3 py-2.5 rounded-lg text-[14px] no-underline transition-colors',
                location.pathname.startsWith(to)
                  ? 'bg-[#7b68ee] text-white'
                  : 'text-white/70 hover:text-white hover:bg-white/10'
              )}
            >
              <Icon className="h-4 w-4" />
              {label}
            </Link>
          ))}
        </nav>
        <div className="p-4 border-t border-white/10">
          <button
            type="button"
            onClick={() => signOut().then(() => navigate('/'))}
            className="flex items-center gap-2 text-[13px] text-white/60 hover:text-white bg-transparent border-0 cursor-pointer"
          >
            <LogOut className="h-4 w-4" /> Sign Out
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="lg:hidden sticky top-0 z-40 bg-[#000] text-white h-[44px] flex items-center justify-between px-4">
          <span className="text-[12px] font-semibold">Mindful Muse</span>
          <Link to="/patient/profile" className="text-[#2997ff] text-[12px] no-underline">{patient?.patient_id}</Link>
        </header>
        <main className="flex-1 p-4 lg:p-8 max-w-6xl mx-auto w-full">{children}</main>
        <nav className="lg:hidden fixed bottom-0 inset-x-0 bg-white border-t border-[#e0e0e0] flex justify-around py-2">
          {navItems.slice(0, 5).map(({ to, icon: Icon }) => (
            <Link key={to} to={to} className={cn('p-2', location.pathname.startsWith(to) ? 'text-[#7b68ee]' : 'text-[#646464]')}>
              <Icon className="h-5 w-5" />
            </Link>
          ))}
        </nav>
      </div>
    </div>
  );
}
