import type { Request, Response } from "express";
import { requirePatientUser } from "../lib/authHelpers";

/** POST /patient/random-chat/join — enter FIFO queue or return match id (service role). */
export async function handleRandomChatJoin(req: Request, res: Response) {
  try {
    const auth = await requirePatientUser(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }

    const { data: matchId, error } = await auth.admin.rpc("find_random_match", {
      p_user_id: auth.user.id,
    });

    if (error) {
      const message = error.message.includes("patient")
        ? "Random chat is for patient accounts only."
        : error.message;
      res.status(400).json({ error: message });
      return;
    }

    res.json({
      matchId: matchId ?? null,
      status: matchId ? "matched" : "waiting",
    });
  } catch (e) {
    console.error("random-chat/join error:", e);
    res.status(500).json({ error: e instanceof Error ? e.message : "Failed to join queue" });
  }
}

/** GET /patient/random-chat/active — active match for session restore / polling. */
export async function handleRandomChatActive(req: Request, res: Response) {
  try {
    const auth = await requirePatientUser(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }

    const { data: match, error } = await auth.admin
      .from("matches")
      .select("id, user1_id, user2_id, status, created_at")
      .or(`user1_id.eq.${auth.user.id},user2_id.eq.${auth.user.id}`)
      .eq("status", "active")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      res.status(400).json({ error: error.message });
      return;
    }

    res.json({ match: match ?? null });
  } catch (e) {
    console.error("random-chat/active error:", e);
    res.status(500).json({ error: e instanceof Error ? e.message : "Failed to load match" });
  }
}

/** POST /patient/random-chat/leave — remove user from waiting queue. */
export async function handleRandomChatLeave(req: Request, res: Response) {
  try {
    const auth = await requirePatientUser(req);
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }

    const { error } = await auth.admin.from("match_queue").delete().eq("user_id", auth.user.id);
    if (error) {
      res.status(400).json({ error: error.message });
      return;
    }

    res.json({ ok: true });
  } catch (e) {
    console.error("random-chat/leave error:", e);
    res.status(500).json({ error: e instanceof Error ? e.message : "Failed to leave queue" });
  }
}
