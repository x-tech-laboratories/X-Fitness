// The log, one day at a time: its workouts, each started from a session or empty, edited in place as sets are done,
// with a rest timer between sets and Finish to progress the session it came from.

// ── Imports ──────────────────────────────────────────────────────────────────

import { lazy, Suspense, useState } from "react";
import { format_number } from "@x-tech-laboratories/x-app/units";
import { CommitInput, NumberField, Select } from "@x-tech-laboratories/x-app/web/react/controls";
import { confirm_dialog } from "@x-tech-laboratories/x-app/web/react/dialog";
import { Section, Stack, Toolbar } from "@x-tech-laboratories/x-app/web/react/layout";
import { Empty, Loaded } from "@x-tech-laboratories/x-app/web/react/states";
import { Badge } from "@x-tech-laboratories/x-app/web/react/badges";
import { DayStepper, use_day } from "@x-tech-laboratories/x-app/web/react/day";
import { HistoryButton } from "@x-tech-laboratories/x-app/app/web/item_history";
import { confirm_delete } from "@x-tech-laboratories/x-app/web/react/row_actions";
import { UnitNumber } from "@x-tech-laboratories/x-app/web/react/unit_number";

import { measurement_of, workout_totals, type Exercise, type WorkoutEntry } from "../../shared/workouts/model.ts";
import type { LoggedWorkout, ProgressionReport, WorkoutLibrary } from "../../shared/workouts/store.ts";
import { attempt_value, calls, succeeds, use_data } from "../api.ts";
import type { ShownUnits } from "../units.ts";
import { ExerciseSelect } from "./controls.tsx";
import { CountdownBar, play_chime, use_countdown } from "@x-tech-laboratories/x-app/web/react/time";
import { toast } from "@x-tech-laboratories/x-app/web/react/toasts";
import { field_labels, field_to_shown, field_to_stored, field_unit, format_rest, format_weight } from "./units.ts";

// Loaded lazily so the rich-text editor chunk is only fetched when a workout is open.
const RichText = lazy(() => import("@x-tech-laboratories/x-app/web/react/rich_text").then((module) => ({ default: module.RichText })));

function WorkoutNotes({ initial, on_commit }: { initial: string; on_commit: (notes: string) => void }) {
  const [draft, set_draft] = useState(initial);
  const commit = () => {
    if (draft !== initial) on_commit(draft);
  };
  return (
    <Suspense fallback={<textarea aria-label="How did it go?" placeholder="How did it go?" rows={2} value={draft} onChange={(event) => set_draft(event.currentTarget.value)} onBlur={commit} />}>
      <RichText label="How did it go?" placeholder="How did it go?" value={draft} on_change={set_draft} on_blur={commit} />
    </Suspense>
  );
}

// ── Entry ────────────────────────────────────────────────────────────────────

interface EntryProps {
  entry: WorkoutEntry;
  exercise: Exercise | undefined;
  units: ShownUnits;
  // Seconds the rest timer counts down from after this exercise's sets; none once the workout is finished.
  rest: number | null;
  on_rest: (seconds: number) => void;
}

