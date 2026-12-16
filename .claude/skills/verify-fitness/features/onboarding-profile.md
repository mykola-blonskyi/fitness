# Onboarding and profile

A signed-in user with no profile is sent to a one-page form; completing it creates their user
record and opens the rest of the app. The same fields are editable later in settings.

## Sub-features

- `profile-gate` any app route redirects to `/en/onboarding` until a profile exists.
- `onboarding-submit` the form creates the user and lands on home with a greeting.
- `onboarding-validation` submitting with required fields empty shows errors and creates nothing. *not yet driven*
- `profile-edit` `/en/settings/profile` saves changes to the same fields. *not yet driven*

## How to get to it (user POV)

- Sign in for the first time and open any page.
- Later: `Settings` in the nav rail, then the `Profile` tab.

## Driving it with agent-browser

Preconditions:

- Fresh stack, `$S login` done, no row in `users` for `verify-user-1`.

- **Gate.** Open home. Run `ab open http://localhost:3100/en` then `ab get url`. The URL is `http://localhost:3100/en/onboarding` and the heading is `Complete your profile`.
- **Name and height.** Run `ab fill '#name' "Verify User"` and `ab fill '#height' 180`.
- **Selects.** Run `ab select '#gender' male`, `ab select '#goal' maintenance`, `ab select '#activityLevel' moderate`. `Meals per day`, `Language` and `Preferred weight unit` keep their defaults (3, English, kg).
- **Date of birth.** Run `ab eval '(()=>{const el=document.querySelector("#dateOfBirth");Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(el,"1990-05-15");el.dispatchEvent(new Event("input",{bubbles:true}));el.dispatchEvent(new Event("change",{bubbles:true}));return el.value})()'`. It prints `"1990-05-15"`.
- **Submit.** Run `ab find role button click --name "Complete profile"`, `ab wait 2500`, `ab get url`. The URL is `http://localhost:3100/en` and the page has the heading `Hello, Verify User`.
- **Proof.** Screenshot before submit and after. Run `$S psql -c "select identity_sub, email, name, gender, date_of_birth, height, goal, activity_level from users"`. One row: `verify-user-1 | verify-user-1@fitness.test | Verify User | male | 1990-05-15 | 180 | maintenance | moderate`.
- **Edit.** Open `http://localhost:3100/en/settings/profile`. The fields hold the saved values; change one and choose `Save changes`. *not yet driven*

## Gotchas

- `#dateOfBirth` is a native `<input type="date">`. `ab fill` leaves it empty and typing digits depends on the browser's locale order, so the recipe sets the value and fires the events the form listens for. Check the printed value before submitting.
- Select values are the enum strings (`weight_loss`, `very_active`), not the labels; `ab select` accepts either.
- Once a profile exists `/en/onboarding` is no longer where home redirects. To re-run this recipe, `$S down && $S up`, or sign in as a second user.
- Diet targets also need a weigh-in; a completed profile alone leaves `Generate menu` disabled.
