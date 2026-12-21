// @vitest-environment jsdom
import "@x-tech-laboratories/x-app/web/react/test_stubs";
import { DatabaseSync } from "node:sqlite";

import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { Client } from "@x-tech-laboratories/x-app/electron/bridge";
import { Dialogs } from "@x-tech-laboratories/x-app/web/react/dialog";
import { Toasts } from "@x-tech-laboratories/x-app/web/react/toasts";

import { bind_methods, open_store, type FitnessMethods } from "../src/shared/store.ts";
import { forget_wger_index } from "../src/shared/workouts/wger.ts";
import { calls, set_page_api } from "../src/web/api.ts";
import { SettingsView } from "./fitness_pages.tsx";
import { WorkoutsView } from "../src/web/workouts/index.tsx";

// jsdom cannot draw, so a picture is "shrunk" to a fixed small one.
const shrunk = "data:image/webp;base64,UklGRg==";
vi.mock("@x-tech-laboratories/x-app/web/pictures", () => ({ shrink_picture: vi.fn(async () => shrunk) }));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  forget_wger_index();
});

// The page's calls answered by a real store on a throwaway database, as the phone's page answers them.
function open_page(settings: Record<string, unknown> = {}) {
  const database = new DatabaseSync(":memory:");
  open_store(database);
  const store = bind_methods(() => database, () => undefined);
  for (const [key, value] of Object.entries(settings)) store.set_setting(key, value);
  const calls = Object.fromEntries(Object.entries(store).map(([name, method]) => [name, async (...args: unknown[]) => (method as (...args: unknown[]) => unknown)(...args)])) as Client<FitnessMethods>;
  set_page_api({ host: "web", calls, device: null, backups: null, on_change: () => () => undefined });
  return store;
}

