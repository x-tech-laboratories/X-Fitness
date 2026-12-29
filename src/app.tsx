// X-Fitness as one object: workouts, diet and body measurements, kept on every device and synced through your own
// server. X-App builds the server, desktop daemon and window, phone app, sync, backups, MCP and tests from this object.

// ── Imports ──────────────────────────────────────────────────────────────────

import { define_app } from "@x-tech-laboratories/x-app";
import { keep_giving_scheduled_notices } from "@x-tech-laboratories/x-app/agent/scheduled_notices";

import { tray_rows } from "./main/tray_menu.ts";
import { records } from "./records.ts";
import { body_feature } from "./shared/body/store.ts";
import { calculators_feature } from "./shared/calculators/store.ts";
import { diet_feature } from "./shared/diet/store.ts";
import { default_history_days, history_feature } from "./shared/history/store.ts";
import { items_feature } from "./shared/items/store.ts";
import { due_reminders, link_scheme } from "./shared/schedule/reminders.ts";
import { schedule_feature } from "./shared/schedule/store.ts";
import { common_settings, is_known_setting, settings_descriptions } from "./shared/settings.ts";
import { adopt_old_versions, has_old_versions, referenced_files } from "./shared/store.ts";
import { liftosaur_plugin } from "./shared/workouts/liftosaur_plugin.ts";
import { workouts_feature } from "./shared/workouts/store.ts";
import { hevy_plugin, strong_plugin } from "./shared/workouts/strong_hevy_plugins.ts";
import { calls, use_data } from "./web/api.ts";
import { BodyView, body_pages, body_settings } from "./web/body/index.tsx";
import { CalculatorsView, calculators_pages, calculators_settings } from "./web/calculators/index.tsx";
import { DietView, diet_pages, diet_settings } from "./web/diet/index.tsx";
import { GoalsView, goals_pages } from "./web/goals/index.tsx";
import { NextActions } from "./web/overview/NextActions.tsx";
import { OverviewView } from "./web/overview/OverviewView.tsx";
import { general_settings } from "./web/settings/general.tsx";
import { WorkoutsView, workouts_pages, workouts_settings } from "./web/workouts/index.tsx";

// A reminder missed while the daemon was stopped still shows, if it is not long past.
const most_late_reminder_ms = 15 * 60 * 1000;

function use_overdue_badge(): number | null {
  const count = use_data((api) => api.get_overdue_count());
  return count.data && count.data > 0 ? count.data : null;
}

function use_grocery_badge(): number | null {
  const diet = use_data((api) => api.get_diet());
  const open = diet.data?.grocery.filter((item) => !item.done).length ?? 0;
  return open > 0 ? open : null;
}

