// The Foods tab: the food database by category, and the form that adds or edits a food, filled by hand or from an
// Open Food Facts or USDA lookup.

// ── Imports ──────────────────────────────────────────────────────────────────

import { useMemo, useState } from "react";
import type { EnergyUnit } from "@x-tech-laboratories/x-app/units";
import { PageHeading, Toolbar } from "@x-tech-laboratories/x-app/web/react/layout";
import { use_pref } from "@x-tech-laboratories/x-app/web/react/prefs";
import { Empty } from "@x-tech-laboratories/x-app/web/react/states";
import { DataTable, type TableColumn } from "@x-tech-laboratories/x-app/web/react/table";
import { SpecForm, type FormSpec } from "@x-tech-laboratories/x-app/web/react/spec_form";
import { HistoryButton } from "@x-tech-laboratories/x-app/app/web/item_history";
import { confirm_delete, row_actions_column } from "@x-tech-laboratories/x-app/web/react/row_actions";

import type { PlacedCategory } from "../../shared/category_tree.ts";
import { food_label, food_unit_problems, normalize_food, nutrients, serving_unit, type Food, type NutrientInfo, type Portion } from "../../shared/diet/model.ts";
import type { LookupResult } from "../../shared/diet/lookup.ts";
import type { DietData } from "../../shared/diet/store.ts";
import { attempt_value, calls } from "../api.ts";
import { CategoryFilterSelect, CategoryPaths, category_paths_text, GroupToggle, use_category_view, type ListRow } from "../categories.tsx";
import { format_amount, format_nutrient } from "./format.ts";
import { NutrientTable, serving_label } from "./widgets.tsx";

// ── Form ─────────────────────────────────────────────────────────────────────

interface FoodFormProps {
  initial: Food | null;
  data: DietData;
  energy: EnergyUnit;
  // The nutrients Settings shows, the rest folded away.
  shown: NutrientInfo[];
  on_done: () => void;
}

// The food form: a lookup that fills it in, what the food is, its serving and other units, and its nutrients.
function food_spec(data: DietData, energy: EnergyUnit, shown: NutrientInfo[]): FormSpec<Food> {
  // The units a portion may be measured in: the serving's unit, the serving itself and the food's other units.
  // An empty size_unit means the serving's unit, so that option carries whichever the portion holds.
  const size_units = (portion: Portion, food: Food): [string, string][] => [
    [portion.size_unit === food.serving_unit ? food.serving_unit : "", food.serving_unit],
    [serving_unit, serving_label(food)],
    ...food.portions.filter((other) => other.unit && other.unit !== portion.unit && other.unit !== food.serving_unit).map((other): [string, string] => [other.unit, other.unit]),
  ];
  return {
    sections: [
      {
        heading: "Fill in from a database",
        fields: [
          {
            kind: "lookup",
            label: "Search food databases",
            search: (query: string) => calls().search_online_foods(query),
            key_of: (result: LookupResult) => result.key,
            title: (result: LookupResult) => result.name,
            detail: (result: LookupResult) => [result.brand, result.source].filter(Boolean).join(" · "),
            on_pick: (food, result: LookupResult) => ({ name: food.name || result.name, serving_size: result.serving_size, serving_unit: result.serving_unit, nutrients: result.nutrients }),
          },
        ],
      },
      {
        heading: "Food",
        fields: [
          { kind: "text", key: "name", label: "Name" },
          { kind: "text", key: "brand", label: "Brand", placeholder: "Optional", suggestions: data.brands },
          { kind: "tags", key: "categories", label: "Categories", placeholder: "Add a category…", items: data.categories, can_create: true },
          { kind: "notes", key: "comment", label: "Comment", placeholder: "Notes about this food" },
        ],
      },
      {
        heading: "Serving",
        fields: [
          {
            kind: "joined",
            label: "Serving",
            parts: [
              { kind: "number", key: "serving_size", label: "Serving size", min: 0.01, blank: 100 },
              { kind: "text", key: "serving_unit", label: "Serving unit", placeholder: "g, ml, cup…", suggestions: data.units },
            ],
          },
          {
            kind: "table",
            key: "portions",
            label: "Other units",
            add_label: "Add unit",
            row_label: (portion: Portion) => portion.unit || "unit",
            new_row: (food) => ({ unit: "", amount: 1, size: food.serving_size, size_unit: "" }),
            columns: [
              { kind: "number", key: "amount", label: "How many", min: 0.01, blank: 1, width: 150 },
              { kind: "text", key: "unit", label: "Unit", placeholder: "tortilla", suggestions: data.units },
              { kind: "number", key: "size", label: "Equals", min: 0.01, blank: 1, width: 150 },
              { kind: "choice", key: "size_unit", label: "Measured in", options: (portion: Portion, food: Food) => size_units(portion, food) },
            ],
          },
          {
            kind: "computed",
            label: "Unit problems",
            tone: "bad",
            hidden: (food) => food_unit_problems(food).length === 0,
            text: (food) => `${food_unit_problems(food).join(", ")} can't be worked out in ${food.serving_unit}: the chain loops or points at a unit that isn't defined here. Those units aren't offered until it's fixed.`,
          },
        ],
      },
      {
        heading: "Nutrients per serving",
        fields: [
          {
            kind: "custom",
            draw: (food, change) => <NutrientTable shown={shown} values={food.nutrients} energy={energy} on_change={(key, value) => change({ nutrients: { ...food.nutrients, [key]: value } })} />,
          },
        ],
      },
    ],
  };
}

