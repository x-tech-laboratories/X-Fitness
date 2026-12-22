// Every change to the things a person makes and edits, such as a workout, a food or a day's body readings, kept as
// versions through X-App's item history: any version can be restored, and a deleted item brought back. The versions sync.

// ── Imports ──────────────────────────────────────────────────────────────────

import { item_history_feature, type ItemKind, type Snapshot } from "@x-tech-laboratories/x-app/app/item_history";
import { read_setting, write_setting } from "@x-tech-laboratories/x-app/settings";
import type { SqlDatabase } from "@x-tech-laboratories/x-app/sql";

import { body_goal_keys } from "../body/readings.ts";

export type { ItemChange } from "@x-tech-laboratories/x-app/app/item_history";

// ── Items ────────────────────────────────────────────────────────────────────

const first = (snapshot: Snapshot, table: string) => snapshot[table]?.[0];
const count = (snapshot: Snapshot, table: string, word: string) => {
  const total = snapshot[table]?.length ?? 0;
  return `${total} ${word}${total === 1 ? "" : "s"}`;
};

// A body goal's plain name, such as Waist.
function goal_label(key: string): string {
  return body_goal_keys.find((goal) => goal.key === key)?.label ?? "Body";
}

// A body goal's value in the unit it is kept in, such as "75 kg".
function goal_summary(row: Record<string, unknown> | undefined): string {
  if (!row) return "";
  const kind = body_goal_keys.find((goal) => goal.key === row.key)?.kind;
  return `${Number(row.value)} ${kind === "weight" ? "kg" : kind === "percent" ? "%" : "cm"}`;
}

