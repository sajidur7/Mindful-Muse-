import { memo, ReactNode, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LucideIcon, LogOut, Search, Menu, ArrowLeft } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuth } from '@/hooks/useAuth';
import { Input } from '@/components/ui/input';
import { NotificationBell } from '@/components/design/NotificationBell';

export type MMNavItem = {
  to: string;
  label: string;
  icon: LucideIcon;
};

export type MMNavSection = {
  title: string;
  items: MMNavItem[];
};

export type MMShellProps = {
  children: ReactNode;
  portalLabel: string;
  portalBadge?: string;
  portalSubtext?: string;
  sections: MMNavSection[];
  mobileNavItems?: MMNavItem[];
  showSearch?: boolean;
  headerExtra?: ReactNode;
  pageTitle?: string;
  backTo?: string;
  headerActions?: ReactNode;
  /** Prefetch list data when hovering sidebar links */
  onNavPrefetch?: (to: string) => void;
};

export const MMShell = memo(function MMShell({
  children,
  portalLabel,
  portalBadge,
  portalSubtext,
  sections,
  mobileNavItems,
  showSearch = false,
  headerExtra,
  pageTitle,
  backTo,
  headerActions,
  onNavPrefetch,
}: MMShellProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const { signOut, user } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const flatItems = sections.flatMap((s) => s.items);
  const bottomNav = mobileNavItems ?? flatItems.slice(0, 5);

  const isActive = (to: string) =>
    location.pathname === to || location.pathname.startsWith(`${to}/`);

  const NavLinks = ({ onNavigate }: { onNavigate?: () => void }) => (
    <>
      {sections.map((section) => (
        <div key={section.title} className="mb-5">
          <p className="px-3 mb-2 cu-eyebrow text-[10px]">
            {section.title}
          </p>
          <div className="space-y-0.5">
            {section.items.map(({ to, label, icon: Icon }) => (
              <Link
                key={to}
                to={to}
                onClick={onNavigate}
                onMouseEnter={() => onNavPrefetch?.(to)}
                className={cn(
                  'flex items-center gap-3 px-3 py-2.5 rounded-input text-[14px] font-medium no-underline transition-colors',
                  isActive(to)
                    ? 'cu-nav-active'
                    : 'text-cu-charcoal hover:text-cu-ink hover:bg-cu-canvas',
                )}
              >
                <Icon className={cn('h-4 w-4 shrink-0', isActive(to) && 'text-cu-brand')} />
                {label}
              </Link>
            ))}
          </div>
        </div>
      ))}
    </>
  );

  return (
    <div className="mm-body h-screen cu-canvas flex overflow-hidden">
      <aside className="hidden lg:flex fixed inset-y-0 left-0 z-30 w-[240px] flex-col bg-cu-white border-r border-cu-cloud h-screen">
        <div className="h-16 flex items-center px-5 shrink-0">
          <Link to="/" className="flex items-center gap-2.5 no-underline">
            <div className="mm-logo-mark w-8 h-8 flex items-center justify-center">
              <span className="text-white text-xs font-semibold">MM</span>
            </div>
            <span className="font-semibold text-cu-ink text-[15px]">Mindful Muse</span>
          </Link>
        </div>

        <div className="px-5 py-4 shrink-0">
          <p className="cu-eyebrow text-[10px] mb-1">
            {portalLabel}
          </p>
          {portalBadge && (
            <p className="text-[13px] font-semibold text-cu-ink">{portalBadge}</p>
          )}
          {portalSubtext && (
            <p className="text-[12px] text-cu-slate mt-1 truncate">{portalSubtext}</p>
          )}
        </div>

        <nav className="flex-1 min-h-0 overflow-y-auto px-3 pb-4">
          <NavLinks />
        </nav>

        <div className="p-4 shrink-0 border-t border-cu-cloud">
          <button
            type="button"
            onClick={() => signOut().then(() => navigate('/'))}
            className="flex items-center gap-2 w-full px-3 py-2 rounded-input text-[13px] font-medium text-cu-charcoal hover:text-cu-ink hover:bg-cu-canvas bg-transparent border-0 cursor-pointer transition-colors"
          >
            <LogOut className="h-4 w-4" /> Sign Out
          </button>
        </div>
      </aside>

      {sidebarOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <button
            type="button"
            className="absolute inset-0 bg-cu-ink/30 border-0 cursor-pointer"
            aria-label="Close menu"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative w-[280px] max-w-[85vw] h-full bg-cu-white flex flex-col border-r border-cu-cloud">
            <div className="h-16 flex items-center px-5 shrink-0">
              <span className="font-semibold text-cu-ink">Mindful Muse</span>
            </div>
            <nav className="flex-1 min-h-0 overflow-y-auto px-3 pb-4">
              <NavLinks onNavigate={() => setSidebarOpen(false)} />
            </nav>
            <div className="p-4 shrink-0 border-t border-cu-cloud">
              <button
                type="button"
                onClick={() => {
                  setSidebarOpen(false);
                  void signOut().then(() => navigate('/'));
                }}
                className="flex items-center gap-2 w-full px-3 py-2 rounded-input text-[13px] font-medium text-cu-charcoal hover:text-cu-ink hover:bg-cu-canvas bg-transparent border-0 cursor-pointer transition-colors"
              >
                <LogOut className="h-4 w-4" /> Sign Out
              </button>
            </div>
          </aside>
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-cu-canvas lg:ml-[240px]">
        <header className="sticky top-0 z-40 h-14 bg-cu-white border-b border-cu-cloud shadow-cu-nav flex items-center gap-3 px-4 lg:px-8 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-btn text-cu-slate hover:bg-cu-paper bg-transparent border-0 cursor-pointer shrink-0"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            {backTo && (
              <button
                type="button"
                onClick={() => navigate(backTo)}
                className="flex items-center gap-1.5 px-2 py-1.5 rounded-btn text-cu-charcoal hover:text-cu-ink hover:bg-cu-paper bg-transparent border-0 cursor-pointer shrink-0 transition-colors"
                aria-label="Go back"
              >
                <ArrowLeft className="h-4 w-4 shrink-0" />
                <span className="text-[13px] font-medium hidden sm:inline">Back</span>
              </button>
            )}

            {pageTitle && (
              <h1 className="text-[15px] font-semibold text-cu-ink truncate max-w-[40vw] sm:max-w-none">
                {pageTitle}
              </h1>
            )}
          </div>

          {showSearch && (
            <div className="hidden md:flex flex-1 max-w-md relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-cu-slate" />
              <Input
                placeholder="Search..."
                className="pl-9 rounded-input border-cu-cloud bg-cu-white h-10"
              />
            </div>
          )}

          <div className="flex-1 min-w-2" />
          {headerExtra}

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {headerActions}
            <NotificationBell />
            <div className="flex items-center gap-2.5 pl-2 border-l border-cu-cloud">
              <div className="mm-logo-mark w-8 h-8 rounded-btn flex items-center justify-center text-xs font-medium">
                {(user?.email?.[0] ?? 'U').toUpperCase()}
              </div>
              <div className="hidden sm:block min-w-0">
                <p className="text-[13px] font-semibold text-cu-ink truncate max-w-[140px]">
                  {user?.email?.split('@')[0] ?? 'User'}
                </p>
                <p className="text-[11px] text-cu-slate truncate max-w-[140px]">{portalLabel}</p>
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 min-h-0 overflow-y-auto p-4 lg:p-8 max-w-[1200px] mx-auto w-full pb-24 lg:pb-8">
          {children}
        </main>

        <nav className="lg:hidden fixed bottom-0 inset-x-0 bg-cu-white border-t border-cu-cloud flex justify-around py-2 px-1 z-40">
          {bottomNav.map(({ to, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              onMouseEnter={() => onNavPrefetch?.(to)}
              className={cn(
                'p-2.5 rounded-btn transition-colors',
                isActive(to) ? 'text-cu-brand bg-cu-wash/40' : 'text-cu-charcoal',
              )}
            >
              <Icon className="h-5 w-5" />
            </Link>
          ))}
        </nav>
      </div>
    </div>
  );
});
