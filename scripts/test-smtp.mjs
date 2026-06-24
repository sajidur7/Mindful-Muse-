import "dotenv/config";
import nodemailer from "nodemailer";

const to = process.argv[2] || process.env.SMTP_USER;

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT || 587),
  secure: false,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

await transporter.verify();
console.log("SMTP connection OK");

const info = await transporter.sendMail({
  from: process.env.SMTP_FROM || process.env.SMTP_USER,
  to,
  subject: "Mindful Muse — Wellness Alert Test",
  text: "If you received this, Gmail SMTP is working for wellness contact emails.",
});

console.log("Test email sent:", info.messageId, "→", to);
