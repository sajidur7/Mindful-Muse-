import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

function buildEmail(payload: Record<string, string>) {
  const riskLabel = payload.riskLevel === "critical" ? "CRITICAL" : "HIGH";
  const riskEmoji = payload.riskLevel === "critical" ? "🚨" : "⚠️";
  const html = `
    <div style="font-family: sans-serif; max-width: 520px; margin: 0 auto; padding: 24px;">
      <h1>Wellness Alert — ${riskLabel} Risk</h1>
      <p><strong>${payload.userName || "A user"}</strong> wrote a journal entry flagged as ${riskLabel} emotional risk.</p>
      <p>Entry date: ${payload.entryDate || new Date().toLocaleDateString()}</p>
      <p>Please consider reaching out to check on them.</p>
      ${payload.userEmail ? `<p>Contact: <a href="mailto:${payload.userEmail}">${payload.userEmail}</a></p>` : ""}
      <p style="color:#999;font-size:11px;">Kaan Pete Roi (BD): 01779-554391 · Emergency: 999</p>
    </div>`;
  return { subject: `${riskEmoji} Wellness Alert: ${riskLabel} Risk Detected`, html, riskLabel };
}

async function sendViaResend(payload: Record<string, string>) {
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) return { ok: false as const, method: "resend", error: "No Resend key" };
  const { subject, html } = buildEmail(payload);
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: Deno.env.get("RESEND_FROM_EMAIL") || "Mindful Muse Alerts <onboarding@resend.dev>",
      to: [payload.trustedEmail],
      subject,
      html,
    }),
  });
  if (!res.ok) return { ok: false as const, method: "resend", error: await res.text() };
  return { ok: true as const, method: "resend" };
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const body = await req.json();
    const { trustedEmail, userName, userEmail, riskLevel, entryDate } = body;
    if (!trustedEmail) throw new Error("trustedEmail is required");

    const payload = {
      trustedEmail,
      userName: userName || "A user",
      userEmail: userEmail || "",
      riskLevel: riskLevel || "high",
      entryDate: entryDate || new Date().toLocaleDateString(),
    };

    const result = await sendViaResend(payload);

    if (result.ok) {
      return new Response(JSON.stringify({ success: true, method: result.method }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    console.error("Resend failed:", result.error);
    console.log("WELLNESS ALERT LOGGED:", JSON.stringify(payload, null, 2));

    return new Response(JSON.stringify({
      success: true,
      method: "logged",
      message: "Resend unavailable — alert logged server-side. Configure SMTP or Resend domain for production.",
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("send-risk-alert error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
