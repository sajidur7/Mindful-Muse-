import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      throw new Error("No authorization header");
    }

    // Create client with user's token to verify they're an admin
    const supabaseUser = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );

    const { data: { user: callerUser }, error: userError } = await supabaseUser.auth.getUser();
    if (userError || !callerUser) {
      throw new Error("Unauthorized");
    }

    // Check if caller is admin using service role
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const { data: callerRoles } = await supabaseAdmin
      .from("user_roles")
      .select("role")
      .eq("user_id", callerUser.id);

    const isAdmin = callerRoles?.some(r => r.role === "admin" || r.role === "super_admin");
    if (!isAdmin) {
      throw new Error("Only admins can delete users");
    }

    const { userId } = await req.json();
    if (!userId) {
      throw new Error("User ID is required");
    }

    // Prevent deleting super admins
    const { data: targetRoles } = await supabaseAdmin
      .from("user_roles")
      .select("role")
      .eq("user_id", userId);

    if (targetRoles?.some(r => r.role === "super_admin")) {
      throw new Error("Cannot delete super admin accounts");
    }

    // Delete user data in order (respecting foreign keys)
    // 1. Delete alerts
    await supabaseAdmin.from("alerts").delete().eq("user_id", userId);
    
    // 2. Delete mood analysis results (via journal entries)
    const { data: entries } = await supabaseAdmin
      .from("journal_entries")
      .select("id")
      .eq("user_id", userId);
    
    if (entries && entries.length > 0) {
      const entryIds = entries.map(e => e.id);
      await supabaseAdmin.from("mood_analysis_results").delete().in("journal_entry_id", entryIds);
      await supabaseAdmin.from("journal_images").delete().in("journal_entry_id", entryIds);
    }
    
    // 3. Delete journal entries
    await supabaseAdmin.from("journal_entries").delete().eq("user_id", userId);
    
    // 4. Delete chat-related data
    // Get matches where user is involved
    const { data: matches } = await supabaseAdmin
      .from("matches")
      .select("id")
      .or(`user1_id.eq.${userId},user2_id.eq.${userId}`);
    
    if (matches && matches.length > 0) {
      const matchIds = matches.map(m => m.id);
      await supabaseAdmin.from("match_messages").delete().in("match_id", matchIds);
      await supabaseAdmin.from("game_sessions").delete().in("match_id", matchIds);
      await supabaseAdmin.from("game_invites").delete().in("match_id", matchIds);
      await supabaseAdmin.from("chat_reports").delete().in("match_id", matchIds);
      await supabaseAdmin.from("matches").delete().in("id", matchIds);
    }
    
    // 5. Delete other user data
    await supabaseAdmin.from("saved_quotes").delete().eq("user_id", userId);
    await supabaseAdmin.from("streaks").delete().eq("user_id", userId);
    await supabaseAdmin.from("trusted_contacts").delete().eq("user_id", userId);
    await supabaseAdmin.from("user_roles").delete().eq("user_id", userId);
    await supabaseAdmin.from("profiles").delete().eq("user_id", userId);
    await supabaseAdmin.from("match_queue").delete().eq("user_id", userId);
    
    // 5. Delete from auth.users
    const { error: deleteError } = await supabaseAdmin.auth.admin.deleteUser(userId);
    if (deleteError) {
      throw new Error(`Failed to delete user: ${deleteError.message}`);
    }

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("delete-user error:", e);
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
