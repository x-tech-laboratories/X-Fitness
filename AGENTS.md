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
  `src/app.tsx` holds the single `define_app` manifest and `src/records.ts` declares the app's records.
- X-Fitness runs on X-App's base app: X-App generates the entry points and build setup, and a change the base needs goes
  into X-App, never into a copy here. Configs sit in `config/` and the flake in `nix/`; `android/` is generated, never committed.
- Code in `src/shared/` runs on the server, in the desktop daemon and in the phone's page: no DOM, no `node:` imports.
- Background timers and reminder hooks live in `src/daemon/reminders.ts` and are wired in `src/app.tsx`.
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
  not only by name, and [its decisions](https://github.com/x-tech-laboratories/X-App/blob/main/docs/decisions.md). Do the same in
  [Halon](https://github.com/x-tech-laboratories/Halon) for styling. Search `origin/main` after a `git fetch`, since a local
  checkout may be weeks behind.
  Use what is there; where it falls short, extend it there rather than writing a second one.
- **Take a library before writing your own.** Where neither has it, use a maintained third-party library or tool and add
  only the code needed to reach parity. Write from scratch only when nothing fits.
- **Keep it minimal.** Follow [Minimalism](https://x-tech-laboratories.github.io/standards/minimalism/): the smallest
  change that does the job, nothing added that the task does not need, and what can go is removed. Name the small part
  of the work that carries the goal, do that, and leave the rest out as fluff.
- **Say which kind of missing it is.** Report a gap as one of: not in X-App; in X-App but not connected to the app; or
  connected but broken. Name the file that shows it. "Missing" alone hides what is already built.
- **Commit so the release can read it.** Use Conventional Commits with an `Assisted-by: Claude Code` trailer. Keep `!`
  in breaking titles and `Deprecated:` in bodies: the release reads them.
- **Land on `main`.** Push commits to `main` directly; there are no pull requests. CI runs once on the push, and a
  failed run is fixed in the next commit. Work is done when its commits are on `main` and the run on them passed. X-Nix
  brings the release to the devices: do not wait for it or offer a manual rebuild.
- **Add no workflow beside the ones X-App generates.** Every job states its own `permissions:`.
- **File no new issues.** Tasks live in the repository's `project/` files, and an idea goes into `project/ideas.md` or
  is dropped. An open issue moves into `project/` when work on its repository starts.
- **Test what would be missed.** There is no coverage floor: a test is for behaviour that would be missed if it broke. Check
  types with `npm run typecheck`, never `npx tsc --noEmit -p .`.
- **An app's code is only its own subject.** An app keeps its records, rules and outside services, declared through X-App.
  Anything another app could use, such as saving, syncing, history, forms, lists or a page's layout, goes into X-App, or
  Halon for styling, and the app then uses it. If that is out of reach, say so.
- **Never drop a feature in a port.** When X-App lacks something the app had, add it to X-App and release it first, then
  the app.
- **Android apps ship as GitHub release APKs through Obtainium.** Never design for a store. There is one organisation
  signing key: never a key or secret for one app.
- **X-Tech is built for the owner's own use.** Adoption, money and popularity are not goals. The licences are settled.

## Keeping up with X-App

- When X-Fitness needs something newer from X-App, run `npx x-app-upgrade` and update in a commit of its own:
  fix what Breaking lists, stop using what Deprecated lists, and drop X-Fitness's own workarounds for what
  Fixed lists.
- Run `npx x-app files` in that commit. It writes the files X-App keeps for the app, such as the workflows and the
  marked part of this file, which nobody changes by hand; the app's own lines go outside the marked parts.

<!-- ── The app's own instructions go below ── -->