function WorkoutEntryBlock({ entry, exercise, units, rest, on_rest }: EntryProps) {
  const fields = exercise ? measurement_of(exercise.measurement).fields : [];
  const name = exercise?.name ?? "Deleted exercise";
  return (
    <section className="workouts-entry" aria-label={name}>
      <div className="spread-row">
        <span className="inline-row">
          <strong>{name}</strong>
          {exercise && <span className="muted small">{measurement_of(exercise.measurement).label}</span>}
          {rest !== null && <span className="muted small">{`${format_rest(rest)} rest`}</span>}
        </span>
        <button type="button" className="icon remove" aria-label={`Remove ${name}`} onClick={() => void succeeds(() => calls().delete_workout_exercise(entry.id))}>
          ×
        </button>
      </div>
      <CommitInput type="text" aria-label={`Notes for ${name}`} placeholder="Notes…" value={entry.notes} on_commit={(event) => void succeeds(() => calls().update_workout_exercise(entry.id, { notes: event.currentTarget.value }))} />
      {entry.sets.length === 0 && <p className="muted small">{"No sets recorded."}</p>}
      <ol className="workouts-sets">
        {entry.sets.map((set, index) => {
          const is_warmup = Boolean(set.warmup);
          const working = is_warmup ? 0 : entry.sets.slice(0, index + 1).filter((candidate) => !candidate.warmup).length;
          const set_label = is_warmup ? `${name} warm-up set ${index + 1}` : `${name} set ${working}`;
          return (
            <li key={set.id} className="workouts-set" aria-label={set_label}>
              <button
                type="button"
                className="workouts-set-number"
                aria-pressed={is_warmup}
                aria-label={is_warmup ? `Mark ${name} warm-up set as working set` : `Mark ${name} set ${working} as warm-up`}
                onClick={() => void succeeds(() => calls().update_workout_set(set.id, { warmup: !is_warmup }))}
              >
                {is_warmup ? "W" : working}
              </button>
              {fields.map((field) => (
                <UnitNumber
                  key={field}
                  label={field_labels[field]}
                  bare
                  unit={field_unit(field, units)}
                  value={set[field]}
                  to_shown={(value) => field_to_shown(field, value, units)}
                  to_stored={(value) => field_to_stored(field, value, units)}
                  min={0}
                  step={field === "reps" ? 1 : field === "weight" ? 2.5 : 0.5}
                  on_change={(value) => void succeeds(() => calls().update_workout_set(set.id, { [field]: value }))}
                />
              ))}
              <NumberField label="RPE" bare unit="RPE" value={set.rpe || null} min={0} max={10} step={0.5} on_change={(rpe) => void succeeds(() => calls().update_workout_set(set.id, { rpe: rpe ?? 0 }))} />
              <span className="row-actions">
                {rest !== null && rest > 0 && (
                  <button type="button" onClick={() => on_rest(rest)} aria-label={`Rest ${format_rest(rest)}`}>
                    {`Rest ${format_rest(rest)}`}
                  </button>
                )}
                <button type="button" className="icon remove" aria-label={`Remove set ${index + 1}`} onClick={() => void succeeds(() => calls().delete_workout_set(set.id))}>
                  ×
                </button>
              </span>
            </li>
          );
        })}
      </ol>
      <p className="inline-row">
        <button type="button" onClick={() => void succeeds(() => calls().add_workout_set(entry.id))} aria-label={`Add set to ${name}`}>
          {"Add set"}
        </button>
        <button type="button" onClick={() => void succeeds(() => calls().add_workout_set(entry.id, true))} aria-label={`Add warm-up set to ${name}`}>
          {"Add warm-up"}
        </button>
      </p>
    </section>
  );
}

// ── Workout ──────────────────────────────────────────────────────────────────

// What finishing did to one exercise's plan, such as "Bench Press: 60 → 62.5 kg".
export function report_line(report: ProgressionReport, units: ShownUnits): string {
  if (report.outcome === "hold") return `${report.exercise_name}: unchanged${report.counter ? ` (${report.counter})` : ""}`;
  const moves = [];
  if (report.to.weight !== report.from.weight) moves.push(`${format_number(field_to_shown("weight", report.from.weight, units))} → ${format_weight(report.to.weight, units)}`);
  if (report.to.reps !== report.from.reps) moves.push(`${format_number(report.from.reps)} → ${format_number(report.to.reps)} reps`);
  return `${report.exercise_name}: ${moves.join(", ") || "unchanged"}`;
}

interface WorkoutCardProps {
  workout: LoggedWorkout;
  library: WorkoutLibrary;
  units: ShownUnits;
  default_rest: number;
  rest_sound: boolean;
}

