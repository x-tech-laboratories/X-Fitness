// The settings Workouts → Training and Reports work from: the bar and plates, the lifts and run the scores and race
// times read, the METs each kind of exercise burns at, and whether the diary eats workouts back.

// ── Imports ──────────────────────────────────────────────────────────────────

import { CommitInput } from "@x-tech-laboratories/x-app/web/react/controls";
import { SettingRow } from "@x-tech-laboratories/x-app/web/react/layout";
import { SettingRows, type LiveShow } from "@x-tech-laboratories/x-app/web/react/setting_rows";
import type { PageSettingsProps } from "@x-tech-laboratories/x-app/app/web/app_page";

import { calculators_shown } from "../../shared/calculators/shown.ts";
import { bar_and_plates } from "../../shared/calculators/training.ts";
import type { Measurement } from "../../shared/workouts/model.ts";
import { calls } from "../api.ts";
import { lifted_mass_unit, shown_units, type ShownUnits } from "../units.ts";
import { field_to_shown, field_to_stored } from "./units.ts";

// ── Plates ───────────────────────────────────────────────────────────────────

// The bar in the workout weight's unit, its default the bar for that unit.
const bar_live = {
  "calculators.bar_weight": (settings: Record<string, unknown>): LiveShow => {
    const units = shown_units(settings);
    return {
      default: bar_and_plates(lifted_mass_unit(settings), undefined, undefined).bar,
      unit: units.lifted,
      step: units.lifted === "lb" ? 5 : 2.5,
      to_shown: (kg) => field_to_shown("weight", kg, units),
      to_stored: (shown) => field_to_stored("weight", shown, units),
    };
  },
};

// Plates such as 1.25 kg need their second decimal.
export function plate_text(plate: number, units: ShownUnits): string {
  return String(field_to_shown("weight", plate, units));
}

function Plates({ settings, set_setting }: PageSettingsProps) {
  const units = shown_units(settings);
  const { plates } = bar_and_plates(lifted_mass_unit(settings), settings["calculators.bar_weight"], settings["calculators.plates"]);
  const shown_plates = plates.map((plate) => plate_text(plate, units)).join(", ");
  return (
    <>
      <SettingRows specs={calculators_shown} keys={["calculators.bar_weight"]} settings={settings} set_setting={set_setting} derive={bar_live} />
      <SettingRow label="Plates you have" hint={`The weights of the plates you can load, in ${units.lifted}, separated by commas.`}>
        <CommitInput
          aria-label="Plates you have"
          type="text"
          value={shown_plates}
          on_commit={(event) => {
            const typed = event.currentTarget.value.split(/[,\s]+/).map(Number).filter((plate) => plate > 0);
            if (event.currentTarget.value !== shown_plates) void set_setting("calculators.plates", typed.map((plate) => field_to_stored("weight", plate, units)));
          }}
        />
      </SettingRow>
    </>
  );
}

// ── Exercises ────────────────────────────────────────────────────────────────

const picks: Record<string, Measurement> = {
  "calculators.squat_exercise": "weight",
  "calculators.bench_exercise": "weight",
  "calculators.deadlift_exercise": "weight",
  "calculators.running_exercise": "cardio",
};

// Each pick's choices, the library's exercises of its kind after guessing from the names.
const pick_choices = Object.fromEntries(
  Object.entries(picks).map(([key, measurement]) => [
    key,
    async (): Promise<LiveShow> => {
      const library = await calls().get_workout_library();
      return { choices: [{ value: "", label: "Guess from the names" }, ...library.exercises.filter((exercise) => exercise.measurement === measurement).map((exercise) => ({ value: exercise.id, label: exercise.name }))] };
    },
  ]),
);

function ExercisePicks({ settings, set_setting }: PageSettingsProps) {
  return <SettingRows specs={calculators_shown} keys={Object.keys(picks)} settings={settings} set_setting={set_setting} load={pick_choices} />;
}

// ── Energy ───────────────────────────────────────────────────────────────────

const energy_keys = ["calculators.met_weight", "calculators.met_bodyweight", "calculators.met_duration", "calculators.met_cardio", "calculators.eat_back_workouts"];

function WorkoutEnergySettings({ settings, set_setting }: PageSettingsProps) {
  return <SettingRows specs={calculators_shown} keys={energy_keys} settings={settings} set_setting={set_setting} />;
}

// ── Section ──────────────────────────────────────────────────────────────────

export function TrainingSettings(props: PageSettingsProps) {
  return (
    <>
      <Plates {...props} />
      <ExercisePicks {...props} />
      <WorkoutEnergySettings {...props} />
    </>
  );
}
