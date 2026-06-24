import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { cn } from '@/lib/utils';
import { useAuth } from '@/hooks/useAuth';
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type NotificationItem,
  type NotificationRole,
} from '@/lib/notificationsApi';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

const POLL_MS = 60_000;

function resolveRole(
  isPatient: boolean,
  isDoctor: boolean,
  isAdmin: boolean,
  doctorStatus: string | null,
): NotificationRole | null {
  if (isAdmin) return 'admin';
  if (isDoctor && doctorStatus === 'approved') return 'doctor';
  if (isPatient) return 'patient';
  return null;
}

export function NotificationBell() {
  const navigate = useNavigate();
  const { user, isPatient, isDoctor, isAdmin, doctorStatus } = useAuth();
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const role = resolveRole(isPatient, isDoctor, isAdmin, doctorStatus);
  const userId = user?.id ?? '';

  const load = useCallback(async () => {
    if (!role || !userId) {
      setNotifications([]);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const items = await fetchNotifications(role, userId);
      setNotifications(items);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load notifications');
      setNotifications([]);
    } finally {
      setLoading(false);
    }
  }, [role, userId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!role || !userId) return;

    const interval = window.setInterval(() => {
      void load();
    }, POLL_MS);

    const onFocus = () => {
      void load();
    };
    window.addEventListener('focus', onFocus);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', onFocus);
    };
  }, [load, role, userId]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleItemClick = (item: NotificationItem) => {
    if (userId) markNotificationRead(userId, item.id);
    setNotifications((prev) =>
      prev.map((n) => (n.id === item.id ? { ...n, read: true } : n)),
    );
    setOpen(false);
    navigate(item.link);
  };

  const handleMarkAllRead = () => {
    if (!userId || !notifications.length) return;
    markAllNotificationsRead(
      userId,
      notifications.filter((n) => !n.read).map((n) => n.id),
    );
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  if (!role) return null;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="relative p-2 rounded-btn text-cu-slate hover:bg-cu-paper bg-transparent border-0 cursor-pointer"
          aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`}
        >
          <Bell className="h-5 w-5" />
          {unreadCount > 0 && (
            <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-cu-brand text-white text-[10px] font-semibold flex items-center justify-center leading-none">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-[320px] sm:w-[360px] p-0 border-cu-cloud bg-cu-white rounded-card shadow-cu-nav"
        sideOffset={8}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-cu-cloud">
          <p className="text-[13px] font-semibold text-cu-ink">Notifications</p>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="text-[11px] font-medium text-cu-brand hover:underline bg-transparent border-0 cursor-pointer p-0"
            >
              Mark all read
            </button>
          )}
        </div>

        <div className="max-h-[360px] overflow-y-auto">
          {loading && notifications.length === 0 ? (
            <p className="px-4 py-8 text-center text-[13px] text-cu-slate">Loading…</p>
          ) : error ? (
            <p className="px-4 py-8 text-center text-[13px] text-rose-600">{error}</p>
          ) : notifications.length === 0 ? (
            <p className="px-4 py-8 text-center text-[13px] text-cu-slate">No notifications</p>
          ) : (
            <ul className="divide-y divide-cu-cloud">
              {notifications.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => handleItemClick(item)}
                    className={cn(
                      'w-full text-left px-4 py-3 hover:bg-cu-paper transition-colors bg-transparent border-0 cursor-pointer',
                      !item.read && 'bg-cu-wash/30',
                    )}
                  >
                    <div className="flex items-start gap-2">
                      {!item.read && (
                        <span className="mt-1.5 w-2 h-2 rounded-full bg-cu-brand shrink-0" aria-hidden />
                      )}
                      <div className={cn('min-w-0 flex-1', item.read && 'pl-4')}>
                        <p className="text-[13px] font-semibold text-cu-ink leading-snug">{item.title}</p>
                        <p className="text-[12px] text-cu-charcoal mt-0.5 line-clamp-2">{item.message}</p>
                        <p className="text-[11px] text-cu-slate mt-1">
                          {formatDistanceToNow(new Date(item.created_at), { addSuffix: true })}
                        </p>
                      </div>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
