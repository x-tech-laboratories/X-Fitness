// The diet tables, from which drizzle-kit writes the migrations and the store reads its row types.

// ── Imports ──────────────────────────────────────────────────────────────────

import { check, index, sql, sqliteTable, text } from "@x-tech-laboratories/x-app/drizzle";
import { drizzle_table } from "@x-tech-laboratories/x-app/entity_drizzle";

import { records } from "../../records.ts";

// ── Tables ───────────────────────────────────────────────────────────────────

export const diet_categories = drizzle_table({ table: records.diet_category.table, fields: records.diet_category.fields });

// A unit is only its name, which is its key, so it stays a plain table rather than an entity with an id.
export const diet_units = sqliteTable("diet_units", {
  name: text().primaryKey(),
});

export const diet_foods = drizzle_table({ table: records.food.table, fields: records.food.fields });

export const diet_recipes = drizzle_table({ table: records.recipe.table, fields: records.recipe.fields });

export const diet_ingredients = drizzle_table({ table: records.ingredient.table, fields: records.ingredient.fields }, {
  references: { recipe_id: () => diet_recipes.id },
  extra: (table) => [index("diet_ingredients_recipe").on(table.recipe_id)],
});

export const diet_diary = drizzle_table({ table: records.diary_entry.table, fields: records.diary_entry.fields }, {
  extra: (table) => [index("diet_diary_date").on(table.date), check("diet_diary_kind", sql`${table.kind} IN ('food', 'recipe')`)],
});

export const diet_grocery = drizzle_table({ table: records.grocery_item.table, fields: records.grocery_item.fields });

// Parents first, as sync applies them.
export const diet_tables = [diet_categories, diet_units, diet_foods, diet_recipes, diet_ingredients, diet_diary, diet_grocery];
