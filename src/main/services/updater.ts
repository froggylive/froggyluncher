import { app, shell } from 'electron'
import { createHash } from 'crypto'
import { createWriteStream, existsSync, mkdirSync, readFileSync } from 'fs'
import { join, basename } from 'path'
import { pipeline } from 'stream/promises'
import { Readable } from 'stream'

export interface UpdateInfo {
  updateAvailable: boolean
  current: string
  latest: null | {
    version: string
    title: string
    notes: string
    screenshot_urls: string[]
    download_url: string
    sha256?: string | null
    size_bytes?: number | null
    mandatory?: boolean
    published_at?: string
    channel?: string
  }
}

function getBase() {
  return (process.env.FROGGY_WEBSITE_URL || 'https://luncher.itsfroggy.com').trim().replace(/\/$/, '')
}

export async function checkForUpdates(): Promise<UpdateInfo> {
  const base = getBase()
  const current = app.getVersion()
  const res = await fetch(`${base}/api/updates/latest?channel=stable&current=${encodeURIComponent(current)}`)
  if (!res.ok) throw new Error(`Update check failed (${res.status})`)
  return await res.json() as UpdateInfo
}

export async function downloadUpdate(downloadUrl: string, sha256?: string | null, onProgress?: (p: { percent: number; downloaded: number; total: number }) => void) {
  const res = await fetch(downloadUrl)
  if (!res.ok || !res.body) throw new Error(`Download failed (${res.status})`)
  const total = Number(res.headers.get('content-length') || 0)
  const dir = join(app.getPath('temp'), 'froggy-updates')
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  const name = basename(new URL(downloadUrl).pathname) || `FROGGY-Setup-update.exe`
  const dest = join(dir, name)
  const file = createWriteStream(dest)
  let downloaded = 0
  const reader = (res.body as any).getReader ? null : null
  // Node fetch body is a web stream in newer Node; support both
  if ((res.body as any)[Symbol.asyncIterator]) {
    const hash = createHash('sha256')
    for await (const chunk of res.body as any as AsyncIterable<Uint8Array>) {
      const buf = Buffer.from(chunk)
      hash.update(buf)
      file.write(buf)
      downloaded += buf.length
      onProgress?.({ percent: total ? Math.round(downloaded / total * 100) : 0, downloaded, total })
    }
    file.end()
    await new Promise<void>((r, rej) => file.on('finish', () => r()).on('error', rej))
    const digest = hash.digest('hex')
    if (sha256 && digest.toLowerCase() !== sha256.toLowerCase()) throw new Error('Update SHA256 verification failed.')
    return { path: dest, sha256: digest, size: downloaded }
  } else {
    await pipeline(Readable.fromWeb(res.body as any), file)
    const buf = readFileSync(dest)
    const digest = createHash('sha256').update(buf).digest('hex')
    if (sha256 && digest.toLowerCase() !== sha256.toLowerCase()) throw new Error('Update SHA256 verification failed.')
    return { path: dest, sha256: digest, size: buf.length }
  }
}

export async function installUpdate(filePath: string) {
  const err = await shell.openPath(filePath)
  if (err) throw new Error(err)
  // quit app so installer can replace files
  setTimeout(() => app.quit(), 1500)
  return { ok: true }
}
