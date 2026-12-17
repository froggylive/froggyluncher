import { ipcMain, BrowserWindow, dialog, shell, app } from 'electron'
import { randomUUID } from 'crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync, renameSync, copyFileSync, rmSync } from 'fs'
import { join } from 'path'
import os from 'os'
import { getBootstrap, getStore, updateSettings } from './store'
import { checkForUpdates, downloadUpdate, installUpdate } from './services/updater'
import { getDefaultGameDir, getInstancesDir, ensureAppDirs } from './paths'
import { detectJavaInstallations, pickJavaForVersion, installManagedJava, requiredJavaMajor } from './services/javaManager'
import { DownloadManager } from './services/downloadManager'
import { installVersion, resolveVersion } from './services/minecraftInstaller'
import { LaunchEngine } from './services/launchEngine'
import { installFabric } from './services/loaders/fabric'
import { startMicrosoftDeviceCode, completeMicrosoftDeviceCode, microsoftToMinecraftProfile, saveMicrosoftAccount } from './services/microsoftAuth'
import { setLauncherPresence, setMinecraftClosedPresence, setListeningPresence, setPlayingPresence, setServerPresence, getDiscordStatus, initDiscordPresence, setRpcConfig, getRpcConfig, DEFAULT_RPC_CONFIG, shutdownDiscordPresence } from './services/discordPresence'
import type { AppSettings, DiagnosticResult, GameInstance, InstallProgress, PlayerProfile } from '../shared/types'

const MOJANG_MANIFEST = 'https://piston-meta.mojang.com/mc/game/version_manifest_v2.json'

const downloadManager = new DownloadManager()
const launchEngine = new LaunchEngine()
const installState = new Map<string, InstallProgress>()

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { headers: { 'User-Agent': 'FROGGY-Launcher/0.2' } })
  if (!res.ok) throw new Error(`Request failed (${res.status}) for ${url}`)
  return (await res.json()) as T
}

function getSystemInfo() {
  const cpus = os.cpus()
  const totalMem = os.totalmem()
  const freeMem = os.freemem()
  return {
    platform: process.platform,
    arch: process.arch,
    release: os.release(),
    hostname: os.hostname(),
    cpuModel: cpus[0]?.model || 'Unknown CPU',
    cpuCores: cpus.length,
    totalMemMb: Math.round(totalMem / 1024 / 1024),
    freeMemMb: Math.round(freeMem / 1024 / 1024),
    usedMemMb: Math.round((totalMem - freeMem) / 1024 / 1024)
  }
}

function runDiagnostics(): DiagnosticResult {
  const checks: DiagnosticResult['checks'] = []
  const settings = getStore().get('settings')
  const defaultDir = getDefaultGameDir()
  const gameDir = settings.minecraft.gameDirectory || defaultDir

  checks.push({ id: 'game-dir', label: 'Game directory', status: existsSync(gameDir) ? 'ok' : 'warn', message: existsSync(gameDir) ? `Game directory exists: ${gameDir}` : `Game directory will be created: ${gameDir}`, detail: gameDir })
  const javas = detectJavaInstallations()
  checks.push({ id: 'java', label: 'Java runtime', status: javas.length > 0 ? 'ok' : 'warn', message: javas.length > 0 ? `Found ${javas.length} Java installation(s). Top: Java ${javas[0].major} (${javas[0].version})` : 'No Java runtime detected. FROGGY can download a managed runtime when installing/launching.', detail: javas.map((j) => `${j.version} (${j.path})`).join('\n') || undefined })
  const sys = getSystemInfo()
  checks.push({ id: 'memory', label: 'System memory', status: sys.totalMemMb >= 4096 ? 'ok' : 'warn', message: `${sys.totalMemMb} MB total, ${sys.freeMemMb} MB free`, detail: `Recommended max allocation: ${Math.max(1024, Math.min(sys.totalMemMb - 2048, 8192))} MB` })
  checks.push({ id: 'network', label: 'Network/API', status: 'ok', message: 'Mojang version manifest endpoint configured (piston-meta.mojang.com).', detail: MOJANG_MANIFEST })
  checks.push({ id: 'auth', label: 'Authentication', status: 'warn', message: 'Microsoft authentication is scaffolded but requires Azure app registration and OAuth flow completion. Offline/local profiles are available for permitted local testing.' })
  return { ok: !checks.some((c) => c.status === 'error'), checks }
}

function sendToAll(channel: string, payload: any) {
  for (const win of BrowserWindow.getAllWindows()) {
    try { win.webContents.send(channel, payload) } catch {}
  }
}

