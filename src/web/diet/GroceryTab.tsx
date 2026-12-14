// The Grocery tab: a shopping list of foods kept by hand, one line per food with its own amount, unit, brand and comment,
// ticked off as it is bought. Its table and form are the grocery item entity's, with the food's choices and suggestions.

// ── Imports ──────────────────────────────────────────────────────────────────

import { useMemo } from "react";
import { entity_columns, entity_form_spec } from "@x-tech-laboratories/x-app/web/react/entity_views";
import { Toolbar } from "@x-tech-laboratories/x-app/web/react/layout";
import { use_pref } from "@x-tech-laboratories/x-app/web/react/prefs";
import { Empty } from "@x-tech-laboratories/x-app/web/react/states";
import { SpecRecords } from "@x-tech-laboratories/x-app/web/react/spec_form";

import { grocery_item_entity } from "../../shared/diet/entities.ts";
import { by_id, food_label, food_units, normalize_names, type Food, type GroceryItem } from "../../shared/diet/model.ts";
import type { DietData, GroceryChanges } from "../../shared/diet/store.ts";
import { attempt_value, calls } from "../api.ts";
import { categorized_groups, category_groups, GroupToggle } from "../categories.tsx";

// ── Views ────────────────────────────────────────────────────────────────────

// The shared units with the ones the food itself defines.
function units_for(food: Food | undefined, units: string[]): string[] {
  return food ? normalize_names([...units, ...food_units(food).map((unit) => unit.unit)]) : units;
}

// A line as the table shows it; key tells apart the copies of a line shown under more than one category.
type Line = GroceryItem & { key?: string };

const new_line = (): Line => ({ id: "", food_id: "", amount: 1, unit: "", brand: "", comment: "", done: false });

// The line's columns and form: the food by name, a unit and brand suggested from what is known, and Bought ticked in place.
function use_views(data: DietData, foods: Record<string, Food>, prefill_comment: boolean) {
  return useMemo(() => {
    const on_list = new Set(data.grocery.map((item) => item.food_id));
    const name_of = (id: string) => foods[id]?.name ?? "(deleted food)";
    const fields = {
      food_id: {
        options: data.foods.map((food): [string, string] => [food.id, food_label(food)]),
        // A new line picks a food not on the list yet, found by its categories; a line's food stays as it was added.
        groups: (line: GroceryItem) => categorized_groups(data.foods, data.categories, food_label, line.id ? undefined : on_list),
        placeholder: "Select food…",
        hidden: (line: GroceryItem) => line.id !== "",
        // Picking a food offers its own unit, brand and, when Settings asks, comment; the line keeps its own copy.
        on_pick: (_line: GroceryItem, id: string) => ({ unit: foods[id]?.serving_unit ?? "", brand: foods[id]?.brand ?? "", ...(prefill_comment ? { comment: foods[id]?.comment ?? "" } : {}) }),
      },
      amount: { min: 0.01 },
      unit: { suggestions: (line: GroceryItem) => units_for(foods[line.food_id], data.units) },
      brand: { suggestions: data.brands },
      done: { label: "Bought" },
      added_at: false as const,
    };
    const columns = entity_columns<Line>(grocery_item_entity, { fields: { ...fields, food_id: { ...fields.food_id, options: data.foods.map((food): [string, string] => [food.id, name_of(food.id)]) } } });
    return { columns, form: entity_form_spec<Line>(grocery_item_entity, { fields }) };
  }, [data, foods, prefill_comment]);
}

async function save(line: Line, changes: Partial<Line>, adding: boolean): Promise<void> {
  if (adding) await attempt_value(() => calls().add_grocery_item({ food_id: line.food_id, amount: line.amount, unit: line.unit, brand: line.brand, comment: line.comment }));
  else await attempt_value(() => calls().update_grocery_item(line.id, changes as GroceryChanges));
}

// ── Tab ──────────────────────────────────────────────────────────────────────

export function GroceryTab({ data, settings }: { data: DietData; settings: Record<string, unknown> }) {
  const [grouped, set_grouped] = use_pref("x-fitness-diet-group-grocery", false, (value): value is boolean => typeof value === "boolean");
  const foods = useMemo(() => by_id(data.foods), [data.foods]);
  const { columns, form } = use_views(data, foods, settings["diet.prefill_grocery_comment"] === true);
  const done_count = data.grocery.filter((item) => item.done).length;
  const label_of = (item: Line) => foods[item.food_id]?.name ?? "(deleted food)";

  // A food in several categories shows its line under each, every copy keyed by its group.
  const groups = useMemo(
    () =>
      grouped
        ? category_groups(data.grocery, data.categories, (item) => foods[item.food_id]?.categories ?? [], (item) => item.id).map((group) => ({ ...group, rows: group.rows.map(({ key, item }): Line => ({ ...item, key })) }))
        : undefined,
    [grouped, data.grocery, data.categories, foods],
  );

  return (
    <div className="stack tight">
      <Toolbar>
        <GroupToggle checked={grouped} on_change={set_grouped} />
        <button type="button" disabled={done_count === 0} onClick={() => void attempt_value(() => calls().clear_bought_groceries())}>Clear checked ({done_count})</button>
      </Toolbar>
      {data.grocery.length === 0 && <Empty title="Nothing on the list." />}
      <SpecRecords<Line>
        caption="Grocery list"
        columns={columns}
        rows={data.grocery}
        row_key={(item) => item.key ?? item.id}
        row_label={label_of}
        groups={groups}
        form={form}
        can_save={(line) => line.food_id !== ""}
        on_save={save}
        new_row={new_line}
        add_label="Add to the list"
        on_remove={(item) => void attempt_value(() => calls().remove_grocery_item(item.id))}
        wrap_class="fit"
      />
    </div>
  );
}
