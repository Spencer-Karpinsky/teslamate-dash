#!/usr/bin/env bash
# Local dev database without Docker: a throwaway Postgres cluster in ./.devdb,
# filled with fake TeslaMate data and a read-only role, like a real install.
#
#   scripts/dev-db.sh start    # init (first run), start, create schema + seed
#   scripts/dev-db.sh reseed   # drop and regenerate the demo data
#   scripts/dev-db.sh stop
#
# Needs Postgres client/server binaries on PATH, or PG_BIN pointing at them
# (Homebrew: /opt/homebrew/opt/postgresql@18/bin).
set -euo pipefail
cd "$(dirname "$0")/.."

PG_BIN="${PG_BIN:-$(command -v pg_ctl >/dev/null && dirname "$(command -v pg_ctl)" || echo /opt/homebrew/opt/postgresql@18/bin)}"
PORT="${DEV_DB_PORT:-5433}"
DATA=".devdb"
ADMIN="teslamate"
export LC_ALL="${LC_ALL:-en_US.UTF-8}" PGHOST=127.0.0.1 PGPORT="$PORT" PGUSER="$ADMIN"

psql_admin() { "$PG_BIN/psql" -v ON_ERROR_STOP=1 -q -d "${1:-teslamate}" "${@:2}"; }

start() {
  if [ ! -d "$DATA" ]; then
    "$PG_BIN/initdb" -D "$DATA" -U "$ADMIN" -E UTF8 >/dev/null
    # Only the local admin is trusted; every other login needs its password, as on a real install.
    cat > "$DATA/pg_hba.conf" <<EOF
local all $ADMIN trust
host  all $ADMIN 127.0.0.1/32 trust
host  all $ADMIN ::1/128 trust
host  all all 127.0.0.1/32 scram-sha-256
host  all all ::1/128 scram-sha-256
EOF
  fi
  if ! "$PG_BIN/pg_ctl" -D "$DATA" status >/dev/null 2>&1; then
    "$PG_BIN/pg_ctl" -D "$DATA" -o "-p $PORT -k /tmp" -l "$DATA/server.log" -w start >/dev/null
  fi
  if ! psql_admin postgres -tAc "SELECT 1 FROM pg_database WHERE datname='teslamate'" | grep -q 1; then
    psql_admin postgres -c "CREATE DATABASE teslamate"
  fi
  if ! psql_admin teslamate -tAc "SELECT count(*) FROM cars" 2>/dev/null | grep -q '^[1-9]'; then
    reseed
  fi
  echo "Dev database on 127.0.0.1:$PORT (db teslamate, read-only user teslamate_dash / change-me)"
}

reseed() {
  # Close any app sessions first, so none outlive the role they logged in as.
  psql_admin teslamate -tAc "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE usename = 'teslamate_dash'" >/dev/null
  psql_admin teslamate -c "DROP SCHEMA IF EXISTS public CASCADE; DROP SCHEMA IF EXISTS private CASCADE; CREATE SCHEMA public;"
  psql_admin teslamate -f scripts/demo/schema.sql >/dev/null
  DATABASE_URL="postgres://$ADMIN@127.0.0.1:$PORT/teslamate" node scripts/demo/seed.ts
  # The same snippet the README tells users to run.
  psql_admin teslamate -c "DO \$\$ BEGIN
    IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'teslamate_dash') THEN
      DROP OWNED BY teslamate_dash; DROP ROLE teslamate_dash;
    END IF; END \$\$;"
  psql_admin teslamate -f scripts/readonly-role.sql
}

stop() { "$PG_BIN/pg_ctl" -D "$DATA" -w stop >/dev/null && echo "Stopped."; }

case "${1:-start}" in
  start) start ;;
  reseed) reseed ;;
  stop) stop ;;
  *) echo "usage: $0 start|reseed|stop" >&2; exit 1 ;;
esac
