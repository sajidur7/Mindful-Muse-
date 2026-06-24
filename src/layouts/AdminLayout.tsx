import { Outlet, NavLink as RouterNavLink, useNavigate } from 'react-router-dom';
import { Users, AlertTriangle, BarChart3, Activity, ArrowLeft, Moon, Sun, Sparkles } from 'lucide-react';
import { useTheme } from 'next-themes';
import { useAuth } from '@/hooks/useAuth';
import { AdminRoute } from '@/components/ProtectedRoute';

const adminNav = [
  { to: '/admin', icon: BarChart3, label: 'Overview', end: true },
  { to: '/admin/users', icon: Users, label: 'Users' },
  { to: '/admin/alerts', icon: AlertTriangle, label: 'Alerts' },
  { to: '/admin/health', icon: Activity, label: 'Health' },
];

export default function AdminLayout() {
  const navigate = useNavigate();
  const { theme, setTheme } = useTheme();
  const { isSuperAdmin, signOut } = useAuth();

  return (
    <AdminRoute>
      <div className="min-h-screen bg-background flex flex-col">
        {/* Header */}
        <div className="border-b border-border/50 bg-background">
          <div className="max-w-6xl mx-auto px-3 sm:px-4 py-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 sm:gap-4 min-w-0">
              <button onClick={() => navigate('/dashboard')} className="p-2 rounded-full hover:bg-accent transition-colors shrink-0">
                <ArrowLeft className="h-4 w-4" />
              </button>
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-7 h-7 sm:w-8 sm:h-8 gradient-primary rounded-full flex items-center justify-center shrink-0">
                  <Sparkles className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-primary-foreground" />
                </div>
                <h1 className="font-sans font-semibold text-sm sm:text-lg truncate">
                  {isSuperAdmin ? 'Super Admin' : 'Admin'}
                </h1>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                className="w-8 h-8 sm:w-9 sm:h-9 rounded-full border border-border hover:border-primary/40 flex items-center justify-center text-muted-foreground hover:text-foreground transition-all hover:bg-accent"
                aria-label="Toggle dark mode"
              >
                {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
              {isSuperAdmin && (
                <button
                  onClick={async () => { await signOut(); navigate('/auth?role=admin'); }}
                  className="px-3 sm:px-4 py-2 text-xs sm:text-sm font-medium text-muted-foreground hover:text-foreground rounded-full border border-border hover:border-primary/40 transition-all"
                >
                  Sign Out
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto max-w-6xl w-full mx-auto px-3 sm:px-4 py-4 sm:py-6">
          <Outlet />
        </div>

        {/* Bottom Navigation */}
        <div className="border-t border-border/50 bg-background">
          <div className="flex items-center justify-around max-w-lg mx-auto px-2">
            {adminNav.map(({ to, icon: Icon, label, end }) => (
              <RouterNavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `flex flex-col items-center gap-0.5 py-2 px-3 text-[10px] font-medium transition-colors ${
                    isActive ? 'text-primary' : 'text-muted-foreground'
                  }`
                }
              >
                <Icon className="h-5 w-5" />
                {label}
              </RouterNavLink>
            ))}
          </div>
        </div>
      </div>
    </AdminRoute>
  );
}
