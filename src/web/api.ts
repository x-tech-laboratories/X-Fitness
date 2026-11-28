// The page's calls typed with X-Fitness's own, on whichever host the base app started the page, and the call helpers the
// views share.

// ── Imports ──────────────────────────────────────────────────────────────────

import { data_watch, page_hooks, set_page_api } from "@x-tech-laboratories/x-app/app/web/page";

import type { FitnessMethods } from "../shared/store.ts";

// ── Api ──────────────────────────────────────────────────────────────────────

export const { calls, page, use_data, use_settings } = page_hooks<FitnessMethods>();

export { data_watch, set_page_api };

export { attempt_value, show_error, succeeds } from "@x-tech-laboratories/x-app/web/react/toasts";

// Saves one setting, such as set_setting("mass_unit", "lb").
export async function set_setting(key: string, value: unknown): Promise<void> {
  await calls().set_setting(key, value);
}
