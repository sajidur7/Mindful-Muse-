import { getApiBaseUrl } from '@/lib/apiBaseUrl';
import { supabase } from '@/integrations/supabase/client';

export type NotificationItem = {
  id: string;
  type: string;
  title: string;
  message: string;
  link: string;
  read: boolean;
  created_at: string;
};

export type NotificationRole = 'patient' | 'doctor' | 'admin';

const READ_KEY_PREFIX = 'mm_notifications_read_';

function readStorageKey(userId: string) {
  return `${READ_KEY_PREFIX}${userId}`;
}

export function getReadNotificationIds(userId: string): Set<string> {
  try {
    const raw = localStorage.getItem(readStorageKey(userId));
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as string[];
    return new Set(Array.isArray(parsed) ? parsed : []);
  } catch {
    return new Set();
  }
}

export function markNotificationRead(userId: string, notificationId: string) {
  const ids = getReadNotificationIds(userId);
  ids.add(notificationId);
  localStorage.setItem(readStorageKey(userId), JSON.stringify([...ids]));
}

export function markAllNotificationsRead(userId: string, notificationIds: string[]) {
  const ids = getReadNotificationIds(userId);
  for (const id of notificationIds) ids.add(id);
  localStorage.setItem(readStorageKey(userId), JSON.stringify([...ids]));
}

function applyReadState(
  notifications: NotificationItem[],
  userId: string,
): NotificationItem[] {
  const readIds = getReadNotificationIds(userId);
  return notifications.map((n) => ({
    ...n,
    read: readIds.has(n.id) || n.read,
  }));
}

async function authGet(path: string) {
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;
  if (!token) throw new Error('Not signed in');

  const res = await fetch(`${getApiBaseUrl()}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || 'Failed to load notifications');
  return body as { notifications: NotificationItem[] };
}

export async function fetchNotifications(
  role: NotificationRole,
  userId: string,
): Promise<NotificationItem[]> {
  const path =
    role === 'patient'
      ? '/patient/notifications'
      : role === 'doctor'
        ? '/doctor/notifications'
        : '/admin/notifications';

  const { notifications } = await authGet(path);
  return applyReadState(notifications ?? [], userId);
}
