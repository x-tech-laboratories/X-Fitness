# X-Fitness

<a href="https://liberapay.com/BeatLink/donate"><img alt="Donate using Liberapay" src="https://liberapay.com/assets/widgets/donate.svg"></a> <a href="https://ko-fi.com/I4V52ANK6N"><img alt="Support me on Ko-fi" src="https://ko-fi.com/img/githubbutton_sm.svg"></a>

Workouts, diet and body measurements in one app. It runs as a web page served by your own server, as a desktop app and
as an Android app; every copy of the data works offline and syncs with the other devices it is linked with, the server
being one of them, whenever they can reach each other.

- **Workouts:** exercises with pictures, shown as a table or a grid, filled in from wger or by hand, routines, logged sessions with their sets, rest timer, and progress per exercise.
  Its Training page holds the training calculators: one-rep maxes (Epley, Brzycki, Lombardi, RPE counted) with the
  weight and plates at each share of one, Wilks, DOTS and IPF GoodLift points, a plate calculator, Karvonen heart-rate
  zones, VO2max from runs, the pulse or a Cooper test, and race-time predictions; Reports shows each workout's energy,
  which the diary can add to the day's target.
- **Diet:** foods and meals, what was eaten each day, and the day's calories and nutrients against targets. Around 80
  nutrients, from the macros to vitamins, minerals and amino acids; a country's nutrition label (US, EU and UK, Canada,
  Australia and NZ) picks the ones shown and a region's reference intakes the targets, each changeable by hand.
- **Body:** weight, height, body fat, girths and any measure of your own, logged a day at a time on Metrics, where
  each metric is also added and edited and your sex and birth date sit above them, with a picture of where to pinch
  beside each caliper skinfold; Reports shows goals and trends; Photos keeps progress photos by day and pose, from a
  file or the phone's camera, and compares two days side by side; and 3D a body shaped to your readings and to your goals.
- **Goals:** where you are now, where you want to be (goals for your weight, body fat and any girth, each a number of
  its own apart from the metrics, with helpers that fill the weight in from a BMI and the waist from your height), and
  how you get there: a pace, the daily energy and protein and fat that make the diet targets, set once or kept
  following the plan, and when the goal weight is reached at the plan's rate and at your trend.
- **Calculators:** BMI, body fat by the US Navy tape, by Jackson-Pollock 3- and 7-site calipers and from BMI, lean
  mass and FFMI, waist-to-height and waist-to-hip, BMR and TDEE, water a day, and the TDEE your diary and weight trend
  actually show, filled in from your latest readings, with the seven skinfold sites drawn and numbered over their fields.
- **Overview:** what to do next (each meal at its start, the followed program's next session on its training days, a
  missed one marked), today's eating against its targets, the weeks' training, the last 30 days' energy eaten against
  the energy burned a day and in workouts beside the weight, and every body metric's trend on one page.

## Running it

```sh
nix-shell nix/shell.nix   # Node 24 and an Electron that runs on NixOS (or nix develop ./nix)
npm install
npm run hash-password -- dev-data/password.hash        # the owner's password, asked for
npm run dev:server        # the server on http://127.0.0.1:7730, with the data in dev-data/
npm run dev:web           # the page with live reload, reaching that server
npm run dev               # the desktop app, with its profile in dev-data/desktop
```

`npm run build` type-checks and builds the page into `out/web`; `npm start` serves it. `npm run build:desktop` builds
the desktop app into `out/`, and `npm run build:android` builds the phone's page and runs X-App's `x-app-android`, which
makes or updates the Capacitor project in `android/` (generated, never committed); build the app itself in
`nix develop ./nix#android` with `cd android && ./gradlew assembleDebug`.

X-Fitness runs on X-App's base app: `src/shared/store.ts` describes it with `define_app`, and the server, daemon, window,
preload and page are each one call into X-App. The configs in `config/` and the flake in `nix/` are X-App's presets and
Nix lib.

## Releases

