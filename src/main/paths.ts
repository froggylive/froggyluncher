import { app } from 'electron'
import { join } from 'path'
import { existsSync, mkdirSync } from 'fs'

export function getAppDataDir(): string {
  return join(app.getPath('appData'), 'FROGGY')
}

export function getDefaultGameDir(): string {
  return join(getAppDataDir(), 'minecraft')
}

export function getInstancesDir(): string {
  return join(getAppDataDir(), 'instances')
}

export function getJavaDir(): string {
  return join(getAppDataDir(), 'java')
}

export function getDownloadsDir(): string {
  return join(getAppDataDir(), 'downloads')
}

export function getLogsDir(): string {
  return join(getAppDataDir(), 'logs')
}

export function ensureAppDirs(): void {
  for (const dir of [getAppDataDir(), getDefaultGameDir(), getInstancesDir(), getJavaDir(), getDownloadsDir(), getLogsDir()]) {
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  }
}

