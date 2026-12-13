// How Settings shows the workouts' plain rows, drawn by X-App's SettingRows.

import { shown } from "@x-tech-laboratories/x-app/settings";

import { shown_specs } from "../shown.ts";
import { workout_setting_defaults } from "./settings.ts";

export const workouts_shown = shown_specs(workout_setting_defaults, {
  "workouts.rest_sound": shown("Rest timer chime", { kind: "switch" }, "Play a short chime when a rest timer runs out; the message shows either way."),
});
