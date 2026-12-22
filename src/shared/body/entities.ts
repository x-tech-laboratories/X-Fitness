// The body records described as data, from which X-App makes their tables. Their calls stay in store.ts, under the
// rules there.

// ── Imports ──────────────────────────────────────────────────────────────────

import { define_entity } from "@x-tech-laboratories/x-app/entity";

// ── Metrics ──────────────────────────────────────────────────────────────────

export const body_metric_entity = define_entity({
  name: "body_metric",
  plural: "body_metrics",
  label: "Metric",
  table: "body_metrics",
  fields: {
    name: { type: "text", required: true, title: true, hint: "The metric's name, such as Waist." },
    kind: { type: "choice", options: ["weight", "length", "percent", "custom"], required: true, hint: "What it measures: weight is kept in kg, length in cm." },
    unit: { type: "text", hint: "The unit of a custom metric." },
    comment: { type: "text", hint: "A note on the metric." },
    position: { type: "integer", hint: "Its place in the list of metrics." },
    // What the metric stands for, such as "waist" or "skinfold_thigh"; empty for nothing.
    role: { type: "text", hint: "What the metric stands for, such as waist, or empty." },
  },
  add_with: [],
  order: "position",
  calls: [],
});

// ── Photos ───────────────────────────────────────────────────────────────────

// A progress photo: the day it was taken, the pose, and the picture whole and small, each a data URL.
export const body_photo_entity = define_entity({
  name: "body_photo",
  plural: "body_photos",
  label: "Photo",
  table: "body_photos",
  fields: {
    date: { type: "date", hint: "The day it was taken." },
    pose: { type: "text", hint: "front, side, back, or empty for any other." },
    comment: { type: "text", hint: "A note on the photo." },
    picture: { type: "text", required: true, hint: "The picture, as a data URL." },
    thumbnail: { type: "text", hint: "A small copy of the picture, as a data URL." },
  },
  add_with: [],
  order: "date",
  calls: ["remove"],
  aliases: { delete_body_photo: "remove" },
});
