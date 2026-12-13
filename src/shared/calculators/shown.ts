// How Settings and Goals show the calculators' plain rows, drawn by X-App's SettingRows.

import { shown } from "@x-tech-laboratories/x-app/settings";

import { shown_specs } from "../shown.ts";
import { activities, bmr_formulas } from "./formulas.ts";
import { calculators_setting_defaults } from "./settings.ts";

const guess = [{ value: "", label: "Guess from the names" }];

const met_hint = "The work of this kind of exercise as a multiple of resting; runs go by their pace.";

export const calculators_shown = shown_specs(calculators_setting_defaults, {
  "calculators.bmr_formula": shown(
    "BMR formula",
    { kind: "select", choices: bmr_formulas.map((formula) => ({ value: formula.key, label: formula.label })) },
    "Katch-McArdle works from lean mass, so it needs a body fat; without one Mifflin-St Jeor is used.",
  ),
  "calculators.activity": shown(
    "Activity",
    { kind: "select", choices: activities.map((activity) => ({ value: activity.key, label: activity.label })) },
    "Multiplies the basal rate into the energy the formula says you burn a day.",
  ),
  "calculators.measured_days": shown(
    "Days measured over",
    { kind: "number", min: 7, step: 7, unit: "days" },
    "How far back the diary and the weight trend are read for the measured daily energy.",
  ),
  "calculators.met_weight": shown("Weights MET", { kind: "number", min: 1, step: 0.1 }, met_hint),
  "calculators.met_bodyweight": shown("Bodyweight MET", { kind: "number", min: 1, step: 0.1 }, met_hint),
  "calculators.met_duration": shown("Timed MET", { kind: "number", min: 1, step: 0.1 }, met_hint),
  "calculators.met_cardio": shown("Cardio MET", { kind: "number", min: 1, step: 0.1 }, met_hint),
  // Stored in kg; the page shows it in the workout weight's unit, with the bar for that unit as its default.
  "calculators.bar_weight": shown("Bar", { kind: "number", min: 0 }, "The bar's own weight, which the plates calculator loads on top of."),
  // The library's exercises are loaded by the page; until then only guessing is offered.
  "calculators.squat_exercise": shown("Squat", { kind: "select", choices: guess }, "The lift the strength scores take as the squat."),
  "calculators.bench_exercise": shown("Bench press", { kind: "select", choices: guess }, "The lift the strength scores take as the bench press."),
  "calculators.deadlift_exercise": shown("Deadlift", { kind: "select", choices: guess }, "The lift the strength scores take as the deadlift."),
  "calculators.running_exercise": shown("Running exercise", { kind: "select", choices: guess }, "The runs VO2max, race times and the energy of runs by their pace are read from."),
  "calculators.eat_back_workouts": shown(
    "Add workouts to the diary's calorie target",
    { kind: "switch" },
    "Each day's calorie target in the diary grows by what that day's workouts burned. Best with the activity on Goals set to Sedentary, so exercise is not counted twice.",
  ),
});
