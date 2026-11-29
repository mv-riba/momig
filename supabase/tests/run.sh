#!/bin/sh
# Runs the database checks on a throwaway local Postgres database.
# Usage: PGHOST=… PGPORT=… PGUSER=… supabase/tests/run.sh   (needs createdb/psql; the database "momig_test" is recreated)
set -e
cd "$(dirname "$0")"
dropdb --if-exists momig_test >/dev/null 2>&1 || true
createdb momig_test
psql -q -X -v ON_ERROR_STOP=1 -d momig_test -f supabase-stub.sql
for m in ../migrations/*.sql; do psql -q -X -v ON_ERROR_STOP=1 -d momig_test -f "$m"; done
out=$(for t in *.test.sql; do psql -q -X -A -t -F ' | ' -d momig_test -f "$t"; done)
echo "$out"
if echo "$out" | grep -q '| f$'; then echo "FAILED"; exit 1; fi
echo "All database checks passed."
