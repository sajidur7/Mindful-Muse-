#!/usr/bin/env node
/** Verify Super Admin can sign in. Run after ONE_STEP_SUPER_ADMIN.sql */
import "dotenv/config";
import { createClient } from "@supabase/supabase-js";

const EMAIL = "incognitoshimul@gmail.com";
const PASSWORD = "12345678";

const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;

const supabase = createClient(url, key, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const { data, error } = await supabase.auth.signInWithPassword({ email: EMAIL, password: PASSWORD });

if (error) {
  console.error("LOGIN FAILED:", error.message);
  console.error("\nRun scripts/ONE_STEP_SUPER_ADMIN.sql in Supabase SQL Editor first.");
  process.exit(1);
}

console.log("LOGIN OK");
console.log("User ID:", data.user?.id);
console.log("Email:", data.user?.email);
console.log("\nOpen http://localhost:8090/admin/login");
