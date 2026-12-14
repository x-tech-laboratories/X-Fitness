// The exercise library: every exercise with how it is measured, its equipment, muscles, categories and picture, found by
// name or category, shown as a table or a grid of pictures, and added by hand or from the wger database.

// ── Imports ──────────────────────────────────────────────────────────────────

import { useEffect, useMemo, useState } from "react";
import { SpecDialog, type FormSpec } from "@x-tech-laboratories/x-app/web/react/spec_form";
import { Segmented } from "@x-tech-laboratories/x-app/web/react/controls";
import { Toolbar } from "@x-tech-laboratories/x-app/web/react/layout";
import { MediaGrid, MediaTile } from "@x-tech-laboratories/x-app/web/react/media";
import { MenuButton } from "@x-tech-laboratories/x-app/web/react/menu_button";
import { use_pref } from "@x-tech-laboratories/x-app/web/react/prefs";
import { describe_error } from "@x-tech-laboratories/x-app/web/errors";
import { shrink_picture } from "@x-tech-laboratories/x-app/web/pictures";
import { Empty } from "@x-tech-laboratories/x-app/web/react/states";
import { DataTable, type TableColumn } from "@x-tech-laboratories/x-app/web/react/table";
import { toast } from "@x-tech-laboratories/x-app/web/react/toasts";
import { HistoryButton, open_item_history } from "@x-tech-laboratories/x-app/app/web/item_history";
import { confirm_delete, row_actions_column } from "@x-tech-laboratories/x-app/web/react/row_actions";

import { measurement_of, measurements, type Exercise, type Measurement } from "../../shared/workouts/model.ts";
import type { LibraryExercise, WorkoutLibrary } from "../../shared/workouts/store.ts";
import type { WgerResult } from "../../shared/workouts/wger.ts";
import { calls, succeeds, use_data } from "../api.ts";
import { CategoryPaths, category_paths_text } from "../categories.tsx";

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

export function ExerciseDialog({ initial, library, on_close }: { initial: Exercise | null; library: WorkoutLibrary; on_close: () => void }) {
  const stored = use_data((api) => (initial ? api.get_exercise_picture(initial.id) : Promise.resolve("")), [initial?.id]);
  const spec = useMemo(() => exercise_spec(library), [library]);
  // The form opens once the stored picture is in, so it starts from it.
  if (stored.status !== "loaded" && stored.status !== "failed") return null;
  const start_picture = stored.data ?? "";

  async function save({ picture, fetching: _fetching, ...exercise }: ExerciseRecord): Promise<void> {
    if (await succeeds(() => calls().save_exercise({ ...exercise, id: exercise.id || undefined, picture: picture === start_picture ? undefined : picture }))) on_close();
  }

  return (
    <SpecDialog
      title={initial ? `Edit ${initial.name}` : "Add exercise"}
      spec={spec}
      initial={{ ...(initial ?? blank_exercise()), picture: start_picture, fetching: false }}
      can_save={(record) => record.name.trim() !== "" && !record.fetching}
      on_save={save}
      on_cancel={on_close}
    />
  );
}

// ── Grid ─────────────────────────────────────────────────────────────────────

type Layout = "table" | "grid";

const layouts: { value: Layout; label: string }[] = [
  { value: "table", label: "Table" },
  { value: "grid", label: "Grid" },
];

function is_layout(value: unknown): value is Layout {
  return layouts.some((layout) => layout.value === value);
}

const exercise_link = (id: string) => `#/workouts/exercises/${encodeURIComponent(id)}`;

interface ExerciseGridProps {
  exercises: LibraryExercise[];
  on_edit: (exercise: LibraryExercise) => void;
  on_remove: (exercise: LibraryExercise) => void;
}

