// The Recipes tab: recipes built from the foods, their nutrition per serving worked out from the ingredients, and the
// form that adds or edits one.

// ── Imports ──────────────────────────────────────────────────────────────────

import { useMemo, useState } from "react";
import type { EnergyUnit } from "@x-tech-laboratories/x-app/units";
import { NumberField } from "@x-tech-laboratories/x-app/web/react/controls";
import { FormRow, FormSection, PageHeading, SettingRow, Toolbar } from "@x-tech-laboratories/x-app/web/react/layout";
import { Dialog } from "@x-tech-laboratories/x-app/web/react/dialog";
import { Empty } from "@x-tech-laboratories/x-app/web/react/states";
import { DataTable, type TableColumn } from "@x-tech-laboratories/x-app/web/react/table";
import { ComboField } from "@x-tech-laboratories/x-app/web/react/suggestions";
import { DialogButtons, FormButtons } from "@x-tech-laboratories/x-app/web/react/forms";
import { HistoryButton } from "@x-tech-laboratories/x-app/app/web/item_history";
import { confirm_delete, row_actions_column } from "@x-tech-laboratories/x-app/web/react/row_actions";

import { by_id, food_label, normalize_recipe, nutrients, recipe_nutrients_per_serving, type FoodsById, type Ingredient, type Nutrients, type Recipe } from "../../shared/diet/model.ts";
import type { DietData } from "../../shared/diet/store.ts";
import { attempt_value, calls } from "../api.ts";
import { CategorizedSelect, CategoryEditor, CategoryFilterSelect, CategoryPaths, category_paths_text, GroupToggle, use_category_view, type ListRow } from "../categories.tsx";
import { format_amount, format_nutrient } from "./format.ts";
import { FoodUnitSelect } from "./widgets.tsx";

// ── Form ─────────────────────────────────────────────────────────────────────

// "400 kcal, 12.5 g protein, 50.0 g carbs, 9.0 g fat"
export function macros_text(values: Nutrients, energy: EnergyUnit): string {
  return nutrients
    .slice(0, 4)
    .map((info, index) => (index === 0 ? format_nutrient(info, values[info.key], energy) : `${format_nutrient(info, values[info.key], energy)} ${info.label.toLowerCase()}`))
    .join(", ");
}

// The recipe's ingredients as a form table: + opens the food picker first, and the picked food joins at its serving.
function IngredientTable({ ingredients, data, foods, on_change }: { ingredients: Ingredient[]; data: DietData; foods: FoodsById; on_change: (ingredients: Ingredient[]) => void }) {
  const [picking, set_picking] = useState(false);
  const [adding, set_adding] = useState("");
  const name_of = (ingredient: Ingredient): string => {
    const food = foods[ingredient.food_id];
    return food ? food_label(food) : "(deleted food)";
  };
  const set_ingredient = (ingredient: Ingredient, changes: Partial<Ingredient>) => on_change(ingredients.map((each) => (each === ingredient ? { ...each, ...changes } : each)));
  const columns: TableColumn<Ingredient>[] = [
    { label: "Food", id: "food", cell: name_of },
    { label: "Amount", id: "amount", width: 150, cell: (ingredient) => <NumberField label={`Amount of ${name_of(ingredient)}`} bare min={0.01} value={ingredient.amount} on_change={(amount) => set_ingredient(ingredient, { amount: amount ?? 1 })} /> },
    {
      label: "Unit",
      id: "unit",
      width: 160,
      cell: (ingredient) => {
        const food = foods[ingredient.food_id];
        return <FoodUnitSelect label={`Unit of ${name_of(ingredient)}`} food={food} value={ingredient.unit || food?.serving_unit || ""} on_change={(unit) => set_ingredient(ingredient, { unit })} />;
      },
    },
  ];

  function add(): void {
    const food = foods[adding];
    if (!food) return;
    on_change([...ingredients, { food_id: food.id, amount: food.serving_size, unit: food.serving_unit }]);
    set_adding("");
    set_picking(false);
  }

  // One box for the table and its picker, so the setting row's width rules reach the table and not the dialog.
  return (
    <div>
      <DataTable
        form
        caption="Ingredients"
        columns={columns}
        rows={ingredients}
        row_label={name_of}
        on_add={() => set_picking(true)}
        add_label="Add ingredient"
        on_remove={(ingredient) => on_change(ingredients.filter((each) => each !== ingredient))}
        on_reorder={(rows) => on_change(rows)}
      />
      {picking && (
        <Dialog title="Add ingredient" on_close={() => set_picking(false)} buttons={<DialogButtons can_save={Boolean(adding)} on_save={add} on_cancel={() => set_picking(false)} />}>
          <SettingRow label="Food">
            <CategorizedSelect label="Food" items={data.foods} label_of={food_label} categories={data.categories} value={adding} placeholder="Pick a food…" on_change={set_adding} />
          </SettingRow>
        </Dialog>
      )}
    </div>
  );
}

