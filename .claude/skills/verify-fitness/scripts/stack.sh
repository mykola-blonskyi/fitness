#!/usr/bin/env bash
# Verification stack for the fitness app: its own Postgres container, backend
# and frontend on ports that do not collide with `pnpm dev`.
#   stack.sh up | doctor | cookie | login | psql [args] | evidence <slug> | down
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../../.." && pwd)"
SCRIPTS="$ROOT/.claude/skills/verify-fitness/scripts"
STATE="$ROOT/tmp/verify-fitness"
RUN="$STATE/run"
EVIDENCE="$STATE/evidence"

PG_CONTAINER=fitness-verify-pg
PG_PORT=55450
REDIS_CONTAINER=fitness-verify-redis
REDIS_PORT=56379
BACKEND_PORT=3101
FRONTEND_PORT=3100
APP="http://localhost:$FRONTEND_PORT"
API="http://localhost:$BACKEND_PORT"
BROWSER_SESSION=verify-fitness

export DATABASE_URL="postgresql://postgres:verify@127.0.0.1:$PG_PORT/fitness_verify"
# Verification-only values: they sign cookies and frontend-to-backend calls
# for this stack and nothing else.
export AUTH_SECRET="verify-fitness-local-only-secret"
export BACKEND_SECRET="verify-fitness-local-only-secret"
export VERIFY_SUB="${VERIFY_SUB:-verify-user-1}"
export VERIFY_EMAIL="${VERIFY_EMAIL:-verify-user-1@fitness.test}"

pg_ready() {
  # TCP, not the container's socket: the image's init phase listens on the
  # socket only, so a socket check passes before the real server is up.
  docker exec "$PG_CONTAINER" psql -h 127.0.0.1 -U postgres -d fitness_verify -c 'select 1' >/dev/null 2>&1
}

wait_for() { # <seconds> <label> <command...>
  local limit=$1 label=$2; shift 2
  for ((i = 0; i < limit; i++)); do
    if "$@" >/dev/null 2>&1; then return 0; fi
    sleep 1
  done
  echo "timed out waiting for $label" >&2
  return 1
}

port_free() { ! lsof -nP -iTCP:"$1" -sTCP:LISTEN >/dev/null 2>&1; }

# Starts a command in its own process group so `down` can kill exactly it.
spawn() { # <name> <command...>
  local name=$1; shift
  set -m
  "$@" >"$RUN/$name.log" 2>&1 &
  echo $! >"$RUN/$name.pid"
  set +m
}

up() {
  mkdir -p "$RUN" "$EVIDENCE"
  for port in $PG_PORT $REDIS_PORT $BACKEND_PORT $FRONTEND_PORT; do
    port_free "$port" || { echo "port $port is taken - run 'stack.sh doctor'" >&2; exit 1; }
  done
  if [ -f "$ROOT/frontend/.next/dev/lock" ] && lsof "$ROOT/frontend/.next/dev/lock" >/dev/null 2>&1; then
    echo "another 'next dev' holds frontend/.next/dev/lock in this checkout - stop it or use a worktree" >&2
    exit 1
  fi

  docker run -d --rm --name "$PG_CONTAINER" -p "127.0.0.1:$PG_PORT:5432" \
    -e POSTGRES_PASSWORD=verify -e POSTGRES_DB=fitness_verify postgres:18-alpine >/dev/null
  docker run -d --rm --name "$REDIS_CONTAINER" -p "127.0.0.1:$REDIS_PORT:6379" redis:7-alpine >/dev/null
  wait_for 60 postgres pg_ready

  cd "$ROOT"
  pnpm --filter backend db:migrate
  pnpm --filter backend db:seed:food-staples
  pnpm --filter backend db:classify:food-families --allow-stale-overrides

  # The MinIO client is built at boot but only dialled by the photo routes,
  # so an unreachable endpoint is enough for everything else.
  spawn backend env PORT=$BACKEND_PORT NODE_ENV=development \
    MINIO_ENDPOINT=localhost MINIO_PORT=59000 MINIO_USE_SSL=false \
    MINIO_ACCESS_KEY=verify MINIO_SECRET_KEY=verify \
    REDIS_URL=redis://localhost:$REDIS_PORT \
    pnpm --filter backend start
  spawn frontend env APP_URL=$APP AUTH_URL=$APP/api/auth BACKEND_URL=$API \
    OIDC_ISSUER=http://localhost:4000 OIDC_CLIENT_SECRET=verify \
    HUB_URL=https://blonskyi.dev \
    pnpm --filter frontend exec next dev -p $FRONTEND_PORT

  wait_for 120 backend curl -fsS "$API/health"
  wait_for 120 frontend curl -fsS "$APP/en/health"
  doctor
}

