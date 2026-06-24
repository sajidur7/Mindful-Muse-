import { ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, Users, Stethoscope, AlertTriangle, Activity,
  LogOut, Shield, ChevronDown, ChevronRight,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { cn } from '@/lib/utils';

const navItems = [
  { to: '/admin/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/admin/doctors', label: 'Doctors', icon: Stethoscope },
  { to: '/admin/patients', label: 'All Patients', icon: Users },
  { to: '/admin/alerts', label: 'Crisis Alerts', icon: AlertTriangle },
  { to: '/admin/health', label: 'System Health', icon: Activity },
];

export function SuperAdminLayout({ children }: { children: ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { signOut, isSuperAdmin, user } = useAuth();

  return (
    <div className="mm-body min-h-screen bg-[#f5f5f7] flex">
      <aside className="hidden lg:flex w-60 flex-col bg-[#000] text-white">
        <div className="h-[44px] flex items-center px-5 border-b border-white/10">
          <Link to="/admin/dashboard" className="flex items-center gap-2 text-white no-underline text-[12px]">
            <Shield className="h-4 w-4 text-[#2997ff]" />
            <span className="font-semibold">Mindful Muse</span>
          </Link>
        </div>
        <div className="px-5 py-4 border-b border-white/10">
          <p className="text-[10px] uppercase tracking-wider text-white/50 mb-1">Platform Admin</p>
          <p className="text-[13px] text-[#2997ff]">{isSuperAdmin ? 'Super Admin' : 'Admin'}</p>
          <p className="text-[11px] text-white/40 mt-1 truncate">{user?.email}</p>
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
          <span className="text-[12px] font-semibold">Admin Portal</span>
          <button type="button" onClick={() => signOut().then(() => navigate('/'))} className="text-[12px] text-[#2997ff] bg-transparent border-0 cursor-pointer">
            Sign Out
          </button>
        </header>
        <main className="flex-1 p-4 lg:p-8 max-w-7xl mx-auto w-full">{children}</main>
      </div>
    </div>
  );
}

export function DoctorHierarchyTree({ doctors }: { doctors: any[] }) {
  return (
    <div className="space-y-3">
      {doctors.map((doc) => (
        <div key={doc.id} className="rounded-[18px] border border-[#e0e0e0] bg-white overflow-hidden">
          <div className="bg-[#f5f5f7] px-5 py-4 flex items-center gap-3">
            <ChevronDown className="h-4 w-4 text-[#7b68ee]" />
            <div className="flex-1 min-w-0">
              <p className="mm-display text-[14px]">{doc.name || doc.clinic_name}</p>
              <p className="text-[11px] text-[#646464] font-mono truncate">
                {doc.doctor_id || 'Pending'} · {doc.email}
              </p>
            </div>
            <span
              className={cn(
                'text-[10px] px-2.5 py-1 rounded-full capitalize font-medium',
                doc.status === 'approved' && 'bg-green-100 text-green-800',
                doc.status === 'pending' && 'bg-amber-100 text-amber-800',
                doc.status === 'suspended' && 'bg-red-100 text-red-800'
              )}
            >
              {doc.status}
            </span>
          </div>
          <div className="px-5 py-3 space-y-1">
            {(doc.patients || []).length === 0 ? (
              <p className="text-[12px] text-[#646464] py-2 pl-6">No linked patients</p>
            ) : (
              doc.patients.map((p: any) => (
                <div key={p.id} className="flex items-center gap-2 py-1.5 pl-6 text-[13px]">
                  <ChevronRight className="h-3 w-3 text-[#646464]" />
                  <span>{p.name || 'Patient'}</span>
                  <span className="text-[11px] font-mono text-[#7b68ee]">{p.patient_id}</span>
                </div>
              ))
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
