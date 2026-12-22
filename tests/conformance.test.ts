import { describe, expect, it, vi } from "vitest";

import { conformance_findings, item_findings, read_only_findings } from "@x-tech-laboratories/x-app/app/conformance";

import { app } from "../src/shared/store.ts";

describe("the Application Standard", () => {
  it("finds nothing in the app's description", () => {
    expect(conformance_findings(app)).toEqual([]);
  });

  it("changes nothing in a call named as a read", async () => {
    // Keep external catalogue lookups offline so read-only checks never hit the network.
    vi.stubGlobal("fetch", () => Promise.reject(new Error("offline")));
    try {
      expect(await read_only_findings(app)).toEqual([]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("answers the item calls in the standard shape", async () => {
    const findings = await item_findings(app, {
      seed: (calls) => {
        calls.save_exercise({ name: "Back Squat", measurement: "weight", equipment: "Barbell", muscles: ["Quadriceps"], notes: "## Cue\nBrace hard." });
        calls.save_program({ name: "Strength", notes: "Three days a week." });
        const workout = calls.start_workout("2026-11-10", null, "2026-11-10T08:00:00.000Z");
        calls.update_workout(workout, { name: "Morning session", notes: "Felt **strong**." });
        const oats = calls.save_food({ name: "Rolled Oats", brand: "Quaker", serving_size: 50, serving_unit: "g", nutrients: { calories: 190 } });
        calls.save_recipe({ name: "Overnight Oats", servings: 1, serving_unit: "bowl", comment: "Prep ahead.", ingredients: [{ food_id: oats, amount: 50, unit: "g" }] });
        calls.save_body_metric({ name: "Waist", kind: "length", comment: "Morning reading" });
      },
    });
    expect(findings).toEqual([]);
  });
});