function WorkoutCard({ workout, library, units, default_rest, rest_sound }: WorkoutCardProps) {
  const timer = use_countdown(() => {
    if (rest_sound) play_chime();
    toast("Rest over.", { tone: "info" });
  });
  // Kept until the card is drawn afresh: it confirms what finishing just did.
  const [reports, set_reports] = useState<ProgressionReport[] | null>(null);
  const exercises = new Map(library.exercises.map((exercise) => [exercise.id, exercise]));
  const totals = workout_totals(workout, new Map(library.exercises.map((exercise) => [exercise.id, exercise.measurement])));
  const is_open = workout.finished_at === "";

  function finish(): void {
    confirm_dialog({
      title: `Finish ${workout.name}?`,
      message: "Its progressions move the session's targets, which deleting the workout does not undo.",
      confirm_label: "Finish",
      run: async () => {
        const finished = await attempt_value(() => calls().finish_workout(workout.id, new Date().toISOString()));
        if (!finished) return;
        set_reports(finished);
        timer.stop();
      },
    });
  }

  function remove(): void {
    confirm_delete(`Delete ${workout.name}?`, `It was logged on ${workout.date}.`, () => succeeds(() => calls().delete_workout(workout.id)));
  }

  const summary = [
    `${totals.sets} set(s)`,
    totals.volume > 0 ? `${format_weight(totals.volume, units)} volume` : "",
    totals.duration > 0 ? `${format_number(totals.duration / 60)} min` : "",
    totals.distance > 0 ? `${format_number(field_to_shown("distance", totals.distance, units))} ${units.distance}` : "",
  ].filter(Boolean);

  return (
    <Section
      title={<CommitInput type="text" className="workouts-name" aria-label="Workout name" value={workout.name} on_commit={(event) => void succeeds(() => calls().update_workout(workout.id, { name: event.currentTarget.value }))} />}
      tools={
        <>
          <span className="muted small">{summary.join(" · ")}</span>
          {!is_open && <Badge tone="good">{"Finished"}</Badge>}
          {is_open && workout.has_session && (
            <button type="button" className="accent solid" onClick={finish}>
              {"Finish"}
            </button>
          )}
          <HistoryButton kind="workout" item_id={workout.id} name={workout.name || "Workout"} />
          <button type="button" className="danger" onClick={remove} aria-label={`Delete ${workout.name}`}>
            {"Delete"}
          </button>
        </>
      }
    >
      <WorkoutNotes key={`${workout.id}:${workout.notes}`} initial={workout.notes} on_commit={(notes) => void succeeds(() => calls().update_workout(workout.id, { notes }))} />
      {reports &&
        (reports.length > 0 ? (
          <ul className="close-list" aria-label="Progression">
            {reports.map((report) => (
              <li key={report.entry_id}>{report_line(report, units)}</li>
            ))}
          </ul>
        ) : (
          <Empty title="Nothing in this session has a progression." />
        ))}
      {workout.entries.map((entry) => (
        <WorkoutEntryBlock
          key={entry.id}
          entry={entry}
          exercise={exercises.get(entry.exercise_id)}
          units={units}
          // An exercise added mid-workout was never planned, so it rests for the default.
          rest={is_open ? entry.target.rest || default_rest : null}
          on_rest={timer.start}
        />
      ))}
      <ExerciseSelect
        label="Add an exercise"
        exercises={library.exercises}
        categories={library.categories}
        value=""
        placeholder="Add an exercise…"
        on_change={(exercise_id) => {
          if (exercise_id) void succeeds(() => calls().add_workout_exercise(workout.id, exercise_id));
        }}
      />
      {is_open && <CountdownBar timer={timer} label="Rest timer" running_detail="resting" format={format_rest} class_name="workouts-rest" clock_class="workouts-rest-clock" bar_class="workouts-rest-bar" />}
    </Section>
  );
}

// ── Tab ──────────────────────────────────────────────────────────────────────

interface LogTabProps {
  library: WorkoutLibrary;
  units: ShownUnits;
  default_rest: number;
  rest_sound: boolean;
  // The day shown first; today unless set.
  initial_day?: string;
}

export function LogTab({ library, units, default_rest, rest_sound, initial_day }: LogTabProps) {
  const [day, set_day] = use_day({ initial: initial_day });
  const [session_id, set_session_id] = useState("");
  const workouts = use_data((api) => api.list_workouts(day), [day]);
  const session_groups = library.programs.map((program) => ({ label: program.name, options: program.sessions.map((session): [string, string] => [session.id, session.name]) }));

  async function start(chosen: string | null): Promise<void> {
    if (await succeeds(() => calls().start_workout(day, chosen, new Date().toISOString()))) set_session_id("");
  }

  return (
    <>
      <Toolbar>
        <DayStepper day={day} on_change={set_day} />
        <div className="inline-row" style={{ flexWrap: "nowrap", flexShrink: 0 }}>
          <Select label="Session" bare options={[["", session_groups.some((group) => group.options.length) ? "Start from a session…" : "No sessions yet"]]} groups={session_groups} value={session_id} on_change={set_session_id} />
          <button type="button" className="accent solid" disabled={!session_id} onClick={() => void start(session_id)}>
            {"Start"}
          </button>
          <button type="button" onClick={() => void start(null)}>
            {"Empty workout"}
          </button>
        </div>
      </Toolbar>
      <Loaded resource={workouts}>
        {(list) =>
          list.length === 0 ? (
            <Empty title="Nothing logged on this day." hint="Start a session or an empty workout." />
          ) : (
            <Stack>
              {list.map((workout) => (
                <WorkoutCard key={workout.id} workout={workout} library={library} units={units} default_rest={default_rest} rest_sound={rest_sound} />
              ))}
            </Stack>
          )
        }
      </Loaded>
    </>
  );
}
