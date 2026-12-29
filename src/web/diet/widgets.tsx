// The Diet section's own pieces: a food's unit picker and the nutrient table.

// ── Imports ──────────────────────────────────────────────────────────────────

import type { EnergyUnit } from "@x-tech-laboratories/x-app/units";
import { NumberField, Select } from "@x-tech-laboratories/x-app/web/react/controls";
import { DataTable, type TableColumn } from "@x-tech-laboratories/x-app/web/react/table";
import { useMemo, useState } from "react";

import {
  food_units,
  nutrient_groups,
  nutrients,
  serving_unit,
  type Food,
  type NutrientGroup,
  type NutrientInfo,
  type NutrientKey,
  type Nutrients,
} from "../../shared/diet/model.ts";
import { field_value, format_amount, shown_unit, to_shown_value, to_stored_value } from "./format.ts";

// ── Units ────────────────────────────────────────────────────────────────────

export function serving_label(food: Food): string {
  return `serving (${format_amount(food.serving_size)} ${food.serving_unit})`;
}

// The whole serving, the serving unit and each unit the food defines.
export function FoodUnitSelect({ label, food, value, on_change }: { label: string; food: Food | undefined; value: string; on_change: (unit: string) => void }) {
  if (!food) return <span className="muted">—</span>;
  const options = food_units(food).map((unit): [string, string] => [unit.unit, unit.unit === serving_unit ? serving_label(food) : unit.unit]);
  const known = options.some(([unit]) => unit === value);
  return <Select label={label} bare options={known ? options : [...options, [value, value]]} value={value} on_change={on_change} />;
}

// ── Nutrients ────────────────────────────────────────────────────────────────

const steps: Record<NutrientInfo["shown"], number> = { energy: 10, g: 1, mg: 1, "µg": 1 };

interface NutrientFieldsProps {
  values: Nutrients;
  energy: EnergyUnit;
  on_change: (key: NutrientKey, stored: number) => void;
}

interface NutrientRow {
  id: string;
  label: string;
  info?: NutrientInfo;
  children?: NutrientRow[];
}

// Calories, Protein, Carbs and Fat at the top, the carbohydrates under Carbs and the fats under Fat, then a heading row
// for each other group; salt is sodium seen another way, so it stays out.
function nutrient_tree(): NutrientRow[] {
  const listed = nutrients.filter((info) => !info.scale);
  const leaf = (info: NutrientInfo): NutrientRow => ({ id: info.id, label: info.label, info });
  const of_group = (group: NutrientGroup): NutrientRow[] => listed.filter((info) => info.group === group).map(leaf);
  const under: Partial<Record<NutrientKey, NutrientGroup>> = { carbs: "carbs", fat: "fats" };
  const top = listed.filter((info) => info.group === "macros").map((info) => {
    const group = under[info.key];
    return group ? { ...leaf(info), children: of_group(group) } : leaf(info);
  });
  const rest = nutrient_groups
    .filter((group) => !["macros", "carbs", "fats"].includes(group.id))
    .map((group): NutrientRow => ({ id: `group-${group.id}`, label: group.label, children: of_group(group.id) }))
    .filter((row) => row.children!.length > 0);
  return [...top, ...rest];
}

// The rows worth listing: the nutrients Settings shows and those the food has, under their parents; every one with all.
function listed_rows(rows: NutrientRow[], keep: (info: NutrientInfo) => boolean): NutrientRow[] {
  return rows.flatMap((row) => {
    const children = row.children && listed_rows(row.children, keep);
    const kept = (row.info !== undefined && keep(row.info)) || (children !== undefined && children.length > 0);
    return kept ? [{ ...row, ...(children ? { children } : {}) }] : [];
  });
}

// The nutrients Settings shows and those the food has, as one tree table in the units they are shown in, and every
// nutrient, folded by group, once All nutrients is picked. on_change gets the value as stored.
export function NutrientTable({ shown, values, energy, on_change }: NutrientFieldsProps & { shown: NutrientInfo[] }) {
  const tree = useMemo(() => nutrient_tree(), []);
  const [all, set_all] = useState(false);
  // The short list opens whole; all of them start folded, so a group opens to what it holds.
  const [expanded, set_expanded] = useState<string[] | true>(true);
  const rows = useMemo(() => (all ? tree : listed_rows(tree, (info) => shown.includes(info) || values[info.key] > 0)), [all, tree, shown, values]);
  const hidden = nutrients.filter((info) => !info.scale).length - count_nutrients(rows);
  const columns = useMemo((): TableColumn<NutrientRow>[] => [
    { label: "Nutrient", id: "name", card_label: false, cell: (row) => row.label },
    {
      label: "Amount",
      id: "amount",
      width: 150,
      card_label: false,
      cell: ({ info }) => info && (
        <NumberField
          label={`${info.label} per serving`}
          bare
          min={0}
          step={steps[info.shown]}
          value={field_value(to_shown_value(info, values[info.key], energy))}
          on_change={(shown_value) => on_change(info.key, to_stored_value(info, shown_value ?? 0, energy))}
        />
      ),
    },
    { label: "Unit", id: "unit", width: 72, class: "unit-cell", card_label: false, cell: ({ info }) => (info ? shown_unit(info, energy) : "") },
  ], [values, energy, on_change]);
  return (
    <>
      <DataTable form caption="Nutrients" columns={columns} rows={rows} row_key={(row) => row.id} get_children={(row) => row.children} expanded={expanded} on_expanded_change={set_expanded} />
      {(all || hidden > 0) && (
        <button type="button" className="link" aria-expanded={all} onClick={() => { set_all(!all); set_expanded(all ? true : []); }}>
          {all ? "Fewer nutrients" : `All nutrients (${hidden} more)`}
        </button>
      )}
    </>
  );
}

function count_nutrients(rows: NutrientRow[]): number {
  return rows.reduce((total, row) => total + (row.info ? 1 : 0) + count_nutrients(row.children ?? []), 0);
}
