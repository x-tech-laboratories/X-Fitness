// Programs, the plans: each a named block of sessions in the order it runs, each session the exercises of one day with
// their sets, targets, rest and progression, any of which starts today's workout.

// ── Imports ──────────────────────────────────────────────────────────────────

import { Fragment, useMemo, useState } from "react";
import { today } from "@x-tech-laboratories/x-app/dates";
import { format_number } from "@x-tech-laboratories/x-app/units";
import { Card, Cards, RowActions, Section, Stack } from "@x-tech-laboratories/x-app/web/react/layout";
import { Markdown } from "@x-tech-laboratories/x-app/web/react/markdown";
import { Empty } from "@x-tech-laboratories/x-app/web/react/states";
import { AddNameForm, use_rename } from "@x-tech-laboratories/x-app/web/react/forms";
import { HistoryButton } from "@x-tech-laboratories/x-app/app/web/item_history";
import { confirm_delete } from "@x-tech-laboratories/x-app/web/react/row_actions";
import { SpecDialog, type FormSpec, type NumberSpec } from "@x-tech-laboratories/x-app/web/react/spec_form";

import { category_path_text } from "@x-tech-laboratories/x-app/categories";
import {
  is_progressable,
  measurement_of,
  normalize_progression,
  progression_defaults,
  progression_fields,
  progressions,
  type Exercise,
  type Program,
  type Progression,
  type ProgressionField,
  type ProgressionType,
  type SetField,
  type Session,
  type SessionEntry,
} from "../../shared/workouts/model.ts";
import type { WorkoutLibrary } from "../../shared/workouts/store.ts";
import { calls, succeeds } from "../api.ts";
import { categorized_groups } from "@x-tech-laboratories/x-app/web/react/categorized_select";
import type { ShownUnits } from "../units.ts";
import { field_labels, field_to_shown, field_to_stored, field_unit, format_field, format_rest } from "./units.ts";

// ── Session form ─────────────────────────────────────────────────────────────

// Its id made here as the store makes one, since feature.ts would bring X-App drizzle into the page.
function blank_entry(rest: number): SessionEntry {
  return { id: crypto.randomUUID(), exercise_id: "", sets: 3, warmup_sets: 0, reps: 0, weight: 0, duration: 0, distance: 0, rest, notes: "", progression: normalize_progression(undefined) };
}

const set_fields: SetField[] = ["reps", "weight", "duration", "distance"];
const progression_keys = Object.keys(progression_fields) as ProgressionField[];

// An exercise's own form edits its progression beside its targets, so the progression's fields sit flat in the record.
type EntryRecord = Omit<SessionEntry, "progression"> & Omit<Progression, "type"> & { progression_type: ProgressionType };

function entry_record(entry: SessionEntry): EntryRecord {
  const { progression, ...rest } = entry;
  const { type, ...fields } = progression;
  return { ...rest, ...fields, progression_type: type };
}

function entry_of(record: EntryRecord): SessionEntry {
  const { progression_type, ...rest } = record;
  const progression = Object.fromEntries([...progression_keys, "increment_percent", "decrement_percent", "success_counter", "failure_counter"].map((key) => [key, rest[key as keyof typeof rest]]));
  const entry = Object.fromEntries(Object.entries(rest).filter(([key]) => !(key in progression)));
  return { ...(entry as Omit<SessionEntry, "progression">), progression: normalize_progression({ ...progression, type: progression_type }) };
}

