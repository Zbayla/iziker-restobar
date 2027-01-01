#!/bin/bash
# Local load test: starts from the same filled copy every time.  supabase/tests/run.sh <old|new> <devices> <seconds> [migration.sql ...]
set -euo pipefail
cd "$(dirname "$0")/../.."
how=$1 n=$2 len=$3; shift 3
pg() { docker exec -i restobar-load-db psql -v ON_ERROR_STOP=1 -qAt "$@"; }
docker rm -f restobar-load-api >/dev/null 2>&1 || true
pg -U postgres -d template1 -c "drop database if exists run with (force)" -c "create database run template filled"
for f in "$@"; do pg -U postgres -d run -1 -f "/sb/${f#supabase/}"; done
pg -U postgres -d run -c "analyze"
LOCAL_JWT_SECRET=${LOCAL_JWT_SECRET:-$(openssl rand -hex 32)}; export LOCAL_JWT_SECRET
docker run -d --name restobar-load-api --network restobar-load --cpus 0.8 -p 127.0.0.1:53000:3000 -e PGRST_DB_URI=postgres://authenticator:local-only@restobar-load-db:5432/run \
  -e PGRST_DB_SCHEMAS=public -e PGRST_DB_ANON_ROLE=anon -e PGRST_JWT_SECRET="$LOCAL_JWT_SECRET" -e PGRST_DB_POOL=10 postgrest/postgrest:latest >/dev/null
for _ in $(seq 40); do curl -s -o /dev/null http://127.0.0.1:53000/ && break; sleep 0.5; done; sleep 2
node supabase/tests/load.mjs "$how" "$n" "$len"