export function registerIpc(): void {
  // Forward download/launch events
  downloadManager.onChange((summary) => sendToAll('downloads:update', summary))
  launchEngine.onStatus((status) => {
    // Persist last exit on instance
    if (status.state === 'exited' || status.state === 'crashed' || status.state === 'error') {
      const s = getStore()
      const instances = s.get('instances')
      const idx = instances.findIndex(i => i.id === status.instanceId)
      if (idx >= 0) {
        instances[idx] = { ...instances[idx], lastExitCode: status.exitCode ?? null, lastPlayedAt: Date.now() }
        s.set('instances', instances)
      }
      void setMinecraftClosedPresence()
    }
    if (status.state === 'running') {
      const s = getStore()
      const inst = s.get('instances').find(i => i.id === status.instanceId)
      if (inst) void setPlayingPresence(inst.name, inst.minecraftVersion)
    }
    sendToAll('launch:status', status)
  })
  launchEngine.onLog((instanceId, line) => {
    sendToAll('launch:log', { instanceId, line, ts: Date.now() })
    // Basic server detection from Minecraft logs
    const m = line.match(/Connecting to ([^,\s/]+)(?::(\d+))?/i) || line.match(/Joined server[: ]+([^\s]+)/i)
    if (m) {
      const s = getStore()
      const inst = s.get('instances').find(i => i.id === instanceId)
      if (inst) void setServerPresence(inst.name, inst.minecraftVersion, m[1])
    }
  })
  launchEngine.onLog((instanceId, line) => sendToAll('launch:log', { instanceId, line, ts: Date.now() }))

  ipcMain.handle('app:bootstrap', () => getBootstrap())
  ipcMain.handle('app:get-system-info', () => getSystemInfo())
  ipcMain.handle('app:diagnostics', () => runDiagnostics())

  // Updates (custom updater)
  ipcMain.handle('updates:check', async () => checkForUpdates())
  ipcMain.handle('updates:download', async (_e, payload: { url: string; sha256?: string | null }) => {
    return await downloadUpdate(payload.url, payload.sha256, (p) => sendToAll('updates:progress', p))
  })
  ipcMain.handle('updates:install', async (_e, payload: { path: string }) => installUpdate(payload.path))
  ipcMain.handle('settings:update', (_, patch: Partial<AppSettings>) => updateSettings(patch))

  // Discord RPC / Custom RPC
  const getSavedRpc = () => {
    const s = getStore() as any
    return { ...DEFAULT_RPC_CONFIG, ...(s.get('discordRpc') || {}) }
  }
  const saveRpc = (cfg: any) => { (getStore() as any).set('discordRpc', cfg); return cfg }

  ipcMain.handle('discord:set-listening', async (_, payload: { title: string; artist?: string }) => {
    if (!payload?.title) return
    await setListeningPresence(payload.title, payload.artist)
  })
  ipcMain.handle('discord:set-launcher', async () => { await setLauncherPresence() })
  ipcMain.handle('discord:status', async () => getDiscordStatus())
  ipcMain.handle('discord:test', async () => { await initDiscordPresence(getSavedRpc()); await setLauncherPresence(); return getDiscordStatus() })
  ipcMain.handle('rpc:get', async () => ({ config: getSavedRpc(), status: getDiscordStatus() }))
  ipcMain.handle('rpc:save', async (_, config: any) => {
    // basic validation/sanitization
    const next = { ...DEFAULT_RPC_CONFIG, ...(config || {}) }
    next.buttons = Array.isArray(next.buttons) ? next.buttons.slice(0,2).map((b:any)=>({ label: String(b?.label||'').slice(0,32), url: String(b?.url||''), enabled: !!b?.enabled })) : DEFAULT_RPC_CONFIG.buttons
    for (const b of next.buttons) { if (b.enabled && b.url && !/^https:\/\//i.test(b.url)) throw new Error(`Invalid button URL: ${b.url}. Only https:// URLs are allowed.`) }
    if (next.customStartTimestamp && Number.isNaN(new Date(next.customStartTimestamp).getTime())) throw new Error('Invalid custom start timestamp.')
    saveRpc(next)
    const status = await setRpcConfig(next, true)
    return { config: next, status }
  })
  ipcMain.handle('rpc:apply', async () => {
    const cfg = getSavedRpc()
    const status = await setRpcConfig(cfg, true)
    if (cfg.enabled) await setLauncherPresence()
    return { config: cfg, status }
  })
  ipcMain.handle('rpc:reconnect', async () => {
    await shutdownDiscordPresence()
    const cfg = getSavedRpc()
    const status = await setRpcConfig(cfg, true)
    await setLauncherPresence()
    return { config: cfg, status }
  })

  ipcMain.handle('mods:search', async (_, payload: { query: string; mcVersion?: string; loader?: string; limit?: number }) => {
    const q = encodeURIComponent((payload.query||'').trim())
    if (!q) return { hits: [] }
    const facets = []
    if (payload.loader) facets.push([`categories:${payload.loader}`])
    if (payload.mcVersion) facets.push([`versions:${payload.mcVersion}`])
    const facetParam = facets.length ? `&facets=${encodeURIComponent(JSON.stringify(facets))}` : ''
    const url = `https://api.modrinth.com/v2/search?query=${q}&limit=${Math.min(20, payload.limit||10)}${facetParam}`
    const res = await fetch(url, { headers: { 'User-Agent': 'FROGGY-Launcher/1.0' } })
    if (!res.ok) throw new Error(`Modrinth search failed (${res.status})`)
    const data = await res.json() as any
    return { hits: (data.hits||[]).map((h:any)=>({ projectId:h.project_id, slug:h.slug, title:h.title, description:h.description, iconUrl:h.icon_url, downloads:h.downloads, categories:h.categories||[] })) }
  })

  ipcMain.handle('mods:install', async (_, payload: { instanceId: string; slug: string }) => {
    const s = getStore(); const inst = s.get('instances').find(i => i.id === payload.instanceId)
    if (!inst) throw new Error('Instance not found')
    const loader = inst.loader === 'vanilla' ? 'fabric' : inst.loader
    const versionsRes = await fetch(`https://api.modrinth.com/v2/project/${payload.slug}/version?loaders=["${loader}"]&game_versions=["${encodeURIComponent(inst.minecraftVersion)}"]`, { headers: { 'User-Agent': 'FROGGY-Launcher/1.0' } })
    if (!versionsRes.ok) throw new Error(`No compatible version found (${versionsRes.status})`)
    const versions = await versionsRes.json() as any[]
    const v = versions?.[0]; const file = v?.files?.find((f:any)=>f.primary) || v?.files?.[0]
    if (!file?.url) throw new Error('No downloadable file found for this mod/version.')
    const modsDir = join(inst.gameDirectory, 'mods'); mkdirSync(modsDir, { recursive: true })
    const dest = join(modsDir, file.filename)
    const task = downloadManager.enqueue({ url: file.url, destination: dest, name: file.filename, sha1: file.hashes?.sha1, category: 'mod', size: file.size }, { maxRetries: 2 })
    await downloadManager.waitForAll([task.id])
    return { ok:true, file:file.filename }
  })

  ipcMain.handle('mods:list-installed', async (_, payload: { instanceId: string }) => {
    const s = getStore(); const inst = s.get('instances').find(i => i.id === payload.instanceId)
    if (!inst) throw new Error('Instance not found')
    const modsDir = join(inst.gameDirectory, 'mods'); mkdirSync(modsDir, { recursive: true })
    const files = readdirSync(modsDir).filter(f => f.endsWith('.jar') || f.endsWith('.jar.disabled'))
    return files.map(f => ({ name: f, enabled: f.endsWith('.jar'), path: join(modsDir, f) }))
  })
  ipcMain.handle('mods:toggle', async (_, payload: { instanceId: string; fileName: string; enabled: boolean }) => {
    const s = getStore(); const inst = s.get('instances').find(i => i.id === payload.instanceId)
    if (!inst) throw new Error('Instance not found')
    const modsDir = join(inst.gameDirectory, 'mods')
    const src = join(modsDir, payload.fileName)
    if (!existsSync(src)) throw new Error('Mod file not found')
    const base = payload.fileName.replace(/\.disabled$/, '')
    const dest = join(modsDir, payload.enabled ? base : base + '.disabled')
    if (src !== dest) renameSync(src, dest)
    return { ok:true }
  })
  ipcMain.handle('mods:remove', async (_, payload: { instanceId: string; fileName: string }) => {
    const s = getStore(); const inst = s.get('instances').find(i => i.id === payload.instanceId)
    if (!inst) throw new Error('Instance not found')
    const modsDir = join(inst.gameDirectory, 'mods')
    const src = join(modsDir, payload.fileName)
    if (!existsSync(src)) throw new Error('Mod file not found')
    const backupDir = join(inst.gameDirectory, 'backups', 'mods'); mkdirSync(backupDir, { recursive: true })
    const backup = join(backupDir, `${Date.now()}-${payload.fileName}`)
    copyFileSync(src, backup)
    rmSync(src, { force: true })
    return { ok:true, backup }
  })

  ipcMain.handle('mods:install-fps-pack', async (_, payload: { instanceId: string }) => {
    const s = getStore(); const inst = s.get('instances').find(i => i.id === payload.instanceId)
    if (!inst) throw new Error('Instance not found')
    if (inst.loader !== 'fabric') throw new Error('FPS mod pack currently supports Fabric instances. Create a Fabric instance first.')
    const modsDir = join(inst.gameDirectory, 'mods')
    mkdirSync(modsDir, { recursive: true })
    const wanted = ['sodium', 'lithium', 'ferrite-core', 'modmenu']
    const results: any[] = []
    for (const slug of wanted) {
      try {
        const versionsRes = await fetch(`https://api.modrinth.com/v2/project/${slug}/version?loaders=["fabric"]&game_versions=["${encodeURIComponent(inst.minecraftVersion)}"]`, { headers: { 'User-Agent': 'FROGGY-Launcher/1.0' } })
        if (!versionsRes.ok) { results.push({ slug, ok:false, error:`No compatible version (${versionsRes.status})` }); continue }
        const versions = await versionsRes.json() as any[]
        const v = versions?.[0]
        const file = v?.files?.find((f:any)=>f.primary) || v?.files?.[0]
        if (!file?.url) { results.push({ slug, ok:false, error:'No download file found' }); continue }
        const dest = join(modsDir, file.filename)
        const task = downloadManager.enqueue({ url: file.url, destination: dest, name: file.filename, sha1: file.hashes?.sha1, category: 'mod', size: file.size }, { maxRetries: 2 })
        await downloadManager.waitForAll([task.id])
        results.push({ slug, ok:true, file: file.filename })
      } catch (e:any) {
        results.push({ slug, ok:false, error: e?.message || String(e) })
      }
    }
    return { ok: true, results }
  })

  ipcMain.handle('youtube:search', async (_, payload: { query: string; apiKey: string }) => {
    const q = (payload?.query || '').trim()
    const key = (payload?.apiKey || '').trim()
    if (!q) return { items: [] }
    if (!key) throw new Error('YouTube API key is not configured. Add it in Settings > Accounts/YouTube.')
    const url = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=12&q=${encodeURIComponent(q)}&key=${encodeURIComponent(key)}`
    const res = await fetch(url, { headers: { 'User-Agent': 'FROGGY-Launcher/1.0' } })
    if (!res.ok) {
      const txt = await res.text().catch(() => '')
      throw new Error(`YouTube API error (${res.status}). ${txt.slice(0, 200)}`)
    }
    const data = await res.json() as any
    return { items: (data.items || []).map((it: any) => ({ id: it.id?.videoId, title: it.snippet?.title, channel: it.snippet?.channelTitle, thumbnail: it.snippet?.thumbnails?.medium?.url || it.snippet?.thumbnails?.default?.url, publishedAt: it.snippet?.publishedAt })) .filter((x: any) => x.id) }
  })

  ipcMain.handle('window:minimize', (e) => BrowserWindow.fromWebContents(e.sender)?.minimize())
  ipcMain.handle('window:maximize', (e) => {
    const win = BrowserWindow.fromWebContents(e.sender)
    if (!win) return
    if (win.isMaximized()) win.unmaximize(); else win.maximize()
    return win.isMaximized()
  })
  ipcMain.handle('window:isMaximized', (e) => BrowserWindow.fromWebContents(e.sender)?.isMaximized() ?? false)
  ipcMain.handle('window:close', (e) => BrowserWindow.fromWebContents(e.sender)?.close())

  ipcMain.handle('dialog:select-file', async (_, options: { title?: string; filters?: { name: string; extensions: string[] }[] }) => {
    const win = BrowserWindow.getFocusedWindow()
    const res = await dialog.showOpenDialog(win!, { title: options?.title || 'Select file', properties: ['openFile'], filters: options?.filters })
    if (res.canceled || res.filePaths.length === 0) return null
    return res.filePaths[0]
  })
  ipcMain.handle('dialog:select-folder', async (_, options: { title?: string }) => {
    const win = BrowserWindow.getFocusedWindow()
    const res = await dialog.showOpenDialog(win!, { title: options?.title || 'Select folder', properties: ['openDirectory', 'createDirectory'] })
    if (res.canceled || res.filePaths.length === 0) return null
    return res.filePaths[0]
  })

  ipcMain.handle('shell:open-external', async (_, url: string) => { if (typeof url === 'string' && /^https?:\/\//.test(url)) await shell.openExternal(url) })
  ipcMain.handle('shell:open-path', async (_, target: string) => {
    if (typeof target !== 'string' || !target) return { error: 'Invalid path' }
    if (!existsSync(target)) mkdirSync(target, { recursive: true })
    const err = await shell.openPath(target)
    return { error: err || null }
  })

  ipcMain.handle('minecraft:get-version-manifest', async () => fetchJson(MOJANG_MANIFEST))

  // Microsoft auth (device code flow) - client ID is developer-configured (env), never user input
  ipcMain.handle('auth:microsoft:start', async () => startMicrosoftDeviceCode())
  ipcMain.handle('auth:microsoft:complete', async (_, payload: { clientId: string; deviceCode: string; interval: number; expiresIn: number }) => {
    const token = await completeMicrosoftDeviceCode(payload.clientId, payload.deviceCode, payload.interval, payload.expiresIn)
    const result = await microsoftToMinecraftProfile(token)
    if (!result.hasMinecraft) throw new Error('Signed in to Microsoft, but this account does not appear to own Minecraft.')
    const profile = await saveMicrosoftAccount(payload.clientId, result)
    return { ok: true, profile }
  })

  // Offline account (local only, no Microsoft auth)
  ipcMain.handle('auth:offline:create', async (_, payload: { name: string }) => {
    const name = (payload?.name || '').trim()
    if (!name) throw new Error('Username is required.')
    if (!/^[A-Za-z0-9_]{3,16}$/.test(name)) throw new Error('Offline username must be 3-16 characters (letters, numbers, underscore).')
    const s = getStore(); const profiles = s.get('profiles')
    const profile: PlayerProfile = { id: randomUUID(), name, type: 'offline', uuid: randomUUID().replace(/-/g,''), lastUsedAt: Date.now() }
    profiles.push(profile); s.set('profiles', profiles); s.set('activeProfileId', profile.id)
    return profile
  })
  ipcMain.handle('auth:offline:update', async (_, payload: { id: string; name: string }) => {
    const name = (payload?.name || '').trim()
    if (!/^[A-Za-z0-9_]{3,16}$/.test(name)) throw new Error('Offline username must be 3-16 characters (letters, numbers, underscore).')
    const s = getStore(); const profiles = s.get('profiles')
    const idx = profiles.findIndex(p => p.id === payload.id && p.type === 'offline')
    if (idx < 0) throw new Error('Offline profile not found.')
    profiles[idx] = { ...profiles[idx], name, lastUsedAt: Date.now() }
    s.set('profiles', profiles)
    return profiles[idx]
  })

  // FROGGY website account link (real endpoints only; no fake connected state)
  const froggyWebsiteBase = () => {
    const s = getStore() as any
    return (s.get('settings')?.auth?.froggyWebsiteUrl || process.env.FROGGY_WEBSITE_URL || 'https://luncher.itsfroggy.com').trim().replace(/\/$/, '')
  }
  const froggyAccountPublic = (extra: any = {}) => {
    const s = getStore() as any
    const base = froggyWebsiteBase() || null
    const stored = s.get('froggyAccount') || {}
    return { connected: false, profileName: null, email: null, avatarUrl: null, discordUsername: null, discordId: null, discordAvatarUrl: null, ...stored, ...extra, websiteUrl: base }
  }
  const saveFroggyAccount = (data: any) => { const s = getStore() as any; s.set('froggyAccount', data); return data }

  ipcMain.handle('froggy-account:get', async () => {
    // Refresh from server if we have a token
    const s = getStore() as any
    const stored = s.get('froggyAccount') || {}
    const token = stored.sessionToken
    const base = froggyWebsiteBase()
    if (!token || !base) return froggyAccountPublic()
    try {
      const res = await fetch(`${base}/api/launcher/me`, { headers: { Authorization: `Bearer ${token}` } })
      if (!res.ok) {
        if (res.status === 401) { saveFroggyAccount(froggyAccountPublic({ connected:false, sessionToken: null, error: 'Session expired. Please reconnect.' })); return froggyAccountPublic({ error: 'Session expired. Please reconnect.' }) }
        throw new Error(`Profile sync failed (${res.status})`)
      }
      const json: any = await res.json()
      const u = json.user
      return saveFroggyAccount(froggyAccountPublic({
        connected: true,
        profileName: u?.displayName || null,
        email: u?.email || null,
        avatarUrl: u?.discord?.avatar || null,
        discordUsername: u?.discord?.username || null,
        discordId: u?.discord?.id || null,
        discordAvatarUrl: u?.discord?.avatar || null,
        sessionToken: token,
        error: null
      }))
    } catch (e:any) {
      return froggyAccountPublic({ ...stored, error: e?.message || String(e), websiteUrl: base })
    }
  })
  ipcMain.handle('froggy-account:connect', async () => {
    const base = froggyWebsiteBase()
    if (!base) throw new Error('FROGGY website is not configured by the developer. Set FROGGY_WEBSITE_URL environment variable.')
    await shell.openExternal(`${base}/connect-launcher`)
    return { opened: true, url: `${base}/connect-launcher` }
  })
  ipcMain.handle('froggy-account:exchange-code', async (_, payload: { code: string }) => {
    const base = froggyWebsiteBase()
    if (!base) throw new Error('FROGGY website is not configured by the developer. Set FROGGY_WEBSITE_URL.')
    const code = String(payload?.code || '').trim()
    if (!code) throw new Error('Code is required.')
    const res = await fetch(`${base}/api/launcher/exchange`, { method:'POST', headers:{ 'Content-Type':'application/json' }, body: JSON.stringify({ code }) })
    const json: any = await res.json().catch(()=> ({}))
    if (!res.ok) throw new Error(json.error || `Failed to connect (${res.status})`)
    const u = json.user
    return saveFroggyAccount(froggyAccountPublic({
      connected: true,
      profileName: u?.displayName || null,
      email: u?.email || null,
      avatarUrl: u?.discord?.avatar || null,
      discordUsername: u?.discord?.username || null,
      discordId: u?.discord?.id || null,
      discordAvatarUrl: u?.discord?.avatar || null,
      sessionToken: json.token,
      sessionExpiresAt: json.expiresAt,
      error: null
    }))
  })
  ipcMain.handle('froggy-account:disconnect', async () => {
    const s = getStore() as any
    const stored = s.get('froggyAccount') || {}
    const base = froggyWebsiteBase()
    const token = stored.sessionToken
    if (base && token) {
      try { await fetch(`${base}/api/launcher/logout`, { method:'POST', headers:{ Authorization: `Bearer ${token}` } }) } catch {}
    }
    saveFroggyAccount(froggyAccountPublic({ connected:false, sessionToken:null, sessionExpiresAt:null, error:null }))
    return { ok: true }
  })

  // Java
  ipcMain.handle('java:detect', async () => detectJavaInstallations())
  ipcMain.handle('java:ensure', async (_, payload: { mcVersion: string; manifestJavaMajor?: number }) => {
    const req = requiredJavaMajor(payload.mcVersion, payload.manifestJavaMajor)
    const existing = pickJavaForVersion(payload.mcVersion, payload.manifestJavaMajor)
    if (existing.java) return { ok: true, java: existing.java, requiredMajor: req, installed: false }
    const java = await installManagedJava(req, downloadManager, (msg) => sendToAll('install:progress', { instanceId: '', versionId: payload.mcVersion, stage: 'downloading', message: msg, percent: 0 } satisfies InstallProgress))
    return { ok: true, java, requiredMajor: req, installed: true }
  })

  // Profiles
  ipcMain.handle('profiles:list', () => getStore().get('profiles'))
  ipcMain.handle('profiles:save', (_, profile: PlayerProfile) => {
    const s = getStore(); const profiles = s.get('profiles'); const idx = profiles.findIndex((p) => p.id === profile.id)
    if (idx >= 0) profiles[idx] = profile; else profiles.push(profile)
    s.set('profiles', profiles); return profile
  })
  ipcMain.handle('profiles:delete', (_, id: string) => {
    const s = getStore(); let profiles = s.get('profiles').filter((p) => p.id !== id)
    if (profiles.length === 0) profiles = [{ id: randomUUID(), name: 'Player', type: 'offline', lastUsedAt: Date.now() }]
    s.set('profiles', profiles); if (s.get('activeProfileId') === id) s.set('activeProfileId', profiles[0].id); return profiles
  })
  ipcMain.handle('profiles:set-active', (_, id: string) => { const s = getStore(); if (s.get('profiles').some((p) => p.id === id)) s.set('activeProfileId', id); return s.get('activeProfileId') })
  ipcMain.handle('profiles:pick-skin', async () => {
    const win = BrowserWindow.getFocusedWindow()
    const res = await dialog.showOpenDialog(win!, { title: 'Select skin PNG', properties: ['openFile'], filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp'] }] })
    if (res.canceled || !res.filePaths[0]) return null
    const filePath = res.filePaths[0]
    const buf = readFileSync(filePath)
    if (buf.length > 2 * 1024 * 1024) throw new Error('Skin image is too large (max 2MB).')
    const ext = filePath.split('.').pop()?.toLowerCase() || 'png'
    const mime = ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : ext === 'webp' ? 'image/webp' : 'image/png'
    return { dataUrl: `data:${mime};base64,${buf.toString('base64')}`, fileName: filePath.split(/[\\/]/).pop() || 'skin.png' }
  })

  // Instances
  ipcMain.handle('instances:list', () => getStore().get('instances'))
  ipcMain.handle('instances:create', (_, input: Partial<GameInstance> & { name: string; minecraftVersion: string }) => {
    ensureAppDirs(); const s = getStore(); const id = randomUUID(); const dir = join(getInstancesDir(), id)
    mkdirSync(dir, { recursive: true }); mkdirSync(join(dir, 'mods'), { recursive: true }); mkdirSync(join(dir, 'resourcepacks'), { recursive: true }); mkdirSync(join(dir, 'shaderpacks'), { recursive: true }); mkdirSync(join(dir, 'saves'), { recursive: true })
    const instance: GameInstance = { id, name: input.name, minecraftVersion: input.minecraftVersion, loader: input.loader || 'vanilla', loaderVersion: input.loaderVersion, gameDirectory: dir, createdAt: Date.now(), minRamMb: input.minRamMb, maxRamMb: input.maxRamMb, icon: input.icon }
    const instances = s.get('instances'); instances.unshift(instance); s.set('instances', instances); if (!s.get('activeInstanceId')) s.set('activeInstanceId', id); return instance
  })
  ipcMain.handle('instances:update', (_, instance: GameInstance) => { const s = getStore(); const instances = s.get('instances'); const idx = instances.findIndex((i) => i.id === instance.id); if (idx >= 0) instances[idx] = instance; s.set('instances', instances); return instance })
  ipcMain.handle('instances:delete', (_, id: string) => { const s = getStore(); const instances = s.get('instances').filter((i) => i.id !== id); s.set('instances', instances); if (s.get('activeInstanceId') === id) s.set('activeInstanceId', instances[0]?.id ?? null); return instances })
  ipcMain.handle('instances:set-active', (_, id: string) => { const s = getStore(); if (s.get('instances').some((i) => i.id === id)) s.set('activeInstanceId', id); return s.get('activeInstanceId') })
  ipcMain.handle('instances:open-folder', async (_, id: string) => { const inst = getStore().get('instances').find((i) => i.id === id); if (!inst) return { error: 'Instance not found' }; if (!existsSync(inst.gameDirectory)) mkdirSync(inst.gameDirectory, { recursive: true }); const err = await shell.openPath(inst.gameDirectory); return { error: err || null } })

  // Downloads
  ipcMain.handle('downloads:get', () => downloadManager.getSummary())
  ipcMain.handle('downloads:cancel', (_, id: string) => { downloadManager.cancel(id); return downloadManager.getSummary() })
  ipcMain.handle('downloads:clear', () => { downloadManager.clearFinished(); return downloadManager.getSummary() })

  // Install
  ipcMain.handle('install:status', (_, instanceId: string) => installState.get(instanceId) || null)
  ipcMain.handle('install:version', async (_, payload: { instanceId: string }) => {
    const s = getStore(); const instance = s.get('instances').find(i => i.id === payload.instanceId)
    if (!instance) throw new Error('Instance not found')
    const versionId = instance.minecraftVersion
    const send = (p: InstallProgress) => { const next = { ...p, instanceId: instance.id }; installState.set(instance.id, next); sendToAll('install:progress', next) }
    try {
      downloadManager.clearFinished()
      send({ instanceId: instance.id, versionId, stage: 'resolving', message: 'Preparing installation...', percent: 0 })

      // Install loader profile if needed (Fabric supported now)
      let installVersionId = versionId
      if (instance.loader === 'fabric') {
        send({ instanceId: instance.id, versionId, stage: 'resolving', message: 'Resolving Fabric loader...', percent: 3 })
        const fabric = await installFabric(versionId, instance.loaderVersion, (msg) => send({ instanceId: instance.id, versionId, stage: 'resolving', message: msg, percent: 4 }))
        installVersionId = fabric.versionId
        // update instance
        const instances = s.get('instances'); const idx = instances.findIndex(i => i.id === instance.id)
        if (idx >= 0) { instances[idx] = { ...instances[idx], loaderVersion: fabric.loaderVersion, installedVersionId: installVersionId }; s.set('instances', instances) }
      } else if (instance.loader !== 'vanilla') {
        throw new Error(`${instance.loader} installation is not implemented in this build yet. Vanilla and Fabric are supported.`)
      } else {
        const instances = s.get('instances'); const idx = instances.findIndex(i => i.id === instance.id)
        if (idx >= 0) { instances[idx] = { ...instances[idx], installedVersionId: installVersionId }; s.set('instances', instances) }
      }

      await installVersion({
        versionId: installVersionId,
        instanceDir: instance.gameDirectory,
        downloadManager,
        onProgress: (p) => send({ ...p, instanceId: instance.id, versionId: installVersionId })
      })

      const instances = s.get('instances'); const idx = instances.findIndex(i => i.id === instance.id)
      if (idx >= 0) { instances[idx] = { ...instances[idx], installedVersionId: installVersionId }; s.set('instances', instances) }
      send({ instanceId: instance.id, versionId: installVersionId, stage: 'completed', message: `Installed ${installVersionId} successfully.`, percent: 100, download: downloadManager.getSummary() })
      return { ok: true, versionId: installVersionId }
    } catch (e: any) {
      const msg = e?.message || String(e)
      send({ instanceId: instance.id, versionId, stage: msg.toLowerCase().includes('cancel') ? 'cancelled' : 'failed', message: msg, percent: 0, error: msg, download: downloadManager.getSummary() })
      throw e
    }
  })

  // Launch
  ipcMain.handle('launch:prepare', async (_, payload: { instanceId: string; profileId: string }) => {
    const s = getStore(); const settings = s.get('settings')
    const instance = s.get('instances').find((i) => i.id === payload.instanceId)
    const profile = s.get('profiles').find((p) => p.id === payload.profileId)
    if (!instance) throw new Error('Selected instance was not found.')
    if (!profile) throw new Error('Selected profile was not found.')
    const versionId = instance.installedVersionId || instance.minecraftVersion
    let manifestJavaMajor: number | undefined
    try { const v = await resolveVersion(versionId); manifestJavaMajor = v.javaVersion?.majorVersion } catch {}
    const javaPick = pickJavaForVersion(versionId, manifestJavaMajor, instance.javaPath || settings.minecraft.javaPath)
    const issues: string[] = []
    if (!javaPick.java) issues.push(javaPick.reason || 'No compatible Java runtime found.')
    if (instance.loader !== 'vanilla' && instance.loader !== 'fabric') issues.push(`${instance.loader} launch/install is not fully implemented yet (Vanilla/Fabric supported in this build).`)
    const versionsDir = join(getDefaultGameDir(), 'versions', (instance.installedVersionId || instance.minecraftVersion))
    // for inherited versions jar is in parent; check using installedVersionId resolution in engine, so do a lighter check
    const installed = !!instance.installedVersionId || existsSync(join(getDefaultGameDir(), 'versions', instance.minecraftVersion, `${instance.minecraftVersion}.json`))
    if (!installed) issues.push(`Minecraft ${instance.minecraftVersion} is not installed yet. Click Install first.`)
    return { ok: issues.length === 0, instance, profile, javaPath: javaPick.java?.path || null, javaVersion: javaPick.java?.version || null, requiredJavaMajor: javaPick.requiredMajor, installed, issues, gameDirectory: instance.gameDirectory, jvmArgs: instance.jvmArgs || settings.minecraft.jvmArgs, memory: { min: instance.minRamMb ?? settings.minecraft.defaultMinRamMb, max: instance.maxRamMb ?? settings.minecraft.defaultMaxRamMb } }
  })

  ipcMain.handle('launch:start', async (_, payload: { instanceId: string; profileId: string }) => {
    const s = getStore(); const settings = s.get('settings')
    const instance = s.get('instances').find(i => i.id === payload.instanceId)
    const profile = s.get('profiles').find(p => p.id === payload.profileId)
    if (!instance) throw new Error('Instance not found')
    if (!profile) throw new Error('Profile not found')
    if (launchEngine.isRunning(instance.id)) throw new Error('Instance is already running.')

    // Auto-install if missing
    const versionId = instance.installedVersionId || instance.minecraftVersion
    const versionJsonPath = join(getDefaultGameDir(), 'versions', versionId, `${versionId}.json`)
    if (!instance.installedVersionId && !existsSync(versionJsonPath)) {
      sendToAll('launch:status', { instanceId: instance.id, state: 'preparing', message: 'Minecraft files missing. Installing automatically...' })
      await installVersion({ versionId, instanceDir: instance.gameDirectory, downloadManager, onProgress: (p) => sendToAll('install:progress', { ...p, instanceId: instance.id }) })
      const instances = s.get('instances'); const idx = instances.findIndex(i => i.id === instance.id)
      if (idx >= 0) { instances[idx] = { ...instances[idx], installedVersionId: versionId }; s.set('instances', instances) }
    }

    const version = await resolveVersion(instance.installedVersionId || versionId)
    const javaPick = pickJavaForVersion(instance.installedVersionId || versionId, version.javaVersion?.majorVersion, instance.javaPath || settings.minecraft.javaPath)
    let java = javaPick.java
    if (!java) {
      sendToAll('launch:status', { instanceId: instance.id, state: 'java', message: `Installing Java ${javaPick.requiredMajor} (required for ${versionId})...` })
      java = await installManagedJava(javaPick.requiredMajor, downloadManager, (msg) => sendToAll('launch:status', { instanceId: instance.id, state: 'java', message: msg }))
    }

    // Apply Minecraft language setting
    try {
      const lang = (settings.minecraft as any).language || 'en_us'
      const optsPath = join(instance.gameDirectory, 'options.txt')
      let opts = ''
      if (existsSync(optsPath)) opts = readFileSync(optsPath, 'utf-8')
      if (opts.match(/^lang:.*$/m)) opts = opts.replace(/^lang:.*$/m, `lang:${lang}`)
      else opts = `lang:${lang}\n` + opts
      mkdirSync(instance.gameDirectory, { recursive: true })
      writeFileSync(optsPath, opts, 'utf-8')
      if (lang === 'en_us') {
        // remove other language files in common locations to reduce clutter (safe, only .lang/.json lang files outside assets index)
        // Do NOT delete shared assets objects; just keep options set to English.
      }
    } catch {}

    const status = await launchEngine.launch({
      instance: { ...instance, installedVersionId: instance.installedVersionId || versionId },
      profile,
      javaPath: java.path,
      minRamMb: instance.minRamMb ?? settings.minecraft.defaultMinRamMb,
      maxRamMb: instance.maxRamMb ?? settings.minecraft.defaultMaxRamMb,
      jvmArgsExtra: instance.jvmArgs || settings.minecraft.jvmArgs,
      resolutionWidth: instance.resolutionWidth ?? settings.minecraft.defaultResolutionWidth,
      resolutionHeight: instance.resolutionHeight ?? settings.minecraft.defaultResolutionHeight,
      fullscreen: instance.fullscreen ?? settings.minecraft.fullscreen
    })
    const instances = s.get('instances'); const idx = instances.findIndex(i => i.id === instance.id)
    if (idx >= 0) { instances[idx] = { ...instances[idx], lastPlayedAt: Date.now(), installedVersionId: instance.installedVersionId || versionId }; s.set('instances', instances) }
    return status
  })

  ipcMain.handle('launch:stop', (_, instanceId: string) => launchEngine.stop(instanceId))
  ipcMain.handle('launch:status', (_, instanceId: string) => launchEngine.getStatus(instanceId))
  ipcMain.handle('launch:statuses', () => launchEngine.getAllStatuses())
}

