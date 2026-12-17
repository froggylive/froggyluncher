import * as RPC from 'discord-rpc'

const CLIENT_ID = '1541136144480084059'

export type RpcMode = 'launcher' | 'playing' | 'server' | 'idle'

export interface RpcButton { label: string; url: string; enabled: boolean }
export interface RpcConfig {
  enabled: boolean
  autoConnectOnStartup: boolean
  autoConnectOnMinecraft: boolean
  applicationName: string
  details: string
  state: string
  largeImageKey: string
  largeImageText: string
  smallImageKey: string
  smallImageText: string
  showElapsedTime: boolean
  startTimestampMode: 'session' | 'custom'
  customStartTimestamp: number | null
  showServerInfo: boolean
  hideServerIp: boolean
  showWhenMinecraftClosed: boolean
  buttons: RpcButton[]
  presetId: string
}

export const DEFAULT_RPC_CONFIG: RpcConfig = {
  enabled: true,
  autoConnectOnStartup: true,
  autoConnectOnMinecraft: true,
  applicationName: 'FROGGY Launcher',
  details: 'Playing Minecraft',
  state: 'In FROGGY Launcher',
  largeImageKey: 'froggy',
  largeImageText: 'FROGGY Launcher',
  smallImageKey: '',
  smallImageText: '',
  showElapsedTime: true,
  startTimestampMode: 'session',
  customStartTimestamp: null,
  showServerInfo: true,
  hideServerIp: false,
  showWhenMinecraftClosed: true,
  buttons: [
    { label: 'About FROGGY Launcher', url: 'https://github.com/', enabled: false },
    { label: 'Join FROGGY Discord', url: 'https://discord.gg/', enabled: false }
  ],
  presetId: 'froggy-default'
}

let client: any = null
let ready = false
let reconnectTimer: NodeJS.Timeout | null = null
let lastError: string | null = null
let config: RpcConfig = { ...DEFAULT_RPC_CONFIG }
let mode: RpcMode = 'idle'
let sessionStart: number | null = null
let currentServer: string | null = null
let currentInstanceName: string | null = null
let currentVersion: string | null = null

