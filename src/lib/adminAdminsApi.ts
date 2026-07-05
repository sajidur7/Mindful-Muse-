import { getApiBaseUrl } from "@/lib/apiBaseUrl";
import { supabase } from "@/integrations/supabase/client";

export type AdminAccount = {
  user_id: string;
  full_name: string | null;
  email: string | null;
  approval_status: string;
  created_at: string;
  role: "admin" | "super_admin";
};

async function adminAuthFetch(path: string, init?: RequestInit) {
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;
  if (!token) throw new Error("Not signed in");

  const res = await fetch(`${getApiBaseUrl()}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...init?.headers,
    },
  });

  const body = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new Error(body.error ?? "Request failed");
  return body;
}

export async function fetchAdminAccounts(): Promise<AdminAccount[]> {
  const body = (await adminAuthFetch("/admin/admins")) as { admins?: AdminAccount[] };
  return body.admins ?? [];
}

export async function countPendingAdmins(): Promise<number> {
  const admins = await fetchAdminAccounts();
  return admins.filter((a) => a.role === "admin" && a.approval_status === "pending").length;
}

export async function approveAdminViaApi(userId: string): Promise<{ error?: string }> {
  try {
    await adminAuthFetch(`/admin/admins/${userId}/approve`, { method: "POST" });
    return {};
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Approve failed" };
  }
}

export async function rejectAdminViaApi(userId: string): Promise<{ error?: string }> {
  try {
    await adminAuthFetch(`/admin/admins/${userId}/reject`, { method: "POST" });
    return {};
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Reject failed" };
  }
}

export async function promoteAdminViaApi(userId: string): Promise<{ error?: string }> {
  try {
    await adminAuthFetch(`/admin/admins/${userId}/promote`, { method: "POST" });
    return {};
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Promote failed" };
  }
}
