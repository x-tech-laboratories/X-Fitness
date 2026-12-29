// @vitest-environment jsdom
import "@x-tech-laboratories/x-app/web/react/test_stubs";
import { DatabaseSync } from "node:sqlite";

import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Client } from "@x-tech-laboratories/x-app/electron/bridge";

import { bind_methods, open_store, type FitnessMethods } from "../src/shared/store.ts";
import { set_page_api } from "../src/web/api.ts";
import { App } from "./fitness_pages.tsx";
import { workout_energy_by_day } from "../src/web/overview/OverviewView.tsx";

// The page's calls answered by a real store on a throwaway database, as the desktop app would, which needs no sign-in.
function fake_page(): FitnessMethods {
  const database = new DatabaseSync(":memory:");
  open_store(database);
  const methods = bind_methods(() => database, () => undefined);
  const calls = Object.fromEntries(Object.entries(methods).map(([name, call]) => [name, async (...args: unknown[]) => (call as (...args: unknown[]) => unknown)(...args)]));
  set_page_api({ host: "desktop", calls: calls as unknown as Client<FitnessMethods>, device: null, backups: null, on_change: () => () => undefined });
  return methods;
}

function go(hash: string) {
  act(() => {
    window.location.hash = hash;
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 10, 10, 12, 0));
  window.localStorage.clear();
  window.location.hash = "";
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("sidebar", () => {
  it("lists each feature's pages under it and opens one when picked", async () => {
    fake_page();
    render(<App />);

    const tree = await screen.findByRole("tree", { name: "Main" });
    expect(within(tree).getAllByRole("treeitem").map((row) => row.getAttribute("aria-level"))).toContain("2");
    expect(tree.querySelector("[data-id='section:overview']")?.getAttribute("aria-selected")).toBe("true");

    fireEvent.click(within(tree).getByText("Reports", { selector: "[data-id='body/reports'] *" }));
    expect(window.location.hash).toBe("#/body/reports");
    go("#/body/reports");
    expect(await screen.findByRole("heading", { level: 1, name: /Reports/ })).toBeTruthy();
    expect(tree.querySelector("[data-id='body/reports']")?.getAttribute("aria-selected")).toBe("true");
  });

  it("lists Reports first in every section and opens it when the section is picked", async () => {
    fake_page();
    render(<App />);

    const tree = await screen.findByRole("tree", { name: "Main" });
    for (const section of ["workouts", "diet", "body"]) expect(tree.querySelector(`[data-id^='${section}/']`)?.getAttribute("data-id")).toBe(`${section}/reports`);
    go("#/diet");
    expect(await screen.findByRole("heading", { level: 1, name: /Reports/ })).toBeTruthy();
  });

  it("folds a feature shut, lighting it up in place of its hidden page", () => {
    fake_page();
    render(<App />);
    go("#/workouts/log");

    fireEvent.click(screen.getByRole("button", { name: "Collapse Workouts" }));
    const tree = screen.getByRole("tree", { name: "Main" });
    expect(tree.querySelector("[data-id='workouts/log']")).toBeNull();
    expect(tree.querySelector("[data-id='section:workouts']")?.getAttribute("aria-selected")).toBe("true");
  });
});

describe("overview", () => {
  it("shows today's eating, the week's training and each metric read lately", async () => {
    const store = fake_page();
    store.set_body_reading("weight", "2026-11-01", 82);
    store.set_body_reading("weight", "2026-11-10", 80.5);
    render(<App />);

    expect(await screen.findByText("Workouts this week")).toBeTruthy();
    expect(await screen.findByText("No workouts yet.")).toBeTruthy();
    expect(screen.getByText("Nothing logged today.")).toBeTruthy();
    expect(await screen.findByText("80.5 kg")).toBeTruthy();
    expect(screen.getByText(/-1\.5 kg in 90 days/)).toBeTruthy();
    expect(await screen.findByRole("heading", { name: "Energy and weight, last 30 days" })).toBeTruthy();
    expect(screen.getByText("Weight (kg)")).toBeTruthy();
  });

  it("adds up each day's workout energy, leaving out workouts with no weight", () => {
    const workout = { workout_id: "a", name: "Run", seconds: 1800 };
    expect(
      workout_energy_by_day([
        { ...workout, date: "2026-11-09", calories: 300 },
        { ...workout, date: "2026-11-08", calories: 200 },
        { ...workout, date: "2026-11-09", calories: 100 },
        { ...workout, date: "2026-11-07", calories: null },
      ]),
    ).toEqual([["2026-11-08", 200], ["2026-11-09", 400]]);
  });
});

describe("next actions", () => {
  it("lists each meal and the followed program's next session, a missed one marked", async () => {
    const store = fake_page();
    const program = store.save_program({ name: "PPL" });
    store.save_program_session(program, { name: "Push", entries: [] });
    store.set_setting("workouts.schedule", { program, rule: "FREQ=WEEKLY;BYDAY=WE;BYHOUR=18;BYMINUTE=0", start: "2026-11-10" });
    render(<App />);

    const table = await screen.findByRole("table", { name: "Next actions" });
    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows.map((row) => within(row).getByRole("link").textContent)).toEqual(["Eat Lunch", "Eat Dinner", "Eat Breakfast", "Do Push"]);
    expect(within(rows[0]!).getByText("Missed")).toBeTruthy();
    expect(within(rows[3]!).getByRole("link").getAttribute("href")).toBe("#/workouts/log");
  });
});

describe("history page", () => {
  it("lists the latest changes and brings a deleted food back", async () => {
    const store = fake_page();
    const oats = store.save_food({ name: "Oats", serving_size: 50, serving_unit: "g", nutrients: { calories: 190 } });
    store.delete_food(oats);
    render(<App />);
    go("#/history");

    const row = (await screen.findAllByRole("row")).find((each) => each.textContent?.includes("Deleted"))!;
    expect(row.textContent).toContain("Oats");
    fireEvent.click(within(row).getByRole("button", { name: "Bring back" }));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Bring back" }));
    await waitFor(() => expect(store.get_diet().foods.map((food) => food.name)).toEqual(["Oats"]));
  });
});
