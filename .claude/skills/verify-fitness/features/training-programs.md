# Training programs

A training program is a named, ordered list of exercises with target sets and reps. A user can
have several, mark them active, and archive them. Exercises come from the catalog, which a user
can add their own to.

## Sub-features

- `exercise-custom` adding a custom exercise to the catalog.
- `program-create` creating a program by title.
- `program-add-exercise` adding an exercise with target sets and reps.
- `program-activate` `Activate` marks it active; the button becomes `Deactivate`.
- `program-reorder` `Move <exercise> up` / `down`. *not yet driven*
- `program-archive` `Archive`. *not yet driven*

## How to get to it (user POV)

- `Training` in the nav rail; a program's row opens its page.
- From home: `Create a program`.
- Exercises: `Exercises` in the nav rail, form `Add a custom exercise`.

## Driving it with agent-browser

Preconditions:

- Profile exists. Exercise catalog is empty, no programs.

- **Custom exercise.** Run `ab open http://localhost:3100/en/exercises`, `ab fill 'form:has(#name) #name' "Verify Squat"`, `ab select 'form:has(#name) select[name=category]' legs`, `ab find role button click --name "Add exercise"`, `ab wait 1500`. The catalog list shows `Verify Squat` / `Legs`.
- **Create program.** Run `ab open http://localhost:3100/en/training`, `ab find label "Title" fill "Verify Program"`, `ab find role button click --name "Create program"`, `ab wait 2000`. Under `Programs` a link reads `Verify Program 0 exercises`, with `Activate` and `Archive` buttons.
- **Open it.** Run `ab find text "Verify Program" click`, `ab wait 1200`, `ab get url`. The URL is `/en/training/<uuid>` and the page says `No exercises yet. Add one below.`
- **Add exercise.** Run `ab find role button click --name "Verify Squat"`, `ab find label "Target sets" fill 3`, `ab find label "Target reps" fill 8`, `ab find role button click --name "Add exercise"`, `ab wait 1500`. The list shows `Verify Squat`, `Legs`, `3 × 8`.
- **Activate.** Run `ab find role button click --name "Activate"`, `ab wait 1500`. The page shows `Active` and the button reads `Deactivate`.
- **Proof.** Run `$S psql -c "select p.title, e.target_sets, e.target_reps, x.name from training_programs p join program_exercises e on e.training_program_id = p.id join exercises x on x.id = e.exercise_id"` and `$S psql -tAc "select count(*) from user_active_programs"`. One row `Verify Program | 3 | 8 | Verify Squat`, and `1`.

## Gotchas

- `/en/exercises` has two forms that both contain `#category`. Scope to the add form with `form:has(#name)`, or the filter gets changed instead and the add fails with `Choose a category`.
- `Target sets` and `Target reps` only appear after an exercise is picked from the search list, and both are required: `Add exercise` with them empty shows `Target sets is required`.
- The search list under `Search exercises` is the catalog. On a fresh stack it is empty until the custom exercise exists.
