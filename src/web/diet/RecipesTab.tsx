// The Recipes tab: recipes built from the foods, their nutrition per serving worked out from the ingredients, and the
// form that adds or edits one.

// ── Imports ──────────────────────────────────────────────────────────────────

import { useMemo } from "react";
import type { EnergyUnit } from "@x-tech-laboratories/x-app/units";
import { PageHeading } from "@x-tech-laboratories/x-app/web/react/layout";
import { SpecForm, SpecRecords, type ColumnSpec, type FormSpec } from "@x-tech-laboratories/x-app/web/react/spec_form";
import { HistoryButton } from "@x-tech-laboratories/x-app/app/web/item_history";
import { confirm_delete } from "@x-tech-laboratories/x-app/web/react/row_actions";
import { entity_words } from "@x-tech-laboratories/x-app/web/react/entity_views";

import { recipe_entity } from "../../records.ts";

import { by_id, food_label, food_units, normalize_recipe, nutrients, recipe_nutrients_per_serving, serving_unit, type FoodsById, type Ingredient, type Nutrients, type Recipe } from "../../shared/diet/model.ts";
import type { DietData } from "../../shared/diet/store.ts";
import { attempt_value, calls } from "../api.ts";
import { categorized_groups } from "@x-tech-laboratories/x-app/web/react/categorized_select";
import { CategoryPaths, category_paths_text, category_tree_paths } from "@x-tech-laboratories/x-app/web/react/category_manager";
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
              spec: { sections: [{ heading: null, fields: [{ kind: "choice", key: "food_id", label: "Food", placeholder: "Pick a food…", options: [["", "Pick a food…"]], groups: categorized_groups(data.foods, data.categories, { label_of: food_label }) }] }] },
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
  const foods = useMemo(() => by_id(data.foods), [data.foods]);

  const columns = useMemo((): ColumnSpec<Recipe>[] => {
    const per_serving = (recipe: Recipe) => recipe_nutrients_per_serving(recipe, foods);
    const [energy_info, protein_info] = [nutrients[0]!, nutrients[1]!];
    const categories_text = (recipe: Recipe) => category_paths_text(recipe.categories, data.categories);
    return [
      { kind: "text", key: "name", label: "Name", id: "name" },
      { kind: "text", key: "comment", label: "Comment", id: "comment" },
      // The text names each category by its path, so the table's search, filter and Group by work on categories.
      { kind: "computed", label: "Categories", id: "categories", cell: (recipe) => <CategoryPaths ids={recipe.categories} categories={data.categories} />, text: categories_text, tree_paths: (recipe) => category_tree_paths(recipe.categories, data.categories) },
      { kind: "computed", label: "Servings", id: "servings", text: (recipe) => `${format_amount(recipe.servings)} ${recipe.serving_unit}` },
      { kind: "computed", label: "Calories / serving", id: "calories", align: "right", text: (recipe) => format_nutrient(energy_info, per_serving(recipe).calories, energy) },
      { kind: "computed", label: "Protein / serving", id: "protein", align: "right", text: (recipe) => format_nutrient(protein_info, per_serving(recipe).protein, energy) },
    ];
  }, [foods, energy, data.categories]);

  return (
    <div className="stack tight">
      <SpecRecords<Recipe>
        {...entity_words(recipe_entity)}
        columns={columns}
        rows={data.recipes}
        row_key={(recipe) => recipe.id}
        row_label={(recipe) => recipe.name}
        edit_mode="inline"
        editor={(recipe, close) => <RecipeForm initial={recipe} data={data} energy={energy} on_done={close} />}
        row_actions={(recipe) => <HistoryButton kind="recipe" item_id={recipe.id} name={recipe.name} />}
        on_remove={(recipe) =>
          confirm_delete("Delete recipe", `Delete ${recipe.name}? Diary entries that use it will show it as deleted.`, () => attempt_value(() => calls().delete_recipe(recipe.id)))
        }
        search
      />
    </div>
  );
}
