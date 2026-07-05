import type { Request, Response } from "express";
import { createAdminClient } from "../lib/supabase";

async function requirePlatformAdmin(req: Request): Promise<
  { ok: true; admin: ReturnType<typeof createAdminClient> } | { ok: false; status: number; error: string }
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
  const { data: roleRow } = await admin.from("user_roles").select("role").eq("user_id", userData.user.id).maybeSingle();
  const role = roleRow?.role ?? "";
  const isPlatformAdmin = role === "admin" || role === "super_admin" || email === "incognitoshimul@gmail.com";

  if (!isPlatformAdmin) {
    return { ok: false, status: 403, error: "Admin access only" };
  }

  return { ok: true, admin };
}

async function requireSuperAdmin(req: Request): Promise<
  { ok: true; admin: ReturnType<typeof createAdminClient> } | { ok: false; status: number; error: string }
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
  const { data: roleRow } = await admin.from("user_roles").select("role").eq("user_id", userData.user.id).maybeSingle();
  const isSuperAdmin = roleRow?.role === "super_admin" || email === "incognitoshimul@gmail.com";

  if (!isSuperAdmin) {
    return { ok: false, status: 403, error: "Only Super Admin can promote admins" };
  }

  return { ok: true, admin };
}

export type AdminAccountRow = {
  user_id: string;
  full_name: string | null;
  email: string | null;
  approval_status: string;
  created_at: string;
  role: "admin" | "super_admin";
};

/** GET /admin/admins — platform admin list (service role, bypasses client RLS). */
export async function handleAdminListAdmins(req: Request, res: Response) {
  try {
    const auth = await requirePlatformAdmin(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }

    const { data: roles, error: rolesError } = await auth.admin
      .from("user_roles")
      .select("user_id, role")
      .in("role", ["admin", "super_admin"]);

    if (rolesError) {
      res.status(400).json({ error: rolesError.message });
      return;
    }

    const ids = roles?.map((r) => r.user_id) ?? [];
    if (!ids.length) {
      res.json({ admins: [] as AdminAccountRow[] });
      return;
    }

    const roleByUser = new Map(roles?.map((r) => [r.user_id, r.role as "admin" | "super_admin"]) ?? []);
    const { data: profiles, error: profilesError } = await auth.admin
      .from("profiles")
      .select("user_id, full_name, email, approval_status, created_at")
      .in("user_id", ids)
      .order("created_at", { ascending: false });

    if (profilesError) {
      res.status(400).json({ error: profilesError.message });
      return;
    }

    const admins: AdminAccountRow[] = (profiles ?? []).map((p) => ({
      ...p,
      role: roleByUser.get(p.user_id) ?? "admin",
    }));

    res.json({ admins });
  } catch (e) {
    console.error("admin/list-admins error:", e);
    res.status(500).json({ error: e instanceof Error ? e.message : "Failed to load admins" });
  }
}

/** POST /admin/admins/:userId/approve */
export async function handleAdminApproveAdmin(req: Request, res: Response) {
  try {
    const auth = await requirePlatformAdmin(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }

    const userId = req.params.userId;
    const { data: roleRow } = await auth.admin.from("user_roles").select("role").eq("user_id", userId).maybeSingle();
    if (roleRow?.role === "super_admin") {
      res.status(403).json({ error: "Cannot modify Super Admin accounts" });
      return;
    }
    if (roleRow?.role !== "admin") {
      res.status(400).json({ error: "User is not a platform admin" });
      return;
    }

    const { error } = await auth.admin
      .from("profiles")
      .update({ approval_status: "active", updated_at: new Date().toISOString() })
      .eq("user_id", userId);

    if (error) {
      res.status(400).json({ error: error.message });
      return;
    }

    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : "Approve failed" });
  }
}

/** POST /admin/admins/:userId/reject */
export async function handleAdminRejectAdmin(req: Request, res: Response) {
  try {
    const auth = await requirePlatformAdmin(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }

    const userId = req.params.userId;
    const { data: roleRow } = await auth.admin.from("user_roles").select("role").eq("user_id", userId).maybeSingle();
    if (roleRow?.role === "super_admin") {
      res.status(403).json({ error: "Cannot modify Super Admin accounts" });
      return;
    }

    const { data: profile } = await auth.admin
      .from("profiles")
      .select("approval_status")
      .eq("user_id", userId)
      .maybeSingle();

    if (!profile) {
      res.status(404).json({ error: "Admin not found" });
      return;
    }

    if (profile.approval_status !== "pending") {
      res.status(400).json({ error: "Only pending admin registrations can be rejected" });
      return;
    }

    const { error: profileError } = await auth.admin
      .from("profiles")
      .update({ approval_status: "suspended", updated_at: new Date().toISOString() })
      .eq("user_id", userId);

    if (profileError) {
      res.status(400).json({ error: profileError.message });
      return;
    }

    await auth.admin.from("user_roles").delete().eq("user_id", userId).eq("role", "admin");
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : "Reject failed" });
  }
}

/** POST /admin/admins/:userId/promote */
export async function handleAdminPromoteAdmin(req: Request, res: Response) {
  try {
    const auth = await requireSuperAdmin(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }

    const userId = req.params.userId;
    const { data: roleRow } = await auth.admin.from("user_roles").select("role").eq("user_id", userId).maybeSingle();
    if (roleRow?.role !== "admin") {
      res.status(400).json({ error: "Only active platform admins can be promoted" });
      return;
    }

    const { data: profile } = await auth.admin
      .from("profiles")
      .select("approval_status")
      .eq("user_id", userId)
      .maybeSingle();

    if (profile?.approval_status !== "active") {
      res.status(400).json({ error: "Admin must be approved before promotion" });
      return;
    }

    await auth.admin.from("user_roles").delete().eq("user_id", userId);
    const { error: insertError } = await auth.admin.from("user_roles").insert({ user_id: userId, role: "super_admin" });
    if (insertError) {
      res.status(400).json({ error: insertError.message });
      return;
    }

    await auth.admin
      .from("profiles")
      .update({ approval_status: "active", updated_at: new Date().toISOString() })
      .eq("user_id", userId);

    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : "Promote failed" });
  }
}
