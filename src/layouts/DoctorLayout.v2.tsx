import { ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, Users, FileText, AlertTriangle, StickyNote,
  Settings, LogOut, Stethoscope,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useDoctorProfile } from '@/hooks/useClinical';
import { cn } from '@/lib/utils';

const navItems = [
  { to: '/doctor/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/doctor/patients', label: 'Patients', icon: Users },
  { to: '/doctor/assessments', label: 'Assessments', icon: FileText },
  { to: '/doctor/alerts', label: 'Crisis Alerts', icon: AlertTriangle },
  { to: '/doctor/settings', label: 'Settings', icon: Settings },
];

export function DoctorLayout({ children }: { children: ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { signOut } = useAuth();
  const { doctor } = useDoctorProfile();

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
          <p className="text-[10px] uppercase tracking-wider text-white/50 mb-1">Clinical Portal</p>
          {doctor?.doctor_id && (
            <p className="font-mono text-[13px] text-[#2997ff]">{doctor.doctor_id}</p>
          )}
          {doctor?.clinic_name && (
            <p className="text-[11px] text-white/50 mt-1 truncate">{doctor.clinic_name}</p>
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
          <span className="text-[12px] font-semibold">Clinical Portal</span>
          <span className="font-mono text-[11px] text-[#2997ff]">{doctor?.doctor_id}</span>
        </header>
        <main className="flex-1 p-4 lg:p-8 max-w-7xl mx-auto w-full">{children}</main>
      </div>
    </div>
  );
}