function sanitizeButtons(buttons: RpcButton[] = []) {
  return buttons
    .filter(b => b && b.enabled && b.label?.trim() && b.url?.trim())
    .slice(0, 2)
    .filter(b => /^https:\/\//i.test(b.url.trim()))
    .map(b => ({ label: b.label.trim().slice(0, 32), url: b.url.trim() }))
}

function buildActivity() {
  const startTimestamp = config.showElapsedTime
    ? (config.startTimestampMode === 'custom' && config.customStartTimestamp ? Math.floor(config.customStartTimestamp / 1000) : (sessionStart ? Math.floor(sessionStart / 1000) : undefined))
    : undefined
  const details = mode === 'launcher' || mode === 'idle'
    ? (config.showWhenMinecraftClosed ? (config.details || 'In FROGGY Launcher') : undefined)
    : (config.details || 'Playing Minecraft')
  let state = config.state || 'Ready to play'
  if (mode === 'playing') state = currentInstanceName && currentVersion ? `${currentInstanceName} • ${currentVersion}` : (config.state || 'Singleplayer')
  if (mode === 'server') {
    if (config.showServerInfo) {
      const serverLabel = config.hideServerIp ? 'Multiplayer server' : (currentServer || 'Multiplayer server')
      state = `On ${serverLabel}`
    } else {
      state = 'Multiplayer'
    }
  }
  if (mode === 'launcher' || mode === 'idle') state = config.showWhenMinecraftClosed ? (config.state || 'In FROGGY Launcher') : state

  const activity: any = {
    details,
    state,
    largeImageKey: config.largeImageKey || 'froggy',
    largeImageText: config.largeImageText || config.applicationName || 'FROGGY Launcher',
    instance: false
  }
  if (startTimestamp) activity.startTimestamp = startTimestamp
  if (config.smallImageKey) activity.smallImageKey = config.smallImageKey
  if (config.smallImageText) activity.smallImageText = config.smallImageText
  const buttons = sanitizeButtons(config.buttons)
  if (buttons.length) activity.buttons = buttons
  return activity
}

async function applyCurrent() {
  if (!config.enabled) { try { await client?.clearActivity() } catch {} ; return }
  if (!client || !ready) return
  try { await client.setActivity(buildActivity()) } catch (e: any) { lastError = e?.message || String(e) }
}

async function connect() {
  if (!config.enabled) return
  if (client && ready) return
  try {
    if (client) { try { await (client as any).destroy?.() } catch {}; client = null; ready = false }
    RPC.register(CLIENT_ID)
    const c = new RPC.Client({ transport: 'ipc' })
    c.on('ready', () => { ready = true; lastError = null; void applyCurrent() })
    // @ts-ignore
    c.on('disconnected', () => { ready = false; client = null; scheduleReconnect() })
    client = c
    await c.login({ clientId: CLIENT_ID })
    ready = true
    lastError = null
    await applyCurrent()
  } catch (e: any) {
    lastError = e?.message || String(e)
    ready = false
    try { await (client as any)?.destroy?.() } catch {}
    client = null
    scheduleReconnect()
  }
}

function scheduleReconnect() {
  if (reconnectTimer || !config.enabled) return
  reconnectTimer = setTimeout(() => { reconnectTimer = null; void connect() }, 15000)
}

export function getDiscordStatus() {
  return { ready, lastError, mode, enabled: config.enabled, config }
}

export function getRpcConfig() { return config }

export async function setRpcConfig(next: Partial<RpcConfig>, apply = true) {
  config = { ...config, ...next, buttons: (next.buttons ?? config.buttons ?? []).slice(0,2) }
  if (!config.enabled) { await shutdownDiscordPresence(); return getDiscordStatus() }
  if (!client || !ready) await connect()
  if (apply) await applyCurrent()
  return getDiscordStatus()
}

export async function initDiscordPresence(initial?: Partial<RpcConfig>) {
  if (initial) config = { ...config, ...initial, buttons: (initial.buttons ?? config.buttons ?? []).slice(0,2) }
  if (config.enabled && config.autoConnectOnStartup) {
    await connect()
    await setLauncherPresence()
  }
}

export async function setLauncherPresence() {
  mode = 'launcher'
  currentServer = null
  if (!sessionStart) sessionStart = Date.now()
  if (!config.enabled) return
  if (!client || !ready) await connect()
  await applyCurrent()
}

export async function setMinecraftClosedPresence() {
  mode = 'idle'
  currentServer = null
  sessionStart = null
  if (!config.enabled) return
  if (!config.showWhenMinecraftClosed) { await clearDiscordPresence(); return }
  if (!client || !ready) await connect()
  await applyCurrent()
}

export async function setPlayingPresence(instanceName: string, version: string) {
  mode = 'playing'
  currentInstanceName = instanceName
  currentVersion = version
  currentServer = null
  sessionStart = Date.now()
  if (!config.enabled) return
  if (config.autoConnectOnMinecraft && (!client || !ready)) await connect()
  await applyCurrent()
}

export async function setServerPresence(instanceName: string, version: string, server: string) {
  mode = 'server'
  currentInstanceName = instanceName
  currentVersion = version
  currentServer = server
  if (!sessionStart) sessionStart = Date.now()
  if (!config.enabled) return
  if (!client || !ready) await connect()
  await applyCurrent()
}

export async function setListeningPresence(title: string, artist?: string) {
  // Keep simple: show listening as details/state without breaking minecraft mode logic
  if (!config.enabled) return
  if (!client || !ready) await connect()
  try {
    await client?.setActivity({
      details: `Listening to ${title}`.slice(0,128),
      state: (artist || 'FROGGY Music').slice(0,128),
      largeImageKey: config.largeImageKey || 'froggy',
      largeImageText: config.largeImageText || 'FROGGY Launcher',
      startTimestamp: Math.floor(Date.now()/1000),
      instance: false
    })
  } catch {}
}

export async function clearDiscordPresence() {
  try { await client?.clearActivity() } catch {}
}

export async function shutdownDiscordPresence() {
  if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null }
  try { await client?.clearActivity() } catch {}
  try { await (client as any)?.destroy?.() } catch {}
  client = null
  ready = false
}
