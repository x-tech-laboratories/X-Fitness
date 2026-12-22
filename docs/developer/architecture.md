---
title: Architecture and invariants
sidebar:
  order: 2
---

X-Fitness runs on [X-App](https://github.com/x-tech-laboratories/X-App)'s base app. `src/shared/store.ts` defines the app once via `define_app`; each host entry point (`src/server/main.ts`, `src/daemon/main.ts`, `src/main/index.ts`, `src/preload/index.ts`, `src/web/main.tsx`) is a single call into X-App. Shared functionality belongs in X-App (or Halon for styling), never duplicated here.

## Portability and store boundaries

- **`src/shared/`** runs in Node (server + desktop daemon) and in the browser/WebView (Android SQLite WASM): no DOM APIs, no `node:` imports.
- **`src/main/`** holds only what requires Electron (window, tray menu, autostart); background work belongs in `src/daemon/`.
- **Read-only naming:** store methods starting with `list_`, `get_`, `search_`, `lookup_`, or `export_` must never mutate the database (`tests/conformance.test.ts` enforces this via `read_only_findings`).
- **API specs:** every store method needs a schema in `src/shared/<feature>/api.ts`; the compiler rejects undocumented methods.

## Database, migrations and sync

- Use X-App's `drizzle_of(database)`, never import `drizzle-orm` directly.
- Never edit a released migration. Change `entities.ts` / `schema.ts` and run `npm run db:generate` (which writes the SQL migration and updates `migrations/index.ts`). For data-only migrations, pass `--custom` to `drizzle-kit generate`.
- Synced tables (`synced_tables(...)`) must be ordered parents-first and use device-generated string IDs (`new_id()`), never autoincrement keys.
- X-Fitness stores all measurements in metric (`kg`, `cm`, `km`, `s`, `kcal`). Conversion to display units happens only at the UI layer via X-App `units`.

## Non-obvious feature invariants

### Diet targets (`src/shared/diet/`)

- **Never add default values for `diet.target_<nutrient>` in `settings.ts`.** A missing key falls through to the active regional preset (`diet.targets`); a stored value means an explicit user override or an active Goals plan.
- Salt is not a stored column — it is derived as `sodium * 2.5` for EU labels.
- `after_write` on the calculators feature recalculates calories, protein, fat, and carbs whenever the plan or latest weight changes and `calculators.follow_diet_targets` is enabled.

### Body goals and photos (`src/shared/body/`)

- `body_goals` is keyed by semantic role (`weight`, `body_fat`, `waist`, etc.) rather than metric ID, so goals exist independently of which metrics the user has created.
- Progress photos store two data URLs: a 2000px full image and a 400px thumbnail (resized in the browser via `shrink_picture`, since `src/shared` has no canvas). `list_body_photos` returns thumbnails only; `get_body_photo` returns the full image.

### 3D body fitting (`src/shared/body/shape.ts`)

- `fit_shape` binary-searches MakeHuman sex, muscle, weight, and girth morph sliders until the mesh's height, volume-derived mass (using body-fat density), and vertex-loop girths match the readings.
- Three.js and the mesh are lazy-loaded only when the 3D tab opens; fitting runs in a Web Worker (`shape_worker.ts`).
- When comparing two days, `shared_measures` fills in readings present on only one day so the visual diff reflects only measurements recorded on both days.

### Reminders (`src/shared/schedule/`)

- **Desktop:** `src/daemon/reminders.ts` polls every 30s via X-App `scheduled_notices`, tracking its last check in `reminders.json` beside the database (showing missed reminders up to 15 minutes late).
- **Android:** has no background daemon, so `src/web/hosts/phone_reminders.ts` pre-schedules the next 14 days of local notifications (`reminders_between`) after every write, server update, and app resume.

### History (`src/shared/history/store.ts`)

- Categories, units, and grocery items are intentionally excluded from version history — they are trivial to recreate and would add noise.

### Built-in transfer plugins (`src/shared/workouts/`)

- Liftosaur (`liftosaur_plugin.ts`), Strong, and Hevy (`strong_hevy_plugins.ts`) are registered via `define_app({ transfer_plugins })`. They derive deterministic IDs from the source data so re-importing a newer export only adds new workouts, and match existing exercises by case-insensitive name.