Every push to `main` is a release, built once the tests pass: CI builds the Android app, signed with the key in the
`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD` and `ANDROID_KEY_ALIAS` secrets, and the desktop app's AppImage
and Flatpak bundle from `config/electron-builder.mjs`, then publishes them as the latest GitHub release
`v<version>.<run>`, which [Obtainium](https://obtainium.imranr.dev/) follows, each push reading as newer. Without the
key the Android build fails and nothing is released. `npm run dist` builds the desktop packages locally into `dist/`.

## Configuration

The server reads a JSON file named by `X_FITNESS_CONFIG`; `config.example.json` is the complete default:

| Field            | Means                                                     |
| ---------------- | --------------------------------------------------------- |
| `database`       | the SQLite file, made if missing                          |
| `backups_folder` | where the server's backups are kept                       |

The address and port come from `X_FITNESS_HOST` and `X_FITNESS_PORT` (or `--host` and `--port`), 127.0.0.1:7730 unless
set. Sync listens on port 23931, TCP and UDP, or `X_FITNESS_PEER_PORT`. The owner's password hash is read from the file
`X_FITNESS_PASSWORD_HASH_FILE` names, written by `npm run hash-password -- <file>`. `x-fitness --help` lists every
option.

## The desktop app in the background

The desktop app runs as two processes: a daemon that holds the data and does the work, and the window that shows it.
Closing the window leaves sync, backups and the MCP server running, and the window opens again straight onto the data.
A tray icon shows the workout under way with its time and a Finish, lists the next meals and training sessions, and
brings the window back; **Quit completely** there or under **Settings → Desktop app** stops the daemon too.

The daemon also reminds you, with a desktop notification, as each training day's session comes due (turned off under
**Settings → Workouts → Schedule**, which also sets the time for training days without one) and, once turned on under
**Settings → Diet → Meals**, as each timed meal starts unless something is already logged in it. A click opens the app
on the workout log or the diary: the app opens `x-fitness://<page>` links, such as `x-fitness://diet/diary`. The
Android app hands the next two weeks of reminders to Android ahead of time, renewed whenever anything changes and
whenever the app opens, and asks to show notifications once there is something to remind of.

**Settings → Desktop app** turns off the tray icon, keeping running in the background, and starting at login, which runs
`x-fitness-desktop --daemon` without opening the window. `x-fitness-desktop --hidden` starts the app in the tray without
its window, or with it when the tray icon is off. The Desktop app settings belong to the computer and are never synced. The
daemon's log is `~/.local/state/x-fitness/daemon.log`.

## Signing in

An install has one owner and no other users. A browser signs in with the owner's password alone, from the file
`X_FITNESS_PASSWORD_HASH_FILE` names, which `npm run hash-password -- <file>` writes, asking for the password rather
than taking it on the command line; an older accounts file with several lines signs in with the first. Unless "Keep me
signed in" is ticked, the session ends when the browser closes; ticked, it lasts until it is signed out from **Your
account**. There the owner changes the password, turns on a second factor, sees where they are signed in and makes
tokens.

## Sync

