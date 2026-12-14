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
