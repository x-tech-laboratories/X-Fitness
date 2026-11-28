// The sections of the app in the order the sidebar lists them: the Overview and History, then each feature with its own
// pages folding open under it and its own settings.

// ── Imports ──────────────────────────────────────────────────────────────────

import type { AppPage } from "@x-tech-laboratories/x-app/app/web/app_page";
import { HistoryView } from "@x-tech-laboratories/x-app/app/web/item_history";

import { BodyView, body_pages, body_settings } from "./body/index.tsx";
import { CalculatorsView, calculators_pages, calculators_settings } from "./calculators/index.tsx";
import { DietView, diet_pages, diet_settings } from "./diet/index.tsx";
import { GoalsView, goals_pages } from "./goals/index.tsx";
import { OverviewView } from "./overview/OverviewView.tsx";
import { WorkoutsView, workouts_pages, workouts_settings } from "./workouts/index.tsx";

// ── Pages ────────────────────────────────────────────────────────────────────

export const pages: AppPage[] = [
  { id: "overview", label: "Overview", view: () => <OverviewView /> },
  { id: "history", label: "History", view: () => <HistoryView subtitle="The latest changes to workouts, programs, exercises, foods, recipes, the diary and body readings." /> },
  { id: "diet", label: "Diet", children: diet_pages, view: (parts) => <DietView parts={parts} />, settings: diet_settings },
  { id: "workouts", label: "Workouts", children: workouts_pages, view: (parts) => <WorkoutsView parts={parts} />, settings: workouts_settings },
  { id: "body", label: "Body", children: body_pages, view: (parts) => <BodyView parts={parts} />, settings: body_settings },
  { id: "goals", label: "Goals", children: goals_pages, view: () => <GoalsView /> },
  { id: "calculators", label: "Calculators", children: calculators_pages, view: () => <CalculatorsView />, settings: calculators_settings },
];
