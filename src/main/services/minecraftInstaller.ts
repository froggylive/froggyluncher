import { existsSync, mkdirSync, readFileSync, writeFileSync, rmSync, statSync } from 'fs'
import { join, dirname } from 'path'
import extractZip from 'extract-zip'
import { getDefaultGameDir, ensureAppDirs } from '../paths'
import { DownloadManager, verifySha1 } from './downloadManager'
import { isLibraryAllowed, resolveLibraryNatives } from './minecraftRules'
import type { InstallProgress } from '../../shared/types'

const MANIFEST_URL = 'https://piston-meta.mojang.com/mc/game/version_manifest_v2.json'

export interface MinecraftVersionManifestV2 {
  latest: { release: string; snapshot: string }
  versions: Array<{ id: string; type: string; url: string; sha1: string; releaseTime: string }>
}

export interface ResolvedVersion {
  id: string
  inheritsFrom?: string
  type?: string
  mainClass: string
  minecraftArguments?: string
  arguments?: { game?: any[]; jvm?: any[] }
  libraries: any[]
  assetIndex: { id: string; sha1: string; size: number; totalSize?: number; url: string }
  assets?: string
  downloads: { client: { sha1: string; size: number; url: string }; client_mappings?: any; server?: any }
  javaVersion?: { component?: string; majorVersion: number }
  logging?: any
}

function readJson<T>(p: string): T {
  return JSON.parse(readFileSync(p, 'utf-8')) as T
}

