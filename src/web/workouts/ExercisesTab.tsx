// The exercise library: every exercise with how it is measured, its equipment, muscles, categories and picture, found by
// name or category, shown as a table or a grid of pictures, and added by hand or from the wger database.

// ── Imports ──────────────────────────────────────────────────────────────────

import { useMemo, useState } from "react";
import { PageHeading } from "@x-tech-laboratories/x-app/web/react/layout";
import { SpecForm, SpecRecords, type FormSpec } from "@x-tech-laboratories/x-app/web/react/spec_form";
import { MenuButton } from "@x-tech-laboratories/x-app/web/react/menu_button";
import { use_pref } from "@x-tech-laboratories/x-app/web/react/prefs";
import { describe_error } from "@x-tech-laboratories/x-app/web/errors";
import { shrink_picture } from "@x-tech-laboratories/x-app/web/pictures";
import { toast } from "@x-tech-laboratories/x-app/web/react/toasts";
import { HistoryButton, open_item_history } from "@x-tech-laboratories/x-app/app/web/item_history";
import { confirm_delete } from "@x-tech-laboratories/x-app/web/react/row_actions";
import { entity_columns, entity_words } from "@x-tech-laboratories/x-app/web/react/entity_views";

import { measurements, type Exercise, type Measurement } from "../../shared/workouts/model.ts";
import type { LibraryExercise, WorkoutLibrary } from "../../shared/workouts/store.ts";
import type { WgerResult } from "../../shared/workouts/wger.ts";
import { calls, succeeds, use_data } from "../api.ts";
import { resolve_picture, store_picture } from "@x-tech-laboratories/x-app/app/web/pictures";
import { exercise_entity } from "../../records.ts";
import { category_paths_text, category_tree_paths } from "@x-tech-laboratories/x-app/web/react/category_manager";
import type { TableView } from "@x-tech-laboratories/x-app/web/react/table";

// ── Form ─────────────────────────────────────────────────────────────────────

function blank_exercise(): Exercise {
  return { id: "", name: "", measurement: "weight", equipment: "", muscles: [], categories: [], notes: "" };
}

// The form's record: the exercise, its picture as shown, and whether wger's picture is still on its way.
interface ExerciseRecord extends Exercise {
  picture: string;
  fetching: boolean;
}

// A chosen file shrunk before it is shown; a file that cannot be read says so.
async function read_picture(file: File | Blob): Promise<string> {
  try {
    return await shrink_picture(file);
  } catch (failure) {
    toast(`Could not use that picture: ${describe_error(failure)}`, { tone: "bad" });
    throw failure;
  }
}

// wger's picture for a looked-up exercise, fetched after the rest of the form is filled in.
async function fetch_wger_picture(wger_id: number, change: (patch: Partial<ExerciseRecord>) => void): Promise<void> {
  change({ fetching: true });
  try {
    const full = await calls().lookup_wger_picture(wger_id);
    change(full ? { picture: await shrink_picture(full), fetching: false } : { fetching: false });
  } catch (failure) {
    change({ fetching: false });
    toast(`Could not fetch wger's picture: ${describe_error(failure)}`, { tone: "bad" });
  }
}

// The exercise form: a lookup that fills it in from wger, what the exercise is, and its picture and notes.
function exercise_spec(library: WorkoutLibrary): FormSpec<ExerciseRecord> {
  return {
    sections: [
      {
        heading: "Fill in from a database",
        fields: [
          {
            kind: "lookup",
            label: "Search exercise databases",
            search: async (term: string) => ({ results: await calls().search_wger_exercises(term) }),
            failure_text: (reason) => `wger could not be reached: ${reason}. You can still fill the form in by hand.`,
            empty_text: "No matches.",
            key_of: (result: WgerResult) => result.wger_id,
            title: (result: WgerResult) => result.name,
            detail: (result: WgerResult) => [result.category, result.equipment].filter(Boolean).join(" · ") || "no equipment",
            on_pick: (record, result: WgerResult, change) => {
              if (result.has_picture) void fetch_wger_picture(result.wger_id, change);
              return {
                name: result.name,
                measurement: result.measurement,
                equipment: result.equipment,
                muscles: result.muscles,
                categories: result.category && !record.categories.includes(result.category) ? [...record.categories, result.category] : record.categories,
              };
            },
          },
        ],
      },
      {
        heading: "Exercise",
        fields: [
          { kind: "text", key: "name", label: "Name" },
          { kind: "choice", key: "measurement", label: "Measured as", options: measurements.map((item): [Measurement, string] => [item.key, item.label]) },
          { kind: "text", key: "equipment", label: "Equipment", placeholder: "Barbell, dumbbell, none…", suggestions: library.equipment },
          { kind: "tags", key: "muscles", label: "Muscles", placeholder: "Add a muscle…", items: library.muscles.map((name, position) => ({ id: name, parent_id: null, position, name })), can_create: true },
          { kind: "tags", key: "categories", label: "Categories", placeholder: "Add a category…", items: library.categories, can_create: true },
        ],
      },
      {
        heading: "Picture and notes",
        fields: [
          { kind: "picture", key: "picture", label: "Picture", read: read_picture, busy: (record) => record.fetching },
          { kind: "notes", key: "notes", label: "Notes" },
        ],
      },
    ],
    footnote: { text: "Exercise data from {link}, licensed CC-BY-SA 4.0.", link: { label: "wger", href: "https://wger.de" } },
  };
}

