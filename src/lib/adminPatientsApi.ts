import { getApiBaseUrl } from "@/lib/apiBaseUrl";
import { supabase } from "@/integrations/supabase/client";

export type AdminPatientDoctor = {
  id: string;
  name: string | null;
  doctor_id: string | null;
  doctor_code: string | null;
  email: string | null;
};

export type AdminPatient = {
  id: string;
  patient_id: string;
  user_id: string;
  name: string | null;
  email: string | null;
  wellness_contact_email: string | null;
  assigned_doctor_id: string | null;
  created_at: string;
  doctors: AdminPatientDoctor | null;
};

export async function fetchAdminPatients(): Promise<AdminPatient[]> {
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;
  if (!token) throw new Error("Not signed in");

  const res = await fetch(`${getApiBaseUrl()}/admin/patients`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  const body = (await res.json().catch(() => ({}))) as { error?: string; patients?: AdminPatient[] };
  if (!res.ok) throw new Error(body.error ?? "Failed to load patients");
  return body.patients ?? [];
}
