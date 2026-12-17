import { spawn, ChildProcess } from 'child_process'
import { createWriteStream, existsSync, mkdirSync, writeFileSync } from 'fs'
import { join, delimiter } from 'path'
import { randomUUID } from 'crypto'
import { getDefaultGameDir, getLogsDir } from '../paths'
import { resolveVersion, getVersionJarPath, getNativesDir } from './minecraftInstaller'
import { isRuleAllowed, replaceArgTemplates } from './minecraftRules'
import type { GameInstance, LaunchStatus, PlayerProfile } from '../../shared/types'

type LogListener = (line: string) => void
type StatusListener = (status: LaunchStatus) => void

interface RunningGame {
  process: ChildProcess
  status: LaunchStatus
  logFile: string
}

function argList(input: any[] | undefined, features: Record<string, boolean>): string[] {
  if (!input) return []
  const out: string[] = []
  for (const item of input) {
    if (typeof item === 'string') { out.push(item); continue }
    if (item && typeof item === 'object') {
      if (!isRuleAllowed(item.rules, features)) continue
      const val = item.value
      if (typeof val === 'string') out.push(val)
      else if (Array.isArray(val)) out.push(...val.map(String))
    }
  }
  return out
}

function defaultJvmArgs(): string[] {
  return [
    '-XX:+UseG1GC',
    '-XX:+UnlockExperimentalVMOptions',
    '-XX:G1NewSizePercent=20',
    '-XX:G1ReservePercent=20',
    '-XX:MaxGCPauseMillis=50',
    '-XX:G1HeapRegionSize=32M'
  ]
}

function legacyJvmArgs(version: any, nativesDir: string, classpath: string): string[] {
  const args = [
    `-Djava.library.path=${nativesDir}`,
    '-Dminecraft.launcher.brand=FROGGY',
    '-Dminecraft.launcher.version=0.2.0',
    '-cp',
    classpath
  ]
  // legacy logging not fully handled; ignore for now
  return args
}

function buildClasspath(version: any): string {
  const libs: string[] = []
  const seen = new Set<string>()
  for (const lib of version.libraries || []) {
    if (!isRuleAllowed(lib.rules)) continue
    const artifact = lib.downloads?.artifact
    if (!artifact?.path) {
      // fabric-style library with maven coords
      if (lib.name && lib.url) {
        // handled by installer path convention
        const parts = lib.name.split(':')
        const [group, artifactId, ver, classifier] = parts
        const groupPath = group.replace(/\./g, '/')
        const file = classifier ? `${artifactId}-${ver}-${classifier}.jar` : `${artifactId}-${ver}.jar`
        const p = join(getDefaultGameDir(), 'libraries', groupPath, artifactId, ver, file)
        const key = p.toLowerCase()
        if (!seen.has(key) && existsSync(p)) { seen.add(key); libs.push(p) }
      }
      continue
    }
    const p = join(getDefaultGameDir(), 'libraries', artifact.path)
    const key = p.toLowerCase()
    if (!seen.has(key) && existsSync(p)) { seen.add(key); libs.push(p) }
  }
  const jarVersionId = version.inheritsFrom || version.id
  const jar = getVersionJarPath(jarVersionId)
  if (existsSync(jar)) libs.push(jar)
  return libs.join(delimiter)
}

function splitArgs(raw: string | undefined): string[] {
  if (!raw) return []
  // Simple shell-like split (quotes basic)
  const out: string[] = []
  let cur = ''
  let q: '"' | "'" | null = null
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i]
    if (q) {
      if (c === q) q = null
      else cur += c
    } else {
      if (c === '"' || c === "'") q = c as any
      else if (/\s/.test(c)) { if (cur) { out.push(cur); cur = '' } }
      else cur += c
    }
  }
  if (cur) out.push(cur)
  return out
}

export class LaunchEngine {
  private running = new Map<string, RunningGame>()
  private logListeners = new Set<(instanceId: string, line: string) => void>()
  private statusListeners = new Set<(status: LaunchStatus) => void>()

  onLog(fn: (instanceId: string, line: string) => void) { this.logListeners.add(fn); return () => this.logListeners.delete(fn) }
  onStatus(fn: (status: LaunchStatus) => void) { this.statusListeners.add(fn); return () => this.statusListeners.delete(fn) }

