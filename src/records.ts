// Every ID-keyed record X-Fitness keeps, declared once as plain data for X-App's manifest: its table, fields,
// cascading parts, indexes, generated remove calls and legacy aliases.

// ── Imports ──────────────────────────────────────────────────────────────────

import { define_entities } from "@x-tech-laboratories/x-app";
import type { Snapshot } from "@x-tech-laboratories/x-app/app/item_history";
import { define_entity } from "@x-tech-laboratories/x-app/entity";

import { nutrient_keys, nutrients, type NutrientKey } from "./shared/diet/model.ts";
import { measurements } from "./shared/workouts/model.ts";

// ── Shared helpers ───────────────────────────────────────────────────────────

const first = (snapshot: Snapshot, table: string) => snapshot[table]?.[0];
const plural_count = (snapshot: Snapshot, table: string, word: string) => {
  const total = snapshot[table]?.length ?? 0;
  return `${total} ${word}${total === 1 ? "" : "s"}`;
};

// ── Shared field sets ────────────────────────────────────────────────────────

const nutrient_fields = Object.fromEntries(
  nutrient_keys.map((key) => [key, { type: "number", hint: `${nutrients.find((nutrient) => nutrient.key === key)?.label ?? key} in one serving.` }]),
) as Record<NutrientKey, { type: "number"; hint: string }>;

const progression_types = ["none", "linear", "double", "sum"] as const;

// ── Records ──────────────────────────────────────────────────────────────────

