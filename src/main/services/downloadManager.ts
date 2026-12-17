import { createHash } from 'crypto'
import { createReadStream, createWriteStream, existsSync, mkdirSync, renameSync, rmSync, statSync } from 'fs'
import { dirname } from 'path'
import { pipeline } from 'stream/promises'
import { Transform } from 'stream'
import { randomUUID } from 'crypto'
import type { DownloadSummary, DownloadTask } from '../../shared/types'

export interface DownloadRequest {
  url: string
  destination: string
  name?: string
  sha1?: string
  sha256?: string
  category?: DownloadTask['category']
  size?: number
}

type TaskInternal = DownloadTask & { controller?: AbortController; retries: number; maxRetries: number; sha256?: string }

export class DownloadManager {
  private tasks = new Map<string, TaskInternal>()
  private queue: string[] = []
  private active = 0
  private concurrency = 3
  private listeners = new Set<(summary: DownloadSummary) => void>()

  setConcurrency(n: number) {
    this.concurrency = Math.max(1, Math.min(8, Math.floor(n || 3)))
    this.pump()
  }

  onChange(fn: (summary: DownloadSummary) => void) {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  private emit() {
    const summary = this.getSummary()
    for (const fn of this.listeners) fn(summary)
  }

  getSummary(): DownloadSummary {
    const tasks = Array.from(this.tasks.values()).map(({ controller, retries, maxRetries, ...t }) => t)
    const active = tasks.filter((t) => t.status === 'downloading' || t.status === 'verifying')
    const queued = tasks.filter((t) => t.status === 'queued')
    const completed = tasks.filter((t) => t.status === 'completed')
    const failed = tasks.filter((t) => t.status === 'failed')
    const totalBytes = tasks.reduce((a, t) => a + (t.totalBytes || 0), 0)
    const downloadedBytes = tasks.reduce((a, t) => a + t.bytesDownloaded, 0)
    const speedBps = active.reduce((a, t) => a + t.speedBps, 0)
    return { tasks, activeCount: active.length, queuedCount: queued.length, completedCount: completed.length, failedCount: failed.length, totalBytes, downloadedBytes, speedBps }
  }

  getTask(id: string) {
    const t = this.tasks.get(id)
    if (!t) return null
    const { controller, retries, maxRetries, ...rest } = t
    return rest
  }

  cancel(id: string) {
    const t = this.tasks.get(id)
    if (!t) return
    if (t.status === 'completed' || t.status === 'cancelled') return
    t.controller?.abort()
    t.status = 'cancelled'
    t.updatedAt = Date.now()
    t.speedBps = 0
    this.queue = this.queue.filter((x) => x !== id)
    this.emit()
    this.pump()
  }

  cancelAll() {
    for (const id of this.tasks.keys()) this.cancel(id)
  }

  clearFinished() {
    for (const [id, t] of this.tasks.entries()) {
      if (['completed', 'failed', 'cancelled'].includes(t.status)) this.tasks.delete(id)
    }
    this.emit()
  }

  async enqueueMany(requests: DownloadRequest[], opts?: { maxRetries?: number }): Promise<DownloadTask[]> {
    const created: DownloadTask[] = []
    for (const req of requests) {
      created.push(this.enqueue(req, opts))
    }
    this.pump()
    return created
  }

  enqueue(req: DownloadRequest, opts?: { maxRetries?: number }): DownloadTask {
    // Deduplicate by destination+url when already queued/active
    for (const t of this.tasks.values()) {
      if (t.url === req.url && t.destination === req.destination && ['queued', 'downloading', 'verifying'].includes(t.status)) {
        const { controller, retries, maxRetries, ...rest } = t
        return rest
      }
    }
    const id = randomUUID()
    const task: TaskInternal = {
      id,
      name: req.name || req.url.split('/').pop() || 'download',
      url: req.url,
      destination: req.destination,
      status: 'queued',
      bytesDownloaded: 0,
      totalBytes: req.size ?? null,
      speedBps: 0,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      category: req.category || 'other',
      sha1: req.sha1,
      sha256: req.sha256,
      retries: 0,
      maxRetries: opts?.maxRetries ?? 2
    }
    this.tasks.set(id, task)
    this.queue.push(id)
    this.emit()
    this.pump()
    return this.getTask(id)!
  }

  async waitForAll(ids: string[]): Promise<void> {
    if (ids.length === 0) return
    await new Promise<void>((resolve, reject) => {
      const check = () => {
        const tasks = ids.map((id) => this.tasks.get(id)).filter(Boolean) as TaskInternal[]
        if (tasks.some((t) => t.status === 'failed' || t.status === 'cancelled')) {
          const bad = tasks.find((t) => t.status === 'failed' || t.status === 'cancelled')
          cleanup()
          reject(new Error(bad?.error || `Download ${bad?.status || 'failed'}: ${bad?.name || 'unknown'}`))
          return
        }
        if (tasks.every((t) => t.status === 'completed')) {
          cleanup()
          resolve()
        }
      }
      const handler = () => check()
      const cleanup = () => { this.listeners.delete(handler) }
      this.listeners.add(handler)
      check()
    })
  }

  private pump() {
    while (this.active < this.concurrency && this.queue.length > 0) {
      const id = this.queue.shift()
      if (!id) break
      const task = this.tasks.get(id)
      if (!task || task.status !== 'queued') continue
      this.active++
      void this.runTask(task).finally(() => {
        this.active--
        this.pump()
      })
    }
  }

  private async runTask(task: TaskInternal) {
    const dir = dirname(task.destination)
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true })

