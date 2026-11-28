// The desktop app's own part beside the base app's: its tray rows, worked out apart from Electron.

import { describe, expect, it, vi } from "vitest";

import { due_label, running_workouts, tray_rows, tray_view, type TrayActions, type TrayState } from "../src/main/tray_menu.ts";
import type { NextAction } from "../src/shared/schedule/model.ts";
import type { Workout } from "../src/shared/workouts/model.ts";

// ============================================================================
// Tray menu
// ============================================================================

const workout = (changes: Partial<Workout>): Workout => ({ id: "w1", date: "2026-11-19", name: "Push", session_id: "", started_at: "", finished_at: "", notes: "", entries: [], ...changes });
const action = (changes: Partial<NextAction>): NextAction => ({ kind: "meal", id: "m1", title: "Eat Lunch", due: "2026-11-19T12:30", overdue: false, ...changes });

describe("the tray menu", () => {
  const now = new Date("2026-11-19T18:42:10Z");

  it("finds only workouts started and not finished, with how long they ran", () => {
    const workouts = [
      workout({ id: "running", started_at: "2026-11-19T18:00:00Z" }),
      workout({ id: "done", started_at: "2026-11-19T08:00:00Z", finished_at: "2026-11-19T09:00:00Z" }),
      workout({ id: "planned" }),
      workout({ id: "nameless", name: "", started_at: "2026-11-19T18:42:00Z" }),
    ];

    expect(running_workouts(workouts, now)).toEqual([
      { id: "running", name: "Push", seconds: 2530 },
      { id: "nameless", name: "Workout", seconds: 10 },
    ]);
  });

  it("says when an action is due as briefly as it can", () => {
    expect(due_label(action({}), "2026-11-19")).toBe("12:30");
    expect(due_label(action({ due: "2026-11-20T08:00" }), "2026-11-19")).toBe("tomorrow 08:00");
    expect(due_label(action({ due: "2026-11-23" }), "2026-11-19")).toBe("2026-11-23");
    expect(due_label(action({ due: "2026-11-19" }), "2026-11-19")).toBe("today");
    expect(due_label(action({ overdue: true }), "2026-11-19")).toBe("missed");
  });

  const actions = (): TrayActions => ({ open_route: vi.fn(), finish_workout: vi.fn() });
  const labels = (state: TrayState) => tray_view(state, actions()).rows.map((row) => (row.kind === "item" ? row.label : "—"));

  it("lists a running workout with Finish, then the next three actions, above the base app's commands", () => {
    const state: TrayState = {
      workouts: [{ id: "w1", name: "Push", seconds: 2530 }],
      next: [action({ id: "a" }), action({ id: "b", title: "Eat Dinner", due: "2026-11-19T19:00" }), action({ id: "c", title: "Do Pull", kind: "workout", due: "2026-11-20" }), action({ id: "d" })],
      today: "2026-11-19",
    };

    expect(labels(state)).toEqual(["Push — 42:10", "Finish workout", "—", "Eat Lunch — 12:30", "Eat Dinner — 19:00", "Do Pull — tomorrow"]);
    expect(tray_view(state, actions()).tooltip).toBe("X-Fitness\nPush — 42:10");
  });

  it("finishes the workout and opens the page where each row points", () => {
    const state: TrayState = { workouts: [{ id: "w1", name: "Push", seconds: 60 }], next: [action({})], today: "2026-11-19" };
    const done = actions();
    const rows = tray_view(state, done).rows.filter((row) => row.kind === "item");

    for (const row of rows) row.run();

    expect(done.finish_workout).toHaveBeenCalledWith("w1");
    expect(done.open_route).toHaveBeenCalledWith("#/workouts/log");
    expect(done.open_route).toHaveBeenCalledWith("#/overview");
  });

  it("adds no rows when nothing runs or comes next", () => {
    const state: TrayState = { workouts: [], next: [], today: "2026-11-19" };

    expect(labels(state)).toEqual([]);
    expect(tray_view(state, actions()).tooltip).toBe("X-Fitness");
  });

  it("reads today's workouts and the next actions through the daemon, and finishes a workout there", async () => {
    const call = vi.fn(async (method: string, _args?: unknown[]): Promise<unknown> => (method === "list_workouts" ? [workout({ started_at: new Date(Date.now() - 60_000).toISOString() })] : method === "list_next_actions" ? [action({})] : undefined));
    const open = vi.fn();

    const view = await tray_rows({ call, open });
    const finish = view.rows.find((row) => row.kind === "item" && row.label === "Finish workout");
    if (finish?.kind === "item") await finish.run();

    expect(call).toHaveBeenCalledWith("list_workouts", [expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/)]);
    expect(call).toHaveBeenCalledWith("finish_workout", ["w1", expect.any(String)]);
    expect(view.tooltip).toContain("Push");
  });
});

