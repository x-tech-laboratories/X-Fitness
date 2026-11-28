// The phone's reminders: it has no daemon, so the page hands Android the reminders of the next two weeks ahead of time,
// set again after every write, every change from another device and every return to the app; a tap opens the page to
// log it.

// ── Imports ──────────────────────────────────────────────────────────────────

import { LocalNotifications } from "@capacitor/local-notifications";
import { route_of_link } from "@x-tech-laboratories/x-app/app/links";
import type { StartPhoneServices } from "@x-tech-laboratories/x-app/app/web/android";
import { keep_phone_notices } from "@x-tech-laboratories/x-app/phone_notices";

import { link_scheme, reminders_between } from "../../shared/schedule/reminders.ts";

// ── Reminders ────────────────────────────────────────────────────────────────

// Leave to show them is asked for only once there is something to remind of.
export const start_phone_reminders: StartPhoneServices = ({ database }) => {
  const notices = keep_phone_notices({
    plugin: LocalNotifications,
    read: (now, until) => {
      const reminders = reminders_between(database(), new Date(now), new Date(until));
      if (reminders.length > 0) void notices.ask_permission();
      return reminders.map((reminder) => ({ key: reminder.key, title: reminder.title, body: reminder.body, at: reminder.at, extra: { url: reminder.url } }));
    },
    on_tap: (extra) => {
      const route = route_of_link(link_scheme, extra.url ?? "");
      if (route) location.hash = route;
    },
  });
  notices.refresh();
  return { changed: () => notices.refresh() };
};
