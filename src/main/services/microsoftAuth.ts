import { safeStorage } from 'electron'
import { getStore } from '../store'
import { randomUUID } from 'crypto'

const SCOPE = 'XboxLive.signin offline_access openid profile'

type DeviceCodeResponse = { device_code: string; user_code: string; verification_uri: string; expires_in: number; interval: number; message?: string }
type TokenResponse = { access_token: string; refresh_token?: string; expires_in: number; token_type: string }

function encodeToken(data: any): string {
  const json = JSON.stringify(data)
  if (safeStorage.isEncryptionAvailable()) return safeStorage.encryptString(json).toString('base64')
  return Buffer.from(json, 'utf-8').toString('base64')
}
function decodeToken(value: string): any {
  const buf = Buffer.from(value, 'base64')
  if (safeStorage.isEncryptionAvailable()) return JSON.parse(safeStorage.decryptString(buf))
  return JSON.parse(buf.toString('utf-8'))
}

function getMicrosoftClientId(): string {
  // Developer-configured only. Never ask end users for this.
  const env = (process.env.FROGGY_MS_CLIENT_ID || '').trim()
  if (env) return env
  const store = getStore()
  const cfg = ((store.get('settings') as any)?.auth?.microsoftClientId || '').trim()
  if (cfg) return cfg
  throw new Error('Microsoft sign-in is not configured by the developer. Set the FROGGY_MS_CLIENT_ID environment variable (Azure Application Client ID) and restart FROGGY. See README for setup.')
}

async function postForm(url: string, body: Record<string, string>) {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(body) })
  const text = await res.text()
  let json: any = {}
  try { json = JSON.parse(text) } catch {}
  if (!res.ok) throw new Error(json.error_description || json.error || `HTTP ${res.status}`)
  return json
}

async function postJson(url: string, body: any, token?: string) {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), 'x-xbl-contract-version': '2' }, body: JSON.stringify(body) })
  const json = await res.json().catch(()=> ({}))
  if (!res.ok) throw new Error(json.error_description || json.error || `HTTP ${res.status}`)
  return json
}

export async function startMicrosoftDeviceCode() {
  const clientId = getMicrosoftClientId()
  const data = await postForm('https://login.microsoftonline.com/consumers/oauth2/v2.0/devicecode', { client_id: clientId, scope: SCOPE }) as DeviceCodeResponse
  return { ...data, clientId }
}

export async function completeMicrosoftDeviceCode(clientId: string, deviceCode: string, interval: number, expiresIn: number) {
  const started = Date.now()
  let wait = Math.max(1, interval)
  while (Date.now() - started < expiresIn * 1000) {
    await new Promise(r => setTimeout(r, wait * 1000))
    const res = await fetch('https://login.microsoftonline.com/consumers/oauth2/v2.0/token', {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:device_code', client_id: clientId, device_code: deviceCode })
    })
    const json = await res.json().catch(()=>({}))
    if (res.ok) return json as TokenResponse
    if (json.error === 'authorization_pending') continue
    if (json.error === 'slow_down') { wait += 5; continue }
    if (json.error === 'expired_token') throw new Error('Microsoft sign-in code expired. Please try again.')
    if (json.error === 'authorization_declined') throw new Error('Microsoft sign-in was cancelled.')
    throw new Error(json.error_description || json.error || 'Microsoft login failed')
  }
  throw new Error('Microsoft sign-in timed out. Please try again.')
}

export async function microsoftToMinecraftProfile(msToken: TokenResponse) {
  // XBL
  const xbl = await postJson('https://user.auth.xboxlive.com/user/authenticate', {
    Properties: { AuthMethod: 'RPS', SiteName: 'user.auth.xboxlive.com', RpsTicket: `d=${msToken.access_token}` },
    RelyingParty: 'http://auth.xboxlive.com', TokenType: 'JWT'
  })
  // XSTS
  const xsts = await postJson('https://xsts.auth.xboxlive.com/xsts/authorize', {
    Properties: { SandboxId: 'RETAIL', UserTokens: [xbl.Token] },
    RelyingParty: 'rp://api.minecraftservices.com/', TokenType: 'JWT'
  })
  const uhs = xsts.DisplayClaims?.xui?.[0]?.uhs
  // Minecraft services
  const mc = await postJson('https://api.minecraftservices.com/authentication/login_with_xbox', { identityToken: `XBL3.0 x=${uhs};${xsts.Token}` })
  // Ownership check
  const ent = await fetch('https://api.minecraftservices.com/entitlements/mcstore', { headers: { Authorization: `Bearer ${mc.access_token}` } })
  const entJson = await ent.json().catch(()=>({}))
  const hasMinecraft = Array.isArray(entJson.items) && entJson.items.length > 0
  // Profile
  let profile: any = null
  if (hasMinecraft) {
    const p = await fetch('https://api.minecraftservices.com/minecraft/profile', { headers: { Authorization: `Bearer ${mc.access_token}` } })
    if (p.ok) profile = await p.json()
  }
  return { hasMinecraft, profile, mcAccessToken: mc.access_token, msRefreshToken: msToken.refresh_token || null }
}

export async function saveMicrosoftAccount(clientId: string, result: any) {
  const store = getStore()
  const profiles = store.get('profiles')
  // Update existing MS profile by uuid if present
  const uuid = result.profile?.id
  const existingIdx = uuid ? profiles.findIndex((p: any) => p.type === 'microsoft' && p.uuid === uuid) : -1
  const profile = {
    id: existingIdx >= 0 ? profiles[existingIdx].id : randomUUID(),
    name: result.profile?.name || 'Microsoft Account',
    type: 'microsoft' as const,
    uuid: result.profile?.id,
    lastUsedAt: Date.now(),
    skinUrl: result.profile?.skins?.[0]?.url
  }
  if (existingIdx >= 0) profiles[existingIdx] = { ...profiles[existingIdx], ...profile }
  else profiles.push(profile)
  store.set('profiles', profiles)
  store.set('activeProfileId', profile.id)
  const secrets = (store.get as any)('secrets') || {}
  secrets[profile.id] = encodeToken({ clientId, msRefreshToken: result.msRefreshToken, mcAccessToken: result.mcAccessToken, hasMinecraft: result.hasMinecraft })
  ;(store.set as any)('secrets', secrets)
  return profile
}
