// X-Fitness's store built from the manifest's records and features: one database, sync engine, and typed call surface
// shared by tests and the page's typed API hooks.

// ── Imports ──────────────────────────────────────────────────────────────────

import { define_app as define_manifest } from "@x-tech-laboratories/x-app";
import type { SettingsMethods } from "@x-tech-laboratories/x-app/settings";
import { build_app } from "@x-tech-laboratories/x-app/app/manifest_app";
import { drizzle_of } from "@x-tech-laboratories/x-app/drizzle";
import { in_transaction, type SqlDatabase } from "@x-tech-laboratories/x-app/sql";
import { is_file_name } from "@x-tech-laboratories/x-app/sync_files";

import manifest_pkg from "../../package.json" with { type: "json" };
import { records } from "../records.ts";
import { body_photos } from "./body/schema.ts";
import { body_feature } from "./body/store.ts";
import { calculators_feature } from "./calculators/store.ts";
import { diet_feature } from "./diet/store.ts";
import { default_history_days, history_by_kind, history_feature } from "./history/store.ts";
import { items_feature } from "./items/store.ts";
import { link_scheme } from "./schedule/reminders.ts";
import { schedule_feature } from "./schedule/store.ts";
import { common_settings, is_known_setting, settings_descriptions } from "./settings.ts";
import { liftosaur_plugin } from "./workouts/liftosaur_plugin.ts";
import { exercises } from "./workouts/schema.ts";
import { workouts_feature } from "./workouts/store.ts";
import { hevy_plugin, strong_plugin } from "./workouts/strong_hevy_plugins.ts";

// ── Older layouts ────────────────────────────────────────────────────────────

// Whether the versions table still names its key column feature, as databases made before X-App kept the versions do.
export function has_old_versions(database: SqlDatabase): boolean {
  return database.prepare("SELECT 1 FROM pragma_table_info('schema_versions') WHERE name = 'feature'").get() !== undefined;
}

// Each feature's one step from before X-App kept the versions, as the count of its steps now; body's became two.
const steps_before_owners: Record<string, number> = { body: 2 };

// The old versions move to an owner column, counted in today's steps, so no step runs twice.
export function adopt_old_versions(database: SqlDatabase): void {
  in_transaction(database, () => {
    const rows = database.prepare("SELECT feature, version FROM schema_versions").all() as { feature: string; version: number }[];
    database.exec("DROP TABLE schema_versions");
    database.exec("CREATE TABLE schema_versions (owner TEXT PRIMARY KEY, version INTEGER NOT NULL)");
    const insert = database.prepare("INSERT INTO schema_versions (owner, version) VALUES (?, ?)");
    for (const row of rows) insert.run(row.feature, row.version === 1 ? (steps_before_owners[row.feature] ?? 1) : row.version);
  });
}

// Every synced file hash referenced by progress photos, exercise pictures, or their restorable history snapshots.
export function referenced_files(database: SqlDatabase): string[] {
  const db = drizzle_of(database);
  const refs = new Set<string>();
  const add = (value: unknown) => {
    if (typeof value === "string" && is_file_name(value)) refs.add(value);
  };
  for (const row of db.select({ picture: body_photos.picture, thumbnail: body_photos.thumbnail }).from(body_photos).all()) {
    add(row.picture);
    add(row.thumbnail);
  }
  for (const row of db.select({ picture: exercises.picture }).from(exercises).all()) add(row.picture);
  for (const [kind, table] of [
    ["body_photo", "body_photos"],
    ["exercise", "exercises"],
  ] as const) {
    const history = history_by_kind.get(kind);
    if (!history) continue;
    for (const version of history.read_recent(database, 500)) {
      for (const row of version.snapshot[table] ?? []) {
        add(row.picture);
        add(row.thumbnail);
      }
    }
  }
  return [...refs];
}

// ── App ──────────────────────────────────────────────────────────────────────

const app_features = [workouts_feature, diet_feature, body_feature, calculators_feature, schedule_feature, history_feature, items_feature] as const;

