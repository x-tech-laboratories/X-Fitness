# X-Fitness

<a href="https://liberapay.com/BeatLink/donate"><img alt="Donate using Liberapay" src="https://liberapay.com/assets/widgets/donate.svg"></a> <a href="https://ko-fi.com/I4V52ANK6N"><img alt="Support me on Ko-fi" src="https://ko-fi.com/img/githubbutton_sm.svg"></a>

<a href="https://apps.obtainium.imranr.dev/redirect?r=obtainium://add/https://github.com/x-tech-laboratories/X-Fitness"><img alt="Get it on Obtainium" src="https://x-tech-laboratories.github.io/obtainium.png" height="48"></a>

Workouts, diet, and body measurements in one self-hosted app. Runs on the desktop, in a browser, and on Android. Every copy works offline and syncs directly with your other paired devices.

Built on [X-App](https://github.com/x-tech-laboratories/X-App) and styled with Halon.

![X-Fitness Overview showing upcoming scheduled meals, weekly workout gauge, and navigation sidebar](docs/public/assets/screenshots/overview.png)

**Documentation:** <https://x-tech-laboratories.github.io/projects/x-fitness/> (source in [`docs/`](docs/)).

## What it does

- **Workouts:** exercise library with wger lookup and pictures, programs and sessions with rich-text notes, warm-up sets, weighted bodyweight sets, automatic progression (Linear, Double, Sum of Reps), rest timer, training calculators, and imports from Liftosaur, Strong, and Hevy.
- **Diet:** foods with online lookup, recipes, meal-grouped daily diary, ~80 nutrients with regional labels and targets (US, EU/UK, Canada, AU/NZ), and a grocery list.
- **Body & 3D:** weight, body fat, girths, and caliper skinfolds with pinch diagrams, progress photos, and a 3D body fitted to your measurements and goals.
- **Goals & Overview:** body goals, daily calorie/macro plan, TDEE/body-fat calculators, and a daily next-up schedule with reminders.
- **Sync, backups, history & MCP:** peer-to-peer offline sync, automatic backups, version history with restore, HTTP API, and an MCP server.

## Quick start

```sh
nix-shell nix/shell.nix   # Node 24 + Electron on NixOS (or nix develop ./nix)
npm install
npm run hash-password -- admin dev-data/password.hash
npm run dev:server        # server on http://127.0.0.1:7730
npm run dev:web           # browser UI with live reload
npm run dev               # desktop app
```

See the [developer setup guide](docs/developer/setup.md) for builds, Android, and releases, or [hosting and API](docs/developer/hosting-and-api.md) for server configuration and the NixOS module.

## License

GPL-3.0-or-later.

The 3D body (`src/web/body/body_model.bin`) is built from [MakeHuman](https://github.com/makehumancommunity/makehuman) mesh and targets (CC0 1.0).
