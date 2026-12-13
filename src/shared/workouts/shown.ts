// How Settings shows the workouts' plain rows, drawn by X-App's SettingRows.

import { shown } from "@x-tech-laboratories/x-app/settings";

import { shown_specs } from "../shown.ts";
import { workout_setting_defaults } from "./settings.ts";

export const workouts_shown = shown_specs(workout_setting_defaults, {
  "workouts.default_rest": shown(
    "Default rest",
    { kind: "number", min: 0, step: 15, unit: "s" },
    "Seconds of rest a new session exercise starts with, and what the timer counts for an exercise added mid-workout.",
  ),
  "workouts.weekly_target": shown("Workouts per week", { kind: "number", min: 0 }, "The target each week in Reports is measured against."),
  "workouts.rest_sound": shown("Rest timer chime", { kind: "switch" }, "Play a short chime when a rest timer runs out; the message shows either way."),
});
