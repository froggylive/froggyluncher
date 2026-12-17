import Store from 'electron-store'
import { app } from 'electron'
import { DEFAULT_SETTINGS, type AppBootstrap, type AppSettings, type GameInstance, type PlayerProfile } from '../shared/types'
import { getDefaultGameDir } from './paths'
import { randomUUID } from 'crypto'

interface StoreSchema {
  settings: AppSettings
  profiles: PlayerProfile[]
  instances: GameInstance[]
  activeProfileId: string | null
  activeInstanceId: string | null
  froggyAccount?: any
  discordRpc?: any
}

let store: Store<StoreSchema> | null = null

function defaultProfile(): PlayerProfile {
  return {
    id: randomUUID(),
    name: 'Player',
    type: 'offline',
    uuid: randomUUID().replace(/-/g, ''),
    lastUsedAt: Date.now()
  }
}

export function getStore(): Store<StoreSchema> {
  if (store) return store
  const profile = defaultProfile()
  store = new Store<StoreSchema>({
    name: 'FROGGY-config',
    defaults: {
      settings: DEFAULT_SETTINGS,
      profiles: [profile],
      instances: [],
      activeProfileId: profile.id,
      activeInstanceId: null
    }
  })
  return store
}

export function getBootstrap(): AppBootstrap {
  const s = getStore()
  return {
    settings: s.get('settings'),
    profiles: s.get('profiles'),
    instances: s.get('instances'),
    activeProfileId: s.get('activeProfileId'),
    activeInstanceId: s.get('activeInstanceId'),
    defaultGameDir: getDefaultGameDir(),
    appVersion: app.getVersion(),
    platform: process.platform
  }
}

export function updateSettings(patch: Partial<AppSettings>): AppSettings {
  const s = getStore()
  const current = s.get('settings')
  // Deep merge top-level sections
  const next: AppSettings = {
    ...current,
    ...patch,
    appearance: { ...current.appearance, ...(patch.appearance || {}) },
    general: { ...current.general, ...(patch.general || {}) },
    minecraft: { ...current.minecraft, ...(patch.minecraft || {}) },
    downloads: { ...current.downloads, ...(patch.downloads || {}) },
    privacy: { ...current.privacy, ...(patch.privacy || {}) },
    music: { ...current.music, ...(patch.music || {}) },
    youtube: { ...current.youtube, ...((patch as any).youtube || {}) },
    overlay: { ...(current as any).overlay, ...((patch as any).overlay || {}) },
    auth: { ...(current as any).auth, ...((patch as any).auth || {}) }
  }
  s.set('settings', next)
  return next
}

