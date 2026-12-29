// The read-only calls every X-app answers about its items, so other apps and assistants can search and read X-Fitness
// without knowing its domain calls: list_item_kinds, search_items, get_items, list_item_changes and get_item_texts.

// ── Imports ──────────────────────────────────────────────────────────────────

import type { ApiSpec } from "@x-tech-laboratories/x-app/api_spec";
import { define_feature } from "@x-tech-laboratories/x-app/app/define";
import type { Snapshot } from "@x-tech-laboratories/x-app/app/item_history";
import { drizzle_of } from "@x-tech-laboratories/x-app/drizzle";
import type { History } from "@x-tech-laboratories/x-app/history";
import { history_item_changes, item_calls, type ItemFields, type ItemKind, type ItemTextFields } from "@x-tech-laboratories/x-app/items";
import type { SqlDatabase } from "@x-tech-laboratories/x-app/sql";
import { plain_text } from "@x-tech-laboratories/x-app/web/markdown_text";

import { body_metrics } from "../body/schema.ts";
import { diet_foods, diet_recipes } from "../diet/schema.ts";
import { link_scheme } from "../schedule/reminders.ts";
import { exercises, programs, workouts } from "../workouts/schema.ts";

let history_lookup: (kind: string) => History<Snapshot> | undefined = () => undefined;

// Connects the cross-app item calls to the manifest's generated record histories once the app is built.
export function set_history_lookup(lookup: (kind: string) => History<Snapshot> | undefined): void {
  history_lookup = lookup;
}

// ── Kinds ────────────────────────────────────────────────────────────────────

const exposed_kinds: readonly ItemKind[] = [
  { kind: "workout", label: "Workout", has_text: true },
  { kind: "exercise", label: "Exercise", has_text: true },
  { kind: "program", label: "Program", has_text: true },
  { kind: "food", label: "Food" },
  { kind: "recipe", label: "Recipe" },
  { kind: "metric", label: "Body metric" },
];

const epoch_iso = "1970-01-01T00:00:00.000Z";

// ── Formatting ───────────────────────────────────────────────────────────────

// Keeps only non-empty detail entries.
function compact_detail(entries: Record<string, string | null | undefined>): Record<string, string> {
  return Object.fromEntries(Object.entries(entries).filter((entry): entry is [string, string] => Boolean(entry[1])));
}

// Reads a JSON string array column safely into a comma-separated list.
function list_text(raw: unknown): string {
  if (typeof raw !== "string" || raw.trim() === "") return "";
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string" && item.trim() !== "").join(", ") : "";
  } catch {
    return "";
  }
}

// ── Mapping rows and snapshots ───────────────────────────────────────────────

type Row = Record<string, unknown>;

function workout_fields(row: Row): Omit<ItemFields, "id" | "kind" | "changed_at"> {
  const date = String(row.date ?? "");
  const name = String(row.name ?? "") || "Workout";
  const notes = String(row.notes ?? "");
  const finished = String(row.finished_at ?? "");
  const started = String(row.started_at ?? "");
  return {
    title: date ? `${name} (${date})` : name,
    snippet: plain_text(notes),
    status: finished ? "finished" : started ? "in_progress" : "",
    detail: compact_detail({ date, started_at: started, finished_at: finished }),
  };
}

function exercise_fields(row: Row): Omit<ItemFields, "id" | "kind" | "changed_at"> {
  const notes = String(row.notes ?? "");
  const equipment = String(row.equipment ?? "");
  const muscles = list_text(row.muscles);
  return {
    title: String(row.name ?? "") || "Exercise",
    snippet: plain_text(notes) || [equipment, muscles].filter(Boolean).join(" · "),
    detail: compact_detail({ measurement: String(row.measurement ?? ""), equipment, muscles }),
  };
}

function program_fields(row: Row): Omit<ItemFields, "id" | "kind" | "changed_at"> {
  return {
    title: String(row.name ?? "") || "Program",
    snippet: plain_text(String(row.notes ?? "")),
    detail: {},
  };
}

function food_fields(row: Row): Omit<ItemFields, "id" | "kind" | "changed_at"> {
  const brand = String(row.brand ?? "");
  const comment = String(row.comment ?? "");
  const serving_size = Number(row.serving_size ?? 0);
  const serving_unit = String(row.serving_unit ?? "");
  const serving = serving_size > 0 ? `${serving_size} ${serving_unit}`.trim() : "";
  const kcal = Number(row.energy_kcal ?? 0);
  return {
    title: String(row.name ?? "") || "Food",
    snippet: plain_text(comment) || brand,
    detail: compact_detail({
      brand,
      serving,
      energy_kcal: kcal > 0 ? String(kcal) : "",
    }),
  };
}

