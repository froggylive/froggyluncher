# FROGGY Integration Mod (Fabric) - Scaffold

This is the Minecraft-side companion for FROGGY Launcher.

## Purpose
- Send real in-game stats to FROGGY Launcher local bridge (`http://127.0.0.1:32145/heartbeat`).
- Receive commands from launcher (e.g. fullbright toggle).
- No fake stats: launcher shows "Unavailable/Not connected" until mod is connected.

## Planned stats
- FPS, coordinates, biome, dimension, health, food, session duration, world/server name, Minecraft version.

## Status
Source scaffold included. Build requires Java + Gradle + Fabric toolchain.
Supported target: Fabric (MC versions to be validated per build).

## Protocol
POST `/heartbeat` JSON body with stats, receives `{ ok: true, commands: [...] }`.
Command example: `{ "type": "toggle_fullbright" }`
