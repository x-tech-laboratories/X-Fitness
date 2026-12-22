---
title: Sync, backups and history
sidebar:
  order: 5
---

## Syncing devices

Devices sync peer-to-peer with no central account required.

1. On a reachable device — your server (**Settings → Server → Sync**) or a desktop with **Let other devices connect** turned on (**Settings → This device → Sync**) — click **Show pairing code**.
2. On the other device, open **Pair with a device** and enter the code.

Once paired, both copies merge value by value (newest edit wins) and devices in the group are introduced to each other. Changes sync within seconds when online, and offline edits catch up automatically when you reconnect. **Remove** disconnects a device from the group.

## Backups

Every copy backs itself up daily (keeping the last 14) and automatically before any restore or database upgrade. Manage schedules, take manual backups, or restore under **Settings → Backups**:

- **Desktop:** stored in `backups/` inside your profile folder.
- **Android:** choose a **Backup folder** once (such as Documents) so backups can start.
- **Server:** stored in the server's configured `backups_folder` (visible to admins).

Restoring a backup saves a backup of your current data first, then syncs the restored state to all paired devices.

## Version history

Changes to workouts, programs, exercises, foods, recipes, diary entries, body metrics, readings, goals, and progress photos are kept as versions. Open **History** in the sidebar for recent changes, or click **History** on any item to inspect and restore earlier versions (including deleted items). Retention defaults to 180 days under **Settings → General → History**.

## Reminders and desktop tray

- **Desktop:** closing the window leaves the background daemon running for sync, backups, MCP, and notifications. The tray icon shows any active workout (with a Finish button) and upcoming meals/sessions. Adjust background and autostart behaviour under **Settings → Desktop app**.
- **Reminders:** training reminders are on by default (**Settings → Workouts → Schedule**); meal reminders can be enabled under **Settings → Diet → Meals**. Clicking a reminder opens the relevant page (`x-fitness://diet/diary`, etc.).
