// The Foods tab: the food database by category, and the form that adds or edits a food, filled by hand or from an
// Open Food Facts or USDA lookup.

// ── Imports ──────────────────────────────────────────────────────────────────

import { useMemo, useState } from "react";
import type { EnergyUnit } from "@x-tech-laboratories/x-app/units";
import { NumberField, Select } from "@x-tech-laboratories/x-app/web/react/controls";
import { FormRow, PageHeading, Toolbar } from "@x-tech-laboratories/x-app/web/react/layout";
import { use_pref } from "@x-tech-laboratories/x-app/web/react/prefs";
import { Empty } from "@x-tech-laboratories/x-app/web/react/states";
import { DataTable, type TableColumn } from "@x-tech-laboratories/x-app/web/react/table";
import { ComboField } from "@x-tech-laboratories/x-app/web/react/suggestions";
import { FormButtons } from "@x-tech-laboratories/x-app/web/react/forms";
import { LookupPanel } from "@x-tech-laboratories/x-app/web/react/lookup";
import { HistoryButton } from "@x-tech-laboratories/x-app/app/web/item_history";
import { confirm_delete, row_actions_column } from "@x-tech-laboratories/x-app/web/react/row_actions";

import type { PlacedCategory } from "../../shared/category_tree.ts";
import { food_label, food_unit_problems, normalize_food, nutrients, serving_unit, type Food, type NutrientInfo, type Portion } from "../../shared/diet/model.ts";
import type { LookupResult } from "../../shared/diet/lookup.ts";
import type { DietData } from "../../shared/diet/store.ts";
import { attempt_value, calls } from "../api.ts";
import { CategoryEditor, CategoryFilterSelect, CategoryPaths, category_paths_text, GroupToggle, use_category_view, type ListRow } from "../categories.tsx";
import { format_amount, format_nutrient } from "./format.ts";
import { NutrientFields, serving_label } from "./widgets.tsx";

// ── Form ─────────────────────────────────────────────────────────────────────

interface FoodFormProps {
  initial: Food | null;
  data: DietData;
  energy: EnergyUnit;
  // The nutrients Settings shows, the rest folded away.
  shown: NutrientInfo[];
  has_usda_key: boolean;
  on_done: () => void;
}

function Lookup({ has_usda_key, on_use }: { has_usda_key: boolean; on_use: (result: LookupResult) => void }) {
  return (
    <LookupPanel<LookupResult>
      label={has_usda_key ? "Search USDA and Open Food Facts" : "Search Open Food Facts"}
      results_label="Lookup results"
      search={(query) => calls().search_online_foods(query)}
      empty_text="No results."
      key_of={(result) => result.key}
      row={(result, pick) => (
        <div className="result-row">
          <span>
            {result.name}
            <span className="muted small"> · {[result.brand, result.source].filter(Boolean).join(" · ")}</span>
          </span>
          <button type="button" aria-label={`Use ${result.name}`} onClick={pick}>Use</button>
        </div>
      )}
      on_pick={on_use}
    >
      {!has_usda_key && <p className="muted small">Set a USDA FoodData Central API key in Settings to also search USDA.</p>}
    </LookupPanel>
  );
}

