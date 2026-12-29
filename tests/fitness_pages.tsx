// X-Fitness's page and Settings as the base app draws them, for the view tests.

import { build_app } from "@x-tech-laboratories/x-app/app/manifest_app";
import { manifest_pages } from "@x-tech-laboratories/x-app/app/web/manifest_page";
import { AppView, type AppPages } from "@x-tech-laboratories/x-app/app/web/app_page";
import { SettingsView as BaseSettingsView } from "@x-tech-laboratories/x-app/app/web/settings_page";

import manifest from "../src/app.tsx";

const built = build_app(manifest, { version: "0.0.0", migrations: [] });

export const fitness_pages: AppPages = manifest_pages(manifest, built);

export function App() {
  return <AppView pages={fitness_pages} />;
}

export function SettingsView() {
  return <BaseSettingsView pages={fitness_pages} />;
}
