# FROGGY Architecture (Phase 2)

## Runtime layers

### Renderer (React)
- `src/renderer/src/App.tsx`: shell, bootstrap, install/launch orchestration, event subscriptions.
- `src/renderer/src/pages/index.tsx`: Home/Instances/Versions/Downloads/Settings/etc.
- `src/renderer/src/styles/global.css`: design system.

### Preload (secure bridge)
- `src/preload/index.ts` exposes typed `window.FROGGY` API only.
- Context isolation on, nodeIntegration off.

### Main process/services
- `src/main/ipc.ts`: IPC handlers, event fan-out, install/launch orchestration.
- `src/main/services/downloadManager.ts`: real download queue (concurrency, retries, SHA1 verification, progress).
- `src/main/services/minecraftInstaller.ts`: Mojang manifest/version JSON resolution, library/asset/client/native download plan, native extraction.
- `src/main/services/javaManager.ts`: Java detection, compatibility selection, Adoptium managed runtime install.
- `src/main/services/launchEngine.ts`: classpath/args build, Java process spawn, stdout/stderr log capture, exit tracking.
- `src/main/services/loaders/fabric.ts`: Fabric profile resolution via official Fabric meta.
- `src/main/store.ts`: persisted settings/profiles/instances.

### Shared
- `src/shared/types.ts`: settings, instances, profiles, download/install/launch contracts.

## Install flow
1. Resolve instance + loader (Fabric profile if needed).
2. Resolve Minecraft version JSON (inheritance supported).
3. Build download plan (client jar, libraries, natives, asset index).
4. Download with SHA1 verification/retries.
5. Download asset objects.
6. Extract natives to instance-specific natives dir.
7. Persist installed version id.

## Launch flow
1. Validate profile/instance/install state.
2. Resolve/select Java (auto-install managed runtime if missing).
3. Build classpath + JVM/game args from version metadata.
4. Spawn Java process in instance game directory.
5. Stream logs and emit status events.
6. Persist exit status.

## Security
- No auth bypass; offline local profile only for local testing.
- No secrets in logs.
- External URLs limited to http/https.
- No automatic destructive deletion of instance files.

