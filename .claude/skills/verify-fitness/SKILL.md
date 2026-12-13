---
name: verify-fitness
description: Launch the fitness app (Next.js web UI + NestJS backend + Postgres) on its own ports with a disposable database, sign in as a test user, drive it in a real browser and capture proof. Use to verify a change works in the running app, to reproduce a UI bug, or to screenshot a flow — not for unit tests.
---

# Verify fitness

The surface a user touches is the web UI (`frontend/`, Next.js). It talks to the NestJS backend
(`backend/`) through server actions; the backend owns Postgres. This skill starts a private copy
of that stack, drives it with `agent-browser`, and leaves evidence under `tmp/verify-fitness/evidence/`.

Every command below runs from the repo root. Shell state does not survive between tool calls, so
start each one with:

```bash
S=.claude/skills/verify-fitness/scripts/stack.sh; ab() { agent-browser --session verify-fitness "$@"; }
```

## Launch

```bash
$S up
```

Needs Docker running, `pnpm install` done, and `agent-browser` on `PATH`. The script sets every
variable the apps require and process env wins over `backend/.env` and `frontend/.env`, so those
files are not needed: a fresh worktree with neither comes up with every doctor row `ok`.

What it starts, from nothing:

| Piece | Where | Notes |
|---|---|---|
| Postgres 18 | container `fitness-verify-pg`, `127.0.0.1:55450`, db `fitness_verify` | no volume: every `up` is an empty database |
| Redis 7 | container `fitness-verify-redis`, `127.0.0.1:56379` | photo-analysis queue only |
| Backend | `http://localhost:3101` | `nest start`, no watch |
| Frontend | `http://localhost:3100` | `next dev`, hot reload on |

Then it applies every migration, seeds the curated food staples and classifies them (the same
three steps `backend/Dockerfile` runs at boot). Ready is the last line of output being the doctor
table with every row `ok`; it takes about 30 seconds. The first visit to each route compiles it,
so allow 2-3 seconds before asserting.

Ports differ from `pnpm dev` (3000/3001), so a dev backend can stay up. A dev **frontend** in the
same checkout cannot: Next allows one `next dev` per `frontend/.next`, and `up` refuses to start
while another holds the lock. Stop that one, or run this skill from a git worktree. Two
verification stacks cannot run at once either — names and ports are fixed, and `up` exits if any
port is taken rather than driving an instance it did not start.

## Doctor

```bash
$S doctor
```

Read-only. Checks both containers, that migrations and the food catalog are in, that the
listeners on 3100/3101 belong to the processes this skill spawned, both health routes, and that a
minted session is accepted end to end. Exits non-zero on any `FAIL`. Run it first whenever a page
looks wrong. Logs are in `tmp/verify-fitness/run/{backend,frontend}.log`.

## Sign in

Real sign-in is an OIDC redirect to `login.blonskyi.dev`, which does not exist locally. The app's
session is a cookie encrypted with `AUTH_SECRET`, so the stack runs with its own secret and mints
that cookie directly:

```bash
$S login
```

This opens the `verify-fitness` browser session and sets `fitness.session-token` for
`verify-user-1@fitness.test`. The database starts with no users, so the first page is always
`/en/onboarding` — complete it ([features/onboarding-profile.md](features/onboarding-profile.md))
before any other feature. For a second user, `VERIFY_SUB=verify-user-2 VERIFY_EMAIL=verify-user-2@fitness.test $S login`.

Everything after the cookie is the production path: `frontend/src/proxy.ts` decrypts it, forwards
`x-user-id`/`x-user-email`, and the backend's `IdentityGuard` resolves the user. What this cannot
prove is the sign-in redirect and token exchange themselves.

## Drive

`agent-browser` with accessible names first, form-field ids second. Recipes per feature are in
[features/](features/README.md); read that index before driving.

```bash
ab open http://localhost:3100/en/diary
ab snapshot -i                                   # interactive elements with names
ab find label "Weight today" fill 82.4           # by label
ab find role button click --name "Log"           # by role + name
ab select '#goal' maintenance                    # <select> by id, option value or label
ab get url
ab wait 2000
```

Routes (all under a locale prefix, `en` `uk` `ru` `es`): `/en` home, `/en/diary`, `/en/diet`,
`/en/food`, `/en/exercises`, `/en/training`, `/en/training/<id>`, `/en/workouts`,
`/en/workouts/<id>`, `/en/photos`, `/en/photos/gallery`, `/en/settings/{profile,preferences,appearance}`,
`/en/admin/{exercises,food}`, `/en/onboarding`, `/en/login`, `/en/health`.

To read a page without the nav rail: `ab snapshot | sed -n '/- main/,$p'`.

## Evidence

```bash
D=$($S evidence diet-menu)      # creates tmp/verify-fitness/evidence/<UTC>-diet-menu and prints it
ab screenshot "$D/01-before.png"
ab snapshot | sed -n '/- main/,$p' > "$D/02-after.aria.txt"
$S psql -c "select ..." > "$D/03-db.txt"
```

`$S psql` is `psql` inside the Postgres container; use it read-only, for proof.

A proof holds only if:

- It went through the UI the way a user would. No `curl` to the backend with hand-written
  `x-user-id` headers, no rows inserted by SQL to stand in for a user action.
- It shows the action and the result: a capture before, a capture after.
- It checks the side effect — the row in Postgres — alongside what the page shows.
- It names the feature and entry point it used. A feature with several entry points in the map is
  not verified by driving one.

The only stand-ins are the minted session (above) and the absent MinIO and photo worker; anything
that depends on those is unverified here, and a report must say so.

## Cleanup

```bash
$S down
```

Closes the browser session, kills the two process groups it started (by recorded pid, never by
name), removes both containers, copies the server logs to
`tmp/verify-fitness/evidence/logs-<UTC>/`, and deletes `tmp/verify-fitness/run/`. The database is
gone with the container. `tmp/verify-fitness/evidence/` is never touched; `tmp/` is gitignored.
Run `down` after a failed `up` too.

## Helpers

- `scripts/stack.sh up | doctor | login | cookie | psql [args] | evidence <slug> | down` — all of
  the above. `cookie` prints the raw session token, for `curl -H "Cookie: fitness.session-token=$($S cookie)"`.
- `scripts/mint-session.mjs` — the token encoder `cookie` calls. Not run directly.