function today(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function plan(store: ReturnType<typeof open_page>) {
  const bench = store.save_exercise({ name: "Bench Press", measurement: "weight", categories: ["Push"] });
  const program = store.save_program({ name: "PPL" });
  const session = store.save_program_session(program, { name: "Push", entries: [{ exercise_id: bench, sets: 2, reps: 5, weight: 60, rest: 90, progression: { type: "linear", increment: 2.5, successes: 1 } }] });
  return { bench, program, session };
}

function view(parts: string[]) {
  return render(
    <>
      <WorkoutsView parts={parts} />
      <Dialogs />
      <Toasts />
    </>,
  );
}

function commit(field: HTMLElement, value: string): void {
  fireEvent.change(field, { target: { value } });
  fireEvent.blur(field);
}

describe("workouts log", () => {
  it("starts a session, logs a set in the units shown, and finishes it to progress the plan", async () => {
    const store = open_page({ mass_unit: "lb" });
    const { session } = plan(store);
    view(["log"]);

    fireEvent.change(await screen.findByRole("combobox", { name: "Session" }), { target: { value: session } });
    fireEvent.click(screen.getByRole("button", { name: "Start" }));
    const first_set = await screen.findByRole("listitem", { name: "Bench Press set 1" });
    expect((within(first_set).getByRole("textbox", { name: "Weight" }) as HTMLInputElement).value).toBe("132.28");

    commit(within(first_set).getByRole("textbox", { name: "Weight" }), "135");
    commit(within(first_set).getByRole("textbox", { name: "Reps" }), "6");
    await waitFor(() => expect(store.list_workouts(today())[0]!.entries[0]!.sets[0]!.reps).toBe(6));
    expect(store.list_workouts(today())[0]!.entries[0]!.sets[0]!.weight).toBeCloseTo(61.235, 3);

    fireEvent.click(screen.getByRole("button", { name: "Add set to Bench Press" }));
    await screen.findByRole("listitem", { name: "Bench Press set 3" });
    expect(screen.getByText(/3 set\(s\)/)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Finish" }));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Finish" }));
    // The increase goes on the last weight lifted, the copied 60 kg set.
    expect(await screen.findByText("Bench Press: 132.3 → 137.8 lb")).toBeTruthy();
    expect(await screen.findByText("Finished")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Rest / })).toBeNull();
    expect(store.get_workout_library().programs[0]!.sessions[0]!.entries[0]!.weight).toBe(62.5);
  });

  it("shows sets in the workout unit when it differs from the body's", async () => {
    const store = open_page({ mass_unit: "kg", "workouts.mass_unit": "lb" });
    const { session } = plan(store);
    view(["log"]);

    fireEvent.change(await screen.findByRole("combobox", { name: "Session" }), { target: { value: session } });
    fireEvent.click(screen.getByRole("button", { name: "Start" }));
    const first_set = await screen.findByRole("listitem", { name: "Bench Press set 1" });
    expect((within(first_set).getByRole("textbox", { name: "Weight" }) as HTMLInputElement).value).toBe("132.28");
  });

  it("adds an exercise mid-workout, steps through days, and keeps a deleted exercise's sets", async () => {
    const store = open_page();
    const curl = store.save_exercise({ name: "Curl" });
    view(["log"]);

    fireEvent.click(await screen.findByRole("button", { name: "Empty Workout" }));
    const add = await screen.findByRole("combobox", { name: "Add an exercise" });
    fireEvent.change(add, { target: { value: curl } });
    expect(await screen.findByRole("listitem", { name: "Curl set 1" })).toBeTruthy();
    // An exercise added by hand rests for the default.
    expect(screen.getByRole("button", { name: "Rest 1:30" })).toBeTruthy();

    await calls().delete_exercise(curl);
    fireEvent.click(screen.getByRole("button", { name: "Previous day" }));
    expect(await screen.findByText("Nothing logged on this day.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Today" }));
    expect(await screen.findByRole("listitem", { name: "Deleted exercise set 1" })).toBeTruthy();
  });

  it("offers exercises under the categories that hold some, the uncategorised last", async () => {
    const store = open_page();
    store.save_exercise({ name: "Squat", categories: ["Legs"] });
    store.save_exercise({ name: "Curl" });
    store.add_workout_category("Empty", null);
    view(["log"]);

    fireEvent.click(await screen.findByRole("button", { name: "Empty Workout" }));
    const add = await screen.findByRole("combobox", { name: "Add an exercise" });
    expect([...add.querySelectorAll("optgroup")].map((group) => group.label)).toEqual(["Legs", "(uncategorized)"]);
  });

  it("counts a rest down from the plan's rest, pauses it, and says when it is over without a chime when that is off", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const audio = vi.fn();
    vi.stubGlobal("AudioContext", audio);
    const store = open_page({ "workouts.rest_sound": false });
    const { session } = plan(store);
    store.start_workout(today(), session, new Date().toISOString());
    view(["log"]);

    fireEvent.click((await screen.findAllByRole("button", { name: "Rest 1:30" }))[0]!);
    const timer = screen.getByRole("timer", { name: "Rest timer" });
    expect(within(timer).getByText("1:30")).toBeTruthy();
    fireEvent.click(within(timer).getByRole("button", { name: "Add 30 seconds" }));
    expect(within(timer).getByText("2:00")).toBeTruthy();
    fireEvent.click(within(timer).getByRole("button", { name: "Pause" }));
    expect(within(timer).getByText("paused")).toBeTruthy();
    fireEvent.click(within(timer).getByRole("button", { name: "Resume" }));

    await vi.advanceTimersByTimeAsync(121_000);
    expect(await screen.findByText("Rest over.")).toBeTruthy();
    expect(screen.queryByRole("timer")).toBeNull();
    expect(audio).not.toHaveBeenCalled();
  });
});

