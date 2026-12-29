// The exercise picker the Workouts section shares, its exercises grouped by category.

// ── Imports ──────────────────────────────────────────────────────────────────

import type { PlacedCategory } from "@x-tech-laboratories/x-app/categories";
import type { Exercise } from "../../shared/workouts/model.ts";
import { CategorizedSelect } from "@x-tech-laboratories/x-app/web/react/categorized_select";

// ── Exercise picker ──────────────────────────────────────────────────────────

export function ExerciseSelect({ label, exercises, categories, value, placeholder, on_change }: { label: string; exercises: Exercise[]; categories: PlacedCategory[]; value: string; placeholder: string; on_change: (id: string) => void }) {
  return <CategorizedSelect label={label} items={exercises} categories={categories} value={value} placeholder={placeholder} empty_label="No exercises yet" on_change={on_change} />;
}
