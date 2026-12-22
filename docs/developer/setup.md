---
title: Development setup
sidebar:
  order: 1
---

## Environment

```sh
nix-shell nix/shell.nix   # Node 24 + Electron on NixOS (or nix develop ./nix)
npm install
npm run hash-password -- admin dev-data/password.hash
```

## Running locally

```sh
npm run dev:server        # server on http://127.0.0.1:7730 (data in dev-data/)
npm run dev:web           # browser UI with live reload
npm run dev               # desktop app (profile in dev-data/desktop)
```

## Checks and builds

```sh
npm run typecheck
npm run lint
npm test                  # full suite; use npx vitest run --config config/vitest.config.ts tests/<file> while iterating
npx x-app-check --base origin/main
```

```sh
npm run build             # browser bundle -> out/web/
npm run build:desktop     # desktop bundle -> out/
npm run dist              # Linux AppImage + Flatpak -> dist/
npm run build:android     # phone bundle + generated android/ project (never committed)
```

To build the Android APK, enter `nix develop ./nix#android` and run `cd android && ./gradlew assembleDebug`.

## Releases

Every push to `main` builds and publishes a `v<version>.<run>` GitHub release (Android APK + Linux AppImage + Flatpak) once CI passes. The Android build requires the `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, and `ANDROID_KEY_ALIAS` repository secrets; without them the release fails.

## Rebuilding the 3D body mesh

`src/web/body/body_model.bin` is generated from MakeHuman 1.x data (CC0 1.0):

```sh
node scripts/build_body_model.ts <makehuman/data>
```
