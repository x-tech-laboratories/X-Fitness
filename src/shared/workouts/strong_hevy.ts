// Strong (https://strong.app) and Hevy (https://hevyapp.com) workout-log CSV exports read into workouts, one row per
// set. Ids come from the data, so importing a newer export adds only what is new.

// ── Imports ──────────────────────────────────────────────────────────────────

import { parse_csv } from "@x-tech-laboratories/x-app/csv";
import { to_stored } from "@x-tech-laboratories/x-app/units";

import type { Exercise, LoggedSet, Measurement, Workout, WorkoutsDocument } from "./model.ts";

// ── Shared helpers ───────────────────────────────────────────────────────────

export interface WorkoutCsvSummary {
  exercises: number;
  workouts: number;
  sets: number;
  warmup_sets: number;
  skipped_rows: number;
}

function slug(value: unknown): string {
  return String(value).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
}

function to_number(value: string): number {
  const trimmed = value.trim();
  if (!trimmed) return 0;
  const number = Number(trimmed);
  return Number.isFinite(number) && number > 0 ? number : 0;
}

// Strong and Hevy name equipment in trailing parentheses, such as "Bench Press (Barbell)".
function equipment_from_name(name: string): string {
  const match = /\(([^()]+)\)\s*$/.exec(name);
  if (!match) return "";
  const label = match[1]!.trim();
  return /^bodyweight$/i.test(label) ? "" : label;
}

// Strong exports semicolon-delimited CSV in some European locales; parse those without breaking quoted values.
function parse_delimited(text: string): string[][] {
  const first_line = text.split(/\r?\n/, 1)[0] ?? "";
  if (first_line.includes(";") && !first_line.includes(",")) {
    return parse_semicolon_csv(text);
  }
  return parse_csv(text);
}

function parse_semicolon_csv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const ch = text[index]!;
    if (quoted) {
      if (ch === '"' && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (ch === '"') {
        quoted = false;
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"' && field === "") {
      quoted = true;
    } else if (ch === ";") {
      row.push(field);
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (ch !== "\r") {
      field += ch;
    }
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

interface TrackedExercise {
  id: string;
  name: string;
  equipment: string;
  has_weight: boolean;
  has_distance: boolean;
  has_duration: boolean;
  has_reps: boolean;
}

interface Gathering {
  prefix: string;
  exercises: Map<string, TrackedExercise>;
  summary: WorkoutCsvSummary;
}

function new_gathering(prefix: string): Gathering {
  return { prefix, exercises: new Map(), summary: { exercises: 0, workouts: 0, sets: 0, warmup_sets: 0, skipped_rows: 0 } };
}

function upsert_exercise(gathering: Gathering, name: string, set: Omit<LoggedSet, "id">): string {
  const id = `${gathering.prefix}-${slug(name)}`;
  const existing = gathering.exercises.get(id);
  gathering.exercises.set(id, {
    id,
    name: existing?.name || name,
    equipment: existing?.equipment || equipment_from_name(name),
    has_weight: (existing?.has_weight ?? false) || set.weight > 0,
    has_distance: (existing?.has_distance ?? false) || set.distance > 0,
    has_duration: (existing?.has_duration ?? false) || set.duration > 0,
    has_reps: (existing?.has_reps ?? false) || set.reps > 0,
  });
  return id;
}

function measurement_of(tracked: TrackedExercise): Measurement {
  if (tracked.has_distance) return "cardio";
  if (tracked.has_weight) return "weight";
  if (tracked.has_duration && !tracked.has_reps) return "duration";
  return "bodyweight";
}

function push_set(workout: Workout, exercise_id: string, set: Omit<LoggedSet, "id">, notes: string): void {
  let entry = workout.entries.find((candidate) => candidate.exercise_id === exercise_id);
  if (!entry) {
    entry = {
      id: `${workout.id}-${exercise_id}`,
      exercise_id,
      session_entry_id: "",
      target: { sets: 0, reps: 0, weight: 0, duration: 0, distance: 0, rest: 0 },
      notes,
      sets: [],
    };
    workout.entries.push(entry);
  }
  if (notes && !entry.notes) entry.notes = notes;
  entry.sets.push({ id: `${entry.id}-${entry.sets.length + 1}`, ...set });
}

function finish(gathering: Gathering, workouts: Workout[]): { document: WorkoutsDocument; summary: WorkoutCsvSummary } {
  const exercises: Exercise[] = [...gathering.exercises.values()].map((tracked) => ({
    id: tracked.id,
    name: tracked.name,
    measurement: measurement_of(tracked),
    equipment: tracked.equipment,
    muscles: [],
    categories: [],
    notes: "",
  }));
  const kept = workouts.filter((workout) => workout.entries.length > 0);
  return {
    document: { categories: [], exercises, programs: [], workouts: kept },
    summary: { ...gathering.summary, exercises: exercises.length, workouts: kept.length },
  };
}

function parse_timestamp(raw: string): { date: string; iso: string; ms: number } | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  // Strong: "2026-08-01 09:00:00" or ISO "2026-08-01T09:00:00Z".
  const iso_match = /^(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}:\d{2}(?::\d{2})?(?:\.\d+)?)(Z|[+-]\d{2}:?\d{2})?)?$/.exec(trimmed);
  if (iso_match) {
    const [, day, time = "00:00:00", zone = "Z"] = iso_match;
    const normalized = `${day}T${time.length === 5 ? `${time}:00` : time}${zone}`;
    const parsed = new Date(normalized);
    if (!Number.isNaN(parsed.getTime())) return { date: day!, iso: parsed.toISOString(), ms: parsed.getTime() };
  }
  // Hevy: "1 Aug 2026, 09:00" or "24 Jul 2024, 18:30".
  const hevy_match = /^(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4}),?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(trimmed);
  if (hevy_match) {
    const [, day_num, month_name, year, hour, minute, second = "00"] = hevy_match;
    const parsed = new Date(`${month_name} ${day_num}, ${year} ${hour!.padStart(2, "0")}:${minute}:${second} UTC`);
    if (!Number.isNaN(parsed.getTime())) return { date: parsed.toISOString().slice(0, 10), iso: parsed.toISOString(), ms: parsed.getTime() };
  }
  const fallback = new Date(trimmed);
  if (Number.isNaN(fallback.getTime())) return null;
  return { date: fallback.toISOString().slice(0, 10), iso: fallback.toISOString(), ms: fallback.getTime() };
}

