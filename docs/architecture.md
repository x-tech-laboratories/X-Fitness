# How X-Fitness is put together

## On X-App's base app

X-Fitness runs on X-App's base app. `src/shared/store.ts` describes it once with `define_app`: its name, ports (the
server on 7730, every daemon's sync on 23931, its own MCP endpoint on 3918), files (`fitness.db`, `fitness-*.db` backups),
token prefix `xf`, link scheme `x-fitness`, the settings every part shares, and its features. Every host runs that one
object:

| Host    | Where the data is                                   | How a call travels                                   | Entry point            |
| ------- | --------------------------------------------------- | ---------------------------------------------------- | ---------------------- |
| web     | the server's SQLite file                            | `POST api/call/<method>` with the arguments as JSON  | `src/server/main.ts`   |
| desktop | `fitness.db` in Electron's profile folder           | IPC through the preload to the main process, then HTTP over the daemon's socket | `src/main/index.ts`, `src/daemon/main.ts`, `src/preload/index.ts` |
| android | SQLite in WebAssembly, saved to IndexedDB           | straight to the store in the same page               | `src/web/main.tsx`     |

Each entry point is one call into X-App (`run_server`, `run_daemon`, `run_desktop`, `run_preload`, `render_app`), and
X-App's README describes what each does: accounts, the calls over HTTP, OpenAPI and MCP, backups, sync, the tray, the
login entry, Settings → Sync, Daemon settings, Backups, Desktop app and MCP server. What X-Fitness adds to them:

- **The daemon's reminders** (`src/daemon/reminders.ts`), started as the daemon's services.
- **The tray's rows** (`src/main/tray_menu.ts`): the workout under way with Finish, and the next actions, above X-App's
  Show and Quit rows.
- **The pages** (`src/web/pages.tsx`): Overview, History, then each feature with its own pages folding open under it,
  and Settings → General (`src/web/settings/general.tsx`) for the units and how long History keeps changes.
- **The phone's reminders** (`src/web/hosts/phone_reminders.ts`), loaded only on Android.

Views never ask which host they are on. They call `calls().<method>(...)` from `src/web/api.ts`, X-App's `page_hooks`
typed with X-Fitness's calls, and load with `use_data`, which reloads quietly whenever the data changed here or elsewhere.

## Features

A feature is two folders:

- `src/shared/<feature>/store.ts` exports X-App's `define_feature({ id, migrations, tables, methods, api, settings })`.
  - `migrations` run once each, in order, through X-App' `migrate` with the feature as owner, tracked in
    `schema_versions`. Every feature on Drizzle (Body, Workouts and Diet) keeps its tables in `schema.ts`, and `npm run db:generate` writes
    each change as a migration under `migrations/` and bundles them into `migrations/index.ts`; a migration that only
    moves data is made with `npx drizzle-kit generate --config src/shared/<feature>/drizzle.config.ts --custom`.
  - `tables` lists the tables that sync, parents first, with the columns that name a row on every device; on Drizzle,
    `synced_tables(...)` reads them from the schema's primary keys. Rows need
    ids every device can make alone, such as `new_id()`; never an autoincrement key.
  - `methods` take the database first, then the page's arguments, and run synchronously or return a promise. A method
    that only reads is named `list_`, `get_`, `search_`, `lookup_` or `export_`.
  - `api` describes every method for other programs, in `src/shared/<feature>/api.ts`: what it does and a JSON Schema
    per argument, in order. A method without one fails to compile. The server serves them as MCP tools at `/api/mcp`,
    as `/api/openapi.json`, and lets `/api/call/<method>` take the arguments by name (X-App `api_spec` and
    `server/mcp`).
  - `after_write`, when given, runs after every write the page, API or MCP makes and before history records it; the
    calculators use it to keep the diet's targets following their plan.
  - `on_open`, when given, runs each time the database opens, after the migrations, for an upgrade SQL cannot do; it
    must change nothing the second time. The calculators use it to carry an old stored body plan into the body goals.
  - Settings keys are namespaced, such as `workouts.default_rest`, with their defaults in `setting_defaults`.
- `src/web/<feature>/index.tsx` exports its view, which gets the route's parts after `#/<feature>`, its pages, which the
  sidebar lists under the feature and the view picks by `#/<feature>/<page>`, and a function giving its sections for the
  Settings page.

