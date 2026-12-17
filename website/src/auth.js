import bcrypt from 'bcryptjs'
import crypto from 'crypto'
import { nanoid } from 'nanoid'
import { db, nowIso, plusDaysIso, plusMinutesIso } from './db.js'

const SESSION_DAYS = 14

export function hashPassword(password) { return bcrypt.hashSync(password, 12) }
export function verifyPassword(password, hash) { return bcrypt.compareSync(password, hash) }

export function createUser({ email, password, displayName }) {
  const id = nanoid()
  const now = nowIso()
  const role = db.prepare('SELECT COUNT(*) as c FROM users').get().c === 0 ? 'admin' : 'user'
  db.prepare(`INSERT INTO users (id,email,password_hash,display_name,role,created_at,updated_at) VALUES (?,?,?,?,?,?,?)`)
    .run(id, email.toLowerCase().trim(), hashPassword(password), displayName.trim(), role, now, now)
  return getUserById(id)
}

export function getUserByEmail(email) {
  return db.prepare('SELECT * FROM users WHERE email = ?').get(email.toLowerCase().trim())
}
export function getUserById(id) {
  return db.prepare('SELECT * FROM users WHERE id = ?').get(id)
}
export function getUserPublic(id) {
  const u = getUserById(id)
  if (!u) return null
  const d = db.prepare('SELECT discord_id, discord_username, discord_avatar, linked_at FROM discord_accounts WHERE user_id=?').get(id)
  return {
    id: u.id, email: u.email, displayName: u.display_name, role: u.role, createdAt: u.created_at,
    discord: d ? { id: d.discord_id, username: d.discord_username, avatar: d.discord_avatar, linkedAt: d.linked_at } : null
  }
}
export function updateProfile(userId, { displayName }) {
  db.prepare('UPDATE users SET display_name=?, updated_at=? WHERE id=?').run(displayName.trim(), nowIso(), userId)
  return getUserPublic(userId)
}

export function createSessionToken(userId) {
  const token = crypto.randomBytes(32).toString('hex')
  db.prepare('INSERT INTO launcher_sessions (token,user_id,created_at,expires_at,revoked_at) VALUES (?,?,?,?,NULL)')
    .run(token, userId, nowIso(), plusDaysIso(SESSION_DAYS))
  return { token, expiresAt: plusDaysIso(SESSION_DAYS) }
}
export function getSessionUser(token) {
  const row = db.prepare(`SELECT s.*, u.id as uid FROM launcher_sessions s JOIN users u ON u.id=s.user_id WHERE s.token=?`).get(token)
  if (!row) return null
  if (row.revoked_at) return null
  if (new Date(row.expires_at).getTime() < Date.now()) return null
  return getUserPublic(row.user_id)
}
export function revokeSessionToken(token) {
  db.prepare('UPDATE launcher_sessions SET revoked_at=? WHERE token=?').run(nowIso(), token)
}

export function createLauncherLinkCode(userId) {
  const code = nanoid(24)
  db.prepare('INSERT INTO launcher_link_codes (code,user_id,expires_at,used_at) VALUES (?,?,?,NULL)').run(code, userId, plusMinutesIso(10))
  return { code, expiresInMinutes: 10 }
}
export function exchangeLauncherLinkCode(code) {
  const row = db.prepare('SELECT * FROM launcher_link_codes WHERE code=?').get(code)
  if (!row) return null
  if (row.used_at) return null
  if (new Date(row.expires_at).getTime() < Date.now()) return null
  db.prepare('UPDATE launcher_link_codes SET used_at=? WHERE code=?').run(nowIso(), code)
  const session = createSessionToken(row.user_id)
  return { ...session, user: getUserPublic(row.user_id) }
}

export function createOAuthState(kind, userId=null) {
  const state = crypto.randomBytes(16).toString('hex')
  db.prepare('INSERT INTO oauth_states (state,user_id,kind,created_at,expires_at) VALUES (?,?,?,?,?)')
    .run(state, userId, kind, nowIso(), plusMinutesIso(10))
  return state
}
export function consumeOAuthState(state, kind) {
  const row = db.prepare('SELECT * FROM oauth_states WHERE state=? AND kind=?').get(state, kind)
  if (!row) return null
  db.prepare('DELETE FROM oauth_states WHERE state=?').run(state)
  if (new Date(row.expires_at).getTime() < Date.now()) return null
  return row
}
