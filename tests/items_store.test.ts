import { DatabaseSync } from "node:sqlite";

import { describe, expect, it } from "vitest";

import { bind_methods, open_store } from "../src/shared/store.ts";

function setup() {
  const database = new DatabaseSync(":memory:");
  open_store(database);
  return bind_methods(() => database, () => {});
}

describe("items API", () => {
  it("lists item kinds, searches across features, gets items and returns Markdown texts", async () => {
    const store = setup();
    const squat = store.save_exercise({ name: "Back Squat", measurement: "weight", equipment: "Barbell", muscles: ["Quadriceps"], notes: "## Form\nKeep **chest** up." });
    const program = store.save_program({ name: "PPL", notes: "Push, pull, legs." });
    const workout = store.start_workout("2026-11-10", null, "2026-11-10T09:00:00.000Z");
    store.update_workout(workout, { name: "Leg Day", notes: "Hit a new squat PR." });
    const oats = store.save_food({ name: "Rolled Oats", brand: "Quaker", serving_size: 50, serving_unit: "g", nutrients: { calories: 190 } });
    const recipe = store.save_recipe({ name: "Oat Bowl", servings: 1, serving_unit: "bowl", comment: "Quick breakfast", ingredients: [{ food_id: oats, amount: 50, unit: "g" }] });
    const metric = store.save_body_metric({ name: "Waist", kind: "length", comment: "Measured at navel" });

    const kinds = await store.list_item_kinds();
    expect(kinds.map((kind) => kind.kind)).toEqual(["workout", "exercise", "program", "food", "recipe", "metric"]);

    const found = await store.search_items("squat", 10);
    expect(found.map((item) => item.id)).toEqual([squat, workout]);
    expect(found[0]!.link).toBe(`x-fitness://exercise/${squat}`);
    expect(found[0]!.snippet).toBe("Form Keep chest up.");

    const fetched = await store.get_items([program, oats, recipe, metric]);
    expect(fetched.map((item) => item.kind).sort()).toEqual(["food", "metric", "program", "recipe"]);

    const texts = await store.get_item_texts([squat, program, oats]);
    expect(texts.map((entry) => entry.id).sort()).toEqual([program, squat].sort());
    expect(texts.find((entry) => entry.id === squat)?.format).toBe("markdown");
    expect(texts.find((entry) => entry.id === squat)?.text).toContain("## Form");
  });

  it("reports created, edited and deleted items through list_item_changes", async () => {
    const store = setup();
    const exercise = store.save_exercise({ name: "Bench Press", measurement: "weight" });
    store.delete_exercise(exercise);

    const changes = await store.list_item_changes(null, 20);
    const entry = changes.find((change) => change.id === exercise);
    expect(entry).toBeDefined();
    expect(entry?.is_deleted).toBe(true);
    expect(entry?.kind).toBe("exercise");
  });
});