const store_manifest = define_manifest({
  id: "x-fitness",
  name: "X-Fitness",
  description: "Workouts, diet and body measurements, synced through your own server",
  summary: "Serves X-Fitness as a web app and syncs its devices.",
  instructions: [
    "X-Fitness holds one person's workouts, diet and body measurements.",
    "Days are local dates such as 2026-11-10; weights are in kg, lengths in cm, distances in km, durations in seconds and energy in kcal, whatever units Settings shows.",
    "Ids come from the list_ and get_ calls; get_workout_library, get_diet and list_body_metrics are the places to start.",
  ].join(" "),
  data_name: "fitness data",
  database_file: "fitness.db",
  backup_prefix: "fitness",
  ports: { server: 7730, sync: 23931, mcp: 3918 },
  server_example: "https://fitness.example.org",
  token_prefix: "xf",
  history_days: default_history_days,
  link_scheme,
  synced_theme: true,
  require_peer_schema: true,
  remote_access: true,
  icon_count: "get_overdue_count",
  synced_files: { folder: "photos", referenced: referenced_files },
  settings: common_settings,
  settings_descriptions,
  setting_key_example: "mass_unit",
  settings_knows: is_known_setting,
  upgrade_layout: { needed: has_old_versions, run: adopt_old_versions },
  transfer_plugins: [liftosaur_plugin, strong_plugin, hevy_plugin],
  records,
  features: app_features,
  pages: {},
});

export const app = build_app(store_manifest, { version: manifest_pkg.version, migrations: [] });

// ── Store ────────────────────────────────────────────────────────────────────

export const { features, settings_store, sync_engine, needs_upgrade, open_store, is_read_only, entities, schema_problems } = app;

export const setting_defaults = app.setting_defaults;

// Generated remove calls and legacy delete aliases owned by manifest records.
type GeneratedRecordMethods = {
  remove_exercise: (id: string) => void;
  delete_exercise: (id: string) => void;
  remove_program: (id: string) => void;
  delete_program: (id: string) => void;
  remove_program_session: (id: string) => void;
  delete_program_session: (id: string) => void;
  remove_workout: (id: string) => void;
  delete_workout: (id: string) => void;
  remove_workout_exercise: (id: string) => void;
  delete_workout_exercise: (id: string) => void;
  remove_workout_set: (id: string) => void;
  delete_workout_set: (id: string) => void;
  remove_food: (id: string) => void;
  delete_food: (id: string) => void;
  remove_recipe: (id: string) => void;
  delete_recipe: (id: string) => void;
  remove_diary_entry: (id: string) => void;
  list_grocery_items: (where?: Record<string, unknown>) => unknown[];
  remove_grocery_item: (id: string) => void;
  remove_body_photo: (id: string) => void;
  delete_body_photo: (id: string) => void;
};

type BoundFeature<Methods> = {
  [Key in keyof Methods]: Methods[Key] extends (database: SqlDatabase, ...args: infer Args) => infer Result ? (...args: Args) => Result : never;
};

type TransferMethods = {
  list_transfer_formats: () => { catalogue: string; label: string; exports: { id: string; label: string; extension: string }[]; imports: { id: string; label: string; extensions: string[] }[] }[];
  export_catalogue: (catalogue: string, format: string) => { name: string; text: string };
  get_import_preview: (catalogue: string, format: string, file: string | { name: string; text: string }) => unknown;
  import_catalogue: (catalogue: string, format: string, file: string | { name: string; text: string }, keep?: Record<string, unknown>) => Promise<Record<string, unknown>>;
};

// Every call the page can make, as it makes them, without the database.
export type FitnessMethods = BoundFeature<SettingsMethods> &
  TransferMethods &
  GeneratedRecordMethods &
  BoundFeature<(typeof workouts_feature)["methods"]> &
  BoundFeature<(typeof diet_feature)["methods"]> &
  BoundFeature<(typeof body_feature)["methods"]> &
  BoundFeature<(typeof calculators_feature)["methods"]> &
  BoundFeature<(typeof schedule_feature)["methods"]> &
  BoundFeature<(typeof history_feature)["methods"]> &
  BoundFeature<(typeof items_feature)["methods"]>;

export const method_names = app.method_names as (keyof FitnessMethods & string)[];

// What every call does and takes, for programs other than the page.
export const fitness_api = app.api_spec;

// The calls run on the database given; after each write the features catch up, the history records what it touched and
// on_change tells the other pages and devices.
export const bind_methods = app.bind_methods as (database: () => SqlDatabase, on_change: () => void) => FitnessMethods;
