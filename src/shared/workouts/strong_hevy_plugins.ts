// Strong and Hevy workout-log CSVs as built-in import plugins: each reads its export into workouts rows with stable
// ids, reusing any exercise already kept under the same name.

// ── Imports ──────────────────────────────────────────────────────────────────

import { define_transfer_plugin } from "@x-tech-laboratories/x-app/transfer_plugins";

import { liftosaur_rows } from "./liftosaur_plugin.ts";
import { read_hevy_export, read_strong_export } from "./strong_hevy.ts";

// ── Plugins ──────────────────────────────────────────────────────────────────

const decode = (file: string | Uint8Array): string => (typeof file === "string" ? file : new TextDecoder().decode(file));

export const strong_plugin = define_transfer_plugin({
  id: "x-fitness.strong",
  name: "Strong",
  version: "1.0.0",
  kind: "import",
  description: "Imports workouts from a Strong CSV export.",
  start(context) {
    context.provide("import_format", "strong", {
      catalogue: "workouts",
      label: "Strong",
      description: "Workouts from Strong's CSV export; importing again adds only what is new.",
      extensions: ["csv"],
      media_type: "text/csv",
      read: (file, format_context) => liftosaur_rows(read_strong_export(decode(file)).document, format_context.kept?.().exercises ?? []),
    });
  },
});

export const hevy_plugin = define_transfer_plugin({
  id: "x-fitness.hevy",
  name: "Hevy",
  version: "1.0.0",
  kind: "import",
  description: "Imports workouts from a Hevy CSV export.",
  start(context) {
    context.provide("import_format", "hevy", {
      catalogue: "workouts",
      label: "Hevy",
      description: "Workouts from Hevy's CSV export; importing again adds only what is new.",
      extensions: ["csv"],
      media_type: "text/csv",
      read: (file, format_context) => liftosaur_rows(read_hevy_export(decode(file)).document, format_context.kept?.().exercises ?? []),
    });
  },
});
