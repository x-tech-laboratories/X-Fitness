// The Goals section: the body goals and a plan that sets the diet's targets.

// ── Imports ──────────────────────────────────────────────────────────────────

import { PageHeading } from "@x-tech-laboratories/x-app/web/react/layout";
import { Loaded } from "@x-tech-laboratories/x-app/web/react/states";
import type { AppSubpage } from "@x-tech-laboratories/x-app/app/web/app_page";

import { use_settings } from "../api.ts";
import { shown_units } from "../units.ts";
import { GoalsTab } from "./GoalsTab.tsx";

// ── View ─────────────────────────────────────────────────────────────────────

export const goals_pages: AppSubpage[] = [{ id: "plan", label: "Goals" }];

export function GoalsView() {
  const settings = use_settings();

  return (
    <>
      <PageHeading title="Goals" />
      <div className="stack">
        <Loaded resource={settings}>
          {(values) => <GoalsTab settings={values} units={shown_units(values)} />}
        </Loaded>
      </div>
    </>
  );
}
