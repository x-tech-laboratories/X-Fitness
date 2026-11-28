// Starts the X-Fitness web server on the database the config names.

import { run_server } from "@x-tech-laboratories/x-app/app/server";

import { app } from "../shared/store.ts";

await run_server(app, { web_folder: new URL("../../out/web", import.meta.url) });
