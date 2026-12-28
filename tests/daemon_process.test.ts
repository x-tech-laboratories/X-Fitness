// The desktop app's daemon as a process, started as the window starts it: the page's calls over its socket, backups,
// its own settings, the files it keeps beside the database, change events between windows, one daemon per database,
// and stopping when asked.

// ── Imports ──────────────────────────────────────────────────────────────────

import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { call_daemon, follow_daemon_events } from "@x-tech-laboratories/x-app/local_daemon";

// ── Paths ────────────────────────────────────────────────────────────────────

// The daemon's call tables on X-App's base app; before the port the backups sat under /api/device/ and listening under /api/listening/.
const paths = { backups: "/api/backups/", listening: "/api/peer_listening/", device: "/api/device/", daemon: "/api/daemon/" };

// ── Process ──────────────────────────────────────────────────────────────────

const folder = mkdtempSync(join(tmpdir(), "xf-daemon-"));
const database_path = join(folder, "fitness.db");
const socket_path = join(folder, "daemon.sock");
const env = { PATH: process.env.PATH ?? "", HOME: folder, X_FITNESS_DB: database_path, X_FITNESS_SOCKET: socket_path };
let daemon: ChildProcess;
let output = "";

function start(): ChildProcess {
  const child = spawn(process.execPath, ["src/daemon/main.ts"], { env, stdio: ["ignore", "pipe", "pipe"] });
  child.stdout!.on("data", (chunk: Buffer) => void (output += chunk.toString()));
  child.stderr!.on("data", (chunk: Buffer) => void (output += chunk.toString()));
  return child;
}

function exit_of(child: ChildProcess): Promise<number | null> {
  return child.exitCode !== null ? Promise.resolve(child.exitCode) : new Promise((resolve) => child.once("exit", (code) => resolve(code)));
}

async function until(check: () => boolean | Promise<boolean>, ms = 20_000): Promise<void> {
  const end = Date.now() + ms;
  while (!(await check())) {
    if (Date.now() > end) throw new Error(`timed out: ${output}`);
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

const call = (path: string, args: unknown[] = [], headers: Record<string, string> = {}) => call_daemon(socket_path, path, args, headers);

beforeAll(async () => {
  daemon = start();
  await until(async () => {
    if (daemon.exitCode !== null) throw new Error(`the daemon stopped: ${output}`);
    return call(`${paths.daemon}get_desktop_settings`).then(() => true, () => false);
  });
}, 30_000);

afterAll(() => {
  if (daemon.exitCode === null && daemon.pid) process.kill(daemon.pid, "SIGKILL");
  rmSync(folder, { recursive: true, force: true });
});

// ── Tests ────────────────────────────────────────────────────────────────────

describe("the daemon process", () => {
  it("answers the page's calls on its database", async () => {
    expect(((await call("/api/call/get_settings")) as Record<string, unknown>).mass_unit).toBe("kg");
    const id = await call("/api/call/add_workout_category", ["Legs"]);
    expect(typeof id).toBe("string");
    const categories = (await call("/api/call/list_workout_categories")) as { id: string }[];
    expect(categories.map((category) => category.id)).toContain(id);
  });

  it("keeps the files it needs beside the database", async () => {
    await until(() => existsSync(join(folder, "sync-peers.json")));
    expect(existsSync(database_path)).toBe(true);
  });

  it("lists and makes backups in the folder beside the database", async () => {
    await call(`${paths.backups}create_backup`);
    const listed = (await call(`${paths.backups}list_backups`)) as { name: string }[];
    expect(listed.length).toBeGreaterThan(0);
    expect(listed[0]!.name).toMatch(/^fitness-.*\.db$/);
    expect(existsSync(join(folder, "backups"))).toBe(true);
  });

  it("answers sync's status and its listening, on at port 23931 unless turned off", async () => {
    expect(await call(`${paths.device}get_sync_status`)).toBeTruthy();
    const listening = (await call(`${paths.listening}get_peer_listening`)) as { on: boolean; port: number };
    expect(listening.on).toBe(true);
    expect(listening.port).toBe(23931);
  });

  it("keeps the desktop's own settings in desktop.json", async () => {
    expect(await call(`${paths.daemon}get_desktop_settings`)).toEqual({ show_tray_icon: true, keep_running_in_background: true, start_at_login: true, start_in_tray: false });
    await call(`${paths.daemon}set_desktop_setting`, ["start_at_login", false]);
    expect(((await call(`${paths.daemon}get_desktop_settings`)) as Record<string, boolean>).start_at_login).toBe(false);
    expect(JSON.parse(readFileSync(join(folder, "desktop.json"), "utf8")).start_at_login).toBe(false);
  });

  it("tells every other window of a change, but not the one that made it", async () => {
    const seen: Record<string, string[]> = { watcher: [], maker: [] };
    let maker_id = "";
    const stops = (["watcher", "maker"] as const).map((who) =>
      follow_daemon_events(socket_path, "/api/events", (event, data) => {
        seen[who]!.push(event);
        if (who === "maker" && event === "hello") maker_id = data;
      }),
    );
    await until(() => seen.watcher!.includes("hello") && maker_id !== "");
    await call("/api/call/set_setting", ["week_start", 0], { "x-client-id": maker_id });
    await until(() => seen.watcher!.includes("changed"));
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(seen.maker).not.toContain("changed");
    for (const stop of stops) stop();
  });

  it("leaves a second daemon on the same database nothing to do", async () => {
    const second = start();
    expect(await exit_of(second)).toBe(0);
    expect(daemon.exitCode).toBe(null);
  }, 30_000);

  it("stops when asked", async () => {
    await call(`${paths.daemon}stop_daemon`);
    expect(await exit_of(daemon)).toBe(0);
  }, 15_000);
});