export const records = define_entities({
  // ── Workouts ──

  workout_category: {
    label: "Category",
    plural: "workout_categories",
    table: "workout_categories",
    fields: {
      parent_id: { type: "link", to: "workout_categories", nullable: true, hint: "The category it sits under, or null for the top." },
      name: { type: "text", title: true, hint: "The category's name, such as Push." },
      position: { type: "number", hint: "Its place among its siblings." },
    },
    add_with: [],
    order: "position",
    calls: [],
    history: false,
    item: false,
  },

  exercise: {
    label: "Exercise",
    table: "exercises",
    body: "notes",
    fields: {
      name: { type: "text", title: true, hint: "The exercise's name, such as Back squat." },
      measurement: { type: "choice", options: measurements.map((measurement) => measurement.key), hint: "What a set records: weight, bodyweight reps, a duration or cardio." },
      equipment: { type: "text", hint: "What it is done with, such as Barbell." },
      muscles: { type: "json", hint: "The muscles it works, as a JSON list of names." },
      categories: { type: "json", hint: "Its categories, as a JSON list of ids." },
      notes: { type: "markdown", hint: "How to do it." },
      picture: { type: "text", synced_file: true, hint: "A synced file hash or data URL of a small picture, or empty for none." },
    },
    add_with: [],
    order: "name COLLATE NOCASE",
    calls: ["list", "remove"],
    aliases: { delete_exercise: "remove" },
    history_name_of: (snapshot) => String(first(snapshot, "exercises")?.name ?? "Exercise"),
    history_summary: (snapshot) => String(first(snapshot, "exercises")?.measurement ?? ""),
  },

  program: {
    label: "Program",
    table: "programs",
    body: "notes",
    fields: {
      name: { type: "text", title: true, hint: "The program's name, such as 5/3/1." },
      notes: { type: "markdown", hint: "Notes on the program." },
    },
    add_with: [],
    order: "name",
    calls: ["list", "remove"],
    aliases: { delete_program: "remove" },
    history_name_of: (snapshot) => String(first(snapshot, "programs")?.name ?? "Program"),
    history_summary: (snapshot) => `${plural_count(snapshot, "program_sessions", "session")}, ${plural_count(snapshot, "session_exercises", "exercise")}`,
  },

  program_session: {
    label: "Session",
    table: "program_sessions",
    part_of: "program_id",
    fields: {
      program_id: { type: "link", to: "programs", on_delete: "cascade", hint: "The program it belongs to." },
      position: { type: "integer", hint: "Its place in the program." },
      name: { type: "text", title: true, hint: "The session's name, such as Day A." },
      notes: { type: "markdown", hint: "Notes on the session." },
      categories: { type: "json", hint: "Its categories, as a JSON list of ids." },
    },
    add_with: ["program_id"],
    order: "position",
    calls: ["remove"],
    aliases: { delete_program_session: "remove" },
    indexes: { program_sessions_by_program: ["program_id"] },
  },

  session_exercise: {
    label: "Planned exercise",
    table: "session_exercises",
    part_of: "session_id",
    fields: {
      session_id: { type: "link", to: "program_sessions", on_delete: "cascade", hint: "The session it is planned in." },
      exercise_id: { type: "link", to: "exercises", default: "", hint: "The exercise." },
      position: { type: "integer", hint: "Its place in the session." },
      sets: { type: "number", default: 3, hint: "Target sets." },
      warmup_sets: { type: "number", hint: "Planned warm-up sets before the working sets." },
      reps: { type: "number", hint: "Target reps." },
      weight_kg: { type: "number", hint: "Target weight in kg." },
      duration_s: { type: "number", hint: "Target duration in seconds." },
      distance_km: { type: "number", hint: "Target distance in km." },
      rest_s: { type: "number", hint: "Rest between sets in seconds." },
      notes: { type: "markdown", hint: "Notes on it." },
      progression_type: { type: "choice", options: progression_types, hint: "How it progresses: none, linear, double or sum." },
      increment: { type: "number", hint: "How much it goes up after enough successes." },
      increment_percent: { type: "boolean", hint: "Whether the increment is a percentage." },
      successes: { type: "number", default: 1, hint: "Successes needed before it goes up." },
      success_counter: { type: "number", hint: "Successes so far." },
      decrement: { type: "number", hint: "How much it goes down after enough failures." },
      decrement_percent: { type: "boolean", hint: "Whether the decrement is a percentage." },
      failures: { type: "number", default: 1, hint: "Failures needed before it goes down." },
      failure_counter: { type: "number", hint: "Failures so far." },
      min_reps: { type: "number", hint: "Double progression's lowest reps." },
      max_reps: { type: "number", hint: "Double progression's highest reps." },
      reps_threshold: { type: "number", hint: "Sum progression's total reps to reach." },
    },
    add_with: ["session_id"],
    order: "position",
    calls: [],
    indexes: { session_exercises_by_session: ["session_id"] },
  },

  workout: {
    label: "Workout",
    table: "workouts",
    body: "notes",
    fields: {
      date: { type: "date", hint: "The day it was done." },
      name: { type: "text", title: true, default: "Workout", hint: "The workout's name." },
      session_id: { type: "link", to: "program_sessions", default: "", hint: "The session it followed, or empty." },
      started_at: { type: "text", hint: "When it started, as an ISO time, or empty." },
      finished_at: { type: "text", hint: "When it finished, as an ISO time, or empty." },
      notes: { type: "markdown", hint: "Notes on the workout." },
    },
    add_with: ["date"],
    order: "date",
    calls: ["remove"],
    aliases: { delete_workout: "remove" },
    indexes: { workouts_by_date: ["date"] },
    history_name_of: (snapshot) => `${String(first(snapshot, "workouts")?.name || "Workout")} on ${String(first(snapshot, "workouts")?.date ?? "")}`.trim(),
    history_summary: (snapshot) => `${plural_count(snapshot, "workout_exercises", "exercise")}, ${plural_count(snapshot, "workout_sets", "set")}`,
  },

  workout_exercise: {
    label: "Logged exercise",
    table: "workout_exercises",
    part_of: "workout_id",
    fields: {
      workout_id: { type: "link", to: "workouts", on_delete: "cascade", hint: "The workout it was done in." },
      exercise_id: { type: "link", to: "exercises", default: "", hint: "The exercise." },
      session_entry_id: { type: "link", to: "session_exercises", default: "", hint: "The planned exercise it followed, or empty." },
      position: { type: "integer", hint: "Its place in the workout." },
      notes: { type: "markdown", hint: "Notes on it." },
      target_sets: { type: "number", hint: "Target sets." },
      target_reps: { type: "number", hint: "Target reps." },
      target_weight_kg: { type: "number", hint: "Target weight in kg." },
      target_duration_s: { type: "number", hint: "Target duration in seconds." },
      target_distance_km: { type: "number", hint: "Target distance in km." },
      target_rest_s: { type: "number", hint: "Rest between sets in seconds." },
    },
    add_with: ["workout_id"],
    order: "position",
    calls: ["remove"],
    aliases: { delete_workout_exercise: "remove" },
    indexes: { workout_exercises_by_workout: ["workout_id"] },
  },

  workout_set: {
    label: "Set",
    table: "workout_sets",
    part_of: "workout_exercise_id",
    fields: {
      workout_exercise_id: { type: "link", to: "workout_exercises", on_delete: "cascade", hint: "The logged exercise it belongs to." },
      position: { type: "integer", hint: "Its place among the sets." },
      reps: { type: "number", hint: "Reps done." },
      weight_kg: { type: "number", hint: "Weight in kg." },
      duration_s: { type: "number", hint: "Duration in seconds." },
      distance_km: { type: "number", hint: "Distance in km." },
      rpe: { type: "number", hint: "How hard it felt, 1 to 10, or 0." },
      warmup: { type: "boolean", hint: "Whether this set is a warm-up set." },
    },
    add_with: ["workout_exercise_id"],
    order: "position",
    calls: ["remove"],
    aliases: { delete_workout_set: "remove" },
    indexes: { workout_sets_by_entry: ["workout_exercise_id"] },
  },

  // ── Diet ──

  diet_category: {
    label: "Category",
    plural: "diet_categories",
    table: "diet_categories",
    fields: {
      parent_id: { type: "link", to: "diet_categories", nullable: true, hint: "The category it sits under, or null for the top." },
      name: { type: "text", title: true, hint: "The category's name, such as Breakfast." },
      position: { type: "number", hint: "Its place among its siblings." },
    },
    add_with: [],
    order: "position",
    calls: [],
    history: false,
    item: false,
  },

  food: {
    label: "Food",
    table: "diet_foods",
    fields: {
      name: { type: "text", required: true, title: true, hint: "The food's name, such as Rolled oats." },
      brand: { type: "text", hint: "Who makes it, or empty." },
      comment: { type: "text", hint: "A note on the food." },
      serving_size: { type: "number", default: 100, hint: "How much one serving is, in its serving unit." },
      serving_unit: { type: "text", default: "g", hint: "The unit a serving is measured in, such as g." },
      portions: { type: "json", hint: "Other portions it is measured in, as a JSON list." },
      categories: { type: "json", hint: "Its categories, as a JSON list of ids." },
      ...nutrient_fields,
    },
    add_with: ["name"],
    order: "name COLLATE NOCASE",
    calls: ["list", "remove"],
    aliases: { delete_food: "remove" },
    history_name_of: (snapshot) => String(first(snapshot, "diet_foods")?.name ?? "Food"),
    history_summary: (snapshot) => String(first(snapshot, "diet_foods")?.brand ?? ""),
  },

  recipe: {
    label: "Recipe",
    table: "diet_recipes",
    fields: {
      name: { type: "text", required: true, title: true, hint: "The recipe's name, such as Overnight oats." },
      comment: { type: "text", hint: "A note on the recipe." },
      servings: { type: "number", default: 1, hint: "How many servings it makes." },
      serving_unit: { type: "text", default: "serving", hint: "What one serving is called." },
      categories: { type: "json", hint: "Its categories, as a JSON list of ids." },
    },
    add_with: ["name"],
    order: "name COLLATE NOCASE",
    calls: ["list", "remove"],
    aliases: { delete_recipe: "remove" },
    history_name_of: (snapshot) => String(first(snapshot, "diet_recipes")?.name ?? "Recipe"),
    history_summary: (snapshot) => plural_count(snapshot, "diet_ingredients", "ingredient"),
  },

  ingredient: {
    label: "Ingredient",
    table: "diet_ingredients",
    part_of: "recipe_id",
    fields: {
      recipe_id: { type: "link", to: "diet_recipes", on_delete: "cascade", hint: "The recipe it is in." },
      food_id: { type: "link", to: "diet_foods", hint: "The food it is." },
      amount: { type: "number", required: true, hint: "How much of the food, in its unit." },
      unit: { type: "text", hint: "The unit the amount is in, or empty for servings." },
      position: { type: "integer", hint: "Its place in the recipe." },
    },
    add_with: ["recipe_id", "food_id", "amount"],
    order: "position",
    calls: [],
    indexes: { diet_ingredients_recipe: ["recipe_id"] },
  },

  diary: {
    label: "Diary entry",
    plural: "diary_entries",
    table: "diet_diary",
    fields: {
      date: { type: "date", hint: "The day it was eaten." },
      kind: { type: "choice", options: ["food", "recipe"], required: true, hint: "Whether it is a food or a recipe." },
      ref_id: { type: "text", required: true, hint: "The food's or recipe's id." },
      amount: { type: "number", required: true, hint: "How much was eaten, in its unit." },
      unit: { type: "text", hint: "The unit the amount is in, or empty for servings." },
      logged_at: { type: "text", required: true, hint: "When it was logged, as an ISO time." },
      meal: { type: "text", hint: "The meal it was part of, or empty." },
    },
    add_with: ["date", "kind", "ref_id", "amount", "logged_at"],
    order: "logged_at",
    calls: [],
    aliases: { remove_diary_entry: "remove" },
    indexes: { diet_diary_date: ["date"] },
    item: false,
    history_name_of: (snapshot) => `Diary entry on ${String(first(snapshot, "diet_diary")?.date ?? "")}`.trim(),
    history_summary: (snapshot) => {
      const entry = first(snapshot, "diet_diary");
      if (!entry) return "";
      const amount = Number(entry.amount);
      return `${amount} ${String(entry.unit || (amount === 1 ? "serving" : "servings"))} of a ${String(entry.kind)}`;
    },
  },

  grocery_item: {
    label: "Grocery item",
    table: "diet_grocery",
    fields: {
      food_id: { type: "link", to: "diet_foods", hint: "The food to buy." },
      brand: { type: "text", hint: "The brand wanted, or empty." },
      amount: { type: "number", default: 1, hint: "How much to buy, in its unit." },
      unit: { type: "text", hint: "The unit the amount is in." },
      comment: { type: "text", hint: "A note on the item." },
      done: { type: "boolean", hint: "Whether it has been bought." },
      added_at: { type: "text", required: true, hint: "When it was added, as an ISO time." },
    },
    add_with: ["food_id", "added_at"],
    order: "added_at",
    calls: ["list", "remove"],
    history: false,
    item: false,
  },

  // ── Body ──

  metric: {
    label: "Body metric",
    plural: "body_metrics",
    table: "body_metrics",
    fields: {
      name: { type: "text", required: true, title: true, hint: "The metric's name, such as Waist." },
      kind: { type: "choice", options: ["weight", "length", "percent", "custom"], required: true, hint: "What it measures: weight is kept in kg, length in cm." },
      unit: { type: "text", hint: "The unit of a custom metric." },
      comment: { type: "text", hint: "A note on the metric." },
      position: { type: "integer", hint: "Its place in the list of metrics." },
      role: { type: "text", hint: "What the metric stands for, such as waist, or empty." },
    },
    add_with: ["name", "kind"],
    order: "position",
    calls: [],
    history_name_of: (snapshot) => String(first(snapshot, "body_metrics")?.name ?? "Metric"),
    history_summary: (snapshot) => String(first(snapshot, "body_metrics")?.kind ?? ""),
  },

  body_photo: {
    label: "Progress photo",
    table: "body_photos",
    fields: {
      date: { type: "date", hint: "The day it was taken." },
      pose: { type: "text", hint: "front, side, back, or empty for any other." },
      comment: { type: "text", hint: "A note on the photo." },
      picture: { type: "text", required: true, synced_file: true, hint: "The picture, as a synced file hash or data URL." },
      thumbnail: { type: "text", synced_file: true, hint: "A small copy of the picture, as a synced file hash or data URL." },
    },
    add_with: ["date", "picture"],
    order: "date",
    calls: ["remove"],
    aliases: { delete_body_photo: "remove" },
    indexes: { body_photos_by_date: ["date"] },
    item: false,
    history_name_of: (snapshot) => `Photo on ${String(first(snapshot, "body_photos")?.date ?? "")}`.trim(),
    history_summary: (snapshot) => String(first(snapshot, "body_photos")?.pose || "other"),
  },
});

// Entity views (columns and wording) derived directly from the manifest records above, safe to import from web views.
export const exercise_entity = define_entity({ name: "exercise", plural: "exercises", ...records.exercise });
export const food_entity = define_entity({ name: "food", plural: "foods", ...records.food });
export const recipe_entity = define_entity({ name: "recipe", plural: "recipes", ...records.recipe });
export const grocery_item_entity = define_entity({ name: "grocery_item", plural: "grocery_items", ...records.grocery_item });
