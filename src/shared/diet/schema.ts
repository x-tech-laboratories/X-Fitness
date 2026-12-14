// The diet tables, from which drizzle-kit writes the migrations and the store reads its row types.

// ── Imports ──────────────────────────────────────────────────────────────────

import { check, index, sql, sqliteTable, text } from "@x-tech-laboratories/x-app/drizzle";
import { drizzle_table } from "@x-tech-laboratories/x-app/entity_drizzle";

import { diary_entry_entity, diet_category_entity, food_entity, grocery_item_entity, ingredient_entity, recipe_entity } from "./entities.ts";

// ── Tables ───────────────────────────────────────────────────────────────────

export const diet_categories = drizzle_table(diet_category_entity);

// A unit is only its name, which is its key, so it stays a plain table rather than an entity with an id.
export const diet_units = sqliteTable("diet_units", {
  name: text().primaryKey(),
});

export const diet_foods = drizzle_table(food_entity);

export const diet_recipes = drizzle_table(recipe_entity);

export const diet_ingredients = drizzle_table(ingredient_entity, {
  references: { recipe_id: () => diet_recipes.id },
  extra: (table) => [index("diet_ingredients_recipe").on(table.recipe_id)],
});

export const diet_diary = drizzle_table(diary_entry_entity, {
  extra: (table) => [index("diet_diary_date").on(table.date), check("diet_diary_kind", sql`${table.kind} IN ('food', 'recipe')`)],
});

export const diet_grocery = drizzle_table(grocery_item_entity);

// Parents first, as sync applies them.
export const diet_tables = [diet_categories, diet_units, diet_foods, diet_recipes, diet_ingredients, diet_diary, diet_grocery];
