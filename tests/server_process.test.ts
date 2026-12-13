// The web server as a process, started as `npm start` and the NixOS module start it: signing in, the page's calls, the
// change events, the descriptions for other programs, sync's open route, the admin's backups and stopping on SIGTERM.

// ── Imports ──────────────────────────────────────────────────────────────────

import { spawn, type ChildProcess } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { hash_password } from "@x-tech-laboratories/x-app/server/passwords";

// ── Paths ────────────────────────────────────────────────────────────────────

// The server's backup calls, which X-App's base app serves under /api/backups/ (/api/backup/ before the port).
const backups_path = "/api/backups/";

// ── Process ──────────────────────────────────────────────────────────────────

const folder = mkdtempSync(join(tmpdir(), "x-fitness-server-"));
const password = "a long enough password";
let server: ChildProcess;
let base = "";
let token = "";
let output = "";

// A port nothing listens on now.
function free_port(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const address = probe.address();
      probe.close(() => resolve(typeof address === "object" && address ? address.port : 0));
    });
  });
}

// Waits until the server answers, or fails with what it printed.
async function wait_for_server(): Promise<void> {
  const until = Date.now() + 20_000;
  while (Date.now() < until) {
    if (server.exitCode !== null) throw new Error(`the server stopped: ${output}`);
    try {
      await fetch(`${base}/api/auth/info`);
      return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  throw new Error(`the server never answered: ${output}`);
}

beforeAll(async () => {
  const web_folder = join(folder, "web");
  mkdirSync(web_folder);
  writeFileSync(join(web_folder, "index.html"), "<!doctype html><title>X-Fitness</title>");
  writeFileSync(join(folder, "admins"), `root:${hash_password(password)}\n`);
  writeFileSync(join(folder, "config.json"), JSON.stringify({ database: join(folder, "data", "fitness.db"), backups_folder: join(folder, "data", "backups") }));
  const port = await free_port();
  base = `http://127.0.0.1:${port}`;
  server = spawn(process.execPath, ["src/server/main.ts"], {
    env: {
      PATH: process.env.PATH ?? "",
      HOME: folder,
      X_FITNESS_CONFIG: join(folder, "config.json"),
      X_FITNESS_PASSWORD_HASH_FILE: join(folder, "admins"),
      X_FITNESS_HOST: "127.0.0.1",
      X_FITNESS_PORT: String(port),
      X_FITNESS_WEB_FOLDER: web_folder,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  server.stdout!.on("data", (chunk: Buffer) => void (output += chunk.toString()));
  server.stderr!.on("data", (chunk: Buffer) => void (output += chunk.toString()));
  await wait_for_server();
  const reply = await fetch(`${base}/api/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "root", password, device: "tests" }) });
  token = ((await reply.json()) as { token: string }).token;
}, 30_000);

afterAll(() => {
  if (server.exitCode === null && server.pid) process.kill(server.pid, "SIGKILL");
  rmSync(folder, { recursive: true, force: true });
});

// ── Requests ─────────────────────────────────────────────────────────────────

function post(path: string, body: unknown, headers: Record<string, string> = {}): Promise<Response> {
  return fetch(base + path, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}`, ...headers }, body: JSON.stringify(body) });
}

// The events a stream sends, read as they come, until it is stopped.
function follow(client_headers: Record<string, string> = {}) {
  const events: { event: string; data: string }[] = [];
  const controller = new AbortController();
  const done = (async () => {
    const reply = await fetch(`${base}/api/events`, { headers: { authorization: `Bearer ${token}`, ...client_headers }, signal: controller.signal });
    const reader = reply.body!.getReader();
    const decoder = new TextDecoder();
    let buffered = "";
    for (;;) {
      const { value, done: ended } = await reader.read();
      if (ended) return;
      buffered += decoder.decode(value, { stream: true });
      let end: number;
      while ((end = buffered.indexOf("\n\n")) >= 0) {
        const block = buffered.slice(0, end);
        buffered = buffered.slice(end + 2);
        const event = /^event: (.*)$/m.exec(block)?.[1] ?? "message";
        const data = /^data: (.*)$/m.exec(block)?.[1] ?? "";
        events.push({ event, data });
      }
    }
  })().catch(() => undefined);
  return { events, stop: () => (controller.abort(), done) };
}

async function until(check: () => boolean, ms = 5000): Promise<void> {
  const end = Date.now() + ms;
  while (!check()) {
    if (Date.now() > end) throw new Error("timed out");
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}

// ── Tests ────────────────────────────────────────────────────────────────────

describe("the server process", () => {
  it("refuses calls without signing in", async () => {
    const reply = await fetch(`${base}/api/call/get_settings`, { method: "POST", headers: { "content-type": "application/json" }, body: "[]" });
    expect(reply.status).toBe(401);
  });

  it("answers the page's calls, in order or by name", async () => {
    const settings = await post("/api/call/get_settings", []);
    expect(settings.status).toBe(200);
    expect(((await settings.json()) as Record<string, unknown>).mass_unit).toBe("kg");

    const set = await post("/api/call/set_setting", { key: "mass_unit", value: "lb" });
    expect(set.status).toBe(204);
    expect(((await (await post("/api/call/get_settings", [])).json()) as Record<string, unknown>).mass_unit).toBe("lb");

    // A bare string comes back as JSON, not as text.
    const added = await post("/api/call/add_workout_category", ["Chest"]);
    expect(added.headers.get("content-type")).toContain("application/json");
    const id = (await added.json()) as string;
    expect(typeof id).toBe("string");
    expect(await (await post("/api/call/add_workout_category", { name: "Chest" })).json()).toBe(id);
  });

  // A token's call whose arguments the base cannot read is refused before it runs, since it cannot tell if the user only may make it.
  it("refuses a token arguments that are neither a list nor an object", async () => {
    expect((await post("/api/call/get_settings", "text")).status).toBe(403);
  });

  it("tells every other page of a change, but not the one that made it", async () => {
    const watcher = follow();
    const maker = follow();
    await until(() => watcher.events.some((each) => each.event === "hello") && maker.events.some((each) => each.event === "hello"));
    const maker_id = maker.events.find((each) => each.event === "hello")!.data;
    expect(maker_id).not.toBe("");

    await post("/api/call/set_setting", ["week_start", 0], { "x-client-id": maker_id });
    await until(() => watcher.events.some((each) => each.event === "changed"));
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(maker.events.some((each) => each.event === "changed")).toBe(false);
    await Promise.all([watcher.stop(), maker.stop()]);
  });

  it("describes its calls for other programs", async () => {
    const reply = await fetch(`${base}/api/openapi.json`, { headers: { authorization: `Bearer ${token}` } });
    const document = (await reply.json()) as { paths: Record<string, unknown> };
    expect(Object.keys(document.paths)).toContain("/api/call/list_workouts");

    const mcp = await post("/api/mcp", { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "search_tools", arguments: {} } }, { accept: "application/json, text/event-stream", "mcp-protocol-version": "2025-06-18" });
    const text = await mcp.text();
    const data = /^data: (.+)$/m.exec(text)?.[1] ?? text;
    const found = (JSON.parse(data) as { result: { content: { text: string }[] } }).result.content[0]!.text;
    const tools = (JSON.parse(found) as { tools: { name: string }[] }).tools.map((tool) => tool.name);
    expect(tools).toContain("list_workouts");
  });

  it("lets paired devices reach sync without signing in", async () => {
    const reply = await fetch(`${base}/api/sync/peer`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
    expect(reply.status).not.toBe(401);
  });

  it("lists and makes its backups for an admin", async () => {
    expect((await fetch(`${base}${backups_path}list_backups`, { method: "POST", headers: { "content-type": "application/json" }, body: "[]" })).status).toBe(401);
    const made = await post(`${backups_path}create_backup`, []);
    expect(made.status).toBe(200);
    const listed = (await (await post(`${backups_path}list_backups`, [])).json()) as { name: string }[];
    expect(listed.length).toBeGreaterThan(0);
    expect(listed[0]!.name).toMatch(/^fitness-.*\.db$/);
  });

  it("stops on SIGTERM", async () => {
    const exited = new Promise<number | null>((resolve) => server.once("exit", (code) => resolve(code)));
    server.kill("SIGTERM");
    expect(await exited).toBe(0);
  }, 15_000);
});