// Each exercise as a tile with its picture; a tile opens its form in place, so the grid keeps its scroll.
function ExerciseGrid({ exercises, on_edit, on_remove }: ExerciseGridProps) {
  const pictures = use_data((api) => api.list_exercise_pictures());

  return (
    <div className="workouts-exercise-grid">
      <MediaGrid label="Exercises">
        {exercises.map((exercise) => (
          <MediaTile
            key={exercise.id}
            title={exercise.name}
            href={exercise_link(exercise.id)}
            on_open={() => on_edit(exercise)}
            image={pictures.data?.[exercise.id]}
            lines={[
              [measurement_of(exercise.measurement).label, exercise.equipment].filter(Boolean).join(" · "),
              exercise.muscles.join(", "),
              exercise.last_done && <span className="muted">{`Last done ${exercise.last_done}`}</span>,
            ]}
            actions={
              <MenuButton
                label={`Actions for ${exercise.name}`}
                items={[
                  { label: "Edit", run: () => on_edit(exercise) },
                  { label: "History", run: () => open_item_history("exercise", exercise.id, exercise.name) },
                  { label: "Delete", run: () => on_remove(exercise), danger: true, separator_before: true },
                ]}
              />
            }
          />
        ))}
      </MediaGrid>
    </div>
  );
}

// ── Tab ──────────────────────────────────────────────────────────────────────

// An exercise's id after the tab in the route, such as from a tile opened in a new tab, opens its form.
export function ExercisesTab({ library, open_id }: { library: WorkoutLibrary; open_id?: string }) {
  const [editing, set_editing] = useState<Exercise | "new" | null>(null);
  const [layout, set_layout] = use_pref<Layout>("x-fitness-workouts-exercise-layout", "table", is_layout);
  const linked = library.exercises.find((exercise) => exercise.id === open_id);

  useEffect(() => {
    if (linked) set_editing(linked);
  }, [linked?.id]);

  function close(): void {
    set_editing(null);
    if (open_id) location.hash = "#/workouts/exercises";
  }

  function remove(exercise: LibraryExercise): void {
    confirm_delete(`Delete ${exercise.name}?`, "Workouts already logged keep their sets, shown as a deleted exercise.", () => succeeds(() => calls().delete_exercise(exercise.id)));
  }

  const dash = (text: string) => text || "—";
  const categories_text = (exercise: LibraryExercise) => category_paths_text(exercise.categories, library.categories);
  const columns: TableColumn<LibraryExercise>[] = [
    { label: "Name", cell: (exercise) => <span title={exercise.notes}>{exercise.name}</span>, text: (exercise) => exercise.name, sort: (exercise) => exercise.name.toLowerCase() },
    { label: "Measured as", cell: (exercise) => measurement_of(exercise.measurement).label, text: (exercise) => measurement_of(exercise.measurement).label },
    { label: "Equipment", cell: (exercise) => dash(exercise.equipment), text: (exercise) => exercise.equipment },
    { label: "Muscles", cell: (exercise) => dash(exercise.muscles.join(", ")), text: (exercise) => exercise.muscles.join(", ") },
    { label: "Categories", cell: (exercise) => (exercise.categories.length ? <CategoryPaths ids={exercise.categories} categories={library.categories} /> : "—"), text: categories_text, sort: (exercise) => categories_text(exercise).toLowerCase() },
    { label: "Last done", cell: (exercise) => dash(exercise.last_done ?? ""), text: (exercise) => exercise.last_done ?? "", sort: (exercise) => exercise.last_done },
    row_actions_column<LibraryExercise>({
      name: (exercise) => exercise.name,
      edit: set_editing,
      history: (exercise) => <HistoryButton kind="exercise" item_id={exercise.id} name={exercise.name} />,
      remove,
    }),
  ];
  const view_switch = <Segmented label="Show exercises as" choices={layouts} value={layout} on_change={set_layout} />;

  return (
    <>
      {layout === "grid" ? (
        <>
          <Toolbar>
            {view_switch}
            <button type="button" className="accent solid" onClick={() => set_editing("new")}>Add exercise</button>
          </Toolbar>
          {library.exercises.length === 0 ? <Empty title="No exercises." hint="Add one by hand or look it up in wger." /> : <ExerciseGrid exercises={library.exercises} on_edit={set_editing} on_remove={remove} />}
        </>
      ) : (
        <>
          <DataTable caption="Exercises" columns={columns} rows={library.exercises} row_key={(exercise) => exercise.id} search view_tools={view_switch} on_add={() => set_editing("new")} add_label="Add exercise" />
          {library.exercises.length === 0 && <Empty title="No exercises." hint="Add one by hand or look it up in wger." />}
        </>
      )}
      {editing && <ExerciseDialog key={editing === "new" ? "new" : editing.id} initial={editing === "new" ? null : editing} library={library} on_close={close} />}
    </>
  );
}
