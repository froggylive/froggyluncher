import { existsSync, mkdirSync, readdirSync, rmSync } from 'fs'
import { join } from 'path'
import { spawnSync } from 'child_process'
import extractZip from 'extract-zip'
import { getJavaDir, ensureAppDirs } from '../paths'
import { DownloadManager } from './downloadManager'
import type { JavaInstallation } from '../../shared/types'

export function detectJavaInstallations(): JavaInstallation[] {
  const results: JavaInstallation[] = []
  const seen = new Set<string>()

  const add = (p: string, source: JavaInstallation['source']) => {
    if (!p || seen.has(p) || !existsSync(p)) return
    seen.add(p)
    const probe = spawnSync(p, ['-version'], { encoding: 'utf8', timeout: 5000 })
    const output = `${probe.stderr || ''}\n${probe.stdout || ''}`.trim()
    const versionMatch = output.match(/version "([^"]+)"/i) || output.match(/openjdk ([^\s]+)/i)
    const version = versionMatch ? versionMatch[1] : 'unknown'
    let major = 0
    const m = version.match(/^(\d+)(?:\.(\d+))?/)
    if (m) major = Number(m[1]) === 1 ? Number(m[2] || 0) : Number(m[1])
    if (major <= 0) return
    results.push({ path: p, version, major, source })
  }

  const javaHome = process.env.JAVA_HOME
  if (javaHome) add(join(javaHome, 'bin', process.platform === 'win32' ? 'java.exe' : 'java'), 'system')

  const which = process.platform === 'win32' ? 'where' : 'which'
  const lookup = spawnSync(which, ['java'], { encoding: 'utf8', timeout: 5000 })
  if (lookup.status === 0) {
    lookup.stdout.split(/\r?\n/).map((s) => s.trim()).filter(Boolean).forEach((p) => add(p, 'system'))
  }

  if (process.platform === 'win32') {
    for (const root of ['C:\\Program Files\\Java', 'C:\\Program Files\\Eclipse Adoptium', 'C:\\Program Files\\Microsoft', 'C:\\Program Files\\Zulu', 'C:\\Program Files\\BellSoft']) {
      if (!existsSync(root)) continue
      try { for (const entry of readdirSync(root)) add(join(root, entry, 'bin', 'java.exe'), 'system') } catch {}
    }
  } else {
    for (const root of ['/usr/lib/jvm', '/Library/Java/JavaVirtualMachines']) {
      if (!existsSync(root)) continue
      try {
        for (const entry of readdirSync(root)) {
          const mac = join(root, entry, 'Contents', 'Home', 'bin', 'java')
          const linux = join(root, entry, 'bin', 'java')
          add(existsSync(mac) ? mac : linux, 'system')
        }
      } catch {}
    }
  }

  // Managed runtimes
  const managed = getJavaDir()
  if (existsSync(managed)) {
    try {
      for (const entry of readdirSync(managed)) {
        const win = join(managed, entry, 'bin', 'java.exe')
        const nix = join(managed, entry, 'bin', 'java')
        add(existsSync(win) ? win : nix, 'managed')
      }
    } catch {}
  }

  return results.sort((a, b) => b.major - a.major || a.source.localeCompare(b.source))
}

export function requiredJavaMajor(mcVersion: string, manifestJavaMajor?: number): number {
  if (manifestJavaMajor) return manifestJavaMajor
  // Heuristic by MC version
  const m = mcVersion.match(/^1\.(\d+)(?:\.(\d+))?/)
  if (m) {
    const minor = Number(m[1])
    if (minor <= 16) return 8
    if (minor <= 17) return 16 // 1.17 needs 16, 1.18+ needs 17
    return 17
  }
  // 1.20.5+ needs 21; snapshots/new versions often need 21
  if (mcVersion.startsWith('1.20.5') || mcVersion.startsWith('1.20.6') || mcVersion.startsWith('1.21') || mcVersion.startsWith('1.22') || mcVersion.startsWith('26')) return 21
  return 17
}