// One exercise of a session: which exercise, its sets, the targets its measurement has, its rest, progression and notes.
function entry_spec(library: WorkoutLibrary, units: ShownUnits): FormSpec<EntryRecord> {
  const exercise_of = (record: EntryRecord) => library.exercises.find((exercise) => exercise.id === record.exercise_id);
  const progressable = (record: EntryRecord) => is_progressable(exercise_of(record));
  const shows = (record: EntryRecord, key: ProgressionField) => progressable(record) && (progressions.find((item) => item.key === record.progression_type)?.fields ?? []).includes(key);

  // Defaults fill only what is still 0, so picking a type again never overwrites what was typed.
  const seed = (record: EntryRecord, type: string): Partial<EntryRecord> =>
    Object.fromEntries(
      Object.entries(progression_defaults[type as ProgressionType])
        .filter(([key]) => !record[key as keyof EntryRecord])
        .map(([key, value]) => [key, key === "increment" ? field_to_stored("weight", value as number, units) : value]),
    );

  const target = (field: SetField): NumberSpec<EntryRecord> => ({
    kind: "number",
    key: field,
    label: `Target ${field_labels[field].toLowerCase()}`,
    min: 0,
    step: field === "reps" ? 1 : 0.5,
    unit: field === "reps" ? undefined : field_unit(field, units),
    to_shown: (stored) => field_to_shown(field, stored, units),
    to_stored: (shown) => field_to_stored(field, shown, units),
    hidden: (record) => !exercise_of(record) || !measurement_of(exercise_of(record)!.measurement).fields.includes(field),
  });

  const step = (key: ProgressionField): NumberSpec<EntryRecord> => {
    const field = progression_fields[key];
    const percent_key = field.percent_key;
    const is_weight = (record: EntryRecord) => Boolean(percent_key) && !record[percent_key!];
    return {
      kind: "number",
      key,
      label: field.label,
      min: 0,
      step: field.step,
      unit: percent_key ? (record) => (record[percent_key] ? "%" : units.lifted) : undefined,
      units: percent_key ? [units.lifted, "%"] : undefined,
      on_unit: percent_key ? (_record, unit) => ({ [percent_key]: unit === "%" }) as Partial<EntryRecord> : undefined,
      to_shown: (stored, record) => (is_weight(record) ? field_to_shown("weight", stored, units) : stored),
      to_stored: (shown, record) => (is_weight(record) ? field_to_stored("weight", shown, units) : shown),
      hidden: (record) => !shows(record, key),
    };
  };

  return {
    sections: [
      {
        heading: "Exercise",
        fields: [
          { kind: "choice", key: "exercise_id", label: "Exercise", options: [["", "Pick an exercise…"]], groups: categorized_groups(library.exercises, library.categories) },
          { kind: "number", key: "sets", label: "Sets", min: 1, blank: 1 },
          { kind: "number", key: "warmup_sets", label: "Warm-up sets", min: 0, blank: 0 },
          ...set_fields.map(target),
          { kind: "number", key: "rest", label: "Rest", unit: "s", min: 0, step: 15 },
          { kind: "choice", key: "progression_type", label: "Progression", options: progressions.map((item): [string, string] => [item.key, item.label]), on_pick: seed, hidden: (record) => !progressable(record) },
          { kind: "computed", label: "Progression", text: () => "Weight & Reps or Bodyweight only", hidden: (record) => !exercise_of(record) || progressable(record) },
          ...progression_keys.map(step),
          { kind: "text", key: "notes", label: "Notes", placeholder: "Notes…" },
        ],
      },
    ],
  };
}

