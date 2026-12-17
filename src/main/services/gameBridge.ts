import http from 'http'
import { getStore } from '../store'

export type GameBridgeStatus = {
  connected: boolean
  lastSeenAt: number | null
  modVersion?: string
  mcVersion?: string
  playerName?: string
  worldName?: string
  serverName?: string
  dimension?: string
  biome?: string
  fps?: number
  x?: number
  y?: number
  z?: number
  health?: number
  food?: number
  sessionSeconds?: number
  fullbright?: boolean
}

let server: http.Server | null = null
let status: GameBridgeStatus = { connected: false, lastSeenAt: null }
let commandQueue: any[] = []

export function getGameBridgeStatus() {
  // mark disconnected if stale
  if (status.lastSeenAt && Date.now() - status.lastSeenAt > 5000) {
    status.connected = false
  }
  return { ...status, queuedCommands: commandQueue.length }
}

export function queueGameBridgeCommand(cmd: any) {
  commandQueue.push(cmd)
  if (commandQueue.length > 50) commandQueue = commandQueue.slice(-50)
}

export function startGameBridge(port = 32145) {
  if (server) return
  server = http.createServer((req, res) => {
    const url = req.url || '/'
    res.setHeader('Access-Control-Allow-Origin', 'http://127.0.0.1')
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
    if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return }

    if (req.method === 'GET' && url === '/status') {
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(getGameBridgeStatus()))
      return
    }

    if (req.method === 'POST' && url === '/heartbeat') {
      let body = ''
      req.on('data', (c) => { body += c.toString('utf-8'); if (body.length > 100000) req.destroy() })
      req.on('end', () => {
        try {
          const data = JSON.parse(body || '{}')
          status = { ...status, ...data, connected: true, lastSeenAt: Date.now() }
        } catch {}
        const cmds = commandQueue.slice()
        commandQueue = []
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ ok: true, commands: cmds }))
      })
      return
    }

    if (req.method === 'POST' && url === '/command') {
      let body = ''
      req.on('data', (c) => { body += c.toString('utf-8') })
      req.on('end', () => {
        try { const data = JSON.parse(body || '{}'); queueGameBridgeCommand(data) } catch {}
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ ok: true }))
      })
      return
    }

    res.writeHead(404); res.end('not found')
  })
  server.listen(port, '127.0.0.1')
}

export function stopGameBridge() {
  try { server?.close() } catch {}
  server = null
}
