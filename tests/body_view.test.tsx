// @vitest-environment jsdom
import "@x-tech-laboratories/x-app/web/react/test_stubs";
import { DatabaseSync } from "node:sqlite";

import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Client } from "@x-tech-laboratories/x-app/electron/bridge";
import { Dialogs } from "@x-tech-laboratories/x-app/web/react/dialog";

import { bind_methods, open_store, type FitnessMethods } from "../src/shared/store.ts";
import { set_page_api } from "../src/web/api.ts";
import { BodyView } from "../src/web/body/index.tsx";
import { SettingsView } from "./fitness_pages.tsx";

// The page's calls answered by a real store on a throwaway database, as a host would.
function fake_page(): FitnessMethods {
  const database = new DatabaseSync(":memory:");
  open_store(database);
  const methods = bind_methods(() => database, () => undefined);
  const calls = Object.fromEntries(Object.entries(methods).map(([name, call]) => [name, async (...args: unknown[]) => (call as (...args: unknown[]) => unknown)(...args)]));
  set_page_api({ host: "web", calls: calls as unknown as Client<FitnessMethods>, device: null, backups: null, on_change: () => () => undefined });
  return methods;
}

function show(parts: string[]) {
  return render(<><BodyView parts={parts} /><Dialogs /></>);
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 10, 10, 12, 0));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("body metrics page", () => {
  it("saves a reading when its field is left, with the change since the one before", async () => {
    const store = fake_page();
    store.set_body_reading("weight", "2026-11-08", 80);
    show(["metrics"]);

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Metrics");
    const weight = await screen.findByRole("textbox", { name: "Weight" });
    expect(screen.getByRole("row", { name: /Weight/ }).textContent).toContain("80 kg on 2026-11-08");
    fireEvent.change(weight, { target: { value: "81.5" } });
    fireEvent.blur(weight);
    await waitFor(() => expect(store.get_body_day("2026-11-10").rows[0]?.value).toBe(81.5));
    await waitFor(() => expect(screen.getByRole("row", { name: /Weight/ }).textContent).toContain("(+1.5 kg)"));
  });

  it("shows readings in pounds and keeps them in kg, and gives BMI once a height is set", async () => {
    const store = fake_page();
    store.set_setting("mass_unit", "lb");
    store.set_body_reading("height", "2026-01-01", 180);
    show(["metrics"]);

    const weight = await screen.findByRole("textbox", { name: "Weight" });
    fireEvent.change(weight, { target: { value: "180" } });
    fireEvent.blur(weight);
    await waitFor(() => expect(store.get_body_day("2026-11-10").rows[0]?.value).toBeCloseTo(81.65, 2));
    expect(await screen.findByText("BMI 25.2, from 180 lb on 2026-11-10.")).toBeTruthy();
  });

  it("steps between days and keeps each day's note", async () => {
    const store = fake_page();
    store.set_body_note("2026-11-09", "travel");
    show(["log"]);

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Metrics");

    await screen.findByRole("textbox", { name: "Weight" });
    fireEvent.click(screen.getByRole("button", { name: "Previous day" }));
    expect(((await screen.findByDisplayValue("travel")) as HTMLTextAreaElement).value).toBe("travel");
    fireEvent.click(screen.getByRole("button", { name: "Today" }));
    const note = await screen.findByLabelText("Note");
    await waitFor(() => expect((note as HTMLTextAreaElement).value).toBe(""));
    fireEvent.change(note, { target: { value: "rest day" } });
    fireEvent.blur(note);
    await waitFor(() => expect(store.get_body_day("2026-11-10").comment).toBe("rest day"));
  });
});

