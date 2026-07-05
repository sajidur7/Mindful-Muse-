#!/usr/bin/env node
/** Verify demo doctor can sign in. Run after npm run seed:doctor */
import "dotenv/config";
import { createClient } from "@supabase/supabase-js";

const EMAIL = "sajidurrahman2132@gmail.com";
const PASSWORD = "12345678";

const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabase = createClient(url, key, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const { data, error } = await supabase.auth.signInWithPassword({ email: EMAIL, password: PASSWORD });

if (error) {
  console.error("LOGIN FAILED:", error.message);
  console.error("\nRun: npm run seed:doctor");
  process.exit(1);
}

console.log("LOGIN OK");
console.log("User ID:", data.user?.id);
console.log("Email:", data.user?.email);

if (serviceKey) {
  const admin = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: doctor } = await admin
    .from("doctors")
    .select("status, doctor_id, doctor_code")
    .eq("user_id", data.user.id)
    .maybeSingle();
  console.log("Doctor status:", doctor?.status ?? "NOT FOUND");
  if (doctor?.doctor_id) console.log("Doctor ID:", doctor.doctor_id);
  if (doctor?.doctor_code) console.log("Doctor code:", doctor.doctor_code);
}

console.log("\nOpen http://localhost:8090/doctor/login");
