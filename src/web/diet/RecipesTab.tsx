// The Recipes tab: recipes built from the foods, their nutrition per serving worked out from the ingredients, and the
// form that adds or edits one.

// ── Imports ──────────────────────────────────────────────────────────────────

import { useMemo, useState } from "react";
import type { EnergyUnit } from "@x-tech-laboratories/x-app/units";
import { PageHeading, Toolbar } from "@x-tech-laboratories/x-app/web/react/layout";
import { Empty } from "@x-tech-laboratories/x-app/web/react/states";
import { DataTable, type TableColumn } from "@x-tech-laboratories/x-app/web/react/table";
import { SpecForm, type FormSpec } from "@x-tech-laboratories/x-app/web/react/spec_form";
import { HistoryButton } from "@x-tech-laboratories/x-app/app/web/item_history";
import { confirm_delete, row_actions_column } from "@x-tech-laboratories/x-app/web/react/row_actions";

import { by_id, food_label, food_units, normalize_recipe, nutrients, recipe_nutrients_per_serving, serving_unit, type FoodsById, type Ingredient, type Nutrients, type Recipe } from "../../shared/diet/model.ts";
import type { DietData } from "../../shared/diet/store.ts";
import { attempt_value, calls } from "../api.ts";
import { categorized_groups, CategoryFilterSelect, CategoryPaths, category_paths_text, GroupToggle, use_category_view, type ListRow } from "../categories.tsx";
import { format_amount, format_nutrient } from "./format.ts";
import { serving_label } from "./widgets.tsx";

// ── Form ─────────────────────────────────────────────────────────────────────

// "400 kcal, 12.5 g protein, 50.0 g carbs, 9.0 g fat"
export function macros_text(values: Nutrients, energy: EnergyUnit): string {
  return nutrients
    .slice(0, 4)
    .map((info, index) => (index === 0 ? format_nutrient(info, values[info.key], energy) : `${format_nutrient(info, values[info.key], energy)} ${info.label.toLowerCase()}`))
    .join(", ");
}

// The recipe form: what the recipe is and how many servings it makes, then its ingredients and what a serving holds.
function recipe_spec(data: DietData, foods: FoodsById, energy: EnergyUnit): FormSpec<Recipe> {
  const name_of = (ingredient: Ingredient): string => {
    const food = foods[ingredient.food_id];
    return food ? food_label(food) : "(deleted food)";
  };
  // The units the ingredient's food can be measured in, keeping one it was saved with that the food no longer defines.
  const unit_options = (ingredient: Ingredient): [string, string][] => {
    const food = foods[ingredient.food_id];
    if (!food) return [];
    const options = food_units(food).map((unit): [string, string] => [unit.unit, unit.unit === serving_unit ? serving_label(food) : unit.unit]);
    return !ingredient.unit || options.some(([unit]) => unit === ingredient.unit) ? options : [...options, [ingredient.unit, ingredient.unit]];
  };
  return {
    sections: [
      {
        heading: "Recipe",
        fields: [
          { kind: "text", key: "name", label: "Name" },
          {
            kind: "joined",
            label: "Servings",
            parts: [
              { kind: "number", key: "servings", label: "Servings", min: 0.01, blank: 1 },
              { kind: "text", key: "serving_unit", label: "Serving unit", placeholder: "serving, bowl, slice…", suggestions: data.units },
            ],
          },
          { kind: "tags", key: "categories", label: "Categories", placeholder: "Add a category…", items: data.categories, can_create: true },
          { kind: "notes", key: "comment", label: "Comment", placeholder: "Notes about this recipe" },
        ],
      },
      {
        heading: "Ingredients",
        fields: [
          {
            kind: "table",
            key: "ingredients",
            add_label: "Add ingredient",
            row_label: name_of,
            new_row: () => ({ food_id: "", amount: 1, unit: "" }),
            add_form: {
              title: "Add ingredient",
              spec: { sections: [{ heading: null, fields: [{ kind: "choice", key: "food_id", label: "Food", placeholder: "Pick a food…", options: [["", "Pick a food…"]], groups: categorized_groups(data.foods, data.categories, food_label) }] }] },
              can_save: (ingredient: Ingredient) => Boolean(foods[ingredient.food_id]),
              complete: (ingredient: Ingredient) => ({ ...ingredient, amount: foods[ingredient.food_id]!.serving_size, unit: foods[ingredient.food_id]!.serving_unit }),
            },
            columns: [
              { kind: "computed", label: "Food", text: name_of },
              { kind: "number", key: "amount", label: "Amount", min: 0.01, blank: 1, width: 150 },
              { kind: "choice", key: "unit", label: "Unit", options: unit_options, width: 160 },
            ],
          },
          { kind: "computed", label: "Per serving", text: (recipe) => macros_text(recipe_nutrients_per_serving(recipe, foods), energy) },
        ],
      },
    ],
  };
}

