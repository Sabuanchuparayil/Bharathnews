#!/usr/bin/env bash
# TERMINAL ONLY — do not paste this file into Supabase SQL Editor (it is Bash, not SQL).
#
# Apply local migrations via Supabase CLI:
#   cd Thebharathnews && bash scripts/run-supabase-migrations.sh
# Requires: `supabase login` or SUPABASE_ACCESS_TOKEN.
#
# For Dashboard SQL Editor, paste instead:
#   supabase/migrations/_pending_remote_bundle.sql
# (or individual files under supabase/migrations/*.sql)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
export HOME="${SUPABASE_CLI_HOME:-$ROOT/.cli-home}"
mkdir -p "$HOME/.supabase"
export SUPABASE_CLI_TELEMETRY_DISABLED=1
cd "$ROOT"
echo "Pushing migrations to linked project (ref in supabase/.temp/linked-project.json)…"
supabase db push --linked