function recipe_fields(row: Row): Omit<ItemFields, "id" | "kind" | "changed_at"> {
  const servings = Number(row.servings ?? 0);
  const unit = String(row.serving_unit ?? "serving");
  return {
    title: String(row.name ?? "") || "Recipe",
    snippet: plain_text(String(row.comment ?? "")),
    detail: compact_detail({ servings: servings > 0 ? `${servings} ${unit}`.trim() : "" }),
  };
}

function metric_fields(row: Row): Omit<ItemFields, "id" | "kind" | "changed_at"> {
  return {
    title: String(row.name ?? "") || "Metric",
    snippet: plain_text(String(row.comment ?? "")),
    detail: compact_detail({
      kind: String(row.kind ?? ""),
      unit: String(row.unit ?? ""),
      role: String(row.role ?? ""),
    }),
  };
}

// ── Reading items ────────────────────────────────────────────────────────────

// Latest recorded change time per item id for a given kind.
function changed_times(database: SqlDatabase, kind: string): Map<string, string> {
  const history = history_lookup(kind);
  if (!history) return new Map();
  const table = history.synced_table.name;
  const rows = database.prepare(`SELECT item_id, MAX(changed_at) AS changed_at FROM ${table} GROUP BY item_id`).all() as { item_id: string; changed_at: string }[];
  return new Map(rows.map((row) => [row.item_id, row.changed_at]));
}

interface StoredItem {
  item: ItemFields;
  haystack: string;
  markdown?: string;
}

function fallback_workout_time(row: { date: string; started_at: string; finished_at: string }): string {
  if (row.finished_at) return row.finished_at;
  if (row.started_at) return row.started_at;
  if (/^\d{4}-\d{2}-\d{2}$/.test(row.date)) return `${row.date}T00:00:00.000Z`;
  return epoch_iso;
}

function all_stored_items(database: SqlDatabase): StoredItem[] {
  const db = drizzle_of(database);
  const results: StoredItem[] = [];

  const workout_times = changed_times(database, "workout");
  for (const row of db.select().from(workouts).all()) {
    const fields = workout_fields(row);
    const changed_at = workout_times.get(row.id) ?? fallback_workout_time(row);
    results.push({
      item: { id: row.id, kind: "workout", changed_at, ...fields },
      haystack: `${fields.title} ${row.notes}`,
      markdown: row.notes,
    });
  }

  const exercise_times = changed_times(database, "exercise");
  for (const row of db.select().from(exercises).all()) {
    const fields = exercise_fields(row);
    const changed_at = exercise_times.get(row.id) ?? epoch_iso;
    results.push({
      item: { id: row.id, kind: "exercise", changed_at, ...fields },
      haystack: `${fields.title} ${row.equipment} ${list_text(row.muscles)} ${row.notes}`,
      markdown: row.notes,
    });
  }

  const program_times = changed_times(database, "program");
  for (const row of db.select().from(programs).all()) {
    const fields = program_fields(row);
    const changed_at = program_times.get(row.id) ?? epoch_iso;
    results.push({
      item: { id: row.id, kind: "program", changed_at, ...fields },
      haystack: `${fields.title} ${row.notes}`,
      markdown: row.notes,
    });
  }

  const food_times = changed_times(database, "food");
  for (const row of db.select().from(diet_foods).all()) {
    const fields = food_fields(row);
    const changed_at = food_times.get(row.id) ?? epoch_iso;
    results.push({
      item: { id: row.id, kind: "food", changed_at, ...fields },
      haystack: `${fields.title} ${row.brand} ${row.comment}`,
    });
  }

  const recipe_times = changed_times(database, "recipe");
  for (const row of db.select().from(diet_recipes).all()) {
    const fields = recipe_fields(row);
    const changed_at = recipe_times.get(row.id) ?? epoch_iso;
    results.push({
      item: { id: row.id, kind: "recipe", changed_at, ...fields },
      haystack: `${fields.title} ${row.comment}`,
    });
  }

  const metric_times = changed_times(database, "metric");
  for (const row of db.select().from(body_metrics).all()) {
    const fields = metric_fields(row);
    const changed_at = metric_times.get(row.id) ?? epoch_iso;
    results.push({
      item: { id: row.id, kind: "metric", changed_at, ...fields },
      haystack: `${fields.title} ${row.kind} ${row.unit} ${row.comment}`,
    });
  }

  return results;
}