  getStatus(instanceId: string): LaunchStatus | null { return this.running.get(instanceId)?.status ?? null }
  getAllStatuses(): LaunchStatus[] { return Array.from(this.running.values()).map(r => r.status) }

  private emitStatus(status: LaunchStatus) {
    const r = this.running.get(status.instanceId)
    if (r) r.status = status
    for (const fn of this.statusListeners) fn(status)
  }
  private emitLog(instanceId: string, line: string) {
    for (const fn of this.logListeners) fn(instanceId, line)
  }

  stop(instanceId: string) {
    const r = this.running.get(instanceId)
    if (!r) return false
    try { r.process.kill() } catch {}
    return true
  }

  isRunning(instanceId: string): boolean {
    const s = this.running.get(instanceId)?.status
    return s?.state === 'running' || s?.state === 'launching' || s?.state === 'preparing' || s?.state === 'java'
  }

  async launch(opts: {
    instance: GameInstance
    profile: PlayerProfile
    javaPath: string
    maxRamMb: number
    minRamMb: number
    jvmArgsExtra?: string
    resolutionWidth?: number
    resolutionHeight?: number
    fullscreen?: boolean
  }): Promise<LaunchStatus> {
    const { instance, profile, javaPath } = opts
    if (this.isRunning(instance.id)) throw new Error('This instance is already running.')

    const emit = (state: LaunchStatus['state'], message: string, extra?: Partial<LaunchStatus>) => {
      const status: LaunchStatus = { instanceId: instance.id, state, message, ...extra }
      this.emitStatus(status)
      return status
    }

    emit('preparing', 'Resolving version metadata...')
    const version = await resolveVersion(instance.installedVersionId || instance.minecraftVersion)

    const gameDir = instance.gameDirectory
    mkdirSync(gameDir, { recursive: true })
    mkdirSync(join(gameDir, 'mods'), { recursive: true })
    mkdirSync(join(gameDir, 'resourcepacks'), { recursive: true })
    mkdirSync(join(gameDir, 'saves'), { recursive: true })

    const assetsDir = join(getDefaultGameDir(), 'assets')
    const nativesDir = getNativesDir(version.inheritsFrom || version.id, gameDir)
    mkdirSync(nativesDir, { recursive: true })

    const classpath = buildClasspath(version)
    if (!classpath) throw new Error('Classpath is empty. The version may not be installed correctly.')

    const jarVersionId = version.inheritsFrom || version.id
    const clientJar = getVersionJarPath(jarVersionId)
    if (!existsSync(clientJar)) throw new Error(`Minecraft client jar not found: ${clientJar}. Install the version first.`)

    const authUuid = profile.uuid || randomUUID().replace(/-/g, '')
    const authToken = '0' // offline/local mode token placeholder (not a real Microsoft token)
    const userType = profile.type === 'microsoft' ? 'msa' : 'legacy'
    const versionName = instance.installedVersionId || instance.minecraftVersion

    const vars: Record<string, string> = {
      auth_player_name: profile.name,
      version_name: versionName,
      game_directory: gameDir,
      assets_root: assetsDir,
      assets_index_name: version.assetIndex?.id || version.assets || 'legacy',
      auth_uuid: authUuid,
      auth_access_token: authToken,
      clientid: '',
      auth_xuid: '',
      user_type: userType,
      version_type: version.type || 'release',
      natives_directory: nativesDir,
      launcher_name: 'FROGGY',
      launcher_version: '0.2.0',
      classpath,
      resolution_width: String(opts.resolutionWidth || 1280),
      resolution_height: String(opts.resolutionHeight || 720),
      library_directory: join(getDefaultGameDir(), 'libraries'),
      classpath_separator: delimiter
    }

    const features = {
      is_demo_user: false,
      has_custom_resolution: !!(opts.resolutionWidth && opts.resolutionHeight),
      has_quick_plays_support: false,
      is_quick_play_singleplayer: false,
      is_quick_play_multiplayer: false,
      is_quick_play_realms: false
    }

    let jvm: string[] = []
    if (version.arguments?.jvm) {
      jvm = argList(version.arguments.jvm, features).map(a => replaceArgTemplates(a, vars))
    } else {
      jvm = legacyJvmArgs(version, nativesDir, classpath).map(a => replaceArgTemplates(a, vars))
    }
    // Ensure memory and classpath present
    const memArgs = [`-Xms${Math.max(256, opts.minRamMb)}M`, `-Xmx${Math.max(512, opts.maxRamMb)}M`]
    const extra = splitArgs(opts.jvmArgsExtra)
    const hasCp = jvm.includes('-cp') || jvm.includes('-classpath')
    if (!hasCp) { jvm.push('-cp', classpath) }
    if (!jvm.some(a => a.startsWith('-Djava.library.path'))) jvm.push(`-Djava.library.path=${nativesDir}`)

    // Game args
    let game: string[] = []
    if (version.arguments?.game) {
      game = argList(version.arguments.game, features).map(a => replaceArgTemplates(a, vars))
    } else if (version.minecraftArguments) {
      game = replaceArgTemplates(version.minecraftArguments, vars).split(/\s+/).filter(Boolean)
    }
    if (opts.fullscreen) game.push('--fullscreen')
    if (opts.resolutionWidth && opts.resolutionHeight && !game.includes('--width')) {
      game.push('--width', String(opts.resolutionWidth), '--height', String(opts.resolutionHeight))
    }

    const allArgs = [...memArgs, ...defaultJvmArgs(), ...extra, ...jvm, version.mainClass, ...game]
    // Deduplicate memory args if user supplied them
    const cleaned: string[] = []
    let sawXms = false, sawXmx = false
    for (const a of allArgs) {
      if (a.startsWith('-Xms')) { if (sawXms) continue; sawXms = true }
      if (a.startsWith('-Xmx')) { if (sawXmx) continue; sawXmx = true }
      cleaned.push(a)
    }

    const logsDir = getLogsDir()
    mkdirSync(logsDir, { recursive: true })
    const logFile = join(logsDir, `minecraft-${instance.id}-${Date.now()}.log`)
    const header = [`FROGGY launch ${new Date().toISOString()}`, `Instance: ${instance.name} (${instance.id})`, `Version: ${versionName}`, `Java: ${javaPath}`, `Game dir: ${gameDir}`, `Main class: ${version.mainClass}`, ''].join('\n')
    writeFileSync(logFile, header, 'utf-8')

    emit('launching', 'Starting Minecraft process...', { logFile, startedAt: Date.now() })

    const child = spawn(javaPath, cleaned, {
      cwd: gameDir,
      detached: false,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: false
    })

    const status: LaunchStatus = { instanceId: instance.id, state: 'running', message: `Minecraft is running (PID ${child.pid}).`, pid: child.pid ?? undefined, startedAt: Date.now(), logFile }
    this.running.set(instance.id, { process: child, status, logFile })
    this.emitStatus(status)

    const out = createWriteStream(logFile, { flags: 'a' })
    const onData = (prefix: string) => (buf: Buffer) => {
      const text = buf.toString('utf-8')
      out.write(text)
      for (const line of text.split(/\r?\n/)) { if (line.trim()) this.emitLog(instance.id, `${prefix}${line}`) }
    }
    child.stdout?.on('data', onData(''))
    child.stderr?.on('data', onData('[ERR] '))

    child.on('error', (err) => {
      out.write(`\nPROCESS ERROR: ${err.message}\n`)
      out.end()
      const st: LaunchStatus = { instanceId: instance.id, state: 'error', message: `Failed to start Minecraft: ${err.message}`, logFile, exitCode: null, exitedAt: Date.now() }
      this.running.set(instance.id, { process: child, status: st, logFile })
      this.emitStatus(st)
    })

    child.on('close', (code) => {
      out.write(`\nEXIT CODE: ${code}\n`)
      out.end()
      const crashed = code !== 0
      const st: LaunchStatus = {
        instanceId: instance.id,
        state: crashed ? 'crashed' : 'exited',
        message: crashed ? `Minecraft exited with code ${code}. Check logs.` : 'Minecraft closed normally.',
        pid: child.pid ?? undefined,
        startedAt: status.startedAt,
        exitedAt: Date.now(),
        exitCode: code,
        logFile
      }
      this.running.set(instance.id, { process: child, status: st, logFile })
      this.emitStatus(st)
    })

    return status
  }
}

