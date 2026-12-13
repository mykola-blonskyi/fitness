# Workout logs

A workout is a dated log of sets, started ad hoc or from a training program. Sets are logged one
at a time against an exercise and grouped by exercise on the workout's page.

## Sub-features

- `workout-start-program` starting a workout from a program names it after the program.
- `workout-start-adhoc` starting with `Ad hoc (no program)` and an optional title. *not yet driven*
- `workout-log-set` logging a set with weight and reps.
- `workout-history` the workout appears under `Past workouts`. *not yet driven*
- `workout-offline` a set logged offline is queued and synced on reconnect. *not yet driven*

## How to get to it (user POV)

- `Workouts` in the nav rail; a past workout's row opens its page.
- From the diary: `Start` in the workout shortcut.

## Driving it with agent-browser

Preconditions:

- Profile exists, `Verify Squat` and `Verify Program` exist (training-programs recipe).

- **Start.** Run `ab open http://localhost:3100/en/workouts`, `ab select '#trainingProgramId' "Verify Program"`, `ab find role button click --name "Start workout"`, `ab wait 2500`, `ab get url`. The URL is `/en/workouts/<uuid>`, the heading is `Verify Program`, and the page says `No sets logged yet.`
- **Pick exercise.** Run `ab find role button click --name "Verify Squat"`. `Selected: Verify Squat` appears with `Weight`, `Weight unit` and `Reps` fields, and `Log set` becomes enabled.
- **Log set.** Run `ab find label "Weight" fill 100`, `ab find label "Reps" fill 8`, `ab find role button click --name "Log set"`, `ab wait 2000`. Under `Sets` a `Verify Squat` heading lists `Set 1` `100kg × 8`.
- **Proof.** Run `$S psql -c "select l.title, s.set_number, s.weight, s.weight_unit, s.reps from workout_sets s join workout_logs l on l.id = s.workout_log_id"`. One row `Verify Program | 1 | 100 | kg | 8`.
- **History.** Run `ab open http://localhost:3100/en/workouts`. `Past workouts` lists `Verify Program`. *not yet driven*

## Gotchas

- `Log set` stays disabled until an exercise is chosen from the search list; the weight and reps fields do not exist before that.
- After a set is logged the form resets and the exercise must be picked again for the next set.
- Set writes go through the offline queue. Wait for the header status `Synced` before reading `workout_sets`.
- The title field is optional; with a program selected and no title, the workout takes the program's name.
