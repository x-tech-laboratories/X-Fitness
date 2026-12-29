// Non-id history kinds merged alongside manifest records' generated item history: date-keyed body days and key-keyed
// body goals, plus the default retention window.

// ── Imports ──────────────────────────────────────────────────────────────────

import type { ItemKind, Snapshot } from "@x-tech-laboratories/x-app/app/item_history";

import { body_goal_keys } from "../body/readings.ts";

export type { ItemChange } from "@x-tech-laboratories/x-app/app/item_history";

// ── Extra kinds ──────────────────────────────────────────────────────────────

const first = (snapshot: Snapshot, table: string) => snapshot[table]?.[0];
const count = (snapshot: Snapshot, table: string, word: string) => {
  const total = snapshot[table]?.length ?? 0;
  return `${total} ${word}${total === 1 ? "" : "s"}`;
};

function goal_label(key: string): string {
  return body_goal_keys.find((goal) => goal.key === key)?.label ?? "Body";
}

function goal_summary(row: Record<string, unknown> | undefined): string {
  if (!row) return "";
  const kind = body_goal_keys.find((goal) => goal.key === row.key)?.kind;
  return `${Number(row.value)} ${kind === "weight" ? "kg" : kind === "percent" ? "%" : "cm"}`;
}

export const extra_history_kinds: ItemKind[] = [
  {
    kind: "body_day",
    label: "Body day",
    item_table: "body_days",
    item_key: "date",
    levels: [
      { table: "body_days", column: "date" },
      { table: "body_readings", column: "date" },
    ],
    watches: [{ table: "body_days", item_columns: ["date"] }, { table: "body_readings", item_columns: ["date"] }],
    name_of: (snapshot) => `Body on ${String(first(snapshot, "body_days")?.date ?? first(snapshot, "body_readings")?.date ?? "")}`.trim(),
    summary: (snapshot) => count(snapshot, "body_readings", "reading"),
  },
  {
    kind: "body_goal",
    label: "Body goal",
    item_table: "body_goals",
    item_key: "key",
    levels: [{ table: "body_goals", column: "key" }],
    watches: [{ table: "body_goals", item_columns: ["key"] }],
    name_of: (snapshot) => `${goal_label(String(first(snapshot, "body_goals")?.key ?? ""))} goal`,
    summary: (snapshot) => goal_summary(first(snapshot, "body_goals")),
  },
];

// How many days of changes History keeps until the user chooses.
export const default_history_days = 180;

export const history_item_id_description = "The item's id; for a body day, its date, and for a body goal, its key such as weight.";
