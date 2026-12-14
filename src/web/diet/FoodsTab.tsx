// The Foods tab: the food database by category, and the form that adds or edits a food, filled by hand or from an
// Open Food Facts or USDA lookup.

// ── Imports ──────────────────────────────────────────────────────────────────

import { useMemo, useState } from "react";
import type { EnergyUnit } from "@x-tech-laboratories/x-app/units";
import { NumberField, Select } from "@x-tech-laboratories/x-app/web/react/controls";
import { FormRow, FormSection, PageHeading, Toolbar } from "@x-tech-laboratories/x-app/web/react/layout";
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

function Lookup({ on_use }: { on_use: (result: LookupResult) => void }) {
  return (
    <LookupPanel<LookupResult>
      label="Search food databases"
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
    />
  );
}

// A row's own number of a unit, the unit's name, and how much of another unit it equals.
function portion_columns(food: Food, units: string[], set_portion: (portion: Portion, changes: Partial<Portion>) => void): TableColumn<Portion>[] {
  const size_units = (portion: Portion): [string, string][] => [
    [food.serving_unit, food.serving_unit],
    [serving_unit, serving_label(food)],
    ...food.portions.filter((other) => other.unit && other.unit !== portion.unit && other.unit !== food.serving_unit).map((other): [string, string] => [other.unit, other.unit]),
  ];
  return [
    { label: "How many", id: "amount", width: 150, cell: (portion) => <NumberField label={`How many ${portion.unit}`} bare min={0.01} value={portion.amount} on_change={(amount) => set_portion(portion, { amount: amount ?? 1 })} /> },
    { label: "Unit", id: "unit", cell: (portion) => <ComboField label="Unit" placeholder="tortilla" value={portion.unit} options={units} on_change={(unit) => set_portion(portion, { unit })} /> },
    { label: "Equals", id: "size", width: 150, cell: (portion) => <NumberField label={`${portion.unit} equals`} bare min={0.01} value={portion.size} on_change={(size) => set_portion(portion, { size: size ?? 1 })} /> },
    { label: "Measured in", id: "size_unit", cell: (portion) => <Select label={`${portion.unit} measured in`} bare options={size_units(portion)} value={portion.size_unit || food.serving_unit} on_change={(size_unit) => set_portion(portion, { size_unit })} /> },
  ];
}

function PortionTable({ food, units, on_change }: { food: Food; units: string[]; on_change: (portions: Portion[]) => void }) {
  const problems = food_unit_problems(food);
  const set_portion = (portion: Portion, changes: Partial<Portion>) => on_change(food.portions.map((each) => (each === portion ? { ...each, ...changes } : each)));
  return (
    <>
      <DataTable
        form
        caption="Other units"
        columns={portion_columns(food, units, set_portion)}
        rows={food.portions}
        row_label={(portion) => portion.unit || "unit"}
        on_add={() => on_change([...food.portions, { unit: "", amount: 1, size: food.serving_size, size_unit: "" }])}
        add_label="Add unit"
        on_remove={(portion) => on_change(food.portions.filter((each) => each !== portion))}
        on_reorder={(portions) => on_change(portions)}
      />
      {problems.length > 0 && (
        <p className="tone-bad" role="alert">
          {problems.join(", ")} can't be worked out in {food.serving_unit}: the chain loops or points at a unit that isn't defined here. Those units aren't offered until it's fixed.
        </p>
      )}
    </>
  );
}

export function FoodForm({ initial, data, energy, shown, on_done }: FoodFormProps) {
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
      <div className="form-sections">
        <FormSection heading="Fill in from a database">
          <div className="setting-row list">
            <Lookup on_use={(result) => change({ name: food.name || result.name, serving_size: result.serving_size, serving_unit: result.serving_unit, nutrients: result.nutrients })} />
          </div>
        </FormSection>
        <form
          className="form-sections"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <FormSection heading="Food">
            <FormRow label="Name" id="diet-food-name">
              <input id="diet-food-name" type="text" value={food.name} onChange={(event) => change({ name: event.currentTarget.value })} />
            </FormRow>
            <FormRow label="Brand" id="diet-food-brand">
              <ComboField id="diet-food-brand" label="Brand" placeholder="Optional" value={food.brand} options={data.brands} on_change={(brand) => change({ brand })} />
            </FormRow>
            <FormRow label="Categories" id="diet-food-categories">
              <CategoryEditor id="diet-food-categories" categories={data.categories} values={food.categories} on_change={(categories) => change({ categories })} />
            </FormRow>
            <FormRow label="Comment" id="diet-food-comment" wide>
              <textarea id="diet-food-comment" rows={3} placeholder="Notes about this food" value={food.comment} onChange={(event) => change({ comment: event.currentTarget.value })} />
            </FormRow>
          </FormSection>
          <FormSection heading="Serving">
            <FormRow label="Serving" id="diet-food-serving">
              <div className="joined">
                <NumberField label="Serving size" bare min={0.01} value={food.serving_size} on_change={(size) => change({ serving_size: size ?? 100 })} />
                <ComboField id="diet-food-serving" label="Serving unit" placeholder="g, ml, cup…" value={food.serving_unit} options={data.units} on_change={(serving_unit) => change({ serving_unit })} />
              </div>
            </FormRow>
            <FormRow label="Other units" id="diet-food-units" wide>
              <PortionTable food={food} units={data.units} on_change={(portions) => change({ portions })} />
            </FormRow>
          </FormSection>
          <FormSection heading="Nutrients per serving">
            <FormRow label="Nutrients" id="diet-food-nutrients" wide>
              <NutrientTable shown={shown} values={food.nutrients} energy={energy} on_change={(key, value) => set_food((current) => ({ ...current, nutrients: { ...current.nutrients, [key]: value } }))} />
            </FormRow>
          </FormSection>
          <FormButtons can_save={Boolean(food.name.trim()) && !saving} on_cancel={on_done} />
        </form>
      </div>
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
