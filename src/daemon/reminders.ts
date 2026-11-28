// The desktop daemon's reminders: each meal as it starts and each training day's session as it comes due, shown as the
// computer's notifications whether the window is open or not.

// ── Imports ──────────────────────────────────────────────────────────────────

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { Notifier } from "@x-tech-laboratories/x-app/agent/desktop_notify";
import { keep_giving_scheduled_notices } from "@x-tech-laboratories/x-app/agent/scheduled_notices";
import type { HostContext, HostServices } from "@x-tech-laboratories/x-app/app/services";

import { due_reminders } from "../shared/schedule/reminders.ts";

// ── Reminders ────────────────────────────────────────────────────────────────

// A reminder missed while the daemon was stopped still shows, if it is not long past.
const most_late_reminder_ms = 15 * 60 * 1000;

// Where the reminders got to, kept in reminders.json beside the database.
function checked_until_file(profile: string): { read: () => number | null; write: (moment: number) => void } {
  const file = join(profile, "reminders.json");
  return {
    read: () => (existsSync(file) ? Number((JSON.parse(readFileSync(file, "utf8")) as { checked_until?: unknown }).checked_until) || null : null),
    write: (moment) => writeFileSync(file, JSON.stringify({ checked_until: moment })),
  };
}

// Only the desktop shows reminders; a server has no one in front of it.
export function start_reminders(context: HostContext): HostServices {
  if (context.kind !== "desktop") return { stop: () => undefined };
  const notifier = new Notifier({ app_name: "X-Fitness", icons: context.icon_path ? { app: context.icon_path } : {}, on_error: (message) => console.error(message) });
  const checked = checked_until_file(context.profile);
  const stop = keep_giving_scheduled_notices({
    notifier,
    due: (after, until) => due_reminders(context.database(), new Date(after), new Date(until)).map((reminder) => ({ ...reminder, icon: "app" })),
    read_checked_until: checked.read,
    write_checked_until: checked.write,
    most_late_ms: most_late_reminder_ms,
    on_error: (error) => console.error(error),
  });
  return { stop };
}