// Strong durations like "1h 15m", "45m", "3600s" or "01:15:00" in seconds.
function parse_duration_seconds(raw: string): number {
  const trimmed = raw.trim();
  if (!trimmed) return 0;
  const clock = /^(\d+):(\d{2})(?::(\d{2}))?$/.exec(trimmed);
  if (clock) {
    const a = Number(clock[1]);
    const b = Number(clock[2]);
    const c = clock[3] !== undefined ? Number(clock[3]) : null;
    return c !== null ? a * 3600 + b * 60 + c : a * 60 + b;
  }
  let total = 0;
  let matched = false;
  for (const part of trimmed.matchAll(/(\d+(?:\.\d+)?)\s*(h|hr|hrs|hour|hours|m|min|mins|minute|minutes|s|sec|secs|second|seconds)\b/gi)) {
    matched = true;
    const amount = Number(part[1]);
    const unit = part[2]!.toLowerCase();
    if (unit.startsWith("h")) total += amount * 3600;
    else if (unit.startsWith("m")) total += amount * 60;
    else total += amount;
  }
  return matched ? Math.round(total) : Math.round(to_number(trimmed));
}

function weight_to_kg(value: number, unit: string): number {
  if (value <= 0) return 0;
  return /^lb/i.test(unit.trim()) ? to_stored(value, "lb") : value;
}

function distance_to_km(value: number, unit: string): number {
  if (value <= 0) return 0;
  const cleaned = unit.trim().toLowerCase();
  if (cleaned === "mi" || cleaned === "mile" || cleaned === "miles") return to_stored(value, "mi");
  if (cleaned === "m" || cleaned === "meter" || cleaned === "meters" || cleaned === "metre" || cleaned === "metres") return value / 1000;
  return value;
}

// ── Strong CSV ───────────────────────────────────────────────────────────────

