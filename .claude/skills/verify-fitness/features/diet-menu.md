# Diet menu

The diet page shows the user's daily calorie and macro target and generates a day's menu from
their favorite food items, split across their meals. Each item can be rerolled, swapped or
deleted, and meals can be reordered.

## Sub-features

- `diet-target` the target card appears once a weigh-in exists; before that `Generate menu` is disabled.
- `diet-no-favorites` generating with no favorites shows an alert linking to preferences.
- `favorites-add` adding favorite food items in preferences.
- `diet-generate` generating a menu with a spread of favorites produces one block per meal.
- `diet-reroll` `Reroll` replaces one item. *not yet driven*
- `diet-swap` `Swap` opens a picker of replacements. *not yet driven*
- `diet-delete` `Delete` removes one item. *not yet driven*
- `diet-reorder` `Move Meal N up` / `down` reorders meals. *not yet driven*

## How to get to it (user POV)

- `Diet` in the nav rail.
- From home or the diary: `Open diet`.
- Favorites: `Settings`, then the `Preferences` tab, section `Favorite food items`; also the `Review your preferences` link in the no-favorites alert.

## Driving it with agent-browser

Preconditions:

- Profile exists and today has a weigh-in (diary recipe). No favorites, no menu.

- **Target.** Run `ab open http://localhost:3100/en/diet`. With the recipe profile and 82.4 kg the card reads `2750kcal / day` and `Based on your 82.4kg weigh-in on <today>`, and `Generate menu` is enabled.
- **No favorites.** Run `ab find role button click --name "Generate menu"`, `ab wait 3000`. An alert reads `Add favorite food items before generating a menu` with a `Review your preferences` link.
- **Add favorites.** Run `ab open http://localhost:3100/en/settings/preferences`, then define the helper below and call `fav "<name>"` for each of `Cod fillet, raw`, `Chicken breast, skinless, raw`, `Chicken egg, whole, raw`, `Brown rice, dry`, `Rolled oats, dry`, `Potato, raw`, `Greek yogurt, 2% fat`, `Apple`, `Banana`, `Extra virgin olive oil`, `Tomato, raw`, `White cabbage, raw`. Each name appears in the list under `Favorite food items`.

  ```bash
  fav() { ab find label "Search food items" fill "$1" && ab wait --fn "[...document.querySelectorAll('#favoriteTargetId option')].some(o => o.textContent === '$1')" && ab select '#favoriteTargetId' "$1" && ab find role button click --name "Add favorite" && ab wait --fn "[...document.querySelectorAll('main li')].some(li => li.textContent.includes('$1'))"; }
  ```

- **Favorites proof.** Run `$S psql -tAc "select count(*) from food_preferences where type='favorite'"`. It prints `12`.
- **Generate.** Run `ab open http://localhost:3100/en/diet`, `ab find role button click --name "Generate menu"`, `ab wait 4000`. A `PLANNED` line shows a kcal total near the target, and headings `MEAL 1`, `MEAL 2`, `MEAL 3` each list items with grams, kcal and `P / C / F`, and `Reroll`, `Swap`, `Delete` buttons. Vegetables read `80 g · not counted` and have only `Delete`.
- **Menu proof.** Run `ab screenshot --full "$D/menu.png"` and `$S psql -c "select count(*) from diet_items"`. The count matches the items on the page.
- **Reroll.** Note the first item of `MEAL 1`, choose its `Reroll`, wait, and compare. *not yet driven*

## Gotchas

- Only favorites are used for generation. A single favorite, or favorites from one role, will not fill a menu; the list above covers protein, carbs, fat, fruit, dairy and vegetables.
- Generation is randomised: assert the shape (three meals, totals near target), never specific items or grams.
- The favorites `<select>` holds at most 100 items and the catalog has 130, so an item may be missing until its name is typed into `Search food items`. Selecting a missing option does nothing and `Add favorite` then shows `Choose a target`.
- Adding a favorite already in the list is a no-op the helper waits through; a fixed `ab wait 900` between adds dropped two of twelve on the proof run, which is why the helper waits on the list.
- Meal count comes from the profile's `Meals per day` (3 in the onboarding recipe).
- Food names follow the UI language. The recipe's names are the `en` ones.
