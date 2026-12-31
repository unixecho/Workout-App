#!/usr/bin/env bash
# A real, throwaway Supabase on this machine for tests: Postgres 16 + Supabase Auth (GoTrue) + PostgREST behind one URL,
# with every migration in supabase/migrations applied in order. It never talks to the live project.
#
#   qa/stack.sh up      start (recreates the database)      → http://127.0.0.1:54321
#   qa/stack.sh down    stop and delete
#   qa/stack.sh psql    open a shell on the database
#
# Needs: postgresql-16, docker. The keys below are local-only throwaways.
set -euo pipefail
cd "$(dirname "$0")/.."
DIR="${QA_STACK_DIR:-/tmp/repup-stack}"; PGPORT=54329; BIN=/usr/lib/postgresql/16/bin
JWT_SECRET="local-only-secret-local-only-secret-0000"
as_pg() { if [ "$(id -u)" = 0 ]; then runuser -u postgres -- "$@"; else "$@"; fi; }
sql() { psql -q -v ON_ERROR_STOP=1 -h 127.0.0.1 -p $PGPORT -U postgres postgres "$@"; }

down() {
  docker rm -f repup-auth repup-rest >/dev/null 2>&1 || true
  [ -f "$DIR/proxy.pid" ] && kill "$(cat "$DIR/proxy.pid")" 2>/dev/null || true
  [ -d "$DIR/data" ] && as_pg $BIN/pg_ctl -D "$DIR/data" -m immediate stop >/dev/null 2>&1 || true
  rm -rf "$DIR"
}

up() {
  down; mkdir -p "$DIR"; [ "$(id -u)" = 0 ] && chown postgres "$DIR"
  as_pg $BIN/initdb -D "$DIR/data" -U postgres -A trust >/dev/null
  as_pg $BIN/pg_ctl -D "$DIR/data" -w -l "$DIR/pg.log" -o "-p $PGPORT -k $DIR -c listen_addresses=127.0.0.1 -c fsync=off" start >/dev/null
  sql <<SQL
create role anon nologin noinherit; create role authenticated nologin noinherit; create role service_role nologin noinherit bypassrls;
create role authenticator login noinherit; grant anon, authenticated, service_role to authenticator;
create role supabase_auth_admin login superuser; create schema auth authorization supabase_auth_admin;
alter role supabase_auth_admin set search_path = auth;
grant usage on schema auth to anon, authenticated, service_role;
create publication supabase_realtime;
SQL
  docker run -d --name repup-auth --network host \
    -e GOTRUE_API_HOST=127.0.0.1 -e GOTRUE_API_PORT=9999 -e API_EXTERNAL_URL=http://127.0.0.1:54321/auth/v1 \
    -e GOTRUE_DB_DRIVER=postgres -e GOTRUE_DB_DATABASE_URL="postgres://supabase_auth_admin@127.0.0.1:$PGPORT/postgres?sslmode=disable" \
    -e GOTRUE_SITE_URL=http://127.0.0.1:3100 -e GOTRUE_URI_ALLOW_LIST='http://127.0.0.1:3100/**' \
    -e GOTRUE_JWT_SECRET="$JWT_SECRET" -e GOTRUE_JWT_AUD=authenticated -e GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated \
    -e GOTRUE_JWT_ADMIN_ROLES=service_role -e GOTRUE_JWT_EXP=3600 \
    -e GOTRUE_EXTERNAL_ANONYMOUS_USERS_ENABLED=true -e GOTRUE_SECURITY_MANUAL_LINKING_ENABLED=true \
    -e GOTRUE_EXTERNAL_EMAIL_ENABLED=true -e GOTRUE_MAILER_AUTOCONFIRM=true -e GOTRUE_RATE_LIMIT_ANONYMOUS_USERS=1000 \
    supabase/gotrue:v2.177.0 >/dev/null
  for _ in $(seq 60); do curl -sf --noproxy '*' http://127.0.0.1:9999/health >/dev/null && break; sleep 0.5; done
  for f in supabase/migrations/*.sql; do sql -1 -f "$f" >/dev/null || { echo "migration failed: $f"; exit 1; }; done
  docker run -d --name repup-rest --network host \
    -e PGRST_DB_URI="postgres://authenticator@127.0.0.1:$PGPORT/postgres" -e PGRST_DB_SCHEMAS=public -e PGRST_DB_ANON_ROLE=anon \
    -e PGRST_JWT_SECRET="$JWT_SECRET" -e PGRST_SERVER_PORT=54330 -e PGRST_SERVER_HOST=127.0.0.1 postgrest/postgrest:v12.2.12 >/dev/null
  JWT_SECRET="$JWT_SECRET" nohup node qa/gateway.mjs "$DIR/env" > "$DIR/proxy.log" 2>&1 & echo $! > "$DIR/proxy.pid"
  for _ in $(seq 40); do curl -sf --noproxy '*' http://127.0.0.1:54321/rest/v1/ >/dev/null && break; sleep 0.25; done
  echo "ready: http://127.0.0.1:54321  (env in $DIR/env)"
}
case "${1:-}" in up) up;; down) down;; psql) shift; sql "$@";; *) echo "usage: qa/stack.sh up|down|psql"; exit 2;; esac
