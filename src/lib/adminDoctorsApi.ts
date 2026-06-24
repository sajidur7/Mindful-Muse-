import { getApiBaseUrl } from "@/lib/apiBaseUrl";
import { supabase } from "@/integrations/supabase/client";

export type AdminDoctorPatient = {
  id: string;
  patient_id: string;
  name: string | null;
  email: string | null;
};

export type AdminDoctor = {
  id: string;
  user_id: string;
  name: string | null;
  email: string | null;
  status: string;
  specialization?: string | null;
  clinic_name?: string | null;
  phone?: string | null;
  doctor_id?: string | null;
  doctor_code?: string | null;
  created_at: string;
  patients?: AdminDoctorPatient[];
  patient_count?: number;
};

export async function fetchAdminDoctors(
  status?: "all" | "pending" | "approved" | "suspended",
  options?: { includePatients?: boolean },
): Promise<AdminDoctor[]> {
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;
  if (!token) throw new Error("Not signed in");

  const params = new URLSearchParams();
  if (status && status !== "all") params.set("status", status);
  if (options?.includePatients) params.set("include", "patients");
  const qs = params.toString() ? `?${params.toString()}` : "";

  const res = await fetch(`${getApiBaseUrl()}/admin/doctors${qs}`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  const body = (await res.json().catch(() => ({}))) as { error?: string; doctors?: AdminDoctor[] };
  if (!res.ok) throw new Error(body.error ?? "Failed to load doctors");
  return body.doctors ?? [];
}

export async function countPendingDoctors(): Promise<number> {
  const doctors = await fetchAdminDoctors("pending");
  return doctors.length;
}