function PortionRows({ food, units, on_change }: { food: Food; units: string[]; on_change: (portions: Portion[]) => void }) {
  const problems = food_unit_problems(food);
  const set_portion = (index: number, changes: Partial<Portion>) => on_change(food.portions.map((portion, position) => (position === index ? { ...portion, ...changes } : portion)));
  return (
    <div className="stack tight">
      {food.portions.length === 0 && (
        <p className="muted small">
          Nutrition is per {format_amount(food.serving_size)} {food.serving_unit}. Add a unit to also log this food as whole pieces, packs or trays. Both sides can be
          counted, and the right side can be another unit defined here, so "4 tray = 30 {food.serving_unit}" and "1 tray = 5 box" both work.
        </p>
      )}
      {food.portions.map((portion, index) => {
        const size_units: [string, string][] = [
          [food.serving_unit, food.serving_unit],
          [serving_unit, serving_label(food)],
          ...food.portions.filter((other) => other.unit && other.unit !== portion.unit && other.unit !== food.serving_unit).map((other): [string, string] => [other.unit, other.unit]),
        ];
        return (
          <div key={index} className="inline-row diet-portion">
            <NumberField label="How many" bare min={0.01} value={portion.amount} on_change={(amount) => set_portion(index, { amount: amount ?? 1 })} />
            <ComboField label="Unit" placeholder="tortilla" value={portion.unit} options={units} on_change={(unit) => set_portion(index, { unit })} />
            <span aria-hidden="true">=</span>
            <NumberField label="Equals" bare min={0.01} value={portion.size} on_change={(size) => set_portion(index, { size: size ?? 1 })} />
            <Select label="Measured in" bare options={size_units} value={portion.size_unit || food.serving_unit} on_change={(size_unit) => set_portion(index, { size_unit })} />
            <button type="button" className="icon remove" aria-label={`Remove unit ${portion.unit}`} onClick={() => on_change(food.portions.filter((_, position) => position !== index))}>×</button>
          </div>
        );
      })}
      {problems.length > 0 && (
        <p className="tone-bad" role="alert">
          {problems.join(", ")} can't be worked out in {food.serving_unit}: the chain loops or points at a unit that isn't defined here. Those units aren't offered until it's fixed.
        </p>
      )}
      <div>
        <button type="button" onClick={() => on_change([...food.portions, { unit: "", amount: 1, size: food.serving_size, size_unit: "" }])}>Add unit</button>
      </div>
    </div>
  );
}

export function FoodForm({ initial, data, energy, shown, has_usda_key, on_done }: FoodFormProps) {
  const [food, set_food] = useState<Food>(() => initial ?? normalize_food({}));
  const [saving, set_saving] = useState(false);
  const change = (changes: Partial<Food>) => set_food((current) => ({ ...current, ...changes }));

  async function save(): Promise<void> {
    set_saving(true);
    const id = await attempt_value(() => calls().save_food({ ...food, categories: food.categories }), `Saved ${food.name.trim()}`);
    set_saving(false);
    if (id) on_done();
  }

  return (
    <>
      <PageHeading level={2} title={initial ? "Edit food" : "Add food"} />
      <Lookup has_usda_key={has_usda_key} on_use={(result) => change({ name: food.name || result.name, serving_size: result.serving_size, serving_unit: result.serving_unit, nutrients: result.nutrients })} />
      <form
        className="stack"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <div className="form-rows">
          <FormRow label="Name" id="diet-food-name">
            <input id="diet-food-name" type="text" value={food.name} onChange={(event) => change({ name: event.currentTarget.value })} />
          </FormRow>
          <FormRow label="Brand" id="diet-food-brand">
            <ComboField id="diet-food-brand" label="Brand" placeholder="Optional" value={food.brand} options={data.brands} on_change={(brand) => change({ brand })} />
          </FormRow>
          <FormRow label="Serving" id="diet-food-serving">
            <div className="inline-row">
              <NumberField label="Serving size" bare min={0.01} value={food.serving_size} on_change={(size) => change({ serving_size: size ?? 100 })} />
              <ComboField id="diet-food-serving" label="Serving unit" placeholder="g, ml, cup…" value={food.serving_unit} options={data.units} on_change={(serving_unit) => change({ serving_unit })} />
            </div>
          </FormRow>
          <FormRow label="Other units" id="diet-food-units">
            <PortionRows food={food} units={data.units} on_change={(portions) => change({ portions })} />
          </FormRow>
          <FormRow label="Categories" id="diet-food-categories">
            <CategoryEditor categories={data.categories} values={food.categories} on_change={(categories) => change({ categories })} />
          </FormRow>
          <FormRow label="Comment" id="diet-food-comment">
            <textarea id="diet-food-comment" rows={4} placeholder="Notes about this food" value={food.comment} onChange={(event) => change({ comment: event.currentTarget.value })} />
          </FormRow>
        </div>
        <NutrientFields shown={shown} values={food.nutrients} energy={energy} on_change={(key, value) => set_food((current) => ({ ...current, nutrients: { ...current.nutrients, [key]: value } }))} />
        <FormButtons can_save={Boolean(food.name.trim()) && !saving} on_cancel={on_done} />
      </form>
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

export function FoodsTab({ data, energy, shown, has_usda_key }: { data: DietData; energy: EnergyUnit; shown: NutrientInfo[]; has_usda_key: boolean }) {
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

  if (editing) return <FoodForm initial={editing === "new" ? null : editing} data={data} energy={energy} shown={shown} has_usda_key={has_usda_key} on_done={() => set_editing(null)} />;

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
