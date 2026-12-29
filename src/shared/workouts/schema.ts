// The workouts tables, from which drizzle-kit writes the migrations and the store reads its row types.

// ── Imports ──────────────────────────────────────────────────────────────────

import { index } from "@x-tech-laboratories/x-app/drizzle";
import { drizzle_table } from "@x-tech-laboratories/x-app/entity_drizzle";

import { records } from "../../records.ts";

// ── Tables ───────────────────────────────────────────────────────────────────

// Exercise ids are kept without a foreign key, so deleting an exercise leaves the sessions and log that used it alone.

export const workout_categories = drizzle_table({ table: records.workout_category.table, fields: records.workout_category.fields });

export const exercises = drizzle_table({ table: records.exercise.table, fields: records.exercise.fields });

export const programs = drizzle_table({ table: records.program.table, fields: records.program.fields });

export const program_sessions = drizzle_table({ table: records.program_session.table, fields: records.program_session.fields }, {
  references: { program_id: () => programs.id },
  extra: (table) => [index("program_sessions_by_program").on(table.program_id)],
});

export const session_exercises = drizzle_table({ table: records.session_exercise.table, fields: records.session_exercise.fields }, {
  references: { session_id: () => program_sessions.id },
  extra: (table) => [index("session_exercises_by_session").on(table.session_id)],
});

export const workouts = drizzle_table({ table: records.workout.table, fields: records.workout.fields }, { extra: (table) => [index("workouts_by_date").on(table.date)] });

export const workout_exercises = drizzle_table({ table: records.workout_exercise.table, fields: records.workout_exercise.fields }, {
  references: { workout_id: () => workouts.id },
  extra: (table) => [index("workout_exercises_by_workout").on(table.workout_id)],
});

export const workout_sets = drizzle_table({ table: records.workout_set.table, fields: records.workout_set.fields }, {
  references: { workout_exercise_id: () => workout_exercises.id },
  extra: (table) => [index("workout_sets_by_entry").on(table.workout_exercise_id)],
});

// Parents first, as sync applies them.
export const workout_tables = [workout_categories, exercises, programs, program_sessions, session_exercises, workouts, workout_exercises, workout_sets];