// The session form: what the session is, then its exercises as a table, each opening its own form.
function session_spec(library: WorkoutLibrary, units: ShownUnits, default_rest: number): FormSpec<Session> {
  const exercises = new Map(library.exercises.map((exercise) => [exercise.id, exercise]));
  const name_of = (entry: SessionEntry) => exercises.get(entry.exercise_id)?.name ?? "(deleted exercise)";
  const targets = (entry: SessionEntry): string => {
    const exercise = exercises.get(entry.exercise_id);
    if (!exercise) return "";
    return measurement_of(exercise.measurement).fields.filter((field) => entry[field] > 0).map((field) => format_field(field, entry[field], units)).join(" × ");
  };
  const entry_form = entry_spec(library, units);
  // The table's rows are entries; their form works on the flat record and hands an entry back.
  const row_spec: FormSpec<SessionEntry> = {
    sections: entry_form.sections.map((section) => ({ heading: section.heading, fields: section.fields as unknown as FormSpec<SessionEntry>["sections"][number]["fields"] })),
  };
  return {
    sections: [
      {
        heading: "Session",
        fields: [
          { kind: "text", key: "name", label: "Name" },
          { kind: "tags", key: "categories", label: "Categories", placeholder: "Add a category…", items: library.categories, can_create: true },
          { kind: "notes", key: "notes", label: "Notes", rich: true },
        ],
      },
      {
        heading: "Exercises",
        fields: [
          {
            kind: "table",
            key: "entries",
            add_label: "Add exercise",
            row_label: (entry: SessionEntry) => exercises.get(entry.exercise_id)?.name ?? "exercise",
            new_row: () => entry_record(blank_entry(default_rest)) as unknown as SessionEntry,
            row_form: {
              title: (entry: SessionEntry, adding: boolean) => (adding ? "Add exercise" : `Edit ${exercises.get(entry.exercise_id)?.name ?? "exercise"}`),
              spec: row_spec,
              can_save: (entry: SessionEntry) => exercises.has(entry.exercise_id),
            },
            columns: [
              { kind: "computed", label: "Exercise", text: name_of },
              { kind: "computed", label: "Sets", text: (entry: SessionEntry) => ((entry.warmup_sets ?? 0) > 0 ? `${format_number(entry.warmup_sets!)}W + ${format_number(entry.sets)}` : format_number(entry.sets)), width: entry_column_width },
              { kind: "computed", label: "Targets", text: targets, width: entry_column_width },
              { kind: "computed", label: "Rest", text: (entry: SessionEntry) => (entry.rest > 0 ? format_rest(entry.rest) : ""), width: entry_column_width },
            ],
          },
        ],
      },
    ],
  };
}

// The short columns of the session's exercises share one width, and the exercise's name takes the rest.
const entry_column_width = 130;

interface SessionDialogProps {
  program: Program;
  initial: Session | null;
  library: WorkoutLibrary;
  units: ShownUnits;
  default_rest: number;
  on_close: () => void;
}

export function SessionDialog({ program, initial, library, units, default_rest, on_close }: SessionDialogProps) {
  const spec = useMemo(() => session_spec(library, units, default_rest), [library, units, default_rest]);
  const start = initial ?? { id: "", program_id: program.id, name: "", notes: "", categories: [], entries: [] };
  // The rows are edited as flat records in their own form, and saved as entries.
  const flat = { ...start, entries: start.entries.map(entry_record) as unknown as SessionEntry[] };

  async function save(session: Session): Promise<void> {
    const entries = (session.entries as unknown as EntryRecord[]).map(entry_of);
    if (await succeeds(() => calls().save_program_session(program.id, { ...session, entries, id: session.id || undefined }))) on_close();
  }

  return <SpecDialog title={initial ? `Edit ${initial.name}` : "Add session"} subtitle={program.name} spec={spec} initial={flat} can_save={(session) => session.name.trim() !== ""} on_save={save} on_cancel={on_close} />;
}

// ── Tab ──────────────────────────────────────────────────────────────────────

// One line of a plan, such as "3 × Bench Press — 5 reps × 60 kg · 2:00 rest".
function plan_line(entry: SessionEntry, exercise: Exercise, units: ShownUnits): string {
  const targets = measurement_of(exercise.measurement)
    .fields.filter((field) => entry[field] > 0)
    .map((field) => format_field(field, entry[field], units).replace(" ", "\u00a0"))
    .join(" × ");
  const sets_text = (entry.warmup_sets ?? 0) > 0 ? `${format_number(entry.warmup_sets!)}W + ${format_number(entry.sets)}` : format_number(entry.sets);
  return [`${sets_text} × ${exercise.name}${targets ? ` — ${targets}` : ""}`, entry.rest > 0 ? `${format_rest(entry.rest)} rest` : "", entry.notes].filter(Boolean).join(" · ");
}

