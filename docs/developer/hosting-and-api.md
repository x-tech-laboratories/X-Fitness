---
title: Hosting, API and MCP
sidebar:
  order: 3
---

## Server configuration

The server reads a JSON file from `X_FITNESS_CONFIG` (`config.example.json` has the defaults):

| Field | Purpose |
| :--- | :--- |
| `database` | Path to the SQLite file (created if missing) |
| `backups_folder` | Directory for server backups |
| `sync_address` | Public URL devices reach sync at (e.g. `https://fitness.example.org/api/`) |

Bind address and port default to `127.0.0.1:7730` and can be set via `X_FITNESS_HOST` / `X_FITNESS_PORT` (or `--host` / `--port`). Admin accounts are read from `X_FITNESS_PASSWORD_HASH_FILE` (`name:hash` per line; manage with `npm run hash-password -- <name> <file>`). Run `x-fitness --help` for all flags.

## NixOS module

```nix
inputs.x-fitness.url = "github:x-tech-laboratories/X-Fitness?dir=nix";

imports = [ x-fitness.nixosModules.default ];
services.x-fitness = {
  enable = true;
  adminsFile = "/etc/x-fitness/admins";
  syncAddress = "https://fitness.example.org/api/";
};
```

`packages.default` builds the server; `packages.desktop` builds the Electron app.

## HTTP API and MCP

Every store call is exposed over HTTP and MCP (in stored units: `kg`, `cm`, `km`, `s`, `kcal`, and `YYYY-MM-DD` local dates). Secret settings (such as API keys) are redacted everywhere.

### Server (requires a bearer token from Your account)

- **HTTP API:** `POST /api/call/<method>` with arguments as a JSON array or named JSON object. Schema at `GET /api/openapi.json`.
- **MCP (streamable HTTP):** `/api/mcp`

```sh
claude mcp add --transport http x-fitness https://<server>/api/mcp \
  --header "Authorization: Bearer <token>"
```

### Local desktop MCP (no server or token)

Enable **Settings → MCP server** in the desktop app. While the daemon runs, it listens on `http://127.0.0.1:3918/mcp` (localhost only):

```sh
claude mcp add --transport http x-fitness http://127.0.0.1:3918/mcp
```
