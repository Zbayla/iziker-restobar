#!/bin/bash
# Checks the rules, then compares what the website receives before and after the migrations. Local test databases only.
set -euo pipefail
cd "$(dirname "$0")/../.."
pg() { docker exec -i restobar-load-db psql -v ON_ERROR_STOP=1 -qAt -U postgres "$@"; }
pg -d template1 -c "drop database if exists run with (force)" -c "create database run template filled" -c "drop database if exists plain with (force)" -c "create database plain template filled"
for f in supabase/migrations/*.sql; do pg -d run -1 -f "/sb/${f#supabase/}"; done
tmp=$(mktemp -d)
for who in s20:admin s3:server s1:kitchen s2:bar; do
  role=${who#*:}
  for db in plain run; do
    {
      echo "set statement_timeout = 0;"
      echo "select set_config('request.jwt.claims', '{\"role\":\"authenticated\",\"app_metadata\":{\"role\":\"$role\",\"staff_id\":\"${who%:*}\"}}', false) \\g /dev/null"
      echo "set role authenticated;"
      echo "select sync_delta(0, 0); select sync_delta((extract(epoch from now()) * 1000)::bigint - 259200000, 0); select dashboard_stats();"
      case $role in admin|server) echo "select history(0, 0, 'dish 3', '', 0, 50);" ;; esac
    } | pg -d $db > "$tmp/$db.$role"
  done
done
node supabase/tests/same.mjs "$tmp"; rm -r "$tmp"
pg -d run -f /sb/tests/check.sql