interface ProgramsTabProps {
  library: WorkoutLibrary;
  units: ShownUnits;
  default_rest: number;
}

export function ProgramsTab({ library, units, default_rest }: ProgramsTabProps) {
  const [editing, set_editing] = useState<{ program: Program; session: Session | null } | null>(null);
  const rename = use_rename<Program>((program, name) => void succeeds(() => calls().save_program({ id: program.id, name, notes: program.notes })));
  const exercises = new Map(library.exercises.map((exercise) => [exercise.id, exercise]));

  async function start(session: Session): Promise<void> {
    if (await succeeds(() => calls().start_workout(today(), session.id, new Date().toISOString()))) location.hash = "#/workouts/log";
  }

  function delete_program(program: Program): void {
    const count = program.sessions.length;
    confirm_delete(`Delete ${program.name}?`, `${count > 0 ? `Its ${count} session(s) go with it. ` : ""}Workouts already logged are kept.`, () => succeeds(() => calls().delete_program(program.id)));
  }

  function delete_session(session: Session): void {
    confirm_delete(`Delete ${session.name}?`, "Workouts logged from it are kept.", () => succeeds(() => calls().delete_program_session(session.id)));
  }

  return (
    <>
      <AddNameForm label="New program" button="Add program" on_add={(name) => succeeds(() => calls().save_program({ name }))} />
      {library.programs.length === 0 && <Empty title="No programs yet." hint="A program groups the sessions of a training block, such as Push, Pull and Legs." />}
      <Stack>
        {library.programs.map((program) => (
          <Section
            key={program.id}
            title={rename.renaming?.id === program.id ? rename.field(program, program.name) : program.name}
            tools={
              <>
                <span className="muted small">{`${program.sessions.length} session(s)`}</span>
                <button type="button" onClick={() => set_editing({ program, session: null })}>
                  {"Add session"}
                </button>
                <button type="button" onClick={() => rename.start(program)} aria-label={`Rename ${program.name}`}>
                  {"Rename"}
                </button>
                <HistoryButton kind="program" item_id={program.id} name={program.name} />
                <button type="button" className="danger" onClick={() => delete_program(program)} aria-label={`Delete ${program.name}`}>
                  {"Delete"}
                </button>
              </>
            }
          >
            {program.notes && <p className="muted">{program.notes}</p>}
            {program.sessions.length === 0 && <Empty title="No sessions in this program yet." />}
            <Cards>
              {program.sessions.map((session, index) => (
                <Card key={session.id} title={session.name} subtitle={[`${session.entries.length} exercise(s)`, ...session.categories.map((id) => category_path_text(id, library.categories))].join(" · ")}>
                  {session.notes && <Markdown text={session.notes} class_name="muted small" />}
                  <ul className="close-list">
                    {session.entries.map((entry) => {
                      const exercise = exercises.get(entry.exercise_id);
                      return exercise ? <li key={entry.id}>{plan_line(entry, exercise, units)}</li> : <Fragment key={entry.id} />;
                    })}
                  </ul>
                  <div className="spread-row">
                    <span className="inline-row">
                      <button type="button" className="accent solid" onClick={() => void start(session)} aria-label={`Start ${session.name} today`}>
                        {"Start today"}
                      </button>
                      <button type="button" onClick={() => set_editing({ program, session })} aria-label={`Edit ${session.name}`}>
                        {"Edit"}
                      </button>
                    </span>
                    <RowActions
                      index={index}
                      count={program.sessions.length}
                      on_move={(from, to) => void succeeds(() => calls().move_program_session(session.id, to > from ? 1 : -1))}
                      on_remove={() => delete_session(session)}
                      remove_label={`Delete ${session.name}`}
                    />
                  </div>
                </Card>
              ))}
            </Cards>
          </Section>
        ))}
      </Stack>
      {editing && <SessionDialog program={editing.program} initial={editing.session} library={library} units={units} default_rest={default_rest} on_close={() => set_editing(null)} />}
    </>
  );
}
