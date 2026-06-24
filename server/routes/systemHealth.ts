import type { Request, Response } from "express";
import { createAdminClient } from "../lib/supabase";

async function requireSuperAdmin(
  req: Request
): Promise<
  | { ok: true; admin: ReturnType<typeof createAdminClient> }
  | { ok: false; status: number; error: string }
> {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith("Bearer ")) {
    return { ok: false, status: 401, error: "Unauthorized" };
  }

  const token = authHeader.slice(7);
  const admin = createAdminClient();
  const { data: userData, error: userError } = await admin.auth.getUser(token);
  if (userError || !userData.user) {
    return { ok: false, status: 401, error: "Invalid session" };
  }

  const email = userData.user.email?.toLowerCase() ?? "";
  const { data: roleRow } = await admin
    .from("user_roles")
    .select("role")
    .eq("user_id", userData.user.id)
    .maybeSingle();
  const isSuperAdmin =
    roleRow?.role === "super_admin" || email === "incognitoshimul@gmail.com";

  if (!isSuperAdmin) {
    return { ok: false, status: 403, error: "Only Super Admin can perform this action" };
  }

  return { ok: true, admin };
}

/** GET /admin/system-health — DB check via service role (bypasses client RLS). */
export async function handleAdminSystemHealth(req: Request, res: Response) {
  try {
    const auth = await requireSuperAdmin(req);
    if (!auth.ok) {
      res.status(auth.status).json({ ok: false, error: auth.error });
      return;
    }

    const { count: doctorCount, error: doctorError } = await auth.admin
      .from("doctors")
      .select("id", { count: "exact", head: true });

    const { count: profileCount, error: profileError } = await auth.admin
      .from("profiles")
      .select("id", { count: "exact", head: true });

    const dbError = doctorError ?? profileError;
    const missingClinical =
      dbError?.message?.includes("Could not find the table") ||
      (dbError?.message?.includes("relation") && dbError?.message?.includes("does not exist"));

    res.json({
      ok: !dbError,
      database: {
        ok: !dbError,
        detail: missingClinical
          ? "Clinical tables missing. Run scripts/setup-clinical-database.sql in Supabase SQL Editor."
          : dbError?.message,
        doctorCount: doctorCount ?? 0,
        profileCount: profileCount ?? 0,
      },
      openai: Boolean(process.env.OPENAI_API_KEY),
      email: Boolean(process.env.RESEND_API_KEY || process.env.SMTP_HOST),
    });
  } catch (e) {
    console.error("admin/system-health error:", e);
    res.status(500).json({
      ok: false,
      error: e instanceof Error ? e.message : "Unknown error",
    });
  }
}