describe("where to pinch a skinfold", () => {
  it("offers the site's picture beside a skinfold metric's name, and nothing beside other metrics", async () => {
    fake_page();
    show(["metrics"]);

    const belly = await screen.findByRole("row", { name: /Belly Skinfold/ });
    const where = within(belly).getByRole("button", { name: "Where to pinch for Belly Skinfold" });
    expect(where.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(where);
    const popover = await screen.findByRole("dialog", { name: "Where to pinch for Belly Skinfold" });
    expect(within(popover).getByRole("img", { name: "Where to pinch the belly skinfold: a vertical fold 2 cm to the right of the navel." })).toBeTruthy();
    expect(within(popover).getByText("Seen from the front, so your right side is on the left.")).toBeTruthy();
    expect(where.getAttribute("aria-expanded")).toBe("true");
    expect(within(screen.getByRole("row", { name: /Weight/ })).queryByRole("button", { name: /^Where/ })).toBeNull();
    expect(within(screen.getByRole("row", { name: /Waist/ })).queryByRole("button", { name: /^Where/ })).toBeNull();
  });

  it("shows the site in a skinfold metric's dialog, following the role picked there", async () => {
    fake_page();
    show(["metrics"]);

    fireEvent.click(await screen.findByRole("button", { name: "Edit Chest Skinfold" }));
    const dialog = await screen.findByRole("dialog", { name: "Edit Chest Skinfold" });
    expect(within(dialog).getByRole("img", { name: /^Where to pinch the chest skinfold: a diagonal fold/ })).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText("Stands for"), { target: { value: "skinfold_subscapular" } });
    expect(await within(dialog).findByRole("img", { name: /^Where to pinch the shoulder blade skinfold/ })).toBeTruthy();
    expect(within(dialog).getByText("Seen from behind, so your right side is on the right.")).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText("Stands for"), { target: { value: "" } });
    await waitFor(() => expect(within(dialog).queryByRole("img")).toBeNull());
    fireEvent(dialog, new Event("cancel"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
});

describe("body reports", () => {
  it("shows the figures, the trend chart with the weight goal from Goals and the history", async () => {
    const store = fake_page();
    store.set_body_goal("weight", 75);
    store.set_body_reading("weight", "2026-11-01", 83);
    store.set_body_reading("weight", "2026-11-10", 81.5);
    store.set_body_note("2026-11-10", "morning");
    show(["reports"]);

    const latest = await screen.findByText("Latest");
    expect(latest.parentElement?.textContent).toContain("81.5 kg");
    expect(screen.getByText("Change").parentElement?.textContent).toContain("-1.5 kg");
    expect(screen.getByText("To Go").parentElement?.textContent).toContain("-6.5 kg");
    const chart = screen.getByRole("img", { name: "Weight (kg)" });
    expect(chart.querySelectorAll("circle")).toHaveLength(2);
    expect(screen.getByText("Goal", { selector: ".tile-label" }).parentElement?.textContent).toContain("75 kg");
    expect(within(chart).getByText("Goal: 75 kg")).toBeTruthy();
    expect(await screen.findByText("morning")).toBeTruthy();
  });

  it("says so when the chosen metric has no readings in range", async () => {
    fake_page();
    show(["reports"]);
    fireEvent.change(await screen.findByLabelText("Metric"), { target: { value: "waist" } });
    expect(await screen.findByText("No Waist readings in this range.")).toBeTruthy();
  });

  it("cards every metric read in range, reports on one when picked, and compares their change in percent", async () => {
    const store = fake_page();
    store.set_body_reading("weight", "2026-11-01", 80);
    store.set_body_reading("weight", "2026-11-10", 76);
    store.set_body_reading("waist", "2026-11-01", 90);
    store.set_body_reading("waist", "2026-11-10", 99);
    show(["reports"]);

    const waist_card = await screen.findByRole("button", { name: /^Waist.*99 cm/ });
    expect(waist_card.textContent).toContain("99 cm");
    expect(waist_card.textContent).toContain("+9 cm");
    fireEvent.click(waist_card);
    expect(await screen.findByRole("img", { name: "Waist (cm)" })).toBeTruthy();

    const compare = screen.getByRole("img", { name: "Change since the start of the range (%)" });
    expect(compare.querySelectorAll("path")).toHaveLength(2);
    expect([...compare.querySelectorAll("path > title")].map((title) => title.textContent)).toEqual(["Weight", "Waist"]);
  });
});

describe("body metrics dialog", () => {
  it("adds a metric with a custom unit and no goal, which its row then shows", async () => {
    const store = fake_page();
    show(["metrics"]);

    fireEvent.click(await screen.findByRole("button", { name: "Add metric" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).queryByRole("button", { name: "Move up" })).toBeNull();
    fireEvent.change(within(dialog).getByLabelText("Name"), { target: { value: "Blood Pressure" } });
    fireEvent.change(within(dialog).getByLabelText("Measured in"), { target: { value: "custom" } });
    fireEvent.change(within(dialog).getByLabelText("Unit"), { target: { value: "mmHg" } });
    expect(within(dialog).queryByRole("textbox", { name: "Goal" })).toBeNull();
    expect(within(dialog).queryByText("Goal")).toBeNull();
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));

    await waitFor(() => expect(store.list_body_metrics().at(-1)).toMatchObject({ name: "Blood Pressure", kind: "custom", unit: "mmHg" }));
    expect(store.list_body_metrics().at(-1)).not.toHaveProperty("goal");
    expect(store.list_body_goals()).toEqual([]);
    await waitFor(() => expect(screen.getByRole("row", { name: /Blood Pressure/ })).toBeTruthy());
    expect(screen.queryByRole("columnheader", { name: "Goal" })).toBeNull();
  });

  it("edits a metric from its row's one button, with its readings named in the dialog", async () => {
    const store = fake_page();
    store.set_body_reading("waist", "2026-11-01", 90);
    store.set_body_reading("waist", "2026-11-08", 89);
    show(["metrics"]);

    const row = await screen.findByRole("row", { name: /Waist/ });
    expect(within(row).getAllByRole("button").map((button) => button.getAttribute("title") ?? button.textContent)).toContain("Edit");
    expect(within(row).queryByRole("button", { name: /History|Delete|Move/ })).toBeNull();
    fireEvent.click(within(row).getByRole("button", { name: "Edit Waist" }));
    const dialog = await screen.findByRole("dialog", { name: "Edit Waist" });
    expect(await within(dialog).findByText("2 readings, last taken 2026-11-08.")).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: "History of Waist" })).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText("Name"), { target: { value: "Belly" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(store.list_body_metrics().find((metric) => metric.id === "waist")?.name).toBe("Belly"));
  });

  it("moves a metric and deletes one with its readings after saying how many, both from the dialog", async () => {
    const store = fake_page();
    store.set_body_reading("neck", "2026-11-01", 38);
    show(["metrics"]);

    fireEvent.click(await screen.findByRole("button", { name: "Edit Weight" }));
    let dialog = await screen.findByRole("dialog", { name: "Edit Weight" });
    expect((await within(dialog).findByRole("button", { name: "Move up" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(within(dialog).getByRole("button", { name: "Move down" }));
    await waitFor(() => expect(store.list_body_metrics()[1]?.id).toBe("weight"));
    await waitFor(() => expect((within(dialog).getByRole("button", { name: "Move up" }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent(dialog, new Event("cancel"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    fireEvent.click(screen.getByRole("button", { name: "Edit Neck" }));
    dialog = await screen.findByRole("dialog", { name: "Edit Neck" });
    fireEvent.click(await within(dialog).findByRole("button", { name: "Delete Neck" }));
    const confirm = await screen.findByRole("dialog", { name: 'Delete metric "Neck"?' });
    expect(within(confirm).getByText("Its 1 reading is deleted with it.")).toBeTruthy();
    fireEvent.click(within(confirm).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(store.list_body_metrics().some((metric) => metric.id === "neck")).toBe(false));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
});

describe("you on the metrics page", () => {
  it("edits the sex and the birth date above the readings, and Settings has no Body section", async () => {
    const store = fake_page();
    show(["metrics"]);

    expect(await screen.findByRole("textbox", { name: "Weight" })).toBeTruthy();
    fireEvent.change(screen.getByRole("combobox", { name: "Sex" }), { target: { value: "female" } });
    await waitFor(() => expect(store.get_settings()["body.sex"]).toBe("female"));
    const birth_date = screen.getByLabelText("Birth date");
    fireEvent.change(birth_date, { target: { value: "1990-05-31" } });
    fireEvent.blur(birth_date);
    await waitFor(() => expect(store.get_settings()["body.birth_date"]).toBe("1990-05-31"));
    expect(await screen.findByText("36 years old")).toBeTruthy();

    cleanup();
    render(<SettingsView />);
    expect(await screen.findByRole("radiogroup", { name: "BMR formula" })).toBeTruthy();
    expect(screen.queryByRole("textbox", { name: "Height" })).toBeNull();
    expect(screen.queryByRole("combobox", { name: "Sex" })).toBeNull();
  });
});
