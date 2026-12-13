// How Settings shows the reminders' plain rows, drawn by X-App's SettingRows.

import { shown } from "@x-tech-laboratories/x-app/settings";

import { shown_specs } from "../shown.ts";
import { schedule_setting_defaults } from "./settings.ts";

export const schedule_shown = shown_specs(schedule_setting_defaults, {
  "schedule.remind_training": shown("Remind me to train", { kind: "switch" }, "The desktop and Android apps show a notification as each training day's session comes due, even when closed."),
  "schedule.training_day_time": shown("Reminder time on training days", { kind: "time" }, "When a training day without a time of its own is reminded of.", { enabled_when: { key: "schedule.remind_training" } }),
  "schedule.remind_meals": shown(
    "Remind me of meals",
    { kind: "switch" },
    "The desktop and Android apps show a notification as each meal with a start time begins, unless something is already logged in it, even when closed.",
  ),
});