The sidebar is X-App's: Overview and History, then each feature folding open onto its pages (`children` in
`src/web/pages.tsx`), then Settings at the foot; a feature with one page is a single row. The Overview (`src/web/overview/`) draws from the features' own read calls.
A web section can draw on another's store: Goals (`src/web/goals/`) and Workouts → Training show the calculators' calls
and settings from `src/shared/calculators/`. Goals reads where you are now, holds the body goals, and holds the diet
plan; the training settings (bar, plates, METs, the lifts and run read) sit under
Settings → Workouts, and each workout's energy under Workouts → Reports.

`src/shared/store.ts` and `src/web/pages.tsx` list the features; nothing else knows them.

## Body goals

A body goal is its own row in `body_goals`, keyed by what it is about: `weight`, `body_fat` or a girth such as `waist`
(`goal_keys` in `src/shared/body/readings.ts`), in kg, percent or cm. It needs no metric: metrics say what is measured,
goals where the person wants to be, and only Goals sets them (`set_body_goal`). Whatever shows a goal beside readings
finds it by key: the first weight metric shows the `weight` goal, a body fat or girth metric the goal of its role, and
the 3D body at the goals takes each goal in place of its reading. Goals sync and keep versions like the other body
rows.

## Progress photos

A progress photo is a row in `body_photos` with its day, pose (front, side, back or other), note and two data URLs: the
picture shrunk to 2000 pixels on its longest side and a 400-pixel thumbnail, both made in the page with X-App
`shrink_picture`, since `src/shared` has no canvas. `list_body_photos` gives only the thumbnails, so the gallery stays
light, and `get_body_photo` the whole picture; a photo saved without a thumbnail, such as through MCP, shows its picture
in its place. Photos sync and keep versions like the other body rows.

## Next actions

The Overview's Next up table is `list_next_actions` from `src/shared/schedule/`, a feature with no tables that reads
the others. Each meal with a start in `diet.meals` is due at that start every day; it is done once anything is logged in
it that day and missed until the next meal starts. `workouts.schedule` holds the program followed, an iCalendar rule in
local time for its training days (X-App `recurrence`, edited with `RecurrenceField` under Settings → Workouts) and the
day the rule counts from, which resets on every change so an interval keeps its step. The sessions come in turn after the
last one logged; one is done once a workout of the program is logged that day, and missed until the next training day
comes due. A rule without an hour gives whole days.

The desktop daemon turns these into reminders (`src/shared/schedule/reminders.ts`) through X-App
`agent/scheduled_notices`: every 30 seconds it reads the next actions at the start and the end of the stretch since the
last check and shows each whose time fell in between, a whole training day at `schedule.training_day_time`. Meals are
off and training on unless set (`schedule.remind_meals`, `schedule.remind_training`); where the checks got to is kept in
`reminders.json` beside the database, so a reminder missed while the daemon was stopped shows if under 15 minutes late. A phone has no daemon, so its page
hands Android the reminders of the next two weeks through X-App `phone_notices` (`reminders_between`, the sessions
after the next taken in turn by `upcoming_sessions`), renewed after every write, every change from the server and every
return to the app.

## History

`src/shared/history/store.ts` lists the kinds of item that keep versions, each as its rows across its tables, and hands
them to X-App's `item_history_feature`, which keeps one history per kind and adds `list_item_history`,
`list_recent_changes` and `restore_item_version`. The base records after every write, so the page, the API and MCP are
all covered; writes that arrive by sync are left to the device that made them. The History page and each item's History
button are X-App's `app/web/item_history`. How long changes are kept is the base's `history_days`, 180 unless set; an
older version's `history.keep_days` moves into it once.

## Sync

The server and every device run the same store. X-App `sync_engine` stamps every write to a synced table through
triggers, value by value; the newest write of each value wins. Every copy is an X-App `sync_peer`: two copies link once
with **Link a device** (X-App `sync_link`), either one asking and both showing the same code made from one-time keys,
which the user accepts on both. A linked copy then sends each linked device its changes within seconds and takes theirs
in the same round trip, holds a waiting call open to hear of theirs at once, passes on what it took from the others, and
keeps working offline. Every call is sealed with the two devices' keys, so sync needs no account.

