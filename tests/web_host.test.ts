// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";

import type { Client } from "@x-tech-laboratories/x-app/electron/bridge";
import { web_api } from "@x-tech-laboratories/x-app/app/web/hosts";

import { app, type FitnessMethods } from "../src/shared/store.ts";
import { calls, data_watch, set_page_api } from "../src/web/api.ts";

afterEach(() => {
  vi.unstubAllGlobals();
});

// Stands in for the browser's EventSource, which jsdom lacks; it never connects.
class QuietEventSource {
  static readonly CLOSED = 2;
  readyState = 0;
  addEventListener(): void {}
}

describe("the page's calls", () => {
  it("reach the host's calls, and a write bumps the watch", async () => {
    const made: string[] = [];
    const host_calls = {
      get_settings: async () => (made.push("get_settings"), { mass_unit: "kg" }),
      set_setting: async () => void made.push("set_setting"),
    } as unknown as Client<FitnessMethods>;
    set_page_api({ host: "web", calls: host_calls, device: null, backups: null, on_change: () => () => undefined });

    const before = data_watch.version();
    expect(await calls().get_settings()).toEqual({ mass_unit: "kg" });
    expect(data_watch.version()).toBe(before);
    await calls().set_setting("mass_unit", "lb");
    expect(data_watch.version()).toBe(before + 1);
    expect(made).toEqual(["get_settings", "set_setting"]);
  });

  it("go from the browser to the server by name with the arguments as a list", async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify({ mass_unit: "lb" }), { status: 200 }));
    vi.stubGlobal("fetch", fetch);
    vi.stubGlobal("EventSource", QuietEventSource);
    set_page_api(web_api(app));

    expect(await calls().get_settings()).toEqual({ mass_unit: "lb" });
    expect(fetch).toHaveBeenCalledWith("api/call/get_settings", expect.objectContaining({ method: "POST", body: "[]" }));
  });
});
