// The diet records described as data, from which X-App makes their tables. Their calls stay in store.ts, under the
// rules there.

// ── Imports ──────────────────────────────────────────────────────────────────

import { define_entity, item_text_fields } from "@x-tech-laboratories/x-app/entity";

import { nutrient_keys, nutrients, type NutrientKey } from "./model.ts";

// ── Categories ───────────────────────────────────────────────────────────────

// A category sits under its parent, or at the top when that is null, ordered among its siblings by position.
export const diet_category_entity = define_entity({
  name: "diet_category",
  plural: "diet_categories",
  label: "Category",
  table: "diet_categories",
  fields: {
    parent_id: { type: "link", to: "diet_categories", nullable: true, hint: "The category it sits under, or null for the top." },
    name: { type: "text", title: true, hint: "The category's name, such as Breakfast." },
    position: { type: "number", hint: "Its place among its siblings." },
  },
  add_with: [],
  order: "position",
  calls: [],
});

// ── Foods ────────────────────────────────────────────────────────────────────

// One number per nutrient, the amount in one serving.
const nutrient_fields = Object.fromEntries(
  nutrient_keys.map((key) => [key, { type: "number", hint: `${nutrients.find((nutrient) => nutrient.key === key)?.label ?? key} in one serving.` }]),
) as Record<NutrientKey, { type: "number"; hint: string }>;

export const food_entity = define_entity({
  name: "food",
  plural: "foods",
  label: "Food",
  table: "diet_foods",
  fields: {
    name: { type: "text", required: true, title: true, hint: "The food's name, such as Rolled oats." },
    brand: { type: "text", hint: "Who makes it, or empty." },
    description: item_text_fields("food").description,
    // Notes kept in the column a food's comment had, so no data moves.
    notes: { ...item_text_fields("food").notes, column: "comment" },
    serving_size: { type: "number", default: 100, hint: "How much one serving is, in its serving unit." },
    serving_unit: { type: "text", default: "g", hint: "The unit a serving is measured in, such as g." },
    portions: { type: "json", hint: "Other portions it is measured in, as a JSON list." },
    categories: { type: "json", hint: "Its categories, as a JSON list of ids." },
    ...nutrient_fields,
  },
  add_with: [],
  order: "name COLLATE NOCASE",
  calls: [],
});

// ── Recipes ──────────────────────────────────────────────────────────────────

export const recipe_entity = define_entity({
  name: "recipe",
  plural: "recipes",
  label: "Recipe",
  table: "diet_recipes",
  fields: {
    name: { type: "text", required: true, title: true, hint: "The recipe's name, such as Overnight oats." },
    description: item_text_fields("recipe").description,
    notes: { ...item_text_fields("recipe").notes, column: "comment" },
    servings: { type: "number", default: 1, hint: "How many servings it makes." },
    serving_unit: { type: "text", default: "serving", hint: "What one serving is called." },
    categories: { type: "json", hint: "Its categories, as a JSON list of ids." },
  },
  add_with: [],
  order: "name COLLATE NOCASE",
  calls: [],
});

// The food is kept without a foreign key, so deleting a food leaves the recipes that used it alone.
export const ingredient_entity = define_entity({
  name: "ingredient",
  plural: "ingredients",
  label: "Ingredient",
  table: "diet_ingredients",
  fields: {
    recipe_id: { type: "link", to: "diet_recipes", on_delete: "cascade", hint: "The recipe it is in." },
    food_id: { type: "link", to: "diet_foods", hint: "The food it is." },
    amount: { type: "number", required: true, hint: "How much of the food, in its unit." },
    unit: { type: "text", hint: "The unit the amount is in, or empty for servings." },
    position: { type: "integer", hint: "Its place in the recipe." },
  },
  add_with: [],
  order: "position",
  calls: [],
});

// ── Diary ────────────────────────────────────────────────────────────────────

// ref_id is a food's or a recipe's id, as kind says, kept without a foreign key so the diary outlives them.
export const diary_entry_entity = define_entity({
  name: "diary_entry",
  plural: "diary_entries",
  label: "Diary entry",
  table: "diet_diary",
  fields: {
    date: { type: "date", hint: "The day it was eaten." },
    kind: { type: "choice", options: ["food", "recipe"], required: true, hint: "Whether it is a food or a recipe." },
    ref_id: { type: "text", required: true, hint: "The food's or recipe's id." },
    amount: { type: "number", required: true, hint: "How much was eaten, in its unit." },
    unit: { type: "text", hint: "The unit the amount is in, or empty for servings." },
    logged_at: { type: "text", required: true, hint: "When it was logged, as an ISO time." },
    meal: { type: "text", hint: "The meal it was part of, or empty." },
  },
  add_with: [],
  order: "logged_at",
  calls: [],
});

// ── Grocery list ─────────────────────────────────────────────────────────────

export const grocery_item_entity = define_entity({
  name: "grocery_item",
  plural: "grocery_items",
  label: "Grocery item",
  table: "diet_grocery",
  fields: {
    food_id: { type: "link", to: "diet_foods", hint: "The food to buy." },
    brand: { type: "text", hint: "The brand wanted, or empty." },
    amount: { type: "number", default: 1, hint: "How much to buy, in its unit." },
    unit: { type: "text", hint: "The unit the amount is in." },
    comment: { type: "text", hint: "A note on the item." },
    done: { type: "boolean", hint: "Whether it has been bought." },
    added_at: { type: "text", required: true, hint: "When it was added, as an ISO time." },
  },
  add_with: [],
  order: "added_at",
  calls: [],
});
