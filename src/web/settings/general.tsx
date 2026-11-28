// The General section of Settings: the units every page shows, and how long History keeps changes. Each feature's own
// sections sit with its page, and sync, backups and the desktop app's own are the base app's.

// ── Imports ──────────────────────────────────────────────────────────────────

import type { PageSettingsProps } from "@x-tech-laboratories/x-app/app/web/app_page";
import { NumberField, Segmented, Select } from "@x-tech-laboratories/x-app/web/react/controls";
import { SettingRow, type SettingsSection } from "@x-tech-laboratories/x-app/web/react/layout";

import { default_history_days } from "../../shared/history/store.ts";
import { shown_units } from "../units.ts";

// ── Units ────────────────────────────────────────────────────────────────────

function units_section(settings: Record<string, unknown>, set_setting: (key: string, value: unknown) => Promise<void>): SettingsSection {
  const unit_row = (key: string, label: string, choices: [string, string], value = settings[key]) => (
    <SettingRow label={label}>
      <Segmented label={label} choices={choices.map((unit) => ({ value: unit, label: unit }))} value={String(value)} on_change={(unit) => void set_setting(key, unit)} />
    </SettingRow>
  );
  return {
    id: "units",
    heading: "Units",
    hint: "Everything is kept in metric and shown in the units chosen here.",
    content: (
      <>
        {unit_row("mass_unit", "Body weight", ["kg", "lb"])}
        {unit_row("workouts.mass_unit", "Workout weight", ["kg", "lb"], shown_units(settings).lifted)}
        {unit_row("length_unit", "Length", ["cm", "in"])}
        {unit_row("distance_unit", "Distance", ["km", "mi"])}
        {unit_row("energy_unit", "Energy", ["kcal", "kJ"])}
        <SettingRow label="Week starts on">
          <Select
            label="Week starts on"
            bare
            options={[[1, "Monday"], [0, "Sunday"], [6, "Saturday"]]}
            value={Number(settings.week_start)}
            on_change={(day) => void set_setting("week_start", day)}
          />
        </SettingRow>
      </>
    ),
  };
}

// ── History ──────────────────────────────────────────────────────────────────

function history_section(settings: Record<string, unknown>, set_setting: (key: string, value: unknown) => Promise<void>): SettingsSection {
  return {
    id: "history",
    heading: "History",
    hint: "Every change to a workout, program, exercise, food, recipe, diary entry or body reading is kept, to look back on or restore under History.",
    content: (
      <SettingRow label="Keep changes for" hint="Older changes are pruned; each item always keeps its latest.">
        <NumberField label="Keep changes for" bare unit="days" min={1} value={Number(settings.history_days)} on_change={(days) => void set_setting("history_days", days ?? default_history_days)} />
      </SettingRow>
    ),
  };
}

// ── Sections ─────────────────────────────────────────────────────────────────

export function general_settings({ settings, set_setting }: PageSettingsProps): SettingsSection[] {
  return [units_section(settings, set_setting), history_section(settings, set_setting)];
}