doctor() {
  local ok=0
  check() { # <label> <command...>
    local label=$1; shift
    if "$@" >/dev/null 2>&1; then echo "ok    $label"; else echo "FAIL  $label"; ok=1; fi
  }
  owns() { # <name> <port>: the listener on <port> is in the group we spawned
    local pid; pid=$(lsof -nP -t -iTCP:"$2" -sTCP:LISTEN | head -1)
    [ -n "$pid" ] && [ "$(ps -o pgid= -p "$pid" | tr -d ' ')" = "$(cat "$RUN/$1.pid")" ]
  }
  check "postgres container $PG_CONTAINER accepts queries on :$PG_PORT" pg_ready
  check "redis container $REDIS_CONTAINER answers PING" \
    test "$(docker exec "$REDIS_CONTAINER" redis-cli ping 2>/dev/null)" = PONG
  check "migrations applied (users table exists)" \
    docker exec "$PG_CONTAINER" psql -U postgres -d fitness_verify -tAc 'select 1 from users limit 0'
  check "food catalog seeded and classified" \
    test "$(docker exec "$PG_CONTAINER" psql -U postgres -d fitness_verify -tAc \
      'select count(*) > 0 from food_calories where is_verified and family_id is not null')" = t
  check "backend on :$BACKEND_PORT is ours" owns backend $BACKEND_PORT
  check "backend /health" curl -fsS "$API/health"
  check "frontend on :$FRONTEND_PORT is ours" owns frontend $FRONTEND_PORT
  check "frontend /en/health" curl -fsS "$APP/en/health"
  check "minted session reaches the backend (GET /en -> 200 or onboarding redirect)" session_works
  echo "git: $(git -C "$ROOT" rev-parse --short HEAD) on $(git -C "$ROOT" branch --show-current)"
  return $ok
}

cookie() { (cd "$ROOT/frontend" && node --input-type=module <"$SCRIPTS/mint-session.mjs"); }

session_works() {
  local code
  code=$(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' -H "Cookie: fitness.session-token=$(cookie)" "$APP/en")
  case "$code" in "200 "* | "307 $APP/en/onboarding") return 0 ;; *) return 1 ;; esac
}

login() {
  agent-browser --session "$BROWSER_SESSION" open "$APP/en/health" >/dev/null
  agent-browser --session "$BROWSER_SESSION" cookies set fitness.session-token "$(cookie)" \
    --url "$APP" --httpOnly --sameSite Lax >/dev/null
  echo "signed in as $VERIFY_EMAIL (sub $VERIFY_SUB) in agent-browser session '$BROWSER_SESSION'"
}

down() {
  agent-browser --session "$BROWSER_SESSION" close >/dev/null 2>&1 || true
  for name in frontend backend; do
    if [ -f "$RUN/$name.pid" ]; then
      kill -- "-$(cat "$RUN/$name.pid")" 2>/dev/null || true
    fi
  done
  docker rm -f "$PG_CONTAINER" "$REDIS_CONTAINER" >/dev/null 2>&1 || true
  if ls "$RUN"/*.log >/dev/null 2>&1; then
    local logs; logs="$EVIDENCE/logs-$(date -u +%Y%m%dT%H%M%SZ)"
    mkdir -p "$logs" && cp "$RUN"/*.log "$logs"/
  fi
  rm -rf "$RUN"
  echo "stack down; evidence kept in $EVIDENCE"
}

case "${1:-}" in
  up) up ;;
  doctor) doctor ;;
  cookie) cookie ;;
  login) login ;;
  psql) shift; docker exec -i "$PG_CONTAINER" psql -U postgres -d fitness_verify "$@" ;;
  evidence)
    dir="$EVIDENCE/$(date -u +%Y%m%dT%H%M%SZ)-${2:?usage: stack.sh evidence <slug>}"
    mkdir -p "$dir" && echo "$dir" ;;
  down) down ;;
  *) echo "usage: stack.sh up|doctor|cookie|login|psql [args]|evidence <slug>|down" >&2; exit 2 ;;
esac
