// The Foods tab: the food database by category, and the form that adds or edits a food, filled by hand or from an
// Open Food Facts or USDA lookup.

// ── Imports ──────────────────────────────────────────────────────────────────

import { useMemo } from "react";
import type { EnergyUnit } from "@x-tech-laboratories/x-app/units";
import { PageHeading } from "@x-tech-laboratories/x-app/web/react/layout";
import { use_pref } from "@x-tech-laboratories/x-app/web/react/prefs";
import { SpecForm, SpecRecords, type ColumnSpec, type FormSpec } from "@x-tech-laboratories/x-app/web/react/spec_form";
import { HistoryButton } from "@x-tech-laboratories/x-app/app/web/item_history";
import { confirm_delete } from "@x-tech-laboratories/x-app/web/react/row_actions";
import { entity_words } from "@x-tech-laboratories/x-app/web/react/entity_views";

import type { PlacedCategory } from "@x-tech-laboratories/x-app/categories";
import { food_entity } from "../../records.ts";
import { food_label, food_unit_problems, normalize_food, nutrients, serving_unit, type Food, type NutrientInfo, type Portion } from "../../shared/diet/model.ts";
import type { LookupResult } from "../../shared/diet/lookup.ts";
import type { DietData } from "../../shared/diet/store.ts";
import { attempt_value, calls } from "../api.ts";
import { CategoryPaths, category_paths_text, category_tree_paths } from "@x-tech-laboratories/x-app/web/react/category_manager";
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

function food_columns(energy: EnergyUnit, categories: PlacedCategory[]): ColumnSpec<Food>[] {
  const nutrient = (index: number): ColumnSpec<Food> => {
    const info = nutrients[index]!;
    return { kind: "computed", label: info.label, id: info.key, align: "right", width: number_width, text: (food) => format_nutrient(info, food.nutrients[info.key], energy) };
  };
  const categories_text = (food: Food) => category_paths_text(food.categories, categories);
  return [
    { kind: "text", key: "name", label: "Name", id: "name" },
    { kind: "text", key: "brand", label: "Brand", id: "brand" },
    { kind: "text", key: "comment", label: "Comment", id: "comment" },
    // The text names each category by its path, so the table's search, filter and Group by work on categories.
    { kind: "computed", label: "Categories", id: "categories", cell: (food) => <CategoryPaths ids={food.categories} categories={categories} />, text: categories_text, tree_paths: (food) => category_tree_paths(food.categories, categories) },
    { kind: "computed", label: "Serving", id: "serving", width: number_width, text: (food) => `${format_amount(food.serving_size)} ${food.serving_unit}` },
    nutrient(0),
    nutrient(1),
    nutrient(2),
    nutrient(3),
  ];
}

export function FoodsTab({ data, energy, shown }: { data: DietData; energy: EnergyUnit; shown: NutrientInfo[] }) {
  const [hidden, set_hidden] = use_pref("x-fitness-diet-food-hidden-columns", ["comment"], (value): value is string[] => Array.isArray(value) && value.every((id) => typeof id === "string"));

  const columns = useMemo(() => food_columns(energy, data.categories), [energy, data.categories]);

  return (
    <div className="stack tight">
      <SpecRecords<Food>
        {...entity_words(food_entity)}
        columns={columns}
        rows={data.foods}
        row_key={(food) => food.id}
        row_label={food_label}
        edit_mode="inline"
        editor={(food, close) => <FoodForm initial={food} data={data} energy={energy} shown={shown} on_done={close} />}
        row_actions={(food) => <HistoryButton kind="food" item_id={food.id} name={food_label(food)} />}
        on_remove={(food) =>
          confirm_delete("Delete food", `Delete ${food_label(food)}? Recipes and diary entries that use it will show it as deleted.`, () => attempt_value(() => calls().delete_food(food.id)))
        }
        search
        hidden_columns={hidden}
        on_hidden_columns_change={set_hidden}
        wrap_class="fit"
      />
    </div>
  );
}
