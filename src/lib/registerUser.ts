import { getApiBaseUrl } from "@/lib/apiBaseUrl";
import { supabase } from "@/integrations/supabase/client";

export type RegisterRole = "patient" | "doctor" | "admin";

export async function registerUser(params: {
  email: string;
  password: string;
  role: RegisterRole;
  metadata?: Record<string, string>;
  autoSignIn?: boolean;
}): Promise<{ user: { id: string; email?: string }; patientId?: string; linked?: boolean }> {
  const res = await fetch(`${getApiBaseUrl()}/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: params.email,
      password: params.password,
      role: params.role,
      metadata: params.metadata,
    }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    user?: { id: string; email?: string };
    patient_id?: string;
    linked?: boolean;
  };

  if (!res.ok) {
    const message = data.error ?? "Registration failed";
    if (/rate limit|over_email_send/i.test(message)) {
      throw new Error(
        "Email sending is rate-limited. Registration uses the server now — retry in a minute or contact support.",
      );
    }
    throw new Error(message);
  }

  if (!data.user?.id) {
    throw new Error("Registration failed — no user returned.");
  }

  if (params.autoSignIn !== false) {
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: params.email.trim(),
      password: params.password,
    });
    if (signInError) {
      throw new Error(`Account created but sign-in failed: ${signInError.message}. Please log in manually.`);
    }
  }

  return { user: data.user, patientId: data.patient_id, linked: data.linked };
}

export type DoctorEmailValidation = {
  valid: boolean;
  status?: 'approved' | 'pending' | 'not_found';
  doctor_id?: string | null;
  error?: string;
};

export async function validateDoctorEmail(email: string): Promise<DoctorEmailValidation> {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return { valid: false, status: 'not_found' };

  const res = await fetch(
    `${getApiBaseUrl()}/auth/validate-doctor-email?email=${encodeURIComponent(normalized)}`,
  );
  const data = (await res.json().catch(() => ({}))) as DoctorEmailValidation;
  if (!res.ok) return { valid: false, status: 'not_found', error: data.error };
  return data;
}
