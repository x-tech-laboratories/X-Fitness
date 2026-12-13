// How Settings shows the plain rows every device shares: the units, the week's first day and how long History keeps
// changes, each one's label, hint and control, drawn by X-App's SettingRows; and the helper each feature's own uses.

// ── Imports ──────────────────────────────────────────────────────────────────

import { shown, type SettingShow, type SettingSpec } from "@x-tech-laboratories/x-app/settings";

import { default_history_days } from "./history/store.ts";
import { common_setting_defaults } from "./settings.ts";

// ── Specs ────────────────────────────────────────────────────────────────────

// Each row's spec with its default from the table given, which an emptied number goes back to.
export function shown_specs(defaults: Record<string, unknown>, rows: Record<string, { show: SettingShow }>): Record<string, SettingSpec> {
  return Object.fromEntries(Object.entries(rows).map(([key, row]) => [key, { default: defaults[key], ...row }]));
}

// A unit's two choices, each labelled with itself.
export function unit_shown(label: string, units: [string, string]): { show: SettingShow } {
  return shown(label, { kind: "segmented", choices: units.map((unit) => ({ value: unit, label: unit })) });
}

// ── General ──────────────────────────────────────────────────────────────────

export const common_shown = shown_specs({ ...common_setting_defaults, history_days: default_history_days }, {
  mass_unit: unit_shown("Body weight", ["kg", "lb"]),
  // Follows the body weight's unit until chosen on its own; the page shows that as its default.
  "workouts.mass_unit": unit_shown("Workout weight", ["kg", "lb"]),
  length_unit: unit_shown("Length", ["cm", "in"]),
  distance_unit: unit_shown("Distance", ["km", "mi"]),
  energy_unit: unit_shown("Energy", ["kcal", "kJ"]),
  week_start: shown("Week starts on", {
    kind: "select",
    choices: [
      { value: 1, label: "Monday" },
      { value: 0, label: "Sunday" },
      { value: 6, label: "Saturday" },
    ],
  }),
  history_days: shown("Keep changes for", { kind: "number", min: 1, unit: "days" }, "Older changes are pruned; each item always keeps its latest."),
});