// Strong headers vary by version and locale: Weight / Weight (kg) / Weight (lbs), Distance / Distance (km) / Distance (mi).
function find_column(header: string[], matcher: (name: string) => boolean): { index: number; header: string } {
  const index = header.findIndex((column) => matcher(column.trim()));
  return { index, header: index >= 0 ? header[index]!.trim() : "" };
}

function unit_in_header(header_name: string): string {
  const match = /\(([^()]+)\)\s*$/.exec(header_name);
  return match ? match[1]!.trim() : "";
}

export function read_strong_export(text: string): { document: WorkoutsDocument; summary: WorkoutCsvSummary } {
  const content = text.trim();
  if (!content) throw new Error("The file is empty.");
  const rows = parse_delimited(content);
  const header = rows[0] ?? [];
  const date_col = find_column(header, (name) => /^date$/i.test(name));
  const exercise_col = find_column(header, (name) => /^exercise name$/i.test(name));
  if (date_col.index < 0 || exercise_col.index < 0) {
    throw new Error("That CSV doesn't look like a Strong workout export.");
  }

  const workout_name_col = find_column(header, (name) => /^workout name$/i.test(name));
  const duration_col = find_column(header, (name) => /^duration$/i.test(name));
  const set_order_col = find_column(header, (name) => /^set order$/i.test(name));
  const weight_col = find_column(header, (name) => /^weight(?:\s*\([^)]+\))?$/i.test(name));
  const weight_unit_col = find_column(header, (name) => /^weight unit$/i.test(name));
  const reps_col = find_column(header, (name) => /^reps$/i.test(name));
  const distance_col = find_column(header, (name) => /^distance(?:\s*\([^)]+\))?$/i.test(name));
  const distance_unit_col = find_column(header, (name) => /^distance unit$/i.test(name));
  const seconds_col = find_column(header, (name) => /^seconds$/i.test(name));
  const notes_col = find_column(header, (name) => /^notes$/i.test(name));
  const workout_notes_col = find_column(header, (name) => /^workout notes$/i.test(name));
  const rpe_col = find_column(header, (name) => /^rpe$/i.test(name));

  const header_weight_unit = unit_in_header(weight_col.header);
  const header_distance_unit = unit_in_header(distance_col.header);
  const read = (row: string[], col: { index: number }) => (col.index >= 0 ? (row[col.index] ?? "") : "");

  const gathering = new_gathering("str");
  const by_key = new Map<string, Workout>();

  for (const row of rows.slice(1)) {
    const raw_date = read(row, date_col).trim();
    const exercise_name = read(row, exercise_col).trim();
    const parsed = parse_timestamp(raw_date);
    if (!parsed || !exercise_name) {
      gathering.summary.skipped_rows += 1;
      continue;
    }

    const set_order = read(row, set_order_col).trim();
    if (/^(?:w|warmup)$/i.test(set_order)) {
      gathering.summary.warmup_sets += 1;
      continue;
    }
    if (/^(?:rest timer|note)$/i.test(set_order)) {
      gathering.summary.skipped_rows += 1;
      continue;
    }

    const weight_unit = read(row, weight_unit_col).trim() || header_weight_unit || "kg";
    const distance_unit = read(row, distance_unit_col).trim() || header_distance_unit || "km";
    const set: Omit<LoggedSet, "id"> = {
      reps: to_number(read(row, reps_col)),
      weight: weight_to_kg(to_number(read(row, weight_col)), weight_unit),
      duration: to_number(read(row, seconds_col)),
      distance: distance_to_km(to_number(read(row, distance_col)), distance_unit),
      rpe: to_number(read(row, rpe_col)),
    };

    const exercise_id = upsert_exercise(gathering, exercise_name, set);
    const workout_name = read(row, workout_name_col).trim() || "Workout";
    const workout_notes = read(row, workout_notes_col).trim();
    const key = `${raw_date}\n${workout_name}`;
    let workout = by_key.get(key);
    if (!workout) {
      const length_s = parse_duration_seconds(read(row, duration_col));
      workout = {
        id: `str-${slug(raw_date)}`,
        date: parsed.date,
        name: workout_name,
        session_id: "",
        started_at: parsed.iso,
        finished_at: length_s > 0 ? new Date(parsed.ms + length_s * 1000).toISOString() : "",
        notes: workout_notes,
        entries: [],
      };
      by_key.set(key, workout);
    } else if (workout_notes && !workout.notes) {
      workout.notes = workout_notes;
    }

    push_set(workout, exercise_id, set, read(row, notes_col).trim());
    gathering.summary.sets += 1;
  }

  return finish(gathering, [...by_key.values()]);
}

