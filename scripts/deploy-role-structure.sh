#!/bin/bash
# Deploy final role structure — run in Cursor integrated terminal
set -e
ROOT="/Users/shimul/Documents/Final/mindful-muse-main"
cd "$ROOT"

echo "Deploying Mindful Muse role structure..."

cp -f src/App.v3.tsx src/App.tsx
cp -f src/pages/Landing.v3.tsx src/pages/Landing.tsx
cp -f src/hooks/useAuth.v2.tsx src/hooks/useAuth.tsx
cp -f src/components/ProtectedRoute.v2.tsx src/components/ProtectedRoute.tsx
cp -f src/lib/clinicalAlerts.v2.ts src/lib/clinicalAlerts.ts

echo "✓ Core files deployed"
echo ""
echo "Next steps:"
echo "1. Apply SQL migrations in Supabase SQL Editor:"
echo "   - supabase/migrations/20260614000000_clinical_platform.sql"
echo "   - supabase/migrations/20260614000001_clinical_signup_fix.sql"
echo "   - supabase/migrations/20260615000000_role_structure.sql"
echo ""
echo "2. Ensure super admin account exists:"
echo "   Email: incognitoshimul@gmail.com"
echo "   Login at: /admin/login"
echo ""
echo "3. npm run dev"
echo ""
echo "Login URLs:"
echo "  Patient:  /patient/login  |  /patient/register"
echo "  Doctor:   /doctor/login   |  /doctor/register"
echo "  Admin:    /admin/login    |  /admin/register"
echo "  Super Admin: /admin/login (incognitoshimul@gmail.com only)"