export function pickJavaForVersion(mcVersion: string, manifestJavaMajor?: number, preferredPath?: string | null): { java: JavaInstallation | null; requiredMajor: number; reason?: string } {
  const requiredMajor = requiredJavaMajor(mcVersion, manifestJavaMajor)
  const all = detectJavaInstallations()

  const isCompatible = (major: number) => {
    if (major < requiredMajor) return false
    // Prefer LTS/expected majors. Avoid very new Java for old MC when possible.
    if (requiredMajor <= 8) return major === 8 || major === 11 || major === 17
    if (requiredMajor <= 16) return major >= 16 && major <= 21
    if (requiredMajor <= 17) return major === 17 || major === 21
    if (requiredMajor <= 21) return major === 21 || major === 17 || major === 25
    return major >= requiredMajor
  }

  if (preferredPath && existsSync(preferredPath)) {
    const out = spawnSync(preferredPath, ['-version'], { encoding: 'utf8', timeout: 5000 })
    const text = `${out.stderr || ''}\n${out.stdout || ''}`
    const mm = text.match(/version "([^"]+)"/i) || text.match(/openjdk ([^\s]+)/i)
    const v = mm?.[1] || 'unknown'
    const m = v.match(/^(\d+)(?:\.(\d+))?/)
    const major = m ? (Number(m[1]) === 1 ? Number(m[2] || 0) : Number(m[1])) : 0
    if (major >= requiredMajor) return { java: { path: preferredPath, version: v, major, source: 'user' }, requiredMajor }
    return { java: null, requiredMajor, reason: `Selected Java (${v}) is too old. Minecraft ${mcVersion} requires Java ${requiredMajor}+.` }
  }

  const compatible = all.filter(j => isCompatible(j.major)).sort((a,b) => Math.abs(a.major - requiredMajor) - Math.abs(b.major - requiredMajor) || b.major - a.major)
  const fallback = all.filter(j => j.major >= requiredMajor).sort((a,b) => Math.abs(a.major - requiredMajor) - Math.abs(b.major - requiredMajor) || a.major - b.major)
  const match = compatible[0] || fallback[0] || null
  if (!match) return { java: null, requiredMajor, reason: `No Java ${requiredMajor}+ runtime found. FROGGY can install a managed Java runtime automatically.` }
  return { java: match, requiredMajor }
}

export async function installManagedJava(major: number, downloadManager: DownloadManager, onStatus?: (msg: string) => void): Promise<JavaInstallation> {
  ensureAppDirs()
  const javaDir = getJavaDir()
  mkdirSync(javaDir, { recursive: true })

  const existing = detectJavaInstallations().find(j => j.source === 'managed' && j.major === major)
  if (existing) return existing

  const os = process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'mac' : 'linux'
  const arch = process.arch === 'arm64' ? 'aarch64' : 'x64'
  const imageTypes = ['jre', 'jdk']
  let pkg: any = null
  let lastErr = ''
  for (const imageType of imageTypes) {
    const api = `https://api.adoptium.net/v3/assets/latest/${major}/hotspot?architecture=${arch}&image_type=${imageType}&os=${os}`
    onStatus?.(`Finding Java ${major} ${imageType} (${os}/${arch})...`)
    const res = await fetch(api, { headers: { 'User-Agent': 'FROGGY-Launcher/1.0' } })
    if (!res.ok) { lastErr = `Adoptium API ${res.status} for ${imageType}`; continue }
    const assets = await res.json() as any[]
    pkg = assets?.[0]?.binary?.package
    if (pkg?.link) break
  }
  if (!pkg?.link) throw new Error(`No Java ${major} runtime available for ${os}/${arch}. ${lastErr}`)
  const name = pkg.name as string
  const dest = join(javaDir, name)
  // Clean up any previously corrupted download
  try { if (existsSync(dest)) rmSync(dest, { force: true }) } catch {}
  try { if (existsSync(dest + '.part')) rmSync(dest + '.part', { force: true }) } catch {}
  onStatus?.(`Downloading Java ${major} (${name})...`)
  const task = downloadManager.enqueue({ url: pkg.link, destination: dest, name, sha256: pkg.checksum, category: 'java', size: pkg.size }, { maxRetries: 2 })
  await downloadManager.waitForAll([task.id])

  onStatus?.(`Extracting Java ${major}...`)
  if (name.endsWith('.zip')) {
    await extractZip(dest, { dir: javaDir })
  } else if (name.endsWith('.tar.gz') || name.endsWith('.tgz')) {
    // Use system tar if available
    const tar = spawnSync('tar', ['-xzf', dest, '-C', javaDir], { encoding: 'utf8' })
    if (tar.status !== 0) throw new Error(`Failed to extract ${name}. Install tar or extract manually: ${dest}`)
  } else {
    throw new Error(`Unsupported Java archive format: ${name}`)
  }
  try { rmSync(dest, { force: true }) } catch {}

  const found = detectJavaInstallations().find(j => j.source === 'managed' && j.major === major)
  if (!found) throw new Error(`Java ${major} was downloaded but could not be detected after extraction.`)
  return found
}