// ── Hevy CSV ─────────────────────────────────────────────────────────────────

export function read_hevy_export(text: string): { document: WorkoutsDocument; summary: WorkoutCsvSummary } {
  const content = text.trim();
  if (!content) throw new Error("The file is empty.");
  const rows = parse_delimited(content);
  const header = rows[0] ?? [];
  const start_col = find_column(header, (name) => /^start_time$/i.test(name));
  const exercise_col = find_column(header, (name) => /^exercise_title$/i.test(name));
  if (start_col.index < 0 || exercise_col.index < 0) {
    throw new Error("That CSV doesn't look like a Hevy workout export.");
  }

  const title_col = find_column(header, (name) => /^title$/i.test(name));
  const end_col = find_column(header, (name) => /^end_time$/i.test(name));
  const description_col = find_column(header, (name) => /^description$/i.test(name));
  const exercise_notes_col = find_column(header, (name) => /^exercise_notes$/i.test(name));
  const set_type_col = find_column(header, (name) => /^set_type$/i.test(name));
  const weight_kg_col = find_column(header, (name) => /^weight_kg$/i.test(name));
  const weight_lbs_col = find_column(header, (name) => /^weight_lbs?$/i.test(name));
  const reps_col = find_column(header, (name) => /^reps$/i.test(name));
  const distance_km_col = find_column(header, (name) => /^distance_km$/i.test(name));
  const distance_miles_col = find_column(header, (name) => /^distance_miles?$/i.test(name));
  const duration_col = find_column(header, (name) => /^duration_seconds$/i.test(name));
  const rpe_col = find_column(header, (name) => /^rpe$/i.test(name));

  const read = (row: string[], col: { index: number }) => (col.index >= 0 ? (row[col.index] ?? "") : "");

  const gathering = new_gathering("hvy");
  const by_key = new Map<string, Workout>();

  for (const row of rows.slice(1)) {
    const raw_start = read(row, start_col).trim();
    const exercise_name = read(row, exercise_col).trim();
    const start = parse_timestamp(raw_start);
    if (!start || !exercise_name) {
      gathering.summary.skipped_rows += 1;
      continue;
    }

    if (/^warmup$/i.test(read(row, set_type_col).trim())) {
      gathering.summary.warmup_sets += 1;
      continue;
    }

    const weight_kg = weight_kg_col.index >= 0 ? to_number(read(row, weight_kg_col)) : weight_to_kg(to_number(read(row, weight_lbs_col)), "lb");
    const distance_km = distance_km_col.index >= 0 ? to_number(read(row, distance_km_col)) : distance_to_km(to_number(read(row, distance_miles_col)), "mi");
    const set: Omit<LoggedSet, "id"> = {
      reps: to_number(read(row, reps_col)),
      weight: weight_kg,
      duration: to_number(read(row, duration_col)),
      distance: distance_km,
      rpe: to_number(read(row, rpe_col)),
    };

    const exercise_id = upsert_exercise(gathering, exercise_name, set);
    const title = read(row, title_col).trim() || "Workout";
    const description = read(row, description_col).trim();
    const key = `${raw_start}\n${title}`;
    let workout = by_key.get(key);
    if (!workout) {
      const end = parse_timestamp(read(row, end_col));
      workout = {
        id: `hvy-${slug(raw_start)}`,
        date: start.date,
        name: title,
        session_id: "",
        started_at: start.iso,
        finished_at: end?.iso ?? "",
        notes: description,
        entries: [],
      };
      by_key.set(key, workout);
    } else if (description && !workout.notes) {
      workout.notes = description;
    }

    push_set(workout, exercise_id, set, read(row, exercise_notes_col).trim());
    gathering.summary.sets += 1;
  }

  return finish(gathering, [...by_key.values()]);
}