export function FoodForm({ initial, data, energy, shown, on_done }: FoodFormProps) {
  const spec = useMemo(() => food_spec(data, energy, shown), [data, energy, shown]);
  async function save(food: Food): Promise<void> {
    if (await attempt_value(() => calls().save_food(food), `Saved ${food.name.trim()}`)) on_done();
  }
  return (
    <>
      <PageHeading level={2} title={initial ? "Edit food" : "Add food"} />
      <SpecForm spec={spec} initial={initial ?? normalize_food({})} can_save={(food) => food.name.trim() !== ""} on_save={save} on_cancel={on_done} />
    </>
  );
}

// ── Tab ──────────────────────────────────────────────────────────────────────

// Fixed widths for the short columns leave the rest of the fitted table to the text, so the actions always stay in view.
const number_width = 90;

function food_columns(energy: EnergyUnit, categories: PlacedCategory[], on_edit: (food: Food) => void, on_delete: (food: Food) => void): TableColumn<ListRow<Food>>[] {
  const nutrient = (index: number): TableColumn<ListRow<Food>> => {
    const info = nutrients[index]!;
    return { label: info.label, id: info.key, class: "number", width: number_width, cell: (row) => format_nutrient(info, row.item.nutrients[info.key], energy), sort: (row) => row.item.nutrients[info.key] };
  };
  return [
    { label: "Name", id: "name", hideable: false, cell: (row) => row.item.name, sort: (row) => row.item.name.toLowerCase() },
    { label: "Brand", id: "brand", cell: (row) => row.item.brand, sort: (row) => row.item.brand.toLowerCase() },
    { label: "Comment", id: "comment", cell: (row) => row.item.comment, sort: (row) => row.item.comment.toLowerCase() },
    { label: "Categories", id: "categories", cell: (row) => <CategoryPaths ids={row.item.categories} categories={categories} />, sort: (row) => category_paths_text(row.item.categories, categories).toLowerCase() },
    { label: "Serving", id: "serving", width: number_width, cell: (row) => `${format_amount(row.item.serving_size)} ${row.item.serving_unit}`, sort: (row) => row.item.serving_size },
    nutrient(0),
    nutrient(1),
    nutrient(2),
    nutrient(3),
    row_actions_column<ListRow<Food>>({
      name: (row) => food_label(row.item),
      edit: (row) => on_edit(row.item),
      history: (row) => <HistoryButton kind="food" item_id={row.item.id} name={food_label(row.item)} />,
      remove: (row) => on_delete(row.item),
      width: 150,
      hideable: false,
    }),
  ];
}

export function FoodsTab({ data, energy, shown }: { data: DietData; energy: EnergyUnit; shown: NutrientInfo[] }) {
  const [editing, set_editing] = useState<Food | "new" | null>(null);
  const view = use_category_view(data.foods, data.categories, "x-fitness-diet-group-foods");
  const [hidden, set_hidden] = use_pref("x-fitness-diet-food-hidden-columns", ["comment"], (value): value is string[] => Array.isArray(value) && value.every((id) => typeof id === "string"));

  const columns = useMemo(
    () =>
      food_columns(energy, data.categories, set_editing, (food) =>
        confirm_delete("Delete food", `Delete ${food_label(food)}? Recipes and diary entries that use it will show it as deleted.`, () => attempt_value(() => calls().delete_food(food.id))),
      ),
    [energy, data.categories],
  );

  if (editing) return <FoodForm initial={editing === "new" ? null : editing} data={data} energy={energy} shown={shown} on_done={() => set_editing(null)} />;

  return (
    <div className="stack tight">
      <Toolbar>
        <button type="button" className="accent solid" onClick={() => set_editing("new")}>Add food</button>
        <GroupToggle checked={view.grouped} on_change={view.set_grouped} />
        <CategoryFilterSelect categories={data.categories} view={view} />
      </Toolbar>
      {view.rows.length === 0 ? (
        <Empty title={view.filter ? "No foods in this category." : "No foods yet."} />
      ) : (
        <DataTable
          caption="Foods"
          columns={columns}
          rows={view.rows}
          groups={view.groups}
          row_key={(row) => row.key}
          sorting={view.sorting}
          on_sort={view.set_sorting}
          hidden_columns={hidden}
          on_hidden_columns_change={set_hidden}
          wrap_class="fit"
        />
      )}
    </div>
  );
}
