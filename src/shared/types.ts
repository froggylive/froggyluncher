export type ThemeMode = 'dark' | 'light' | 'system'
export type AccentColor = 'FROGGY-green' | 'emerald' | 'sky' | 'violet' | 'rose' | 'amber'

export interface AppSettings {
  appearance: {
    theme: ThemeMode
    accent: AccentColor
    backgroundMode: 'image' | 'custom-image' | 'animated-gradient' | 'video'
    customBackgroundPath: string | null
    reduceMotion: boolean
    uiScale: number
    showParticles: boolean
  }
  general: {
    language: string
    closeToTray: boolean
    openOnStartup: boolean
    confirmBeforeLaunch: boolean
  }
  minecraft: {
    defaultMinRamMb: number
    defaultMaxRamMb: number
    defaultResolutionWidth: number
    defaultResolutionHeight: number
    fullscreen: boolean
    javaPath: string | null
    jvmArgs: string
    gameDirectory: string | null
    showConsoleOnLaunch: boolean
    autoInstallJava: boolean
    language: string
  }
  downloads: {
    maxConcurrent: number
    verifyFiles: boolean
    retryCount: number
  }
  privacy: {
    telemetry: false
    crashReportsLocalOnly: boolean
  }
  music: {
    uiSounds: boolean
    loadingMusic: boolean
    volume: number
  }
  youtube: {
    apiKey: string | null
    clientId: string | null
    connectedAccountName: string | null
    connectedAccountEmail: string | null
  }
  overlay: {
    enabled: boolean
    hotkey: string
    compact: boolean
    showFps: boolean
    showPerformance: boolean
    showMusic: boolean
    showDiscord: boolean
    showNotifications: boolean
    showStats: boolean
  }
  auth: {
    // Developer-configured only (env/config). Not user-editable in UI.
    microsoftClientId: string | null
    froggyWebsiteUrl: string | null
  }
}

export interface PlayerProfile {
  id: string
  name: string
  type: 'microsoft' | 'offline'
  uuid?: string
  skinUrl?: string
  avatarUrl?: string
  lastUsedAt: number
}

export interface FroggyAccount {
  connected: boolean
  profileName: string | null
  email: string | null
  avatarUrl: string | null
  discordUsername: string | null
  discordId: string | null
  discordAvatarUrl: string | null
  websiteUrl: string | null
}

export type LoaderType = 'vanilla' | 'fabric' | 'forge' | 'neoforge' | 'quilt' | 'optifine'

export interface GameInstance {
  id: string
  name: string
  minecraftVersion: string
  loader: LoaderType
  loaderVersion?: string
  gameDirectory: string
  createdAt: number
  lastPlayedAt?: number
  icon?: string
  minRamMb?: number
  maxRamMb?: number
  jvmArgs?: string
  javaPath?: string
  resolutionWidth?: number
  resolutionHeight?: number
  fullscreen?: boolean
  notes?: string
  // Install/launch state (persisted)
  installedVersionId?: string
  lastLaunchAt?: number
  lastExitCode?: number | null
}

export interface MinecraftVersionManifestV2 {
  latest: { release: string; snapshot: string }
  versions: Array<{
    id: string
    type: 'release' | 'snapshot' | 'old_beta' | 'old_alpha'
    url: string
    time: string
    releaseTime: string
    sha1: string
    complianceLevel: number
  }>
}

export interface DownloadTask {
  id: string
  name: string
  url: string
  destination: string
  status: 'queued' | 'downloading' | 'completed' | 'failed' | 'cancelled' | 'paused' | 'verifying'
  bytesDownloaded: number
  totalBytes: number | null
  speedBps: number
  error?: string
  createdAt: number
  updatedAt: number
  category: 'minecraft' | 'java' | 'mod' | 'modpack' | 'resourcepack' | 'shader' | 'update' | 'other'
  sha1?: string
}

export interface DownloadSummary {
  tasks: DownloadTask[]
  activeCount: number
  queuedCount: number
  completedCount: number
  failedCount: number
  totalBytes: number
  downloadedBytes: number
  speedBps: number
}

export interface InstallProgress {
  instanceId: string
  versionId: string
  stage: 'idle' | 'resolving' | 'downloading' | 'verifying' | 'extracting' | 'finalizing' | 'completed' | 'failed' | 'cancelled'
  message: string
  percent: number
  currentFile?: string
  download?: DownloadSummary
  error?: string
}

export interface LaunchStatus {
  instanceId: string
  state: 'preparing' | 'java' | 'launching' | 'running' | 'exited' | 'crashed' | 'error'
  message: string
  pid?: number
  startedAt?: number
  exitedAt?: number
  exitCode?: number | null
  logFile?: string
}

export interface JavaInstallation {
  path: string
  version: string
  major: number
  vendor?: string
  arch?: string
  source: 'system' | 'managed' | 'user'
}

export interface LaunchPlan {
  instanceId: string
  accountId: string
  javaPath: string
  gameDirectory: string
  versionId: string
  classpath: string[]
  mainClass: string
  gameArgs: string[]
  jvmArgs: string[]
  env?: Record<string, string>
}

export interface DiagnosticResult {
  ok: boolean
  checks: Array<{
    id: string
    label: string
    status: 'ok' | 'warn' | 'error'
    message: string
    detail?: string
  }>
}

export interface DiscordRpcButton { label: string; url: string; enabled: boolean }
export interface DiscordRpcConfig {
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
  buttons: DiscordRpcButton[]
  presetId: string
}
export interface DiscordRpcPreset { id: string; name: string; config: DiscordRpcConfig; builtIn?: boolean }

export interface NewsItem {
  id: string
  title: string
  summary: string
  url: string
  date?: string
  source: string
}

export interface AppBootstrap {
  settings: AppSettings
  profiles: PlayerProfile[]
  instances: GameInstance[]
  activeProfileId: string | null
  activeInstanceId: string | null
  defaultGameDir: string
  appVersion: string
  platform: NodeJS.Platform
}

export const DEFAULT_SETTINGS: AppSettings = {
  appearance: {
    theme: 'dark',
    accent: 'FROGGY-green',
    backgroundMode: 'animated-gradient',
    customBackgroundPath: null,
    reduceMotion: false,
    uiScale: 100,
    showParticles: true
  },
  general: {
    language: 'en',
    closeToTray: false,
    openOnStartup: false,
    confirmBeforeLaunch: false
  },
  minecraft: {
    defaultMinRamMb: 1024,
    defaultMaxRamMb: 4096,
    defaultResolutionWidth: 1280,
    defaultResolutionHeight: 720,
    fullscreen: false,
    javaPath: null,
    jvmArgs: '-XX:+UseG1GC -XX:+UnlockExperimentalVMOptions',
    gameDirectory: null,
    showConsoleOnLaunch: false,
    autoInstallJava: true,
    language: 'en_us'
  },
  downloads: {
    maxConcurrent: 3,
    verifyFiles: true,
    retryCount: 3
  },
  privacy: {
    telemetry: false,
    crashReportsLocalOnly: true
  },
  music: {
    uiSounds: false,
    loadingMusic: false,
    volume: 60
  },
  youtube: {
    apiKey: null,
    clientId: null,
    connectedAccountName: null,
    connectedAccountEmail: null
  },
  overlay: {
    enabled: true,
    hotkey: 'RightShift',
    compact: false,
    showFps: true,
    showPerformance: true,
    showMusic: true,
    showDiscord: true,
    showNotifications: true,
    showStats: true
  },
  auth: {
    microsoftClientId: null,
    froggyWebsiteUrl: null
  }
}