// ── Search ───────────────────────────────────────────────────────────────────

function folded(text: string): string {
  return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase();
}

function match_score(entry: StoredItem, phrase: string, words: string[]): number {
  const title = folded(entry.item.title);
  const body = folded(entry.haystack);
  let score = 0;
  for (const word of words) {
    if (title.includes(word)) score += 10;
    else if (body.includes(word)) score += 3;
    else return 0;
  }
  if (title === phrase) score += 100;
  else if (title.startsWith(phrase)) score += 60;
  else if (title.includes(phrase)) score += 40;
  else if (body.includes(phrase)) score += 5;
  return score;
}

function search_fitness_items(database: SqlDatabase, query: string, limit: number): ItemFields[] {
  const phrase = folded(query).replace(/\s+/g, " ").trim();
  const words = [...new Set(phrase.split(" ").filter((word) => word !== ""))];
  if (words.length === 0) return [];
  return all_stored_items(database)
    .map((entry) => ({ entry, score: match_score(entry, phrase, words) }))
    .filter(({ score }) => score > 0)
    .sort((first, second) => second.score - first.score || second.entry.item.changed_at.localeCompare(first.entry.item.changed_at))
    .slice(0, limit)
    .map(({ entry }) => entry.item);
}

// ── History changes ──────────────────────────────────────────────────────────

function first_row(snapshot: Snapshot, table: string): Row {
  return snapshot[table]?.[0] ?? {};
}

const snapshot_mappers: { kind: string; table: string; map: (row: Row) => Omit<ItemFields, "id" | "kind" | "changed_at"> }[] = [
  { kind: "workout", table: "workouts", map: workout_fields },
  { kind: "exercise", table: "exercises", map: exercise_fields },
  { kind: "program", table: "programs", map: program_fields },
  { kind: "food", table: "diet_foods", map: food_fields },
  { kind: "recipe", table: "diet_recipes", map: recipe_fields },
  { kind: "metric", table: "body_metrics", map: metric_fields },
];

// ── Feature ──────────────────────────────────────────────────────────────────

function calls_for(database: SqlDatabase) {
  return item_calls(
    {
      kinds: exposed_kinds,
      search: (query, limit) => search_fitness_items(database, query, limit),
      get: (ids) => {
        const wanted = new Set(ids);
        return all_stored_items(database)
          .filter((entry) => wanted.has(entry.item.id))
          .map((entry) => entry.item);
      },
      changes: (since, limit) =>
        history_item_changes<Snapshot>(
          snapshot_mappers
            .map(({ kind, table, map }) => {
              const history = history_lookup(kind);
              return history ? { kind, history, item: (snapshot: Snapshot) => map(first_row(snapshot, table)) } : null;
            })
            .filter((entry): entry is NonNullable<typeof entry> => entry !== null),
          () => database,
        )(since, limit),
      text: (ids): ItemTextFields[] => {
        const wanted = new Set(ids);
        return all_stored_items(database)
          .filter((entry) => wanted.has(entry.item.id) && entry.markdown && entry.markdown.trim() !== "")
          .map((entry) => ({
            id: entry.item.id,
            text: entry.markdown!,
            format: "markdown" as const,
            changed_at: entry.item.changed_at,
          }));
      },
    },
    { scheme: link_scheme },
  );
}

const empty_api = item_calls({ kinds: [], search: () => [], get: () => [], changes: () => [], text: () => [] }, { scheme: link_scheme }).api;

const items_methods = {
  list_item_kinds: (database: SqlDatabase) => calls_for(database).methods.list_item_kinds(),
  search_items: (database: SqlDatabase, query: string, limit?: number) => calls_for(database).methods.search_items(query, limit),
  get_items: (database: SqlDatabase, ids: string[]) => calls_for(database).methods.get_items(ids),
  list_item_changes: (database: SqlDatabase, since?: string | null, limit?: number) => calls_for(database).methods.list_item_changes(since, limit),
  get_item_texts: (database: SqlDatabase, ids: string[]) => calls_for(database).methods.get_item_texts(ids),
};

export const items_feature = define_feature({
  id: "items",
  migrations: [],
  tables: [],
  methods: items_methods,
  api: empty_api as unknown as ApiSpec<typeof items_methods>,
});
