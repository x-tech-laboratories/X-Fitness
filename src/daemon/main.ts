// Starts the desktop app's daemon on the database and socket the window names, with its reminders, and ends the process
// once it stops.

import { run_daemon } from "@x-tech-laboratories/x-app/app/daemon";

import { app } from "../shared/store.ts";
import { start_reminders } from "./reminders.ts";

await run_daemon(app, process.env, { services: start_reminders });
