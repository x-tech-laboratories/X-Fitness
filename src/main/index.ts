// The desktop app's window: Electron's main process, which shows X-Fitness with its tray rows and leaves the work to this
// computer's daemon or to the X-Fitness server chosen under Settings → Connections.

import * as electron from "electron";
import { run_desktop } from "@x-tech-laboratories/x-app/app/desktop";

import { app } from "../shared/store.ts";
import { tray_rows } from "./tray_menu.ts";

run_desktop(app, electron, { main_dir: import.meta.dirname, tray: tray_rows });
