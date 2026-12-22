// The workouts records described as data, from which X-App makes their tables, calls and views.

// ── Imports ──────────────────────────────────────────────────────────────────

import { define_entity } from "@x-tech-laboratories/x-app/entity";

import { measurements } from "./model.ts";

// ── Exercises ────────────────────────────────────────────────────────────────

// Exercise ids are kept without a foreign key, so deleting an exercise leaves the sessions and log that used it alone.
export const exercise_entity = define_entity({
  name: "exercise",
  plural: "exercises",
  label: "Exercise",
  table: "exercises",
  fields: {
    name: { type: "text", title: true, hint: "The exercise's name, such as Back squat." },
    measurement: { type: "choice", options: measurements.map((measurement) => measurement.key), hint: "What a set records: weight, bodyweight reps, a duration or cardio." },
    equipment: { type: "text", hint: "What it is done with, such as Barbell." },
    muscles: { type: "json", hint: "The muscles it works, as a JSON list of names." },
    categories: { type: "json", hint: "Its categories, as a JSON list of ids." },
    notes: { type: "markdown", hint: "How to do it." },
    // A data URL of a small picture, or empty for none.
    picture: { type: "text", hint: "A data URL of a small picture, or empty for none." },
  },
  add_with: [],
  order: "name COLLATE NOCASE",
  // save_exercise adds and changes exercises, finding or making their categories, so only deleting is generated.
  calls: ["remove"],
  aliases: { delete_exercise: "remove" },
});

// The rest of the workouts records keep their calls in store.ts, under the rules there; the entities give their tables.

// A category sits under its parent, or at the top when that is null, ordered among its siblings by position.
export const workout_category_entity = define_entity({
  name: "workout_category",
  plural: "workout_categories",
  label: "Category",
  table: "workout_categories",
  fields: {
    parent_id: { type: "link", to: "workout_categories", nullable: true, hint: "The category it sits under, or null for the top." },
    name: { type: "text", title: true, hint: "The category's name, such as Push." },
    position: { type: "number", hint: "Its place among its siblings." },
  },
  add_with: [],
  order: "position",
  calls: [],
});

export const program_entity = define_entity({
  name: "program",
  plural: "programs",
  label: "Program",
  table: "programs",
  fields: {
    name: { type: "text", title: true, hint: "The program's name, such as 5/3/1." },
    notes: { type: "markdown", hint: "Notes on the program." },
  },
  add_with: [],
  order: "name",
  calls: ["remove"],
  aliases: { delete_program: "remove" },
});

export const program_session_entity = define_entity({
  name: "program_session",
  plural: "program_sessions",
  label: "Session",
  table: "program_sessions",
  fields: {
    program_id: { type: "link", to: "programs", on_delete: "cascade", hint: "The program it belongs to." },
    position: { type: "integer", hint: "Its place in the program." },
    name: { type: "text", title: true, hint: "The session's name, such as Day A." },
    notes: { type: "markdown", hint: "Notes on the session." },
    categories: { type: "json", hint: "Its categories, as a JSON list of ids." },
  },
  add_with: [],
  order: "position",
  calls: ["remove"],
  aliases: { delete_program_session: "remove" },
});

const progression_types = ["none", "linear", "double", "sum"];

// An exercise planned in a session, with its targets and how it progresses.
export const session_exercise_entity = define_entity({
  name: "session_exercise",
  plural: "session_exercises",
  label: "Planned exercise",
  table: "session_exercises",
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
  add_with: [],
  order: "position",
  calls: [],
});

export const workout_entity = define_entity({
  name: "workout",
  plural: "workouts",
  label: "Workout",
  table: "workouts",
  fields: {
    date: { type: "date", hint: "The day it was done." },
    name: { type: "text", title: true, default: "Workout", hint: "The workout's name." },
    session_id: { type: "link", to: "program_sessions", default: "", hint: "The session it followed, or empty." },
    started_at: { type: "text", hint: "When it started, as an ISO time, or empty." },
    finished_at: { type: "text", hint: "When it finished, as an ISO time, or empty." },
    notes: { type: "markdown", hint: "Notes on the workout." },
  },
  add_with: [],
  order: "date",
  calls: ["remove"],
  aliases: { delete_workout: "remove" },
});

// An exercise done in a workout, with the targets it was given.
export const workout_exercise_entity = define_entity({
  name: "workout_exercise",
  plural: "workout_exercises",
  label: "Logged exercise",
  table: "workout_exercises",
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
  add_with: [],
  order: "position",
  calls: ["remove"],
  aliases: { delete_workout_exercise: "remove" },
});

export const workout_set_entity = define_entity({
  name: "workout_set",
  plural: "workout_sets",
  label: "Set",
  table: "workout_sets",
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
  add_with: [],
  order: "position",
  calls: ["remove"],
  aliases: { delete_workout_set: "remove" },
});
