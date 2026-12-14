// Programs, the plans: each a named block of sessions in the order it runs, each session the exercises of one day with
// their sets, targets, rest and progression, any of which starts today's workout.

// ── Imports ──────────────────────────────────────────────────────────────────

import { Fragment, useState } from "react";
import { today } from "@x-tech-laboratories/x-app/dates";
import { format_number } from "@x-tech-laboratories/x-app/units";
import { NumberField, Select } from "@x-tech-laboratories/x-app/web/react/controls";
import { Dialog } from "@x-tech-laboratories/x-app/web/react/dialog";
import { Card, Cards, FormRow, FormSection, RowActions, Section, SettingRow, Stack } from "@x-tech-laboratories/x-app/web/react/layout";
import { DataTable, type TableColumn } from "@x-tech-laboratories/x-app/web/react/table";
import { EditIcon } from "@x-tech-laboratories/x-app/web/react/icons";
import { Empty } from "@x-tech-laboratories/x-app/web/react/states";
import { toast } from "@x-tech-laboratories/x-app/web/react/toasts";
import { AddNameForm, DialogButtons, use_rename } from "@x-tech-laboratories/x-app/web/react/forms";
import { HistoryButton } from "@x-tech-laboratories/x-app/app/web/item_history";
import { confirm_delete, RowActionButton } from "@x-tech-laboratories/x-app/web/react/row_actions";
import { UnitNumber } from "@x-tech-laboratories/x-app/web/react/unit_number";

import { category_path_text } from "../../shared/category_tree.ts";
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
  type ProgressionType,
  type Session,
  type SessionEntry,
} from "../../shared/workouts/model.ts";
import type { WorkoutLibrary } from "../../shared/workouts/store.ts";
import { calls, succeeds } from "../api.ts";
import { CategoryEditor } from "../categories.tsx";
import type { ShownUnits } from "../units.ts";
import { ExerciseSelect } from "./controls.tsx";
import { field_labels, field_to_shown, field_to_stored, field_unit, format_field, format_rest } from "./units.ts";

// ── Progression ──────────────────────────────────────────────────────────────

// The progression as setting rows: its type joined with its first field and that field's unit, the rest a row each.
function ProgressionRows({ progression, exercise, units, on_change }: { progression: Progression; exercise: Exercise | undefined; units: ShownUnits; on_change: (progression: Progression) => void }) {
  if (!exercise) return null;
  if (!is_progressable(exercise)) {
    return (
      <SettingRow label="Progression">
        <span className="muted">Weight &amp; Reps only</span>
      </SettingRow>
    );
  }

  // Defaults fill only what is still 0, so picking a type again never overwrites what was typed.
  function pick_type(type: ProgressionType): void {
    const seeded = Object.fromEntries(
      Object.entries(progression_defaults[type])
        .filter(([key]) => !progression[key as keyof Progression])
        .map(([key, value]) => [key, key === "increment" ? field_to_stored("weight", value as number, units) : value]),
    );
    on_change(normalize_progression({ ...progression, ...seeded, type }));
  }

  const fields = progressions.find((item) => item.key === progression.type)?.fields ?? [];
  return (
    <>
      <SettingRow label="Progression">
        <Select<ProgressionType> label="Progression" bare options={progressions.map((item) => [item.key, item.label])} value={progression.type} on_change={pick_type} />
      </SettingRow>
      {fields.map((key) => {
        const field = progression_fields[key];
        const percent_key = field.percent_key;
        const is_percent = percent_key ? progression[percent_key] : false;
        const is_weight = Boolean(percent_key) && !is_percent;
        return (
          <SettingRow key={key} label={field.label}>
            <UnitNumber
              label={field.label}
              bare
              value={progression[key]}
              to_shown={is_weight ? (value) => field_to_shown("weight", value, units) : undefined}
              to_stored={is_weight ? (value) => field_to_stored("weight", value, units) : undefined}
              unit={percent_key ? (is_percent ? "%" : units.lifted) : undefined}
              units={percent_key ? [units.lifted, "%"] : undefined}
              on_unit_change={percent_key ? (unit) => on_change(normalize_progression({ ...progression, [percent_key]: unit === "%" })) : undefined}
              show_zero
              min={0}
              step={field.step}
              on_change={(value) => on_change(normalize_progression({ ...progression, [key]: value }))}
            />
          </SettingRow>
        );
      })}
    </>
  );
}

// ── Session form ─────────────────────────────────────────────────────────────

// Its id made here as the store makes one, since feature.ts would bring X-App drizzle into the page.
function blank_entry(rest: number): SessionEntry {
  return { id: crypto.randomUUID(), exercise_id: "", sets: 3, reps: 0, weight: 0, duration: 0, distance: 0, rest, notes: "", progression: normalize_progression(undefined) };
}