Every copy of the data is a peer of the others: the server, each desktop app and each phone, syncing over
[js-libp2p](https://libp2p.io) through X-App, with no account involved. Link two of them once: press **Link a device**
under **Settings → Sync** on either one, pick the other from the devices found on the network (or type its address), and
check that both show the same code before accepting on both. The two copies merge, the newest change to each value
winning, and the group's devices are introduced to each other. After that, changes go both ways within seconds, pass on
through any device both reach, and a device that is offline catches up once it is back. **Remove** stops a device
syncing with the whole group.

A computer or server syncs on port **23931**, TCP for computers and UDP (WebRTC-Direct) for phones, which a firewall
must let in; it was 3931 before. `X_FITNESS_PEER_PORT`, the port under **Settings → Sync → Advanced** or the NixOS
option `syncPort` move it. Old and new versions do not sync with each other, so update every device together. Every
call between two devices is sealed with their keys and travels Noise-encrypted.

## The desktop app and its daemon

**Daemon settings**, folded at the end of Settings, choose which daemon the window works on: this computer's, or another
at its https address, signed in once with its owner's password. They also say whether web pages on other devices may
reach this computer's daemon, always over https. None of it changes sync between devices.

## Backups

Every copy of the data backs itself up: daily by default, keeping the last 14, and always before a restore, before
another device's restore reaches it, and before an upgrade changes the database. **Settings → Backups** takes one by hand, sets
the schedule and lists every backup to restore or delete; backups taken by hand are kept until deleted. The schedule
belongs to that device or server and is never synced.

- **Desktop:** in `backups/` beside the database in the profile folder. A restore backs up the current data first, and
  every linked device is then made to match the restored data.
- **Android:** in a folder you pick once under **Settings → Backups → Backup folder**, such as Documents, where file
  managers and sync apps reach them. Until one is picked there are none, and daily backups wait. A restore backs up the
  current data first, and every linked device is then made to match the restored data.
- **Server:** in `backups_folder`, seen once signed in. A restore from the page backs up the current data first,
  and the server carries on with the restored data; every linked device is then made to match it.

## History

Every change to a workout (its exercises and sets included), program, exercise, food, recipe, diary entry, body metric,
day of body readings, body goal or progress photo is kept as a version, whichever device, page, API call or MCP tool made it. **History** in the
sidebar lists the latest changes, and **History** beside any of those items lists its versions: any version can be
restored, and a deleted item brought back with what was deleted along with it. Versions sync, so every device sees the
same history. Changes older than **Settings → General → History** (180 days unless set) are pruned when the data opens and once a
day after that, each item keeping its latest.

Categories, units and the grocery list are left out: they are lists to pick from or tick off rather than things made
and edited, and a deleted category or unit is typed again in a moment.

## Other programs: the API and MCP

Every call the page makes is open to other programs on the server, behind a token made on **Your account** and sent as
`Authorization: Bearer <token>`:

- **API:** `POST /api/call/<method>` with the arguments as a JSON list in order, or by name as a JSON object.
  `GET /api/openapi.json` describes every call.
- **MCP:** `/api/mcp` serves every call as a tool over streamable HTTP, the calls that only read marked read-only. To
  add it to Claude Code:

  ```sh
  claude mcp add --transport http x-fitness https://<server>/api/mcp --header "Authorization: Bearer <token>"
  ```

The desktop app can serve the same MCP tools itself, on its own data and with no server or token: turn on **Settings →
MCP server** and, while its daemon runs, and it listens on `http://127.0.0.1:3918/mcp` (the port is set there too), reachable only from the same
computer:

```sh
claude mcp add --transport http x-fitness http://127.0.0.1:3918/mcp
```

Both work in stored units (kg, cm, km, seconds, kcal) and local days such as `2026-11-10`. A change made through
either reaches every open page and device as if made there. Keys for other services, such as the USDA key, read as hidden
everywhere, and a settings export leaves them out.

## NixOS

```nix
inputs.x-fitness.url = "github:x-tech-laboratories/X-Fitness?dir=nix";

imports = [ x-fitness.nixosModules.default ];
services.x-fitness = {
  enable = true;
  adminsFile = "/etc/x-fitness/owner";   # the owner's password hash
  openFirewall = true;   # the web UI's port, and syncPort (23931) on TCP and UDP
};
```

The flake sits in `nix/` and builds everything with X-App's Nix lib. `packages.default` is the server and
`packages.desktop` the desktop app. `passwordHashFile` still works as the old name of `adminsFile`, `syncPort` moves the
sync port, and `syncAddress` names the address devices reach the server's sync at.

## Layout

```
src/
  server/    main.ts, X-App's run_server, and hash_password.ts
  daemon/    main.ts, X-App's run_daemon, and the reminders it shows
  main/      index.ts, X-App's run_desktop, and the tray's rows
  preload/   X-App's run_preload
  web/       the React page: pages.tsx, one folder per feature, General settings, and the phone's reminders
  shared/    store.ts (define_app) and one folder per feature: its store, calls and migrations
tests/       one *.test.ts per behaviour
docs/        architecture.md
config/      the Vite, electron-vite, Vitest and TypeScript configs on X-App's presets
nix/         app.nix, the flake on X-App's Nix lib, and shell.nix
```

`android/` is made by `npm run build:android` and left out of git.

## License

GPL-3.0-or-later.

The 3D body (`src/web/body/body_model.bin`) is built from the [MakeHuman](https://github.com/makehumancommunity/makehuman)
body mesh and targets, released under CC0 1.0. `node scripts/build_body_model.ts <makehuman/data>` rebuilds it from a
MakeHuman 1.x checkout.