    // If file exists and hash matches, mark completed.
    if ((task.sha1 || task.sha256) && existsSync(task.destination)) {
      try {
        const ok = task.sha256 ? await verifyHash(task.destination, task.sha256, 'sha256') : await verifySha1(task.destination, task.sha1!)
        if (ok) {
          task.status = 'completed'
          task.bytesDownloaded = statSync(task.destination).size
          task.totalBytes = task.bytesDownloaded
          task.updatedAt = Date.now()
          task.speedBps = 0
          this.emit()
          return
        }
        try { rmSync(task.destination, { force: true }) } catch {}
      } catch { /* re-download */ }
    }

    task.status = 'downloading'
    task.updatedAt = Date.now()
    task.error = undefined
    task.speedBps = 0
    this.emit()

    const controller = new AbortController()
    task.controller = controller
    const tmp = `${task.destination}.part`
    let lastEmit = Date.now()
    let lastBytes = 0

    try {
      const res = await fetch(task.url, {
        signal: controller.signal,
        headers: { 'User-Agent': 'FROGGY-Launcher/0.1' }
      })
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${task.url}`)
      const total = Number(res.headers.get('content-length') || 0) || task.totalBytes || null
      task.totalBytes = total
      if (!res.body) throw new Error('No response body')

      await pipeline(
        res.body as any,
        new Transform({
          transform: (chunk, _enc, cb) => {
            task.bytesDownloaded += chunk.length
            const now = Date.now()
            const dt = now - lastEmit
            if (dt >= 250) {
              task.speedBps = Math.round(((task.bytesDownloaded - lastBytes) / dt) * 1000)
              lastBytes = task.bytesDownloaded
              lastEmit = now
              task.updatedAt = now
              this.emit()
            }
            cb(null, chunk)
          }
        }),
        createWriteStream(tmp)
      )

      task.status = 'verifying'
      task.updatedAt = Date.now()
      task.speedBps = 0
      this.emit()

      if (task.sha256) {
        const ok = await verifyHash(tmp, task.sha256, 'sha256')
        if (!ok) throw new Error(`SHA256 verification failed for ${task.name}`)
      } else if (task.sha1) {
        const ok = await verifySha1(tmp, task.sha1)
        if (!ok) throw new Error(`SHA1 verification failed for ${task.name}`)
      }

      // Atomic-ish replace
      if (existsSync(task.destination)) rmSync(task.destination, { force: true })
      renameSync(tmp, task.destination)

      task.status = 'completed'
      task.updatedAt = Date.now()
      task.bytesDownloaded = statSync(task.destination).size
      task.totalBytes = task.totalBytes || task.bytesDownloaded
      task.speedBps = 0
      this.emit()
    } catch (err: any) {
      try { if (existsSync(tmp)) rmSync(tmp, { force: true }) } catch {}
      if (controller.signal.aborted) {
        task.status = 'cancelled'
        task.error = 'Cancelled'
      } else if (task.retries < task.maxRetries) {
        task.retries++
        task.status = 'queued'
        task.error = `Retry ${task.retries}/${task.maxRetries}: ${err?.message || String(err)}`
        task.speedBps = 0
        this.queue.push(task.id)
        this.emit()
        return
      } else {
        task.status = 'failed'
        task.error = err?.message || String(err)
      }
      task.updatedAt = Date.now()
      task.speedBps = 0
      this.emit()
    }
  }
}

export async function verifySha1(filePath: string, expected: string): Promise<boolean> {
  return verifyHash(filePath, expected, 'sha1')
}

export async function verifyHash(filePath: string, expected: string, algo: 'sha1' | 'sha256'): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const hash = createHash(algo)
    const s = createReadStream(filePath)
    s.on('data', (chunk) => hash.update(chunk))
    s.on('error', reject)
    s.on('end', () => resolve(hash.digest('hex').toLowerCase() === expected.toLowerCase()))
  })
}

