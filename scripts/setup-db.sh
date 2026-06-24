#!/usr/bin/env bash
set -euo pipefail

echo "Applying database migrations to linked Supabase project..."
npx supabase db push --linked

echo "Done. First registered user will automatically receive super_admin role."
