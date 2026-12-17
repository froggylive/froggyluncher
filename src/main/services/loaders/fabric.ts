import { existsSync, mkdirSync, writeFileSync } from 'fs'
import { join, dirname } from 'path'
import { getDefaultGameDir } from '../../paths'

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { headers: { 'User-Agent': 'FROGGY-Launcher/0.2' } })
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`)
  return (await res.json()) as T
}

interface FabricLoaderEntry { loader: { version: string; stable: boolean }; intermediary?: any }

/**
 * Installs a Fabric loader profile by fetching the official Fabric profile JSON
 * and writing it into the versions directory. The Minecraft installer will then
 * resolve/install its libraries and inherited vanilla version.
 */
export async function installFabric(mcVersion: string, loaderVersion: string | undefined, onStatus?: (msg: string) => void): Promise<{ versionId: string; loaderVersion: string }> {
  // Resolve loader version if not specified (pick latest stable for this game version)
  let chosenLoader = loaderVersion
  if (!chosenLoader) {
    onStatus?.(`Finding latest Fabric loader for Minecraft ${mcVersion}...`)
    const loaders = await fetchJson<FabricLoaderEntry[]>(`https://meta.fabricmc.net/v2/versions/loader/${encodeURIComponent(mcVersion)}`)
    if (!Array.isArray(loaders) || loaders.length === 0) throw new Error(`No Fabric loader found for Minecraft ${mcVersion}.`)
    const stable = loaders.find(l => l.loader?.stable) || loaders[0]
    chosenLoader = stable.loader.version
  }

  const versionId = `fabric-loader-${chosenLoader}-${mcVersion}`
  const versionDir = join(getDefaultGameDir(), 'versions', versionId)
  const versionJsonPath = join(versionDir, `${versionId}.json`)

  if (existsSync(versionJsonPath)) {
    return { versionId, loaderVersion: chosenLoader }
  }

  onStatus?.(`Downloading Fabric profile ${versionId}...`)
  const profileUrl = `https://meta.fabricmc.net/v2/versions/loader/${encodeURIComponent(mcVersion)}/${encodeURIComponent(chosenLoader)}/profile/json`
  const profile = await fetchJson<any>(profileUrl)
  if (!profile || !profile.mainClass) throw new Error('Invalid Fabric profile response.')

  // Ensure id matches
  profile.id = versionId
  profile.inheritsFrom = mcVersion

  mkdirSync(dirname(versionJsonPath), { recursive: true })
  writeFileSync(versionJsonPath, JSON.stringify(profile, null, 2), 'utf-8')

  return { versionId, loaderVersion: chosenLoader }
}

export async function listFabricLoaders(mcVersion: string): Promise<string[]> {
  const loaders = await fetchJson<FabricLoaderEntry[]>(`https://meta.fabricmc.net/v2/versions/loader/${encodeURIComponent(mcVersion)}`)
  return (loaders || []).map(l => l.loader.version).filter(Boolean)
}