export function RecipeForm({ initial, data, energy, on_done }: { initial: Recipe | null; data: DietData; energy: EnergyUnit; on_done: () => void }) {
  const foods = useMemo(() => by_id(data.foods), [data.foods]);
  const spec = useMemo(() => recipe_spec(data, foods, energy), [data, foods, energy]);
  async function save(recipe: Recipe): Promise<void> {
    if (await attempt_value(() => calls().save_recipe(recipe), `Saved ${recipe.name.trim()}`)) on_done();
  }
  return (
    <>
      <PageHeading level={2} title={initial ? "Edit recipe" : "Add recipe"} />
      <SpecForm spec={spec} initial={initial ?? normalize_recipe({})} can_save={(recipe) => recipe.name.trim() !== ""} on_save={save} on_cancel={on_done} />
    </>
  );
}

// ── Tab ──────────────────────────────────────────────────────────────────────

export function RecipesTab({ data, energy }: { data: DietData; energy: EnergyUnit }) {
  const [editing, set_editing] = useState<Recipe | "new" | null>(null);
  const view = use_category_view(data.recipes, data.categories, "x-fitness-diet-group-recipes");
  const foods = useMemo(() => by_id(data.foods), [data.foods]);

  const columns = useMemo((): TableColumn<ListRow<Recipe>>[] => {
    const per_serving = (recipe: Recipe) => recipe_nutrients_per_serving(recipe, foods);
    const [energy_info, protein_info] = [nutrients[0]!, nutrients[1]!];
    return [
      { label: "Name", id: "name", cell: (row) => row.item.name, sort: (row) => row.item.name.toLowerCase() },
      { label: "Comment", id: "comment", cell: (row) => row.item.comment, sort: (row) => row.item.comment.toLowerCase() },
      { label: "Categories", id: "categories", cell: (row) => <CategoryPaths ids={row.item.categories} categories={data.categories} />, sort: (row) => category_paths_text(row.item.categories, data.categories).toLowerCase() },
      { label: "Servings", id: "servings", cell: (row) => `${format_amount(row.item.servings)} ${row.item.serving_unit}`, sort: (row) => row.item.servings },
      { label: "Calories / serving", id: "calories", class: "number", cell: (row) => format_nutrient(energy_info, per_serving(row.item).calories, energy), sort: (row) => per_serving(row.item).calories },
      { label: "Protein / serving", id: "protein", class: "number", cell: (row) => format_nutrient(protein_info, per_serving(row.item).protein, energy), sort: (row) => per_serving(row.item).protein },
      row_actions_column<ListRow<Recipe>>({
        name: (row) => row.item.name,
        edit: (row) => set_editing(row.item),
        history: (row) => <HistoryButton kind="recipe" item_id={row.item.id} name={row.item.name} />,
        remove: (row) => confirm_delete("Delete recipe", `Delete ${row.item.name}? Diary entries that use it will show it as deleted.`, () => attempt_value(() => calls().delete_recipe(row.item.id))),
        width: 150,
      }),
    ];
  }, [foods, energy, data.categories]);

  if (editing) return <RecipeForm initial={editing === "new" ? null : editing} data={data} energy={energy} on_done={() => set_editing(null)} />;

  return (
    <div className="stack tight">
      <Toolbar>
        <button type="button" className="accent solid" onClick={() => set_editing("new")}>Add recipe</button>
        <GroupToggle checked={view.grouped} on_change={view.set_grouped} />
        <CategoryFilterSelect categories={data.categories} view={view} />
      </Toolbar>
      {view.rows.length === 0 ? (
        <Empty title={view.filter ? "No recipes in this category." : "No recipes yet."} />
      ) : (
        <DataTable caption="Recipes" columns={columns} rows={view.rows} groups={view.groups} row_key={(row) => row.key} sorting={view.sorting} on_sort={view.set_sorting} />
      )}
    </div>
  );
}
