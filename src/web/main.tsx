// Starts the page on whichever host it runs: the desktop app, the phone app or a browser.

import "./app.css";
import { render_app } from "@x-tech-laboratories/x-app/app/web/app_page";

import { app } from "../shared/store.ts";
import { pages } from "./pages.tsx";
import { general_settings } from "./settings/general.tsx";

// The phone's reminders load only on the phone, so a browser never fetches Capacitor's notifications.
void render_app({ app, pages, general_settings, phone_services: async () => (await import("./hosts/phone_reminders.ts")).start_phone_reminders });
