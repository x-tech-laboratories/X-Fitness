// X-Fitness as X-App's base app runs it: its name, ports and files, the settings every part shares, and the features,
// each bringing its tables, calls and settings to the one database every device keeps.

// ── Imports ──────────────────────────────────────────────────────────────────

import { liftosaur_plugin } from "./workouts/liftosaur_plugin.ts";
import { hevy_plugin, strong_plugin } from "./workouts/strong_hevy_plugins.ts";
import { define_app, type AppMethodsOf } from "@x-tech-laboratories/x-app/app/define";
import { in_transaction, type SqlDatabase } from "@x-tech-laboratories/x-app/sql";

import manifest from "../../package.json" with { type: "json" };
import { body_feature } from "./body/store.ts";
import { calculators_feature } from "./calculators/store.ts";
import { diet_feature } from "./diet/store.ts";
import { default_history_days, history_feature } from "./history/store.ts";
import { items_feature } from "./items/store.ts";
import { link_scheme } from "./schedule/reminders.ts";
import { schedule_feature } from "./schedule/store.ts";
import { common_settings, is_known_setting, settings_descriptions } from "./settings.ts";
import { workouts_feature } from "./workouts/store.ts";

// ── Older layouts ────────────────────────────────────────────────────────────

// Whether the versions table still names its key column feature, as databases made before X-App kept the versions do.
function has_old_versions(database: SqlDatabase): boolean {
  return database.prepare("SELECT 1 FROM pragma_table_info('schema_versions') WHERE name = 'feature'").get() !== undefined;
}

// Each feature's one step from before X-App kept the versions, as the count of its steps now; body's became two.
const steps_before_owners: Record<string, number> = { body: 2 };

// The old versions move to an owner column, counted in today's steps, so no step runs twice.
function adopt_old_versions(database: SqlDatabase): void {
  in_transaction(database, () => {
    const rows = database.prepare("SELECT feature, version FROM schema_versions").all() as { feature: string; version: number }[];
    database.exec("DROP TABLE schema_versions");
    database.exec("CREATE TABLE schema_versions (owner TEXT PRIMARY KEY, version INTEGER NOT NULL)");
    const insert = database.prepare("INSERT INTO schema_versions (owner, version) VALUES (?, ?)");
    for (const row of rows) insert.run(row.feature, row.version === 1 ? (steps_before_owners[row.feature] ?? 1) : row.version);
  });
}

// ── App ──────────────────────────────────────────────────────────────────────

export const app = define_app({
  id: "x-fitness",
  name: "X-Fitness",
  env_prefix: "X_FITNESS",
  version: manifest.version,
  summary: "Serves X-Fitness as a web app and syncs its devices.",
  // What an AI client reads first about X-Fitness, wherever the MCP endpoint runs: the server or the desktop app.
  instructions: [
    "X-Fitness holds one person's workouts, diet and body measurements.",
    "Days are local dates such as 2026-11-10; weights are in kg, lengths in cm, distances in km, durations in seconds and energy in kcal, whatever units Settings shows.",
    "Ids come from the list_ and get_ calls; get_workout_library, get_diet and list_body_metrics are the places to start.",
  ].join(" "),
  data_name: "fitness data",
  database_file: "fitness.db",
  backup_prefix: "fitness",
  ports: { server: 7730, peer: 23931 },
  server_example: "https://fitness.example.org",
  token_prefix: "xf",
  history_days: default_history_days,
  link_scheme,
  local_mcp: { default_port: 3918 },
  synced_theme: true,
  security_headers: true,
  settings: common_settings,
  settings_descriptions,
  setting_key_example: "mass_unit",
  settings_knows: is_known_setting,
  upgrade_layout: { needed: has_old_versions, run: adopt_old_versions },
  // Formats from other programs, beside X-App's JSON and CSV.
  transfer_plugins: [liftosaur_plugin, strong_plugin, hevy_plugin],
  features: [workouts_feature, diet_feature, body_feature, calculators_feature, schedule_feature, history_feature, items_feature],
});

// ── Store ────────────────────────────────────────────────────────────────────

export const { features, settings_store, sync_engine, needs_upgrade, open_store, is_read_only } = app;

export const setting_defaults = app.setting_defaults;

// Every call the page can make, as it makes them, without the database.
export type FitnessMethods = AppMethodsOf<typeof app>;

export const method_names = app.method_names as (keyof FitnessMethods & string)[];

// What every call does and takes, for programs other than the page.
export const fitness_api = app.api_spec;

// The calls run on the database given; after each write the features catch up, the history records what it touched and
// on_change tells the other pages and devices.
export const bind_methods = app.bind_methods;