describe("workouts plans and library", () => {
  it("adds a program and a session with targets, then starts it today", async () => {
    const store = open_page({ mass_unit: "lb" });
    store.save_exercise({ name: "Squat", measurement: "weight" });
    view(["programs"]);

    fireEvent.change(await screen.findByRole("textbox", { name: "New program" }), { target: { value: "Strength" } });
    fireEvent.click(screen.getByRole("button", { name: "Add Program" }));
    fireEvent.click(await screen.findByRole("button", { name: "Add Session" }));

    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByRole("textbox", { name: "Name" }), { target: { value: "Day A" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Add exercise" }));
    const entry_form = await screen.findByRole("dialog", { name: "Add exercise" });
    fireEvent.change(within(entry_form).getByRole("combobox", { name: "Exercise" }), { target: { value: store.get_workout_library().exercises[0]!.id } });
    commit(within(entry_form).getByRole("textbox", { name: "Target reps" }), "5");
    commit(within(entry_form).getByRole("textbox", { name: "Target weight" }), "225");
    fireEvent.change(within(entry_form).getByRole("combobox", { name: "Progression" }), { target: { value: "double" } });
    expect((within(entry_form).getByRole("textbox", { name: "Max reps" }) as HTMLInputElement).value).toBe("10");
    fireEvent.click(within(entry_form).getByRole("button", { name: "Save" }));
    expect(within(dialog).getByRole("cell", { name: "5 reps × 225 lb" })).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));

    expect(await screen.findByText("3 × Squat — 5 reps × 225 lb · 90s rest")).toBeTruthy();
    const entry = store.get_workout_library().programs[0]!.sessions[0]!.entries[0]!;
    expect(entry.weight).toBeCloseTo(102.058, 3);
    expect(entry.progression).toMatchObject({ type: "double", min_reps: 6, max_reps: 10 });
    expect(entry.progression.increment).toBeCloseTo(1.134, 3);

    fireEvent.click(screen.getByRole("button", { name: "Start Day A today" }));
    await waitFor(() => expect(store.list_workouts(today()).map((workout) => workout.name)).toEqual(["Strength - Day A"]));
  });

  it("shows warm-up sets, toggles warm-up status, adds warm-ups, and logs added weight on bodyweight exercises", async () => {
    const store = open_page();
    const bench = store.save_exercise({ name: "Bench Press", measurement: "weight" });
    const ab = store.save_exercise({ name: "Hanging Leg Raise", measurement: "bodyweight" });
    const program = store.save_program({ name: "Core & Push" });
    const session = store.save_program_session(program, {
      name: "Day W",
      notes: "Warm up **slowly**",
      entries: [
        { exercise_id: bench, sets: 1, warmup_sets: 1, reps: 5, weight: 60 },
        { exercise_id: ab, sets: 1, reps: 12, weight: 5 },
      ],
    });

    view(["programs"]);
    expect(await screen.findByText("1W + 1 × Bench Press — 5 reps × 60 kg")).toBeTruthy();
    expect(screen.getByText("slowly").tagName).toBe("STRONG");

    store.start_workout(today(), session, new Date().toISOString());
    cleanup();
    view(["log"]);

    const warmup_button = await screen.findByRole("button", { name: "Mark Bench Press warm-up set as working set" });
    expect(warmup_button.textContent).toBe("W");
    expect(warmup_button.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(warmup_button);
    await waitFor(() => expect(store.list_workouts(today())[0]!.entries[0]!.sets[0]!.warmup).toBe(false));

    fireEvent.click(screen.getByRole("button", { name: "Add warm-up set to Bench Press" }));
    await waitFor(() => expect(store.list_workouts(today())[0]!.entries[0]!.sets.at(-1)!.warmup).toBe(true));

    const ab_set = screen.getByRole("listitem", { name: "Hanging Leg Raise set 1" });
    const ab_weight = within(ab_set).getByRole("textbox", { name: "Weight" }) as HTMLInputElement;
    expect(ab_weight.value).toBe("5");
    commit(ab_weight, "10");
    await waitFor(() => expect(store.list_workouts(today())[0]!.entries[1]!.sets[0]!.weight).toBe(10));
  });

  it("looks an exercise up in wger, fills the form and its picture from it, and saves it to the library", async () => {
    const rowing = { id: 9, category: { name: "Cardio" }, equipment: [], muscles: [{ name: "Quadriceps femoris", name_en: "Quads" }], translations: [{ language: 2, name: "Rowing Machine" }], images: [{ image: "https://wger.de/media/exercise-images/9/rowing.png", is_main: true }] };
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("/media/")) return new Response(new Uint8Array([1, 2, 3]), { headers: { "content-type": "image/png" } });
        return Response.json(url.includes("/language/") ? { results: [{ id: 2, short_name: "en" }] } : { results: [rowing] });
      }),
    );
    const store = open_page();
    view(["exercises"]);

    fireEvent.click(await screen.findByRole("button", { name: "Add exercise" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByRole("searchbox", { name: "Search exercise databases" }), { target: { value: "row" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Search" }));
    fireEvent.click(await within(dialog).findByRole("button", { name: /Rowing Machine/ }));
    expect((within(dialog).getByRole("textbox", { name: "Name" }) as HTMLInputElement).value).toBe("Rowing Machine");
    expect(((await within(dialog).findByRole("img", { name: "Picture" })) as HTMLImageElement).src).toBe(shrunk);
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));

    await waitFor(() => expect(store.get_workout_library().exercises).toMatchObject([{ name: "Rowing Machine", measurement: "cardio", muscles: ["Quads"], has_picture: true }]));
    expect(Object.values(store.list_exercise_pictures())).toEqual([shrunk]);
    expect(store.get_workout_library().exercises[0]!.categories).toEqual([store.get_workout_library().categories[0]!.id]);
    expect(store.get_workout_library().categories[0]).toMatchObject({ name: "Cardio", parent_id: null });
    expect(await screen.findByRole("cell", { name: "Rowing Machine" })).toBeTruthy();
  });

  it("shows exercises as a grid of pictures, opens one in place, and changes or removes its picture", async () => {
    const store = open_page();
    const squat = store.save_exercise({ name: "Squat", equipment: "Barbell", picture: "data:image/png;base64,AAAA" });
    store.save_exercise({ name: "Plank", measurement: "duration" });
    view(["exercises"]);

    fireEvent.click(await screen.findByRole("radio", { name: "Grid" }));
    const grid = await screen.findByRole("list", { name: "Exercises" });
    const tiles = within(grid).getAllByRole("listitem");
    expect(tiles.map((tile) => tile.textContent)).toEqual([expect.stringContaining("Plank"), expect.stringMatching(/Measured as Weight & Reps\s*·\s*Equipment Barbell/)]);
    await waitFor(() => expect(tiles[1]!.querySelector("img")?.getAttribute("src")).toBe("data:image/png;base64,AAAA"));
    expect(tiles[0]!.querySelector("img")).toBeNull();

    const hash = location.hash;
    fireEvent.click(within(tiles[1]!).getByRole("link", { name: "Squat" }));
    expect(location.hash).toBe(hash);
    let dialog = await screen.findByRole("dialog");
    expect(((await within(dialog).findByRole("img", { name: "Picture" })) as HTMLImageElement).src).toBe("data:image/png;base64,AAAA");
    fireEvent.change(within(dialog).getByLabelText("Choose a file for picture"), { target: { files: [new File(["x"], "squat.jpg", { type: "image/jpeg" })] } });
    await waitFor(() => expect((within(dialog).getByRole("img", { name: "Picture" }) as HTMLImageElement).src).toBe(shrunk));
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(store.get_exercise_picture(squat)).toBe(shrunk));

    fireEvent.click(await within(grid).findByRole("link", { name: "Squat" }));
    dialog = await screen.findByRole("dialog");
    fireEvent.click(await within(dialog).findByRole("button", { name: "Remove picture" }));
    expect(within(dialog).getByRole("button", { name: "Choose picture" })).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(store.get_exercise_picture(squat)).toBe(""));
  });

  it("files exercises under nested categories, shown as a tree, and renames one keeping what is inside", async () => {
    const store = open_page();
    store.save_exercise({ name: "Fly", categories: ["Push/Chest"] });
    view(["categories"]);

    expect(await screen.findByRole("cell", { name: "Chest" })).toBeTruthy();
    fireEvent.click(await screen.findByRole("button", { name: "Rename Push" }));
    const field = screen.getByRole("textbox", { name: "Rename Push" });
    fireEvent.change(field, { target: { value: "Upper" } });
    fireEvent.keyDown(field, { key: "Enter" });
    await waitFor(() => expect(store.list_workout_categories().map((category) => category.path.join("/"))).toEqual(["Upper", "Upper/Chest"]));
    expect(store.get_workout_library().exercises[0]!.categories).toEqual([store.list_workout_categories()[1]!.id]);
  });

  it("reports weekly totals against the target and personal bests", async () => {
    const store = open_page({ "workouts.weekly_target": 1 });
    const { session } = plan(store);
    store.start_workout(today(), session, new Date().toISOString());
    view(["reports"]);

    expect(await screen.findByRole("img", { name: "Volume per week" })).toBeTruthy();
    expect(screen.getAllByText("1 / 1").length).toBe(1);
    expect(screen.getByText("60 kg · est. 1RM 70 kg")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Report on Bench Press" }));
    expect(await screen.findByText("Most Reps In A Set")).toBeTruthy();
  });
});

describe("workouts settings", () => {
  it("saves its settings", async () => {
    const store = open_page();
    render(<SettingsView />);

    commit(await screen.findByRole("textbox", { name: "Workouts per week" }), "4");
    await waitFor(() => expect(store.get_settings()["workouts.weekly_target"]).toBe(4));
  });
});
