// The General section of Settings: the units every page shows, and how long History keeps changes. Each feature's own
// sections sit with its page, and sync, backups and the desktop app's own are the base app's.

// ── Imports ──────────────────────────────────────────────────────────────────

import type { PageSettingsProps } from "@x-tech-laboratories/x-app/app/web/app_page";
import { Segmented } from "@x-tech-laboratories/x-app/web/react/controls";
import { SettingRow, type SettingsSection } from "@x-tech-laboratories/x-app/web/react/layout";
import { SettingRows } from "@x-tech-laboratories/x-app/web/react/setting_rows";

import { common_shown } from "../../shared/shown.ts";
import { shown_units } from "../units.ts";

// ── Sections ─────────────────────────────────────────────────────────────────

export function general_settings({ settings, set_setting }: PageSettingsProps): SettingsSection[] {
  const rows = (keys: string[]) => <SettingRows specs={common_shown} keys={keys} settings={settings} set_setting={set_setting} />;
  return [
    {
      id: "units",
      heading: "Units",
      hint: "Everything is kept in metric and shown in the units chosen here.",
      content: (
        <>
          {rows(["mass_unit"])}
          {/* Follows the body weight's unit until chosen on its own. */}
          <SettingRow label="Workout weight">
            <Segmented
              label="Workout weight"
              choices={["kg", "lb"].map((unit) => ({ value: unit, label: unit }))}
              value={shown_units(settings).lifted}
              on_change={(unit) => void set_setting("workouts.mass_unit", unit)}
            />
          </SettingRow>
          {rows(["length_unit", "distance_unit", "energy_unit", "week_start"])}
        </>
      ),
    },
    {
      id: "history",
      heading: "History",
      hint: "Every change to a workout, program, exercise, food, recipe, diary entry or body reading is kept, to look back on or restore under History.",
      content: rows(["history_days"]),
    },
  ];
}
