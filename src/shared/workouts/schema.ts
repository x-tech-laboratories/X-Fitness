// The workouts tables, from which drizzle-kit writes the migrations and the store reads its row types.

// ── Imports ──────────────────────────────────────────────────────────────────

import { index } from "@x-tech-laboratories/x-app/drizzle";
import { drizzle_table } from "@x-tech-laboratories/x-app/entity_drizzle";

import {
  exercise_entity,
  program_entity,
  program_session_entity,
  session_exercise_entity,
  workout_category_entity,
  workout_entity,
  workout_exercise_entity,
  workout_set_entity,
} from "./entities.ts";

// ── Tables ───────────────────────────────────────────────────────────────────

// Exercise ids are kept without a foreign key, so deleting an exercise leaves the sessions and log that used it alone.

export const workout_categories = drizzle_table(workout_category_entity);

export const exercises = drizzle_table(exercise_entity);

export const programs = drizzle_table(program_entity);

export const program_sessions = drizzle_table(program_session_entity, {
  references: { program_id: () => programs.id },
  extra: (table) => [index("program_sessions_by_program").on(table.program_id)],
});

export const session_exercises = drizzle_table(session_exercise_entity, {
  references: { session_id: () => program_sessions.id },
  extra: (table) => [index("session_exercises_by_session").on(table.session_id)],
});

export const workouts = drizzle_table(workout_entity, { extra: (table) => [index("workouts_by_date").on(table.date)] });

export const workout_exercises = drizzle_table(workout_exercise_entity, {
  references: { workout_id: () => workouts.id },
  extra: (table) => [index("workout_exercises_by_workout").on(table.workout_id)],
});

export const workout_sets = drizzle_table(workout_set_entity, {
  references: { workout_exercise_id: () => workout_exercises.id },
  extra: (table) => [index("workout_sets_by_entry").on(table.workout_exercise_id)],
});

// Parents first, as sync applies them.
export const workout_tables = [workout_categories, exercises, programs, program_sessions, session_exercises, workouts, workout_exercises, workout_sets];
