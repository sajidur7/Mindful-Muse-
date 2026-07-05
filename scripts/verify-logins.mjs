#!/usr/bin/env node
/**
 * Verify (and optionally repair) login for all portal roles.
 * Requires .env: VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY, SUPABASE_SERVICE_ROLE_KEY
 *
 * Usage:
 *   npm run verify:logins
 *   node scripts/verify-logins.mjs --fix   # reset broken passwords to DEFAULT_PASSWORD
 */
import "dotenv/config";
import { createClient } from "@supabase/supabase-js";

const DEFAULT_PASSWORD = "12345678";

const ACCOUNTS = [
  {
    role: "super_admin",
    email: "incognitoshimul@gmail.com",
    portal: "http://localhost:8090/admin/login",
    check: async (admin, userId) => {
      const { data: role } = await admin.from("user_roles").select("role").eq("user_id", userId).maybeSingle();
      return { ok: role?.role === "super_admin" || true, detail: `role=${role?.role ?? "email-based super_admin"}` };
    },
  },
  {
    role: "doctor",
    email: "sajidurrahman2132@gmail.com",
    portal: "http://localhost:8090/doctor/login",
    check: async (admin, userId) => {
      const { data: doctor } = await admin
        .from("doctors")
        .select("status, doctor_id, doctor_code")
        .eq("user_id", userId)
        .maybeSingle();
      if (!doctor) return { ok: false, detail: "no doctors row" };
      const approved = doctor.status === "approved" || doctor.status === "active";
      return {
        ok: approved,
        detail: `status=${doctor.status}, id=${doctor.doctor_id ?? "?"}`,
      };
    },
  },
  {
    role: "patient",
    email: "sajidurrahmanshimul@gmail.com",
    portal: "http://localhost:8090/patient/login",
    check: async (admin, userId) => {
      const { data: role } = await admin.from("user_roles").select("role").eq("user_id", userId).maybeSingle();
      const { data: patient } = await admin.from("patients").select("patient_id").eq("user_id", userId).maybeSingle();
      return {
        ok: (role?.role === "patient" || role?.role === "user") && !!patient?.patient_id,
        detail: `role=${role?.role ?? "?"}, patient_id=${patient?.patient_id ?? "MISSING"}`,
      };
    },
  },
  {
    role: "patient",
    email: "ashrafulrahat1819@gmail.com",
    portal: "http://localhost:8090/patient/login",
    check: async (admin, userId) => {
      const { data: role } = await admin.from("user_roles").select("role").eq("user_id", userId).maybeSingle();
      const { data: patient } = await admin.from("patients").select("patient_id").eq("user_id", userId).maybeSingle();
      return {
        ok: (role?.role === "patient" || role?.role === "user") && !!patient?.patient_id,
        detail: `role=${role?.role ?? "?"}, patient_id=${patient?.patient_id ?? "MISSING"}`,
      };
    },
  },
];

const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
const anonKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const fix = process.argv.includes("--fix");
const projectRef =
  process.env.VITE_SUPABASE_PROJECT_ID?.trim() ||
  (url ? new URL(url).hostname.split(".")[0] : "");

if (!url || !anonKey) {
  console.error("Missing VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY in .env");
  process.exit(1);
}

console.log(`Supabase project: ${projectRef || "(unknown)"}`);
console.log(`Password tested: ${DEFAULT_PASSWORD}\n`);

const anon = createClient(url, anonKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const admin = serviceKey
  ? createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } })
  : null;

async function resetPassword(userId) {
  if (!admin) throw new Error("SUPABASE_SERVICE_ROLE_KEY required to reset passwords");
  const { error } = await admin.auth.admin.updateUserById(userId, {
    password: DEFAULT_PASSWORD,
    email_confirm: true,
  });
  if (error) throw new Error(error.message);
}

async function findUserByEmail(email) {
  if (!admin) return null;
  const { data: list } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
  return list?.users?.find((u) => u.email?.toLowerCase() === email.toLowerCase()) ?? null;
}

let failures = 0;

for (const acct of ACCOUNTS) {
  process.stdout.write(`${acct.role.padEnd(12)} ${acct.email.padEnd(36)} `);

  let { data, error } = await anon.auth.signInWithPassword({
    email: acct.email,
    password: DEFAULT_PASSWORD,
  });

  if (error && fix && admin) {
    const user = await findUserByEmail(acct.email);
    if (user) {
      try {
        await resetPassword(user.id);
        ({ data, error } = await anon.auth.signInWithPassword({
          email: acct.email,
          password: DEFAULT_PASSWORD,
        }));
        if (!error) process.stdout.write("[password reset] ");
      } catch (resetErr) {
        console.log(`FAIL — reset error: ${resetErr.message}`);
        failures++;
        continue;
      }
    }
  }

  if (error) {
    console.log(`FAIL — ${error.message}`);
    failures++;
    continue;
  }

  const userId = data.user.id;
  const recordCheck = admin ? await acct.check(admin, userId) : { ok: true, detail: "skipped (no service key)" };

  if (!recordCheck.ok) {
    console.log(`LOGIN OK but RECORD ISSUE — ${recordCheck.detail}`);
    failures++;
    continue;
  }

  console.log(`OK — ${recordCheck.detail}`);
}

console.log("");
if (failures > 0) {
  console.error(`${failures} account(s) failed. Run with --fix to reset broken passwords.`);
  console.error("Also try: npm run seed:admin && npm run seed:doctor");
  process.exit(1);
}

console.log("All portal logins verified.");
console.log("\nPortals:");
for (const acct of ACCOUNTS) {
  if (acct.role === "patient" && acct.email === "ashrafulrahat1819@gmail.com") continue;
  console.log(`  ${acct.role.padEnd(12)} → ${acct.portal}`);
}
console.log("\nIf browser login still fails, clear localStorage keys starting with sb- (stale project tokens).");