export function RecipeForm({ initial, data, energy, on_done }: { initial: Recipe | null; data: DietData; energy: EnergyUnit; on_done: () => void }) {
  const [recipe, set_recipe] = useState<Recipe>(() => initial ?? normalize_recipe({}));
  const [saving, set_saving] = useState(false);
  const foods = useMemo(() => by_id(data.foods), [data.foods]);
  const per_serving = useMemo(() => recipe_nutrients_per_serving(recipe, foods), [recipe, foods]);
  const change = (changes: Partial<Recipe>) => set_recipe((current) => ({ ...current, ...changes }));

  async function save(): Promise<void> {
    set_saving(true);
    const id = await attempt_value(() => calls().save_recipe({ ...recipe, categories: recipe.categories }), `Saved ${recipe.name.trim()}`);
    set_saving(false);
    if (id) on_done();
  }

  return (
    <>
      <PageHeading level={2} title={initial ? "Edit recipe" : "Add recipe"} />
      <form
        className="form-sections"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <FormSection heading="Recipe">
          <FormRow label="Name" id="diet-recipe-name">
            <input id="diet-recipe-name" type="text" value={recipe.name} onChange={(event) => change({ name: event.currentTarget.value })} />
          </FormRow>
          <FormRow label="Servings" id="diet-recipe-unit">
            <div className="joined">
              <NumberField label="Servings" bare min={0.01} value={recipe.servings} on_change={(servings) => change({ servings: servings ?? 1 })} />
              <ComboField id="diet-recipe-unit" label="Serving unit" placeholder="serving, bowl, slice…" value={recipe.serving_unit} options={data.units} on_change={(serving_unit) => change({ serving_unit })} />
            </div>
          </FormRow>
          <FormRow label="Categories" id="diet-recipe-categories">
            <CategoryEditor id="diet-recipe-categories" categories={data.categories} values={recipe.categories} on_change={(categories) => change({ categories })} />
          </FormRow>
          <FormRow label="Comment" id="diet-recipe-comment" wide>
            <textarea id="diet-recipe-comment" rows={3} placeholder="Notes about this recipe" value={recipe.comment} onChange={(event) => change({ comment: event.currentTarget.value })} />
          </FormRow>
        </FormSection>
        <FormSection heading="Ingredients">
          <FormRow label="Ingredients" id="diet-recipe-ingredients" wide>
            <IngredientTable ingredients={recipe.ingredients} data={data} foods={foods} on_change={(ingredients) => change({ ingredients })} />
          </FormRow>
          <SettingRow label="Per serving">
            <span role="status" aria-label="Per serving">{macros_text(per_serving, energy)}</span>
          </SettingRow>
        </FormSection>
        <FormButtons can_save={Boolean(recipe.name.trim()) && !saving} on_cancel={on_done} />
      </form>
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
