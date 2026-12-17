#!/usr/bin/env node
/**
 * Publish a FROGGY launcher update from your PC.
 *
 * Usage:
 *   $env:FROGGY_WEBSITE_URL="https://luncher.itsfroggy.com"
 *   $env:FROGGY_UPDATE_API_KEY="your-server-api-key"
 *   node scripts/publish-update.mjs --version 1.0.1 --file ".\release\FROGGY-Setup-1.0.1.exe" --title "FROGGY 1.0.1" --notes "Bug fixes" --screenshots "https://.../1.png,https://.../2.png"
 */
import fs from 'fs'
import path from 'path'
import crypto from 'crypto'

function arg(name) {
  const i = process.argv.indexOf(`--${name}`)
  return i >= 0 ? process.argv[i + 1] : undefined
}

const website = (process.env.FROGGY_WEBSITE_URL || 'https://luncher.itsfroggy.com').replace(/\/$/, '')
const apiKey = process.env.FROGGY_UPDATE_API_KEY || process.env.UPDATE_API_KEY
const version = arg('version')
const file = arg('file')
const title = arg('title') || `FROGGY ${version || ''}`.trim()
const notes = arg('notes') || ''
const channel = arg('channel') || 'stable'
const mandatory = arg('mandatory') === 'true'
const screenshots = (arg('screenshots') || '').split(',').map(s => s.trim()).filter(Boolean)

if (!apiKey) { console.error('Missing FROGGY_UPDATE_API_KEY'); process.exit(1) }
if (!version) { console.error('Missing --version'); process.exit(1) }
if (!file) { console.error('Missing --file'); process.exit(1) }

const buf = fs.readFileSync(file)
const sha256 = crypto.createHash('sha256').update(buf).digest('hex')
const name = path.basename(file)

console.log(`Uploading ${name} (${buf.length} bytes)...`)
const up = await fetch(`${website}/api/updates/upload?name=${encodeURIComponent(name)}`, {
  method: 'POST',
  headers: { 'x-froggy-api-key': apiKey, 'content-type': 'application/octet-stream' },
  body: buf
})
const upJson = await up.json().catch(() => ({}))
if (!up.ok) { console.error('Upload failed:', up.status, upJson); process.exit(1) }
console.log('Uploaded:', upJson.downloadUrl)

console.log('Publishing release metadata...')
const pub = await fetch(`${website}/api/updates/publish`, {
  method: 'POST',
  headers: { 'x-froggy-api-key': apiKey, 'content-type': 'application/json' },
  body: JSON.stringify({ version, title, notes, channel, mandatory, screenshotUrls: screenshots, downloadUrl: upJson.downloadUrl, sha256, sizeBytes: buf.length })
})
const pubJson = await pub.json().catch(() => ({}))
if (!pub.ok) { console.error('Publish failed:', pub.status, pubJson); process.exit(1) }
console.log('Published:', pubJson.release?.version)
console.log('Done. Launcher will see this update from /api/updates/latest.')