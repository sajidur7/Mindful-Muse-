#!/usr/bin/env node
/**
 * Creates Super Admin via Supabase Auth API (correct password hashing).
 * Requires: .env with VITE_SUPABASE_URL + VITE_SUPABASE_PUBLISHABLE_KEY
 * Optional: SUPABASE_SERVICE_ROLE_KEY (updates password if user already exists)
 *
 * Usage:
 *   1. Run scripts/fix-super-admin-login.sql in Supabase SQL Editor (if login fails)
 *   2. npm run seed:admin
 */
import "dotenv/config";
import { createClient } from "@supabase/supabase-js";

const EMAIL = "incognitoshimul@gmail.com";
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

async function ensureRole(userId) {
  if (!serviceKey) {
    console.log("Tip: set SUPABASE_SERVICE_ROLE_KEY to auto-assign super_admin role.");
    console.log("Or run scripts/ensure-super-admin.sql in Supabase SQL Editor.");
    return;
  }
  const admin = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  await admin.from("user_roles").upsert({ user_id: userId, role: "super_admin" });
  await admin.from("profiles").upsert({
    user_id: userId,
    full_name: "Super Admin",
    email: EMAIL,
    approval_status: "active",
  });
  console.log("super_admin role and profile ensured.");
}

async function main() {
  console.log(`Super Admin: ${EMAIL}`);
  console.log(`Password: ${PASSWORD} (${PASSWORD.length} chars)\n`);

  const { data: signInData, error: signInError } = await anon.auth.signInWithPassword({
    email: EMAIL,
    password: PASSWORD,
  });

  if (!signInError && signInData.user) {
    console.log("Login OK — account already works.");
    await ensureRole(signInData.user.id);
    process.exit(0);
  }

  if (signInError && !signInError.message.toLowerCase().includes("invalid")) {
    console.error("Sign-in check:", signInError.message);
  }

  if (serviceKey) {
    const admin = createClient(url, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: list } = await admin.auth.admin.listUsers();
    const existing = list?.users?.find((u) => u.email?.toLowerCase() === EMAIL);

    if (existing) {
      const { error: updateError } = await admin.auth.admin.updateUserById(existing.id, {
        password: PASSWORD,
        email_confirm: true,
        user_metadata: { full_name: "Super Admin", role: "super_admin" },
      });
      if (updateError) {
        console.error("Admin password reset failed:", updateError.message);
        process.exit(1);
      }
      console.log("Password reset via service role.");
      await ensureRole(existing.id);
      process.exit(0);
    }
  }

  const { data: signUpData, error: signUpError } = await anon.auth.signUp({
    email: EMAIL,
    password: PASSWORD,
    options: {
      data: { full_name: "Super Admin", role: "super_admin" },
    },
  });

  if (signUpError) {
    if (signUpError.message.toLowerCase().includes("already registered")) {
      console.error("\nUser exists but password is wrong.");
      console.error("1. Run scripts/fix-super-admin-login.sql in Supabase SQL Editor");
      console.error("2. Run npm run seed:admin again");
      console.error("\nOr: Supabase Dashboard → Authentication → Users → delete user → npm run seed:admin");
    } else {
      console.error("Sign-up failed:", signUpError.message);
    }
    process.exit(1);
  }

  if (signUpData.user) {
    if (serviceKey) {
      const admin = createClient(url, serviceKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      await admin.auth.admin.updateUserById(signUpData.user.id, { email_confirm: true });
    }
    console.log("Super Admin created via Auth API.");
    await ensureRole(signUpData.user.id);
    console.log("\nLogin at http://localhost:8090/admin/login");
    console.log(`Email: ${EMAIL}`);
    console.log(`Password: ${PASSWORD}`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