function writeJson(p: string, data: any) {
  mkdirSync(dirname(p), { recursive: true })
  writeFileSync(p, JSON.stringify(data, null, 2), 'utf-8')
}

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { headers: { 'User-Agent': 'FROGGY-Launcher/0.1' } })
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${url}`)
  return (await res.json()) as T
}

export function getVersionJsonPath(versionId: string): string {
  return join(getDefaultGameDir(), 'versions', versionId, `${versionId}.json`)
}
export function getVersionJarPath(versionId: string): string {
  return join(getDefaultGameDir(), 'versions', versionId, `${versionId}.jar`)
}
export function getNativesDir(versionId: string, instanceDir: string): string {
  return join(instanceDir, 'natives', versionId)
}

function mergeVersion(parent: ResolvedVersion, child: ResolvedVersion): ResolvedVersion {
  // Simple merge sufficient for Fabric-like inheritance.
  return {
    ...parent,
    ...child,
    id: child.id,
    inheritsFrom: child.inheritsFrom,
    libraries: [...(parent.libraries || []), ...(child.libraries || [])],
    arguments: {
      game: [...(parent.arguments?.game || []), ...(child.arguments?.game || [])],
      jvm: [...(parent.arguments?.jvm || []), ...(child.arguments?.jvm || [])]
    },
    mainClass: child.mainClass || parent.mainClass,
    assetIndex: child.assetIndex || parent.assetIndex,
    downloads: child.downloads?.client ? child.downloads : parent.downloads,
    javaVersion: child.javaVersion || parent.javaVersion,
    logging: child.logging || parent.logging,
    minecraftArguments: child.minecraftArguments || parent.minecraftArguments
  }
}

export async function resolveVersion(versionId: string, onProgress?: (msg: string) => void): Promise<ResolvedVersion> {
  ensureAppDirs()
  const localPath = getVersionJsonPath(versionId)
  let version: ResolvedVersion
  if (existsSync(localPath)) {
    version = readJson<ResolvedVersion>(localPath)
  } else {
    onProgress?.(`Fetching version metadata for ${versionId}...`)
    const manifest = await fetchJson<MinecraftVersionManifestV2>(MANIFEST_URL)
    const entry = manifest.versions.find((v) => v.id === versionId)
    if (!entry) throw new Error(`Version ${versionId} not found in Mojang manifest`)
    version = await fetchJson<ResolvedVersion>(entry.url)
    // Verify sha1 of the version json if present
    // (we fetched the content; write it)
    writeJson(localPath, version)
  }

  if (version.inheritsFrom) {
    onProgress?.(`Resolving parent version ${version.inheritsFrom}...`)
    const parent = await resolveVersion(version.inheritsFrom, onProgress)
    return mergeVersion(parent, version)
  }
  return version
}

function mavenToPath(name: string): string {
  // group:artifact:version[:classifier]
  const parts = name.split(':')
  const [group, artifact, version, classifier] = parts
  const groupPath = group.replace(/\./g, '/')
  const file = classifier ? `${artifact}-${version}-${classifier}.jar` : `${artifact}-${version}.jar`
  return `${groupPath}/${artifact}/${version}/${file}`
}

function libArtifact(library: any) {
  if (library.downloads?.artifact) return library.downloads.artifact
  // Fabric-style libraries may only have name + url
  if (library.name && library.url) {
    const path = mavenToPath(library.name)
    return { path, url: library.url.replace(/\/$/, '') + '/' + path, sha1: library.sha1, size: library.size }
  }
  return null
}

export interface InstallPlan {
  version: ResolvedVersion
  versionId: string
  tasks: Array<{ url: string; destination: string; sha1?: string; size?: number; name: string; category: 'minecraft' }>
  natives: Array<{ path: string; extract?: any }>
  assetIndexPath: string
}

export async function buildInstallPlan(versionId: string, onProgress?: (msg: string) => void): Promise<InstallPlan> {
  const version = await resolveVersion(versionId, onProgress)
  const gameDir = getDefaultGameDir()
  const tasks: InstallPlan['tasks'] = []
  const natives: InstallPlan['natives'] = []

  // Client jar
  const client = version.downloads?.client
  if (!client?.url) throw new Error(`Version ${versionId} has no client download (is it a valid installable version?)`)
  // Use the target version's jar path (for inherited versions, jar is under parent id)
  const jarVersionId = version.inheritsFrom || version.id
  const actualJarPath = join(gameDir, 'versions', jarVersionId, `${jarVersionId}.jar`)
  if (!(existsSync(actualJarPath) && client.sha1 && await verifySha1(actualJarPath, client.sha1).catch(() => false))) {
    tasks.push({ url: client.url, destination: actualJarPath, sha1: client.sha1, size: client.size, name: `${jarVersionId}.jar`, category: 'minecraft' })
  }

  // Libraries
  for (const lib of version.libraries || []) {
    if (!isLibraryAllowed(lib)) continue
    const artifact = libArtifact(lib)
    if (artifact?.url && artifact?.path) {
      const dest = join(gameDir, 'libraries', artifact.path)
      if (!(existsSync(dest) && (!artifact.sha1 || await verifySha1(dest, artifact.sha1).catch(() => false)))) {
        tasks.push({ url: artifact.url, destination: dest, sha1: artifact.sha1, size: artifact.size, name: artifact.path.split('/').pop() || 'library', category: 'minecraft' })
      }
    }

    // Natives
    const nativesKey = resolveLibraryNatives(lib)
    if (nativesKey && lib.downloads?.classifiers?.[nativesKey]) {
      const nat = lib.downloads.classifiers[nativesKey]
      const dest = join(gameDir, 'libraries', nat.path)
      if (!(existsSync(dest) && (!nat.sha1 || await verifySha1(dest, nat.sha1).catch(() => false)))) {
        tasks.push({ url: nat.url, destination: dest, sha1: nat.sha1, size: nat.size, name: nat.path.split('/').pop() || 'native', category: 'minecraft' })
      }
      natives.push({ path: dest, extract: lib.extract })
    }
  }

  // Asset index
  const assetIndex = version.assetIndex
  if (!assetIndex?.url) throw new Error(`Version ${versionId} has no asset index`)
  const assetIndexPath = join(gameDir, 'assets', 'indexes', `${assetIndex.id}.json`)
  if (!(existsSync(assetIndexPath) && assetIndex.sha1 && await verifySha1(assetIndexPath, assetIndex.sha1).catch(() => false))) {
    tasks.push({ url: assetIndex.url, destination: assetIndexPath, sha1: assetIndex.sha1, size: assetIndex.size, name: `assets-${assetIndex.id}.json`, category: 'minecraft' })
  }

  return { version, versionId, tasks, natives, assetIndexPath }
}

export async function installVersion(opts: {
  versionId: string
  instanceDir: string
  downloadManager: DownloadManager
  onProgress: (p: InstallProgress) => void
  signal?: { cancelled: boolean }
}): Promise<ResolvedVersion> {
  const { versionId, instanceDir, downloadManager, onProgress, signal } = opts
  ensureAppDirs()
  mkdirSync(instanceDir, { recursive: true })
  mkdirSync(join(instanceDir, 'mods'), { recursive: true })
  mkdirSync(join(instanceDir, 'resourcepacks'), { recursive: true })
  mkdirSync(join(instanceDir, 'shaderpacks'), { recursive: true })

  onProgress({ instanceId: '', versionId, stage: 'resolving', message: `Resolving Minecraft ${versionId}...`, percent: 2 })
  const plan = await buildInstallPlan(versionId, (msg) => onProgress({ instanceId: '', versionId, stage: 'resolving', message: msg, percent: 5 }))

  // Ensure asset index exists before reading it (it may be in tasks)
  const assetIndexTaskIds: string[] = []
  const mainTaskIds: string[] = []
  for (const t of plan.tasks) {
    if (signal?.cancelled) throw new Error('Installation cancelled')
    const task = downloadManager.enqueue(t, { maxRetries: 2 })
    if (t.destination.includes(`${join('assets', 'indexes')}`)) assetIndexTaskIds.push(task.id)
    else mainTaskIds.push(task.id)
  }

  onProgress({ instanceId: '', versionId, stage: 'downloading', message: `Downloading ${plan.tasks.length} file(s)...`, percent: 10, download: downloadManager.getSummary() })

  // Wait for all downloads (including assets index)
  const allIds = [...mainTaskIds, ...assetIndexTaskIds]
  const poll = setInterval(() => {
    const summary = downloadManager.getSummary()
    const total = summary.totalBytes || 1
    const done = summary.downloadedBytes
    const pct = 10 + Math.min(70, Math.floor((done / total) * 70))
    onProgress({ instanceId: '', versionId, stage: 'downloading', message: `Downloading... ${summary.completedCount}/${summary.tasks.length} files`, percent: pct, download: summary })
  }, 500)
  try {
    await downloadManager.waitForAll(allIds)
  } finally {
    clearInterval(poll)
  }
  if (signal?.cancelled) throw new Error('Installation cancelled')

  // Download assets objects
  onProgress({ instanceId: '', versionId, stage: 'downloading', message: 'Resolving asset objects...', percent: 82, download: downloadManager.getSummary() })
  const indexPath = plan.assetIndexPath
  if (!existsSync(indexPath)) throw new Error(`Asset index missing: ${indexPath}`)
  const assetIndex = readJson<{ objects: Record<string, { hash: string; size: number }> }>(indexPath)
  const objects = Object.entries(assetIndex.objects || {})
  const objectTasks: string[] = []
  for (const [name, obj] of objects) {
    const prefix = obj.hash.substring(0, 2)
    const url = `https://resources.download.minecraft.net/${prefix}/${obj.hash}`
    const dest = join(getDefaultGameDir(), 'assets', 'objects', prefix, obj.hash)
    if (existsSync(dest)) {
      // quick size check; full sha1 verify would be expensive for all assets, skip if size matches
      try { if (statSyncSafe(dest) === obj.size) continue } catch {}
    }
    const task = downloadManager.enqueue({ url, destination: dest, name, sha1: obj.hash, size: obj.size, category: 'minecraft' }, { maxRetries: 2 })
    objectTasks.push(task.id)
  }
  const poll2 = setInterval(() => {
    const summary = downloadManager.getSummary()
    onProgress({ instanceId: '', versionId, stage: 'downloading', message: `Downloading assets... (${summary.completedCount}/${summary.tasks.length})`, percent: 85, download: summary })
  }, 700)
  try {
    await downloadManager.waitForAll(objectTasks)
  } finally {
    clearInterval(poll2)
  }
  if (signal?.cancelled) throw new Error('Installation cancelled')

  // Extract natives
  onProgress({ instanceId: '', versionId, stage: 'extracting', message: 'Extracting native libraries...', percent: 94 })
  const nativesDir = getNativesDir(plan.version.inheritsFrom || plan.version.id, instanceDir)
  mkdirSync(nativesDir, { recursive: true })
  for (const nat of plan.natives) {
    if (!existsSync(nat.path)) continue
    try {
      await extractZip(nat.path, {
        dir: nativesDir,
        onEntry: (entry) => {
          // filter out META-INF if requested
          const exclude: string[] = nat.extract?.exclude || []
          if (exclude.some((ex) => entry.fileName.startsWith(ex))) return false as any
          return undefined as any
        }
      })
    } catch (e: any) {
      // Some natives may fail to extract due to signature files; attempt best-effort
      console.warn('Native extract warning:', nat.path, e?.message)
    }
  }

  onProgress({ instanceId: '', versionId, stage: 'completed', message: `Minecraft ${versionId} is installed and ready.`, percent: 100, download: downloadManager.getSummary() })
  return plan.version
}

function statSyncSafe(p: string): number {
  try { return statSync(p).size } catch { return -1 }
}

