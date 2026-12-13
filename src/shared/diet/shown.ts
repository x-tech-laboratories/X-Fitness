// How Settings shows the diet's plain rows, drawn by X-App's SettingRows.

import { shown } from "@x-tech-laboratories/x-app/settings";

import { shown_specs } from "../shown.ts";
import { diet_setting_defaults } from "./settings.ts";

export const diet_shown = shown_specs(diet_setting_defaults, {
  "diet.prefill_grocery_comment": shown(
    "Prefill grocery comments from the food",
    { kind: "switch" },
    "A new grocery line's comment starts as the food's own comment; the line's copy can be edited without touching the food.",
  ),
});
