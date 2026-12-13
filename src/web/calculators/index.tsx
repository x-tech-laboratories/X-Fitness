// The Calculators section: its page for working numbers out, and its own settings.

// ── Imports ──────────────────────────────────────────────────────────────────

import { NumberField } from "@x-tech-laboratories/x-app/web/react/controls";
import type { SettingsSection } from "@x-tech-laboratories/x-app/web/react/layout";
import { PageHeading, SettingRow } from "@x-tech-laboratories/x-app/web/react/layout";
import { SettingRows } from "@x-tech-laboratories/x-app/web/react/setting_rows";
import { Loaded } from "@x-tech-laboratories/x-app/web/react/states";
import type { AppSubpage, PageSettingsProps } from "@x-tech-laboratories/x-app/app/web/app_page";

import { use_settings } from "../api.ts";
import { calculators_shown } from "../../shared/calculators/shown.ts";
import { shown_units } from "../units.ts";
import { CalculateTab } from "./CalculateTab.tsx";

// ── View ─────────────────────────────────────────────────────────────────────

export const calculators_pages: AppSubpage[] = [{ id: "calculate", label: "Calculators" }];

export function CalculatorsView() {
  const settings = use_settings();

  return (
    <>
      <PageHeading title="Calculators" />
      <div className="stack">
        <Loaded resource={settings}>
          {(values) => <CalculateTab units={shown_units(values)} />}
        </Loaded>
      </div>
    </>
  );
}

// ── Settings ─────────────────────────────────────────────────────────────────

// The basal rate's formula and how far back the measured energy reads; activity and the energy source are on Goals.
function CalculatorSettings({ settings, set_setting }: PageSettingsProps) {
  return (
    <>
      <SettingRows specs={calculators_shown} keys={["calculators.bmr_formula"]} settings={settings} set_setting={set_setting} />
      <SettingRow label="Days measured over" hint="How far back the diary and the weight trend are read for the measured daily energy.">
        <NumberField bare label="Days measured over" value={Number(settings["calculators.measured_days"]) || 28} min={7} step={7} unit="days" on_change={(value) => value && void set_setting("calculators.measured_days", value)} />
      </SettingRow>
    </>
  );
}

export function calculators_settings(props: PageSettingsProps): SettingsSection[] {
  return [
    {
      id: "calculators",
      heading: "Calculators",
      hint: "How the daily energy is worked out; the activity and whether it is measured from your log are set on Goals.",
      content: <CalculatorSettings {...props} />,
    },
  ];
}
