# Diary and weight

The diary is the page for today: a weigh-in form, shortcuts to the day's meals, workout and photo,
and a weight trend chart. A weigh-in is one value per day that can be updated or removed.

## Sub-features

- `weight-log` logging a weight stores it for today and the form switches to `Update`.
- `weight-update` changing the value and choosing `Update` overwrites today's entry. *not yet driven*
- `weight-remove` `Remove today's weigh-in` clears it. *not yet driven*
- `weight-unit` the `Weight unit` select logs in `lb` instead of `kg`. *not yet driven*
- `weight-trend` the `7d` / `30d` / `90d` links switch the chart range. *not yet driven*

## How to get to it (user POV)

- `Diary` in the nav rail.
- From home: `Log weight`, `Log your weight`, `Log today's weight`, or `Log today`.

## Driving it with agent-browser

Preconditions:

- Profile exists (onboarding recipe). No weigh-in for today.

- **Open.** Run `ab open http://localhost:3100/en/diary`. The heading is today's date and the form has a `Log` button.
- **Log.** Run `ab find label "Weight today" fill 82.4`, `ab find role button click --name "Log"`, `ab wait 2000`. The button now reads `Update`, a `Remove today's weigh-in` button appears, and the day's timeline shows `Weigh-in` `82.4 kg`.
- **Proof.** Run `$S psql -c "select date, weight, weight_unit from daily_logs"`. One row with today's date, `82.4`, `kg`.
- **Home entry.** Run `ab open http://localhost:3100/en` and `ab find role link click --name "Log weight"`. It lands on `/en/diary`. *not yet driven*
- **Remove.** Run `ab find role button click --name "Remove today's weigh-in"`, `ab wait 2000`. The button reads `Log` again and the row's weight is cleared. *not yet driven*

## Gotchas

- The snapshot shows the spinbutton value as `82.4000015258789`; that is the accessibility tree's float, not what is stored. Assert on the visible `82.4 kg` text and the database row.
- The header's `Synced` status is the offline write queue. If it reads anything else, the write has not reached the backend yet — wait before reading the database.
- The table is `daily_logs`; there is no separate weight table.
