# Instructions for AI agents

X-Fitness tracks workouts, diet and body measurements. It is a React page that runs in a browser against its own
server, in Electron with its own database, and on Android in Capacitor with its own database, every copy syncing with
the others as paired devices. Read `README.md` first, then `docs/developer/architecture.md`. It follows the
[X-Tech Application Standard](https://x-tech-laboratories.github.io/standards/application/).

## Setup and checks

- `nix-shell nix/shell.nix` (or `nix develop ./nix`) gives Node 24 and an Electron that runs on NixOS; then `npm install`.
- `npm run typecheck`, `npm test` and `npm run lint` must pass before you propose a change.
- While working, run only the tests for what you changed (`npx vitest run --config config/vitest.config.ts tests/<file>`); CI runs the full suite.
- To look at the app, build it and run it under its own Xvfb display with `--mute-audio`, never on the user's screen.

## Rules

- Every feature lives in `src/shared/<feature>/` (store, types, importers) and `src/web/<feature>/` (views, settings);
  `src/shared/store.ts` (the app's `define_app`) and `src/web/pages.tsx` only list features.
- X-Fitness runs on X-App's base app: the entry points stay one call each, and a change the base needs goes into X-App,
  never into a copy here. Configs sit in `config/` and the flake in `nix/`; `android/` is generated, never committed.
- Code in `src/shared/` runs on the server, in the desktop daemon and in the phone's page: no DOM, no `node:` imports.
- The desktop app's work goes in `src/daemon`; `src/main` keeps only what needs Electron: the window, the tray and the login entry.
- A store call that only reads is named `list_`, `get_`, `search_`, `lookup_` or `export_`; any other name announces a change.
- Every store call has a spec in `src/shared/<feature>/api.ts` saying what it does and its arguments, so the API and MCP
  offer it too; describe it for someone who has never seen the page.
- A released migration step is never edited; add a new step after it. For a feature on Drizzle, change `schema.ts` and run `npm run db:generate`.
- Queries go through X-App `drizzle` (`drizzle_of(database)`), never an import of `drizzle-orm` itself.
- Store weights in kg, lengths in cm, distances in km and energy in kcal; convert for display with X-App `units`.
- Use X-App widgets and Halon classes; `app.css` holds layout only and never a colour. A widget two apps could use goes into X-App.
- Tests use a throwaway database (`:memory:` or a temp file), never `dev-data/` or a real profile.
- Comments are one plain line saying what the code does now; names are snake_case, components PascalCase.
- Commit messages follow Conventional Commits and end with an `Assisted-by:` trailer naming the tool.
- When a task is ambiguous, stop and ask rather than guess.

<!-- ── X-App's part, written by npx x-app files ── -->

## X-Tech standards

- Follow the [Application Standard](https://x-tech-laboratories.github.io/standards/application/) and the
  [Design Guidelines](https://x-tech-laboratories.github.io/standards/design/), whose source is `src/content/docs/standards/`
  in [x-tech-laboratories.github.io](https://github.com/x-tech-laboratories/x-tech-laboratories.github.io). Ask before
  changing either, since a change applies to every X-app.
- **Look in X-App before building anything.** Before adding a feature, widget, helper or style, search X-App for it: the
  module table in its [README](https://github.com/x-tech-laboratories/X-App#readme), its
  [guides](https://github.com/x-tech-laboratories/X-App/tree/main/docs/guides), its source, by what the thing does and
  not only by name, [its decisions](https://github.com/x-tech-laboratories/X-App/blob/main/docs/decisions.md), its open and closed
  issues, its merged pull requests and its unmerged branches. Do the same in
  [Halon](https://github.com/x-tech-laboratories/Halon) for styling. Search `origin/main` after a `git fetch`, since a local
  checkout may be weeks behind.
  Use what is there; where it falls short, extend it there rather than writing a second one.
- **Say which kind of missing it is.** Report a gap as one of: not in X-App; in X-App but not connected to the app; or
  connected but broken. Name the file or pull request that shows it. "Missing" alone hides what is already built.
- **A follow-up is an issue.** Work a pull request leaves for later is filed as an issue before it merges, and the pull
  request links it; a line in its description is lost once it lands.
- **An app's code is only its own subject.** An app keeps its records, rules and outside services, declared through X-App.
  Anything another app could use, such as saving, syncing, history, forms, lists or a page's layout, goes into X-App, or
  Halon for styling, with tests, a README row and its guide, and the app then uses it. If that is out of reach, open an
  issue for it in X-App and say so.

## Keeping up with X-App

- Before other work, run `npx x-app-upgrade`. When X-App has moved on, update first, in a pull request of its own:
  move to the latest X-App, fix what Breaking lists, stop using what Deprecated lists, adopt what Added lists wherever
  X-Fitness could use it, and drop X-Fitness's own workarounds for what Fixed lists.
- The weekly "Update to X-App" issue holds the same list; the update closes it.
- Run `npx x-app files` in that pull request. It writes the files X-App keeps for the app, such as the workflows and the
  marked part of this file, which nobody changes by hand; the app's own lines go outside the marked parts.

<!-- ── The app's own instructions go below ── -->
