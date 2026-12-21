// Liftosaur's JSON backup and history CSV as a built-in import plugin: read_liftosaur_export reads the file, and the
// rows it gives the workouts catalogue keep Liftosaur's own ids, so importing the same file again adds nothing. An
// exercise already kept under the same name is used rather than added twice.

// ── Imports ──────────────────────────────────────────────────────────────────

import type { CatalogueRow, CatalogueTables } from "@x-tech-laboratories/x-app/catalogues";
import { define_transfer_plugin } from "@x-tech-laboratories/x-app/transfer_plugins";

import { read_liftosaur_export } from "./liftosaur.ts";
import type { WorkoutsDocument } from "./model.ts";

// ── Rows ─────────────────────────────────────────────────────────────────────

const name_key = (name: unknown): string => String(name ?? "").trim().toLowerCase();

// The workouts catalogue's rows for a Liftosaur document, given the exercises kept now.
export function liftosaur_rows(document: WorkoutsDocument, kept_exercises: readonly CatalogueRow[]): CatalogueTables {
  const kept_by_name = new Map(kept_exercises.map((exercise) => [name_key(exercise.name), String(exercise.id)]));
  const exercise_ids = new Map<string, string>();
  const exercises: CatalogueRow[] = [];
  for (const exercise of document.exercises) {
    const kept_id = kept_by_name.get(name_key(exercise.name));
    exercise_ids.set(exercise.id, kept_id ?? exercise.id);
    if (kept_id) continue;
    exercises.push({ id: exercise.id, name: exercise.name, measurement: exercise.measurement, equipment: exercise.equipment, muscles: JSON.stringify(exercise.muscles), categories: "[]", notes: exercise.notes });
  }
  const workouts: CatalogueRow[] = [];
  const entries: CatalogueRow[] = [];
  const sets: CatalogueRow[] = [];
  for (const workout of document.workouts) {
    workouts.push({ id: workout.id, date: workout.date, name: workout.name, session_id: workout.session_id, started_at: workout.started_at, finished_at: workout.finished_at, notes: workout.notes });
    workout.entries.forEach((entry, position) => {
      entries.push({
        id: entry.id, workout_id: workout.id, exercise_id: exercise_ids.get(entry.exercise_id) ?? entry.exercise_id, session_entry_id: entry.session_entry_id, position, notes: entry.notes,
        target_sets: entry.target.sets, target_reps: entry.target.reps, target_weight_kg: entry.target.weight, target_duration_s: entry.target.duration, target_distance_km: entry.target.distance, target_rest_s: entry.target.rest,
      });
      entry.sets.forEach((set, set_position) => sets.push({ id: set.id, workout_exercise_id: entry.id, position: set_position, reps: set.reps, weight_kg: set.weight, duration_s: set.duration, distance_km: set.distance, rpe: set.rpe, warmup: set.warmup ? 1 : 0 }));
    });
  }
  return { exercises, workouts, workout_exercises: entries, workout_sets: sets };
}

// ── Plugin ───────────────────────────────────────────────────────────────────

export const liftosaur_plugin = define_transfer_plugin({
  id: "x-fitness.liftosaur",
  name: "Liftosaur",
  version: "1.0.0",
  kind: "import",
  description: "Imports workouts from Liftosaur's JSON backup or its history CSV.",
  start(context) {
    context.provide("import_format", "liftosaur", {
      catalogue: "workouts",
      label: "Liftosaur",
      description: 'Workouts from Liftosaur\'s "Export data to file" backup or its history CSV; importing again adds only what is new.',
      extensions: ["json", "csv"],
      media_type: "application/json",
      read: (file, format_context) => {
        const text = typeof file === "string" ? file : new TextDecoder().decode(file);
        return liftosaur_rows(read_liftosaur_export(text).document, format_context.kept?.().exercises ?? []);
      },
    });
  },
});
