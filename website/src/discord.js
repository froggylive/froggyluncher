import { db, nowIso } from './db.js'

const API = 'https://discord.com/api/v10'
const AUTHORIZE = 'https://discord.com/oauth2/authorize'
const TOKEN = 'https://discord.com/api/oauth2/token'

function env(name) { return (process.env[name] || '').trim() }

export function discordConfigured() {
  return !!(env('DISCORD_CLIENT_ID') && env('DISCORD_CLIENT_SECRET') && env('DISCORD_REDIRECT_URI'))
}

export function getDiscordAuthorizeUrl(state) {
  const clientId = env('DISCORD_CLIENT_ID')
  const redirectUri = env('DISCORD_REDIRECT_URI')
  if (!clientId || !redirectUri) throw new Error('Discord OAuth is not configured (missing DISCORD_CLIENT_ID/DISCORD_REDIRECT_URI).')
  const url = new URL(AUTHORIZE)
  url.searchParams.set('client_id', clientId)
  url.searchParams.set('redirect_uri', redirectUri)
  url.searchParams.set('response_type', 'code')
  url.searchParams.set('scope', 'identify')
  url.searchParams.set('state', state)
  url.searchParams.set('prompt', 'consent')
  return url.toString()
}

export async function exchangeDiscordCode(code) {
  const clientId = env('DISCORD_CLIENT_ID')
  const clientSecret = env('DISCORD_CLIENT_SECRET')
  const redirectUri = env('DISCORD_REDIRECT_URI')
  if (!clientId || !clientSecret || !redirectUri) throw new Error('Discord OAuth is not configured.')
  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    grant_type: 'authorization_code',
    code,
    redirect_uri: redirectUri
  })
  const res = await fetch(TOKEN, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body })
  const json = await res.json().catch(()=>({}))
  if (!res.ok) throw new Error(json.error_description || json.error || `Discord token exchange failed (${res.status})`)
  return json
}

export async function fetchDiscordUser(accessToken) {
  const res = await fetch(`${API}/users/@me`, { headers: { Authorization: `Bearer ${accessToken}` } })
  const json = await res.json().catch(()=>({}))
  if (!res.ok) throw new Error(json.message || `Discord user fetch failed (${res.status})`)
  return json
}

export function avatarUrl(user) {
  if (!user?.id) return null
  if (user.avatar) {
    const ext = user.avatar.startsWith('a_') ? 'gif' : 'png'
    return `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.${ext}?size=128`
  }
  const idx = Number((BigInt(user.id) >> 22n) % 6n)
  return `https://cdn.discordapp.com/embed/avatars/${idx}.png`
}

export function linkDiscordToUser(userId, discordUser) {
  const now = nowIso()
  const existing = db.prepare('SELECT user_id FROM discord_accounts WHERE discord_id=?').get(discordUser.id)
  if (existing && existing.user_id !== userId) {
    throw new Error('This Discord account is already linked to another FROGGY account.')
  }
  db.prepare(`
    INSERT INTO discord_accounts (user_id, discord_id, discord_username, discord_avatar, access_token_enc, refresh_token_enc, linked_at, updated_at)
    VALUES (?,?,?,?,NULL,NULL,?,?)
    ON CONFLICT(user_id) DO UPDATE SET discord_id=excluded.discord_id, discord_username=excluded.discord_username, discord_avatar=excluded.discord_avatar, updated_at=excluded.updated_at
  `).run(userId, discordUser.id, discordUser.global_name || discordUser.username, avatarUrl(discordUser), now, now)
}

export function unlinkDiscord(userId) {
  db.prepare('DELETE FROM discord_accounts WHERE user_id=?').run(userId)
}
