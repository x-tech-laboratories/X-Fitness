// The body tables, from which drizzle-kit writes the migrations and the store reads its row types.

// ── Imports ──────────────────────────────────────────────────────────────────

import { index, primaryKey, real, sqliteTable, text } from "@x-tech-laboratories/x-app/drizzle";
import { drizzle_table } from "@x-tech-laboratories/x-app/entity_drizzle";

import { records } from "../../records.ts";

// ── Tables ───────────────────────────────────────────────────────────────────

export const body_metrics = drizzle_table({ table: records.body_metric.table, fields: records.body_metric.fields });

// Readings, days and goals are keyed by what they are about rather than an id, so they stay plain tables.
export const body_readings = sqliteTable(
  "body_readings",
  {
    metric_id: text()
      .notNull()
      .references(() => body_metrics.id, { onDelete: "cascade" }),
    date: text().notNull(),
    value: real().notNull(),
  },
  (table) => [primaryKey({ columns: [table.metric_id, table.date] }), index("body_readings_by_date").on(table.date)],
);

export const body_days = sqliteTable("body_days", {
  date: text().primaryKey(),
  comment: text().notNull(),
});

// One goal per thing it is about: weight, body_fat or a girth such as waist, in kg, percent or cm; no metric is needed.
export const body_goals = sqliteTable("body_goals", {
  key: text().primaryKey(),
  value: real().notNull(),
});

export const body_photos = drizzle_table({ table: records.body_photo.table, fields: records.body_photo.fields }, { extra: (table) => [index("body_photos_by_date").on(table.date)] });

// Parents first, as sync applies them.
export const body_tables = [body_metrics, body_readings, body_days, body_goals, body_photos];