export function ExerciseForm({ initial, library, on_close }: { initial: Exercise | null; library: WorkoutLibrary; on_close: () => void }) {
  const stored = use_data(async (api) => (initial ? resolve_picture(await api.get_exercise_picture(initial.id)) : ""), [initial?.id]);
  const spec = useMemo(() => exercise_spec(library), [library]);
  // The form opens once the stored picture is in, so it starts from it.
  if (stored.status !== "loaded" && stored.status !== "failed") return null;
  const start_picture = stored.data ?? "";

  async function save({ picture, fetching: _fetching, ...exercise }: ExerciseRecord): Promise<void> {
    const next_picture = picture === start_picture ? undefined : await store_picture(picture);
    if (await succeeds(() => calls().save_exercise({ ...exercise, id: exercise.id || undefined, picture: next_picture }))) on_close();
  }

  return (
    <div className="stack tight">
      <PageHeading
        level={2}
        title={initial ? `Edit ${initial.name}` : "Add exercise"}
        actions={initial ? <HistoryButton kind="exercise" item_id={initial.id} name={initial.name} /> : undefined}
      />
      <SpecForm
        spec={spec}
        initial={{ ...(initial ?? blank_exercise()), picture: start_picture, fetching: false }}
        can_save={(record) => record.name.trim() !== "" && !record.fetching}
        on_save={save}
        on_cancel={on_close}
      />
    </div>
  );
}

// ── Grid ─────────────────────────────────────────────────────────────────────

type Layout = TableView;

function is_layout(value: unknown): value is Layout {
  return value === "table" || value === "grid";
}

const exercise_link = (id: string) => `#/workouts/exercises/${encodeURIComponent(id)}`;

// ── Tab ──────────────────────────────────────────────────────────────────────

// An exercise's id after the tab in the route, such as from a tile opened in a new tab, opens its form.
export function ExercisesTab({ library, open_id }: { library: WorkoutLibrary; open_id?: string }) {
  const [editing, set_editing] = useState<Exercise | "new" | null>(null);
  const [layout, set_layout] = use_pref<Layout>("x-fitness-workouts-exercise-layout", "table", is_layout);
  const pictures = use_data(async (api) => {
    const raw = await api.list_exercise_pictures();
    const entries = await Promise.all(Object.entries(raw).map(async ([id, value]): Promise<[string, string]> => [id, await resolve_picture(value)]));
    return Object.fromEntries(entries);
  });
  const linked = library.exercises.find((exercise) => exercise.id === open_id) ?? null;
  const active_editing = editing ?? linked;

  function close(): void {
    set_editing(null);
    if (open_id) location.hash = "#/workouts/exercises";
  }

  function remove(exercise: LibraryExercise): void {
    confirm_delete(`Delete ${exercise.name}?`, "Workouts already logged keep their sets, shown as a deleted exercise.", () => succeeds(() => calls().delete_exercise(exercise.id)));
  }

  const columns = useMemo(() => {
    const categories_text = (exercise: LibraryExercise) => category_paths_text(exercise.categories, library.categories);
    return entity_columns<LibraryExercise>(exercise_entity, {
      fields: {
        measurement: { label: "Measured as", options: measurements.map((measurement): [string, string] => [measurement.key, measurement.label]) },
        picture: false,
      },
      after: {
        equipment: [{ kind: "computed", label: "Muscles", text: (exercise) => exercise.muscles.join(", ") }],
        categories: [
          { kind: "computed", label: "Categories", text: categories_text, tree_paths: (exercise) => category_tree_paths(exercise.categories, library.categories) },
          { kind: "computed", label: "Last done", text: (exercise) => exercise.last_done ?? "" },
        ],
      },
    });
  }, [library.categories]);
  // The grid shows each exercise as a tile with its picture; a tile opens its form in place, so the grid keeps its scroll.
  const grid = {
    image: (exercise: LibraryExercise) => pictures.data?.[exercise.id],
    href: (exercise: LibraryExercise) => exercise_link(exercise.id),
    on_open: set_editing,
    actions: (exercise: LibraryExercise) => (
      <MenuButton
        label={`Actions for ${exercise.name}`}
        items={[
          { label: "Edit", run: () => set_editing(exercise) },
          { label: "History", run: () => open_item_history("exercise", exercise.id, exercise.name) },
          { label: "Delete", run: () => remove(exercise), danger: true, separator_before: true },
        ]}
      />
    ),
    labels: true,
    view: layout,
    on_view_change: set_layout,
  };

  return (
    <>
      <div hidden={Boolean(active_editing)}>
        <SpecRecords<LibraryExercise>
          {...entity_words(exercise_entity)}
          columns={columns}
          rows={library.exercises}
          row_key={(exercise) => exercise.id}
          row_label={(exercise) => exercise.name}
          edit_mode="inline"
          // The exercise's own form looks it up in wger and loads its picture before drawing.
          editor={(exercise, close_editor) => <ExerciseForm key={exercise?.id ?? "new"} initial={exercise} library={library} on_close={close_editor} />}
          row_actions={(exercise) => <HistoryButton kind="exercise" item_id={exercise.id} name={exercise.name} />}
          on_remove={remove}
          search
          grid={grid}
          wrap_class="workouts-exercise-grid"
        />
      </div>
      {active_editing && <ExerciseForm key={active_editing === "new" ? "new" : active_editing.id} initial={active_editing === "new" ? null : active_editing} library={library} on_close={close} />}
    </>
  );
}
