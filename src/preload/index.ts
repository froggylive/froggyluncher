import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import type { AppSettings, DownloadSummary, GameInstance, InstallProgress, LaunchStatus, PlayerProfile } from '../shared/types'

const api = {
  bootstrap: () => ipcRenderer.invoke('app:bootstrap'),
  getSystemInfo: () => ipcRenderer.invoke('app:get-system-info'),
  diagnostics: () => ipcRenderer.invoke('app:diagnostics'),
  updatesCheck: () => ipcRenderer.invoke('updates:check'),
  updatesDownload: (payload: { url: string; sha256?: string | null }) => ipcRenderer.invoke('updates:download', payload),
  updatesInstall: (payload: { path: string }) => ipcRenderer.invoke('updates:install', payload),
  onUpdatesProgress: (cb: (p: any) => void) => { const h = (_: any, p: any) => cb(p); ipcRenderer.on('updates:progress', h); return () => ipcRenderer.removeListener('updates:progress', h) },
  updateSettings: (patch: Partial<AppSettings>) => ipcRenderer.invoke('settings:update', patch),

  windowMinimize: () => ipcRenderer.invoke('window:minimize'),
  windowMaximize: () => ipcRenderer.invoke('window:maximize'),
  windowClose: () => ipcRenderer.invoke('window:close'),
  windowIsMaximized: () => ipcRenderer.invoke('window:isMaximized'),
  onWindowMaximizedChanged: (cb: (maximized: boolean) => void) => {
    const handler = (_: any, value: boolean) => cb(value)
    ipcRenderer.on('window:maximized-changed', handler)
    return () => ipcRenderer.removeListener('window:maximized-changed', handler)
  },

  selectFile: (options?: { title?: string; filters?: { name: string; extensions: string[] }[] }) =>
    ipcRenderer.invoke('dialog:select-file', options || {}),
  selectFolder: (options?: { title?: string }) => ipcRenderer.invoke('dialog:select-folder', options || {}),

  openExternal: (url: string) => ipcRenderer.invoke('shell:open-external', url),
  openPath: (target: string) => ipcRenderer.invoke('shell:open-path', target),

  getVersionManifest: () => ipcRenderer.invoke('minecraft:get-version-manifest'),
  detectJava: () => ipcRenderer.invoke('java:detect'),
  ensureJava: (payload: { mcVersion: string; manifestJavaMajor?: number }) => ipcRenderer.invoke('java:ensure', payload),

  listProfiles: () => ipcRenderer.invoke('profiles:list'),
  saveProfile: (profile: PlayerProfile) => ipcRenderer.invoke('profiles:save', profile),
  pickSkin: () => ipcRenderer.invoke('profiles:pick-skin'),
  deleteProfile: (id: string) => ipcRenderer.invoke('profiles:delete', id),
  setActiveProfile: (id: string) => ipcRenderer.invoke('profiles:set-active', id),

  listInstances: () => ipcRenderer.invoke('instances:list'),
  createInstance: (input: Partial<GameInstance> & { name: string; minecraftVersion: string }) =>
    ipcRenderer.invoke('instances:create', input),
  updateInstance: (instance: GameInstance) => ipcRenderer.invoke('instances:update', instance),
  deleteInstance: (id: string) => ipcRenderer.invoke('instances:delete', id),
  setActiveInstance: (id: string) => ipcRenderer.invoke('instances:set-active', id),
  openInstanceFolder: (id: string) => ipcRenderer.invoke('instances:open-folder', id),

  installVersion: (payload: { instanceId: string }) => ipcRenderer.invoke('install:version', payload),
  getInstallStatus: (instanceId: string) => ipcRenderer.invoke('install:status', instanceId),
  onInstallProgress: (cb: (p: InstallProgress) => void) => {
    const handler = (_: any, p: InstallProgress) => cb(p)
    ipcRenderer.on('install:progress', handler)
    return () => ipcRenderer.removeListener('install:progress', handler)
  },

  getDownloads: () => ipcRenderer.invoke('downloads:get'),
  cancelDownload: (id: string) => ipcRenderer.invoke('downloads:cancel', id),
  clearDownloads: () => ipcRenderer.invoke('downloads:clear'),
  onDownloadsUpdate: (cb: (s: DownloadSummary) => void) => {
    const handler = (_: any, s: DownloadSummary) => cb(s)
    ipcRenderer.on('downloads:update', handler)
    return () => ipcRenderer.removeListener('downloads:update', handler)
  },

  prepareLaunch: (payload: { instanceId: string; profileId: string }) => ipcRenderer.invoke('launch:prepare', payload),
  startLaunch: (payload: { instanceId: string; profileId: string }) => ipcRenderer.invoke('launch:start', payload),
  stopLaunch: (instanceId: string) => ipcRenderer.invoke('launch:stop', instanceId),
  getLaunchStatus: (instanceId: string) => ipcRenderer.invoke('launch:status', instanceId),
  getLaunchStatuses: () => ipcRenderer.invoke('launch:statuses'),
  onLaunchStatus: (cb: (s: LaunchStatus) => void) => {
    const handler = (_: any, s: LaunchStatus) => cb(s)
    ipcRenderer.on('launch:status', handler)
    return () => ipcRenderer.removeListener('launch:status', handler)
  },
  onLaunchLog: (cb: (entry: { instanceId: string; line: string; ts: number }) => void) => {
    const handler = (_: any, e: { instanceId: string; line: string; ts: number }) => cb(e)
    ipcRenderer.on('launch:log', handler)
    return () => ipcRenderer.removeListener('launch:log', handler)
  },

  microsoftAuthStart: () => ipcRenderer.invoke('auth:microsoft:start'),
  microsoftAuthComplete: (payload: { clientId: string; deviceCode: string; interval: number; expiresIn: number }) => ipcRenderer.invoke('auth:microsoft:complete', payload),
  createOfflineAccount: (payload: { name: string }) => ipcRenderer.invoke('auth:offline:create', payload),
  updateOfflineAccount: (payload: { id: string; name: string }) => ipcRenderer.invoke('auth:offline:update', payload),
  getFroggyAccount: () => ipcRenderer.invoke('froggy-account:get'),
  connectFroggyAccount: () => ipcRenderer.invoke('froggy-account:connect'),
  exchangeFroggyCode: (payload: { code: string }) => ipcRenderer.invoke('froggy-account:exchange-code', payload),
  disconnectFroggyAccount: () => ipcRenderer.invoke('froggy-account:disconnect'),
  discordSetListening: (payload: { title: string; artist?: string }) => ipcRenderer.invoke('discord:set-listening', payload),
  rpcGet: () => ipcRenderer.invoke('rpc:get'),
  rpcSave: (config: any) => ipcRenderer.invoke('rpc:save', config),
  rpcApply: () => ipcRenderer.invoke('rpc:apply'),
  rpcReconnect: () => ipcRenderer.invoke('rpc:reconnect'),
  discordSetLauncher: () => ipcRenderer.invoke('discord:set-launcher'),
  discordStatus: () => ipcRenderer.invoke('discord:status'),
  discordTest: () => ipcRenderer.invoke('discord:test'),
  installFpsPack: (payload: { instanceId: string }) => ipcRenderer.invoke('mods:install-fps-pack', payload),
  modsSearch: (payload: { query: string; mcVersion?: string; loader?: string; limit?: number }) => ipcRenderer.invoke('mods:search', payload),
  modsInstall: (payload: { instanceId: string; slug: string }) => ipcRenderer.invoke('mods:install', payload),
  modsListInstalled: (payload: { instanceId: string }) => ipcRenderer.invoke('mods:list-installed', payload),
  modsToggle: (payload: { instanceId: string; fileName: string; enabled: boolean }) => ipcRenderer.invoke('mods:toggle', payload),
  modsRemove: (payload: { instanceId: string; fileName: string }) => ipcRenderer.invoke('mods:remove', payload),
  youtubeSearch: (payload: { query: string; apiKey: string }) => ipcRenderer.invoke('youtube:search', payload),
  overlayToggle: () => ipcRenderer.invoke('overlay:toggle'),
  overlayHide: () => ipcRenderer.invoke('overlay:hide'),
  overlayShowMain: () => ipcRenderer.invoke('overlay:show-main'),
  overlaySetHotkey: (hotkey: string) => ipcRenderer.invoke('overlay:set-hotkey', hotkey),
  overlayGetStats: () => ipcRenderer.invoke('overlay:get-stats'),
  bridgeStatus: () => ipcRenderer.invoke('bridge:status'),
  bridgeCommand: (cmd: any) => ipcRenderer.invoke('bridge:command', cmd)
}

export type FROGGYApi = typeof api

if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('FROGGY', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore
  window.electron = electronAPI
  // @ts-ignore
  window.FROGGY = api
}

