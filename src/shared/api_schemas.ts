// The argument shapes many calls share, as JSON Schema, for the specs other programs read through MCP and OpenAPI.

// ── Imports ──────────────────────────────────────────────────────────────────

import type { JsonSchema } from "@x-tech-laboratories/x-app/api_spec";

export { day, id_of, json_file, moment, number, step, text } from "@x-tech-laboratories/x-app/api_schemas";

// ── Category shapes ──────────────────────────────────────────────────────────

export const categories: JsonSchema = {
  type: "array",
  items: { type: "string" },
  description: 'Category ids, as a list or get call gives them, or paths with a slash between a category and the one inside it, such as "Protein/Meat", found by name or made where missing.',
};

// Where a category goes: under the parent given, or at the top for null.
export const category_parent: JsonSchema = { type: ["string", "null"], description: "The parent category's id, or null for the top level." };

export const category_position: JsonSchema = {
  type: ["number", "null"],
  description: "Its place among its new siblings, any number between two of theirs to land between them; null keeps its place, or puts it last under a new parent.",
};
