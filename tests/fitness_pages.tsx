// X-Fitness's page and Settings as the base app draws them, for the view tests.

import { AppView, type AppPages } from "@x-tech-laboratories/x-app/app/web/app_page";
import { SettingsView as BaseSettingsView } from "@x-tech-laboratories/x-app/app/web/settings_page";

import { app } from "../src/shared/store.ts";
import { pages } from "../src/web/pages.tsx";
import { general_settings } from "../src/web/settings/general.tsx";

export const fitness_pages: AppPages = { app, pages, general_settings };

export function App() {
  return <AppView pages={fitness_pages} />;
}

export function SettingsView() {
  return <BaseSettingsView pages={fitness_pages} />;
}
