import { supabase } from '@/integrations/supabase/client';
import { getApiBaseUrl } from '@/lib/apiBaseUrl';

export type ActiveMatch = {
  id: string;
  user1_id: string;
  user2_id: string;
  status: string;
  created_at: string;
};

async function authFetch(path: string, method: 'GET' | 'POST' = 'GET') {
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;
  if (!token) throw new Error('Not signed in');

  const res = await fetch(`${getApiBaseUrl()}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}` },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || 'Request failed');
  return body;
}

export async function joinRandomChatQueue(): Promise<{ matchId: string | null; status: 'matched' | 'waiting' }> {
  return authFetch('/patient/random-chat/join', 'POST');
}

export async function leaveRandomChatQueue(): Promise<void> {
  await authFetch('/patient/random-chat/leave', 'POST');
}

export async function fetchActiveRandomMatch(): Promise<ActiveMatch | null> {
  const body = await authFetch('/patient/random-chat/active');
  return body.match ?? null;
}