The calls travel over [js-libp2p](https://libp2p.io) (X-App `peer_node` and `peer_wire`): each daemon, the server's
included, is a libp2p node whose peer ID comes from `sync-peer-key` beside the database, streams are Noise-encrypted,
devices find each other by mDNS, and a reachable daemon relays for one that cannot be reached. Daemons listen on TCP and
phones reach them over WebRTC-Direct on UDP, both on the sync port **23931** (`ports.peer` in `src/shared/store.ts`;
X-App keeps every app's from 10000 to 32767). `X_FITNESS_PEER_PORT`, Settings or the NixOS module's `syncPort` move it;
a desktop daemon keeps whether it lets other devices connect in `sync-listening.json` and its linked devices in
`sync-peers.json`. A phone listens for nothing and dials out. `POST /api/device/get_sync_status` on the daemon's socket
lists the node's addresses, each ending in `/p2p/` and its peer ID.

An install has one owner, who signs in with a password alone, from the `X_FITNESS_PASSWORD_HASH_FILE` file; there are no
other users or roles.

## Units

Every measure is stored in metric (kg, cm, km, kcal) and shown in the units set under Settings, converted with X-App
`units`. The page reads the four units once with `shown_units` from `src/web/units.ts` and hands views one `units`
object; X-App's `UnitNumber` is the number field that shows a stored value in them.

## Nutrients, labels and targets

`src/shared/diet/model.ts` lists every nutrient once, in `nutrients`, with the unit it is shown in, the group it sits in
and whether its target is a goal to reach or a limit; the store keeps each as a column of `diet_foods` in kcal or grams.
Salt is no column: it is sodium shown × 2.5, which the EU label uses. `labels.ts` holds the presets. A nutrition label
(US, EU and UK, Canada, Australia and NZ, or everything) says which nutrients the page shows, and the `diet.shown`
setting lays the ones switched on or off by hand over it. A target preset (the same four regions' reference amounts)
gives each nutrient's target, which has no default of its own: `diet.target_<nutrient>` is stored only when something
sets it, and `target_of` takes it before the preset. Two things set one: the user by hand, and the plan on
Goals while its daily targets are kept following it, which writes calories, protein, fat and carbs after every
change. So a missing target follows the preset, and a plan or hand value always beats it; never add a default target to
`settings.ts`. The Diary also raises the day's calorie target by the workouts' energy when Settings → Workouts says to eat
them back. `get_diet_targets` gives each target in force with where it came from.

Each diary entry belongs to a meal from the `diet.meals` setting (an id, a name, the time from which new entries fall in
it and its share of the energy target). A new entry takes the meal its logged time falls in, or the one the user picks;
an entry whose meal is gone goes by its logged time again.

## The 3D body

The height is a body metric with the height role, read on or before each day like any reading; sex and birth date are
the `body.sex` and `body.birth_date` settings, edited on Body → Metrics. That page is also where a day's readings are
logged and each metric is added or opened to edit, move or delete it; `#/body/log` opens it too.

`src/shared/body/shape.ts` morphs MakeHuman's CC0 body mesh with its sex, muscle, weight and height targets and its girth
targets. `fit_shape` halves each slider in turn until the model's height, mass (its volume times a density from body
fat) and girths, measured round the same vertices as MakeHuman's tape, match the readings. The muscle slider comes from
the lean mass for the height, less the lean mass that extra fat brings with it, and is softened as body fat rises; the weight slider goes on past MakeHuman's heaviest target for a mass that needs it. The goal body is fitted to the goals
alone; a girth with no goal keeps today's body's slider, so it stays as far from the usual as it is now. Each metric's `role` says which
reading it is. The Body page's 3D tab loads the model and three.js only when opened, and fits in a Web Worker.
It shows the body now beside the body at the goals, or the body on another day (a month back to begin with), side by
side sharing one camera, or as an overlay where each layer has its own colour and opacity. Those looks are saved in the
synced `body.shape_looks` setting a moment after the last change. "Shade the change" greys the body now and tints it
red where its skin lies outside the compared body and teal where it lies inside (`change_of_positions`, along each
vertex normal). Compared with another day, a reading only one of the two days has is taken as the same on both
(`shared_measures`), so the bodies differ only where both were measured. Play steps the day through every day with a reading; the last day loaded stays drawn while the next
loads, so the view keeps its place.
