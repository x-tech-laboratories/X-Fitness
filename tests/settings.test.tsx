// @vitest-environment jsdom
import "@x-tech-laboratories/x-app/web/react/test_stubs";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { Client } from "@x-tech-laboratories/x-app/electron/bridge";
import type { SyncDeviceClient } from "@x-tech-laboratories/x-app/sync_protocol";
import { Dialogs } from "@x-tech-laboratories/x-app/web/react/dialog";

import { method_names, setting_defaults, type FitnessMethods } from "../src/shared/store.ts";
import { set_page_api } from "../src/web/api.ts";
import { SettingsView } from "./fitness_pages.tsx";

afterEach(cleanup);

// Every call but the settings' fails, as a page with no data behind it would.
function fake_calls(saved: Record<string, unknown>): Client<FitnessMethods> {
  return {
    ...Object.fromEntries(method_names.map((name) => [name, vi.fn(async () => Promise.reject(new Error(`no ${name} here`)))])),
    get_settings: vi.fn(async () => ({ ...setting_defaults, ...saved })),
    set_setting: vi.fn(async (key: string, value: unknown) => {
      saved[key] = value;
    }),
  } as unknown as Client<FitnessMethods>;
}

const off = { state: "off", device: "ABCDEFGHIJKLMNOP", name: "X-Fitness on laptop", addresses: [], peers: [], last_synced_at: "", pending_changes: 0, error: "" } as const;

