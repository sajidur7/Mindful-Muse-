import fs from "fs";
import path from "path";
import nodemailer from "nodemailer";

export interface WellnessAlertPayload {
  alertId?: string;
  userName: string;
  userEmail?: string;
  userPhotoUrl?: string;
  riskLevel: string;
  trustedEmail: string;
  entryDate?: string;
}

export interface SendResult {
  success: boolean;
  method: "resend" | "smtp" | "logged";
  error?: string;
}

function buildEmailContent(payload: WellnessAlertPayload) {
  const riskLabel = payload.riskLevel === "critical" ? "CRITICAL" : "HIGH";
  const riskEmoji = payload.riskLevel === "critical" ? "🚨" : "⚠️";
  const subject = `${riskEmoji} Wellness Alert: ${riskLabel} Risk Detected — Mindful Muse`;

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 520px; margin: 0 auto; padding: 32px 24px;">
      <h1 style="font-size: 22px; color: #1a1a1a;">Wellness Alert — ${riskLabel} Risk</h1>
      <p style="color: #555; line-height: 1.6;">
        <strong>${payload.userName || "Someone you care about"}</strong> wrote a journal entry that our AI flagged as
        <strong>${riskLabel} emotional risk</strong> (e.g. severe distress or self-harm indicators).
      </p>
      <div style="background: #f8f9fa; padding: 16px; border-radius: 8px; margin: 16px 0;">
        <p style="margin: 0; color: #555; font-size: 14px;">
          📅 Entry date: <strong>${payload.entryDate || new Date().toLocaleDateString()}</strong><br/>
          🔒 Journal content is private and not included in this email.
        </p>
      </div>
      <p style="color: #333;">You were listed as their <strong>wellness safety contact</strong>. Please consider reaching out — a simple message can help.</p>
      ${payload.userEmail ? `<p style="margin-top: 16px;"><a href="mailto:${payload.userEmail}" style="color: #7c3aed;">Contact ${payload.userName} via email</a></p>` : ""}
      <hr style="margin: 24px 0; border: none; border-top: 1px solid #eee;"/>
      <p style="color: #999; font-size: 11px;">
        If someone is in immediate danger, contact emergency services.<br/>
        Kaan Pete Roi (BD): <strong>01779-554391</strong> · National Emergency: <strong>999</strong>
      </p>
    </div>
  `;

  const text = [
    `Wellness Alert — ${riskLabel} Risk`,
    ``,
    `${payload.userName || "A user"} wrote a journal entry flagged as ${riskLabel} emotional risk.`,
    `Entry date: ${payload.entryDate || new Date().toLocaleDateString()}`,
    `Journal content is private and not shared.`,
    ``,
    `Please consider reaching out to check on them.`,
    payload.userEmail ? `Contact: ${payload.userEmail}` : "",
    ``,
    `Crisis (BD): Kaan Pete Roi 01779-554391 · Emergency 999`,
  ].filter(Boolean).join("\n");

  return { subject, html, text, riskLabel, riskEmoji };
}

async function sendViaResend(payload: WellnessAlertPayload): Promise<SendResult> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return { success: false, method: "resend", error: "No Resend key" };

  const { subject, html } = buildEmailContent(payload);
  const from = process.env.RESEND_FROM_EMAIL || "Mindful Muse Alerts <onboarding@resend.dev>";

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [payload.trustedEmail],
      subject,
      html,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    return { success: false, method: "resend", error: errText };
  }

  return { success: true, method: "resend" };
}

async function sendViaSmtp(payload: WellnessAlertPayload): Promise<SendResult> {
  const host = process.env.SMTP_HOST;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  if (!host || !user || !pass) {
    return { success: false, method: "smtp", error: "SMTP not configured" };
  }

  const port = Number(process.env.SMTP_PORT || 587);
  const { subject, html, text } = buildEmailContent(payload);
  const from = process.env.SMTP_FROM || user;

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });

  await transporter.sendMail({
    from,
    to: payload.trustedEmail,
    subject,
    text,
    html,
  });

  return { success: true, method: "smtp" };
}

function logAlertLocally(payload: WellnessAlertPayload): SendResult {
  const { subject, text, riskLabel } = buildEmailContent(payload);
  const logDir = path.join(process.cwd(), "server", "logs");
  const logFile = path.join(logDir, "wellness-alerts.log");

  const entry = [
    `\n${"=".repeat(60)}`,
    `TIME: ${new Date().toISOString()}`,
    `ALERT ID: ${payload.alertId || "n/a"}`,
    `RISK: ${riskLabel}`,
    `TO: ${payload.trustedEmail}`,
    `USER: ${payload.userName} <${payload.userEmail || "no email"}>`,
    `SUBJECT: ${subject}`,
    text,
    `${"=".repeat(60)}\n`,
  ].join("\n");

  console.log("\n📧 WELLNESS ALERT (email providers unavailable — logged locally)\n", entry);

  try {
    fs.mkdirSync(logDir, { recursive: true });
    fs.appendFileSync(logFile, entry);
  } catch (e) {
    console.error("Could not write alert log file:", e);
  }

  return { success: true, method: "logged" };
}

function validateWellnessRecipient(payload: WellnessAlertPayload): string | null {
  if (!payload.trustedEmail?.trim()) {
    return "Wellness contact email is required";
  }
  const trusted = payload.trustedEmail.trim().toLowerCase();
  const account = (payload.userEmail || "").trim().toLowerCase();
  if (account && trusted === account) {
    return "Wellness alert must go to your safety contact, not your own account email";
  }
  return null;
}

/**
 * Wellness alerts go ONLY to trustedEmail (safety contact).
 * SMTP is used when configured — Resend free tier is skipped because it
 * delivers to the Resend account owner, not the wellness contact.
 */
export async function sendWellnessAlert(payload: WellnessAlertPayload): Promise<SendResult> {
  const validationError = validateWellnessRecipient(payload);
  if (validationError) {
    return { success: false, method: "smtp", error: validationError };
  }

  console.log(`📧 Wellness alert → ${payload.trustedEmail} (account: ${payload.userEmail || "n/a"})`);

  if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
    try {
      const result = await sendViaSmtp(payload);
      if (result.success) return result;
      console.warn("SMTP wellness alert failed:", result.error);
    } catch (e) {
      console.warn("SMTP wellness alert error:", e);
    }
  }

  return logAlertLocally(payload);
}