interface SessionDialogProps {
  program: Program;
  initial: Session | null;
  library: WorkoutLibrary;
  units: ShownUnits;
  default_rest: number;
  on_close: () => void;
}

export function SessionDialog({ program, initial, library, units, default_rest, on_close }: SessionDialogProps) {
  const [session, set_session] = useState<Session>(() => initial ?? { id: "", program_id: program.id, name: "", notes: "", categories: [], entries: [] });
  const exercises = new Map(library.exercises.map((exercise) => [exercise.id, exercise]));

  // The exercise whose own form is open, new or one of the session's.
  const [entry_form, set_entry_form] = useState<{ entry: SessionEntry; adding: boolean } | null>(null);

  function keep_entry(entry: SessionEntry): void {
    set_session((current) => ({ ...current, entries: entry_form?.adding ? [...current.entries, entry] : current.entries.map((item) => (item.id === entry.id ? entry : item)) }));
    set_entry_form(null);
  }

  async function save(): Promise<void> {
    if (!session.name.trim()) {
      toast("A session needs a name.", { tone: "bad" });
      return;
    }
    if (await succeeds(() => calls().save_program_session(program.id, { ...session, id: session.id || undefined, categories: session.categories }))) on_close();
  }

  return (
    <Dialog
      title={initial ? `Edit ${initial.name}` : "Add Session"}
      subtitle={program.name}
      full
      on_close={on_close}
      buttons={<DialogButtons on_save={() => void save()} on_cancel={on_close} />}
    >
      <div className="form-sections">
        <FormSection heading="Session">
          <FormRow label="Name" id="session-name">
            <input id="session-name" type="text" value={session.name} onChange={(event) => set_session({ ...session, name: event.currentTarget.value })} />
          </FormRow>
          <FormRow label="Categories" id="session-categories">
            <CategoryEditor id="session-categories" categories={library.categories} values={session.categories} on_change={(categories) => set_session({ ...session, categories })} />
          </FormRow>
          <FormRow label="Notes" id="session-notes" wide>
            <textarea id="session-notes" rows={2} value={session.notes} onChange={(event) => set_session({ ...session, notes: event.currentTarget.value })} />
          </FormRow>
        </FormSection>
        <FormSection heading="Exercises">
          <div className="setting-row list">
            <DataTable
              form
              caption="Exercises"
              columns={entry_columns(exercises, units)}
              rows={session.entries}
              row_key={(entry) => entry.id}
              row_label={(entry) => exercises.get(entry.exercise_id)?.name ?? "exercise"}
              actions_width={96}
              row_actions={(entry) => <RowActionButton icon={EditIcon} label={`Edit ${exercises.get(entry.exercise_id)?.name ?? "exercise"}`} title="Edit" on_click={() => set_entry_form({ entry, adding: false })} />}
              on_add={() => set_entry_form({ entry: blank_entry(default_rest), adding: true })}
              add_label="Add exercise"
              on_remove={(entry) => set_session((current) => ({ ...current, entries: current.entries.filter((item) => item.id !== entry.id) }))}
              on_reorder={(entries) => set_session((current) => ({ ...current, entries }))}
            />
          </div>
        </FormSection>
      </div>
      {entry_form && <EntryDialog initial={entry_form.entry} adding={entry_form.adding} library={library} units={units} on_save={keep_entry} on_close={() => set_entry_form(null)} />}
    </Dialog>
  );
}

// The short columns of the session's exercises share one width, and the exercise's name takes the rest.
const entry_column_width = 130;

// The session's exercises as rows: what each is, its sets, its targets and its rest.
function entry_columns(exercises: Map<string, Exercise>, units: ShownUnits): TableColumn<SessionEntry>[] {
  const targets = (entry: SessionEntry): string => {
    const exercise = exercises.get(entry.exercise_id);
    if (!exercise) return "";
    return measurement_of(exercise.measurement).fields.filter((field) => entry[field] > 0).map((field) => format_field(field, entry[field], units)).join(" × ");
  };
  return [
    { label: "Exercise", id: "exercise", cell: (entry) => exercises.get(entry.exercise_id)?.name ?? "(deleted exercise)" },
    { label: "Sets", id: "sets", width: entry_column_width, class: "number", cell: (entry) => format_number(entry.sets) },
    { label: "Targets", class: "number", id: "targets", width: entry_column_width, cell: targets },
    { label: "Rest", id: "rest", width: entry_column_width, class: "number", cell: (entry) => (entry.rest > 0 ? format_rest(entry.rest) : "") },
  ];
}