describe("settings", () => {
  it("shows the units with their defaults and saves a change", async () => {
    const calls = fake_calls({ length_unit: "in" });
    set_page_api({ host: "web", calls, device: null, backups: null, on_change: () => () => undefined });
    render(<SettingsView />);

    const weight = await screen.findByRole("radiogroup", { name: "Body weight" });
    expect(weight.querySelector("[aria-checked=true]")?.textContent).toBe("kg");
    expect(screen.getByRole("radiogroup", { name: "Length" }).querySelector("[aria-checked=true]")?.textContent).toBe("in");

    fireEvent.click(within(weight).getByRole("radio", { name: "lb" }));
    await waitFor(() => expect(calls.set_setting).toHaveBeenCalledWith("mass_unit", "lb"));
    expect(screen.queryByText("Sync")).toBeNull();
  });

  it("saves the program followed and the training days the Overview's next actions read", async () => {
    const saved: Record<string, unknown> = {};
    const calls = fake_calls(saved);
    Object.assign(calls, { get_workout_library: vi.fn(async () => ({ categories: [], exercises: [], programs: [{ id: "ppl", name: "PPL", notes: "", sessions: [] }] })) });
    set_page_api({ host: "web", calls, device: null, backups: null, on_change: () => () => undefined });
    render(<SettingsView />);

    fireEvent.change(await screen.findByRole("combobox", { name: "Program you follow" }), { target: { value: "ppl" } });
    await waitFor(() => expect(calls.set_setting).toHaveBeenCalledWith("workouts.schedule", { program: "ppl", rule: "", start: "" }));
    expect(screen.getAllByText("Training days").length).toBeGreaterThan(0);
  });

  it("shows workout weights in the body's unit until they get their own", async () => {
    const calls = fake_calls({ mass_unit: "lb" });
    set_page_api({ host: "web", calls, device: null, backups: null, on_change: () => () => undefined });
    render(<SettingsView />);

    const lifted = await screen.findByRole("radiogroup", { name: "Workout weight" });
    expect(lifted.querySelector("[aria-checked=true]")?.textContent).toBe("lb");

    fireEvent.click(within(lifted).getByRole("radio", { name: "kg" }));
    await waitFor(() => expect(calls.set_setting).toHaveBeenCalledWith("workouts.mass_unit", "kg"));
    expect(calls.set_setting).not.toHaveBeenCalledWith("mass_unit", expect.anything());
  });

  it("offers sync on a device, links it with a device found on the network, and lets other devices connect on the desktop", async () => {
    const found = { device: "QRSTUVWXYZABCDEF", name: "X-Fitness server", address: "/ip4/192.168.1.5/tcp/23931/p2p/12D3KooWServer" };
    const device = {
      get_sync_status: vi.fn(async () => off),
      list_found_devices: vi.fn(async () => [found]),
      start_linking: vi.fn(async () => off),
    } as unknown as SyncDeviceClient;
    const listening = {
      get_peer_listening: vi.fn(async () => ({ on: false, port: 23931, addresses: [], error: "" })),
      set_peer_listening: vi.fn(async (on: boolean, port?: number) => ({ on, port: port ?? 23931, addresses: [], error: "" })),
    };
    set_page_api({ host: "desktop", calls: fake_calls({}), device, backups: null, peer_listening: listening as never, on_change: () => () => undefined });
    render(<><SettingsView /><Dialogs /></>);

    fireEvent.click(await screen.findByRole("button", { name: "Link a device" }));
    fireEvent.click(await screen.findByRole("button", { name: /X-Fitness server/ }));
    await waitFor(() => expect(device.start_linking).toHaveBeenCalledWith(found.address));
    fireEvent.click(await screen.findByRole("switch", { name: "Let other devices connect" }));
    await waitFor(() => expect(listening.set_peer_listening).toHaveBeenCalledWith(true, 23931));
  });

  it("shows the server's backups in a browser and takes one by hand", async () => {
    const taken = { name: "fitness-2026-11-10T09-30-00Z.db", taken_at: "2026-11-10T09:30:00Z", is_automatic: false, size_bytes: 4096 };
    const backups = {
      list_backups: vi.fn(async () => [taken]),
      create_backup: vi.fn(async () => taken),
      restore_backup: vi.fn(),
      remove_backup: vi.fn(),
      get_backup_schedule: vi.fn(async () => ({ automatic: true, to_keep: 14 })),
      set_backup_schedule: vi.fn(),
    };
    set_page_api({ host: "web", calls: fake_calls({}), device: null, backups, on_change: () => () => undefined });
    render(<><SettingsView /><Dialogs /></>);

    expect((await screen.findAllByText("Server")).length).toBeGreaterThan(0);
    expect((await screen.findAllByText("Backups")).length).toBeGreaterThan(0);
    expect(screen.queryByText("Sync")).toBeNull();
    await waitFor(() => expect(backups.list_backups).toHaveBeenCalled());
    fireEvent.click(await screen.findByRole("button", { name: "Back up" }));
    await waitFor(() => expect(backups.create_backup).toHaveBeenCalled());
  });

  it("waits for a phone to pick its backup folder, then reads the backups in it", async () => {
    const backups = {
      list_backups: vi.fn(async () => []),
      create_backup: vi.fn(),
      restore_backup: vi.fn(),
      remove_backup: vi.fn(),
      get_backup_schedule: vi.fn(async () => ({ automatic: true, to_keep: 14 })),
      set_backup_schedule: vi.fn(),
    };
    const backup_folder = { name: vi.fn(async () => ""), choose: vi.fn(async () => "Documents") };
    const device = { get_sync_status: vi.fn(async () => off) } as unknown as SyncDeviceClient;
    set_page_api({ host: "android", calls: fake_calls({}), device, backups, backup_folder, on_change: () => () => undefined });
    render(<><SettingsView /><Dialogs /></>);

    expect(await screen.findByRole("button", { name: "Back up" })).toHaveProperty("disabled", true);
    fireEvent.click(screen.getByRole("button", { name: "Choose folder…" }));
    expect(await screen.findByRole("button", { name: "Change folder…" })).toBeTruthy();
    expect(screen.getByText("Documents")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Back up" })).toHaveProperty("disabled", false);
    await waitFor(() => expect(backups.list_backups).toHaveBeenCalledTimes(2));
  });
});
