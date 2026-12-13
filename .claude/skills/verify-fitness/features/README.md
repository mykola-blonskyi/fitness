# Fitness verification map

The maintained source for verifying what a user can do in the fitness app. Read this index, then
use the matching feature file as the recipe.

## Baseline preconditions

- `stack.sh up` finished with every doctor row `ok`, and `stack.sh login` has run (see `../SKILL.md`).
- The database is empty apart from migrations and 130 curated food items. There are no
  users, no exercises, no weigh-ins.
- Every feature except onboarding needs a completed profile: run the onboarding recipe first.
- Each recipe assumes this prefix: `S=.claude/skills/verify-fitness/scripts/stack.sh; ab() { agent-browser --session verify-fitness "$@"; }`

## Driving conventions

- Prefer role + accessible name (`ab find role button click --name "..."`) and labels
  (`ab find label "..." fill ...`). Use an id only where the recipe gives one.
- Refs (`@e12`) from `ab snapshot` change on every render. Do not carry them between commands.
- After a click that submits, `ab wait 2000`, then assert; where a recipe gives an `ab wait --fn ...` condition, use that instead. First load of a route in `next dev` is slower.
- Recipes build on each other in the order listed under Features; a fresh stack needs them in that order.

## Proof and skip reporting

- Capture before and after, and the stored row through `$S psql`.
- Put artifacts in the directory `$S evidence <feature-slug>` prints.
- A step marked *not yet driven* was written from the page's handles, not from a run. Drive it,
  then drop the mark or correct the step.
- Report an entry point you could not reach with the command tried and the missing precondition.
  Do not count it as verified through another path.

## Features

- [Onboarding and profile](./onboarding-profile.md) — first-run profile form, the profile gate, editing in settings.
- [Diary and weight](./diary-weight.md) — log, update and remove today's weigh-in; weight trend.
- [Diet menu](./diet-menu.md) — calorie target, favorites, menu generation, reroll/swap/delete.
- [Training programs](./training-programs.md) — custom exercise, program, exercises with targets, activate.
- [Workout logs](./workout-logs.md) — start a workout, log sets, past workouts.

## Not mapped yet

- **Progress photos** (`/en/photos`, `/en/photos/gallery`) — upload needs MinIO with the
  `fitness-progress-photos` bucket and analysis needs the Python worker; the stack starts neither,
  so upload fails here.
- **Sign-in and sign-out** — the redirect to `login.blonskyi.dev` cannot run locally.
- **Admin queues** (`/en/admin/exercises`, `/en/admin/food`) — need `users.is_admin`, which no UI sets.
- **Food and exercise catalog browsing**, **allergies and exclusions**, **diet type**, **language
  switch**, **appearance**, **offline queue / PWA install**.
- The wger exercise import (`db:seed:exercises`) needs the network and is not run, so the exercise
  catalog holds only what a recipe adds.