export const item_kinds: ItemKind[] = [
  {
    kind: "workout",
    label: "Workout",
    item_table: "workouts",
    levels: [
      { table: "workouts", column: "id" },
      { table: "workout_exercises", column: "workout_id", from: { level: 0, column: "id" } },
      { table: "workout_sets", column: "workout_exercise_id", from: { level: 1, column: "id" } },
    ],
    watches: [
      { table: "workouts", item_columns: ["id"] },
      { table: "workout_exercises", item_columns: ["workout_id"] },
      { table: "workout_sets", item_lookup: (row) => `SELECT workout_id FROM workout_exercises WHERE id = ${row}.workout_exercise_id` },
    ],
    name_of: (snapshot) => `${String(first(snapshot, "workouts")?.name || "Workout")} on ${String(first(snapshot, "workouts")?.date ?? "")}`.trim(),
    summary: (snapshot) => `${count(snapshot, "workout_exercises", "exercise")}, ${count(snapshot, "workout_sets", "set")}`,
  },
  {
    kind: "exercise",
    label: "Exercise",
    item_table: "exercises",
    levels: [{ table: "exercises", column: "id" }],
    watches: [{ table: "exercises", item_columns: ["id"] }],
    name_of: (snapshot) => String(first(snapshot, "exercises")?.name ?? "Exercise"),
    summary: (snapshot) => String(first(snapshot, "exercises")?.measurement ?? ""),
  },
  {
    kind: "program",
    label: "Program",
    item_table: "programs",
    levels: [
      { table: "programs", column: "id" },
      { table: "program_sessions", column: "program_id", from: { level: 0, column: "id" } },
      { table: "session_exercises", column: "session_id", from: { level: 1, column: "id" } },
    ],
    watches: [
      { table: "programs", item_columns: ["id"] },
      { table: "program_sessions", item_columns: ["program_id"] },
      { table: "session_exercises", item_lookup: (row) => `SELECT program_id FROM program_sessions WHERE id = ${row}.session_id` },
    ],
    name_of: (snapshot) => String(first(snapshot, "programs")?.name ?? "Program"),
    summary: (snapshot) => `${count(snapshot, "program_sessions", "session")}, ${count(snapshot, "session_exercises", "exercise")}`,
  },
  {
    kind: "food",
    label: "Food",
    item_table: "diet_foods",
    levels: [{ table: "diet_foods", column: "id" }],
    watches: [{ table: "diet_foods", item_columns: ["id"] }],
    name_of: (snapshot) => String(first(snapshot, "diet_foods")?.name ?? "Food"),
    summary: (snapshot) => String(first(snapshot, "diet_foods")?.brand ?? ""),
  },
  {
    kind: "recipe",
    label: "Recipe",
    item_table: "diet_recipes",
    levels: [
      { table: "diet_recipes", column: "id" },
      { table: "diet_ingredients", column: "recipe_id", from: { level: 0, column: "id" } },
    ],
    watches: [{ table: "diet_recipes", item_columns: ["id"] }, { table: "diet_ingredients", item_columns: ["recipe_id"] }],
    name_of: (snapshot) => String(first(snapshot, "diet_recipes")?.name ?? "Recipe"),
    summary: (snapshot) => count(snapshot, "diet_ingredients", "ingredient"),
  },
  {
    kind: "diary",
    label: "Diary entry",
    item_table: "diet_diary",
    levels: [{ table: "diet_diary", column: "id" }],
    watches: [{ table: "diet_diary", item_columns: ["id"] }],
    name_of: (snapshot) => `Diary entry on ${String(first(snapshot, "diet_diary")?.date ?? "")}`.trim(),
    summary: (snapshot) => {
      const entry = first(snapshot, "diet_diary");
      if (!entry) return "";
      const amount = Number(entry.amount);
      return `${amount} ${String(entry.unit || (amount === 1 ? "serving" : "servings"))} of a ${String(entry.kind)}`;
    },
  },
  {
    kind: "metric",
    label: "Body metric",
    item_table: "body_metrics",
    levels: [{ table: "body_metrics", column: "id" }],
    watches: [{ table: "body_metrics", item_columns: ["id"] }],
    name_of: (snapshot) => String(first(snapshot, "body_metrics")?.name ?? "Metric"),
    summary: (snapshot) => String(first(snapshot, "body_metrics")?.kind ?? ""),
  },
  {
    kind: "body_day",
    label: "Body day",
    item_table: "body_days",
    item_key: "date",
    levels: [
      { table: "body_days", column: "date" },
      { table: "body_readings", column: "date" },
    ],
    watches: [{ table: "body_days", item_columns: ["date"] }, { table: "body_readings", item_columns: ["date"] }],
    name_of: (snapshot) => `Body on ${String(first(snapshot, "body_days")?.date ?? first(snapshot, "body_readings")?.date ?? "")}`.trim(),
    summary: (snapshot) => count(snapshot, "body_readings", "reading"),
  },
  {
    kind: "body_goal",
    label: "Body goal",
    item_table: "body_goals",
    item_key: "key",
    levels: [{ table: "body_goals", column: "key" }],
    watches: [{ table: "body_goals", item_columns: ["key"] }],
    name_of: (snapshot) => `${goal_label(String(first(snapshot, "body_goals")?.key ?? ""))} goal`,
    summary: (snapshot) => goal_summary(first(snapshot, "body_goals")),
  },
  {
    kind: "body_photo",
    label: "Progress photo",
    item_table: "body_photos",
    levels: [{ table: "body_photos", column: "id" }],
    watches: [{ table: "body_photos", item_columns: ["id"] }],
    name_of: (snapshot) => `Photo on ${String(first(snapshot, "body_photos")?.date ?? "")}`.trim(),
    summary: (snapshot) => String(first(snapshot, "body_photos")?.pose || "other"),
  },
];

// ── Keeping ──────────────────────────────────────────────────────────────────

// How many days of changes History keeps until the user chooses.
export const default_history_days = 180;

// The days an older version kept under history.keep_days move to the base's history_days once.
export function move_keep_days(database: SqlDatabase): void {
  const old = read_setting(database, "history.keep_days");
  if (old === undefined) return;
  if (read_setting(database, "history_days") === undefined) write_setting(database, "history_days", old);
  database.prepare("DELETE FROM settings WHERE key = 'history.keep_days'").run();
}

const base_history = item_history_feature(item_kinds, {
  item_id_description: "The item's id; for a body day, its date, and for a body goal, its key such as weight.",
});

// Each item kind's history, keyed by kind name, for cross-app item change feeds.
export const history_by_kind = new Map(item_kinds.map((item, index) => [item.kind, base_history.histories[index]!]));

export const history_feature = {
  ...base_history,
  on_open: move_keep_days,
};
