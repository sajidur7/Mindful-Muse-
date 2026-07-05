#!/usr/bin/env node
/**
 * Reset demo doctor password via Supabase Auth API (correct password hashing).
 * Requires: .env with VITE_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY
 *
 * Usage:
 *   npm run seed:doctor
 *   npm run verify:doctor
 */
import "dotenv/config";
import { createClient } from "@supabase/supabase-js";

const EMAIL = "sajidurrahman2132@gmail.com";
const PASSWORD = "12345678";

const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
const anonKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !anonKey) {
  console.error("Missing VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY in .env");
  process.exit(1);
}

const anon = createClient(url, anonKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function ensureApproved(userId) {
  if (!serviceKey) return;
  const admin = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: doctor } = await admin
    .from("doctors")
    .select("id, status, doctor_id")
    .eq("user_id", userId)
    .maybeSingle();

  if (!doctor) {
    console.warn("No doctors row for this user — register at /doctor/register first.");
    return;
  }

  if (doctor.status !== "approved") {
    const { error } = await admin
      .from("doctors")
      .update({ status: "approved" })
      .eq("id", doctor.id);
    if (error) console.warn("Could not set approved status:", error.message);
    else console.log("Doctor status set to approved.");
  } else {
    console.log(`Doctor already approved (${doctor.doctor_id ?? doctor.id}).`);
  }
}

async function resetPassword(userId) {
  if (!serviceKey) {
    console.error("SUPABASE_SERVICE_ROLE_KEY required to reset password.");
    process.exit(1);
  }
  const admin = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { error } = await admin.auth.admin.updateUserById(userId, {
    password: PASSWORD,
    email_confirm: true,
  });
  if (error) {
    console.error("Password reset failed:", error.message);
    process.exit(1);
  }
  console.log("Password reset via service role.");
}

async function main() {
  console.log(`Doctor: ${EMAIL}`);
  console.log(`Password: ${PASSWORD} (${PASSWORD.length} chars)\n`);

  const { data: signInData, error: signInError } = await anon.auth.signInWithPassword({
    email: EMAIL,
    password: PASSWORD,
  });

  if (!signInError && signInData.user) {
    console.log("Login OK — account already works.");
    await ensureApproved(signInData.user.id);
    process.exit(0);
  }

  if (signInError && !signInError.message.toLowerCase().includes("invalid")) {
    console.error("Sign-in check:", signInError.message);
  }

  if (!serviceKey) {
    console.error("\nUser exists but password is wrong and no service role key to reset.");
    process.exit(1);
  }

  const admin = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: list } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
  const existing = list?.users?.find((u) => u.email?.toLowerCase() === EMAIL.toLowerCase());

  if (!existing) {
    console.error(`No auth user found for ${EMAIL}. Register at http://localhost:8090/doctor/register`);
    process.exit(1);
  }

  await resetPassword(existing.id);
  await ensureApproved(existing.id);

  const { error: verifyError } = await anon.auth.signInWithPassword({
    email: EMAIL,
    password: PASSWORD,
  });
  if (verifyError) {
    console.error("Post-reset login failed:", verifyError.message);
    process.exit(1);
  }

  console.log("\nLogin at http://localhost:8090/doctor/login");
  console.log(`Email: ${EMAIL}`);
  console.log(`Password: ${PASSWORD}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