// One exercise of a session in its own form: which exercise, its sets, targets, rest, progression and notes.
function EntryDialog({ initial, adding, library, units, on_save, on_close }: { initial: SessionEntry; adding: boolean; library: WorkoutLibrary; units: ShownUnits; on_save: (entry: SessionEntry) => void; on_close: () => void }) {
  const [entry, set_entry] = useState(initial);
  const exercise = library.exercises.find((item) => item.id === entry.exercise_id);
  const change = (changes: Partial<SessionEntry>) => set_entry((current) => ({ ...current, ...changes }));
  return (
    <Dialog
      title={adding ? "Add exercise" : `Edit ${exercise?.name ?? "exercise"}`}
      wide
      on_close={on_close}
      buttons={<DialogButtons can_save={Boolean(exercise)} on_save={() => on_save(entry)} on_cancel={on_close} />}
    >
      <div className="form-sections">
        <FormSection heading="Exercise">
          <SettingRow label="Exercise">
            <ExerciseSelect label="Exercise" exercises={library.exercises} categories={library.categories} value={entry.exercise_id} placeholder="Pick an exercise…" on_change={(exercise_id) => change({ exercise_id })} />
          </SettingRow>
          <SettingRow label="Sets">
            <NumberField label="Sets" bare value={entry.sets} min={1} on_change={(sets) => change({ sets: sets ?? 1 })} />
          </SettingRow>
          {exercise &&
            measurement_of(exercise.measurement).fields.map((field) => (
              <SettingRow key={field} label={`Target ${field_labels[field].toLowerCase()}`}>
                <UnitNumber
                  label={`Target ${field_labels[field].toLowerCase()}`}
                  bare
                  unit={field === "reps" ? undefined : field_unit(field, units)}
                  value={entry[field]}
                  to_shown={(value) => field_to_shown(field, value, units)}
                  to_stored={(value) => field_to_stored(field, value, units)}
                  show_zero
                  min={0}
                  step={field === "reps" ? 1 : 0.5}
                  on_change={(value) => change({ [field]: value })}
                />
              </SettingRow>
            ))}
          <SettingRow label="Rest">
            <NumberField label="Rest" bare unit="s" value={entry.rest} min={0} step={15} on_change={(rest) => change({ rest: rest ?? 0 })} />
          </SettingRow>
          <ProgressionRows progression={entry.progression} exercise={exercise} units={units} on_change={(progression) => change({ progression })} />
          <SettingRow label="Notes" wide>
            <input type="text" aria-label="Notes" placeholder="Notes…" value={entry.notes} onChange={(event) => change({ notes: event.currentTarget.value })} />
          </SettingRow>
        </FormSection>
      </div>
    </Dialog>
  );
}

// ── Tab ──────────────────────────────────────────────────────────────────────

// One line of a plan, such as "3 × Bench Press — 5 reps × 60 kg · 2:00 rest".
function plan_line(entry: SessionEntry, exercise: Exercise, units: ShownUnits): string {
  const targets = measurement_of(exercise.measurement)
    .fields.filter((field) => entry[field] > 0)
    .map((field) => format_field(field, entry[field], units))
    .join(" × ");
  return [`${format_number(entry.sets)} × ${exercise.name}${targets ? ` — ${targets}` : ""}`, entry.rest > 0 ? `${format_number(entry.rest)}s rest` : "", entry.notes].filter(Boolean).join(" · ");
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
      <AddNameForm label="New program" button="Add Program" on_add={(name) => succeeds(() => calls().save_program({ name }))} />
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
                  Add Session
                </button>
                <button type="button" onClick={() => rename.start(program)} aria-label={`Rename ${program.name}`}>
                  Rename
                </button>
                <HistoryButton kind="program" item_id={program.id} name={program.name} />
                <button type="button" className="danger" onClick={() => delete_program(program)} aria-label={`Delete ${program.name}`}>
                  Delete
                </button>
              </>
            }
          >
            {program.notes && <p className="muted">{program.notes}</p>}
            {program.sessions.length === 0 && <Empty title="No sessions in this program yet." />}
            <Cards>
              {program.sessions.map((session, index) => (
                <Card key={session.id} title={session.name} subtitle={[`${session.entries.length} exercise(s)`, ...session.categories.map((id) => category_path_text(id, library.categories))].join(" · ")}>
                  {session.notes && <p className="muted small">{session.notes}</p>}
                  <ul className="close-list">
                    {session.entries.map((entry) => {
                      const exercise = exercises.get(entry.exercise_id);
                      return exercise ? <li key={entry.id}>{plan_line(entry, exercise, units)}</li> : <Fragment key={entry.id} />;
                    })}
                  </ul>
                  <div className="spread-row">
                    <span className="inline-row">
                      <button type="button" className="accent solid" onClick={() => void start(session)} aria-label={`Start ${session.name} today`}>
                        Start Today
                      </button>
                      <button type="button" onClick={() => set_editing({ program, session })} aria-label={`Edit ${session.name}`}>
                        Edit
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