export default define_app({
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
  features: [workouts_feature, diet_feature, body_feature, calculators_feature, schedule_feature, history_feature, items_feature],

  pages: {
    overview: { label: "Overview", shows: "overview" },
    history: { label: "History", shows: "history", subtitle: "The latest changes to workouts, programs, exercises, foods, recipes, the diary and body readings." },
    diet: { label: "Diet", shows: "diet" },
    workouts: { label: "Workouts", shows: "workouts" },
    body: { label: "Body", shows: "body" },
    goals: { label: "Goals", shows: "goals" },
    calculators: { label: "Calculators", shows: "calculators" },
  },

  widgets: {
    grocery: {
      name: "Grocery list",
      shows: "grocery_item",
      fields: ["amount", "unit", "brand", "comment"],
      filter: { field: "done", op: "is", value: 0 },
      sort: [{ field: "added_at" }],
      limit: 12,
      empty: "Nothing to buy.",
      sizes: ["medium", "tall"],
      places: ["sidebar", "glass", "home_screen"],
    },
    next_actions: {
      name: "Next actions",
      sizes: ["medium", "tall"],
      places: ["sidebar", "glass"],
    },
  },

  daemon: {
    services: {
      reminders: ({ host, notify, context }) => {
        if (host !== "desktop") return;
        return keep_giving_scheduled_notices({
          notify: (notice) => notify({ kind: "reminder", key: notice.key, title: notice.title, body: notice.body, url: notice.url ?? "" }),
          profile: context.profile,
          most_late_ms: most_late_reminder_ms,
          due: (after, until) => due_reminders(context.database(), new Date(after), new Date(until)),
          on_error: (error) => console.error(error),
        });
      },
    },
  },

  web: {
    views: {
      overview: () => <OverviewView />,
      diet: (_tools: unknown, parts: readonly string[]) => <DietView parts={[...parts]} />,
      workouts: (_tools: unknown, parts: readonly string[]) => <WorkoutsView parts={[...parts]} />,
      body: (_tools: unknown, parts: readonly string[]) => <BodyView parts={[...parts]} />,
      goals: () => <GoalsView />,
      calculators: () => <CalculatorsView />,
    },
    widget_views: {
      next_actions: () => <NextActions />,
    },
    page_parts: {
      overview: {
        use_badge: use_overdue_badge,
        dashboard: {
          place: "below",
          data_sources: [
            {
              id: "exercises",
              label: "Exercises",
              fields: [
                { id: "name", label: "Name", kind: "text" },
                { id: "measurement", label: "Measurement", kind: "text" },
                { id: "equipment", label: "Equipment", kind: "text" },
              ],
              load: async () => (await calls().get_workout_library()).exercises.map((exercise) => ({ id: exercise.id, name: exercise.name, measurement: exercise.measurement, equipment: exercise.equipment })),
            },
            {
              id: "body_metrics",
              label: "Body metrics",
              fields: [
                { id: "name", label: "Name", kind: "text" },
                { id: "kind", label: "Kind", kind: "text" },
                { id: "readings", label: "Readings", kind: "number" },
              ],
              load: async () => (await calls().list_body_metrics()).map((metric) => ({ id: metric.id, name: metric.name, kind: metric.kind, readings: metric.readings })),
            },
            {
              id: "grocery",
              label: "Grocery items",
              fields: [
                { id: "brand", label: "Brand", kind: "text" },
                { id: "amount", label: "Amount", kind: "number" },
                { id: "unit", label: "Unit", kind: "text" },
              ],
              load: async () => (await calls().get_diet()).grocery.map((item) => ({ id: item.id, brand: item.brand, amount: item.amount, unit: item.unit })),
            },
          ],
        },
      },
      diet: { children: diet_pages, settings: diet_settings, use_badge: use_grocery_badge },
      workouts: { children: workouts_pages, settings: workouts_settings },
      body: { children: body_pages, settings: body_settings },
      goals: { children: goals_pages },
      calculators: { children: calculators_pages, settings: calculators_settings },
    },
    shortcuts: {
      "g o": { label: "Open Overview", group: "Navigation", run: ({ open }) => open("overview") },
      "g d": { label: "Open Diet", group: "Navigation", run: ({ open }) => open("diet") },
      "g w": { label: "Open Workouts", group: "Navigation", run: ({ open }) => open("workouts") },
      "g b": { label: "Open Body", group: "Navigation", run: ({ open }) => open("body") },
      "g g": { label: "Open Goals", group: "Navigation", run: ({ open }) => open("goals") },
      "g c": { label: "Open Calculators", group: "Navigation", run: ({ open }) => open("calculators") },
      "g h": { label: "Open History", group: "Navigation", run: ({ open }) => open("history") },
    },
    default_page_setting: "default_page",
    exports_secrets: true,
    remote_access_reach: "its workouts, diet and body measurements",
    general_settings,
    history_hint: "Every change to a workout, program, exercise, food, recipe, diary entry or body reading is kept, to look back on or restore under History.",
  },

  desktop: {
    tray: tray_rows,
  },

  package: {
    categories: ["Utility", "Sports"],
  },

  dev: {
    seed: ({ database }) => {
      workouts_feature.methods.save_exercise(database, { name: "Back Squat", measurement: "weight", equipment: "Barbell", muscles: ["Quadriceps"], notes: "## Cue\nBrace hard." });
      workouts_feature.methods.save_program(database, { name: "Strength", notes: "Three days a week." });
      const workout = workouts_feature.methods.start_workout(database, "2026-11-10", null, "2026-11-10T08:00:00.000Z");
      workouts_feature.methods.update_workout(database, workout, { name: "Morning session", notes: "Felt **strong**." });
      const oats = diet_feature.methods.save_food(database, { name: "Rolled Oats", brand: "Quaker", serving_size: 50, serving_unit: "g", nutrients: { calories: 190 } });
      diet_feature.methods.save_recipe(database, { name: "Overnight Oats", servings: 1, serving_unit: "bowl", comment: "Prep ahead.", ingredients: [{ food_id: oats, amount: 50, unit: "g" }] });
      body_feature.methods.save_body_metric(database, { name: "Waist", kind: "length", comment: "Morning reading" });
    },
  },
});
