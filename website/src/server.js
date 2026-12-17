import 'dotenv/config'
import express from 'express'
import session from 'express-session'
import { SqliteSessionStore } from './sessionStore.js'
import helmet from 'helmet'
import rateLimit from 'express-rate-limit'
import path from 'path'
import crypto from 'crypto'
import fs from 'fs'
import { fileURLToPath } from 'url'
import { nanoid } from 'nanoid'
import { db, migrate, nowIso } from './db.js'
import { createUser, getUserByEmail, getUserById, getUserPublic, verifyPassword, updateProfile, createOAuthState, consumeOAuthState, createLauncherLinkCode, exchangeLauncherLinkCode, getSessionUser, revokeSessionToken } from './auth.js'
import { discordConfigured, getDiscordAuthorizeUrl, exchangeDiscordCode, fetchDiscordUser, linkDiscordToUser, unlinkDiscord } from './discord.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
migrate()

const app = express()
const PORT = Number(process.env.PORT || 3000)
const BASE_URL = (process.env.APP_BASE_URL || `http://localhost:${PORT}`).replace(/\/$/, '')
const SESSION_SECRET = process.env.SESSION_SECRET || ''
if (!SESSION_SECRET) {
  console.error('SESSION_SECRET is required. Set it in environment/.env')
  process.exit(1)
}

app.set('trust proxy', 1)
app.set('view engine', 'ejs')
app.set('views', path.join(__dirname, 'views'))
app.use(helmet({ contentSecurityPolicy: false }))
app.use(express.urlencoded({ extended: false }))
app.use(express.json({ limit: '100kb' }))
app.use('/public', express.static(path.join(__dirname, 'public')))

app.use(session({
  store: new SqliteSessionStore(),
  secret: SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: BASE_URL.startsWith('https://'),
    maxAge: 14 * 24 * 60 * 60 * 1000
  }
}))

app.use((req, res, next) => {
  if (!req.session.csrf) req.session.csrf = crypto.randomBytes(16).toString('hex')
  res.locals.csrf = req.session.csrf
  res.locals.user = req.session.userId ? getUserPublic(req.session.userId) : null
  res.locals.baseUrl = BASE_URL
  res.locals.discordConfigured = discordConfigured()
  next()
})

function csrf(req, res, next) {
  const token = req.body?._csrf || req.headers['x-csrf-token']
  if (!token || token !== req.session.csrf) return res.status(403).send('Invalid CSRF token')
  next()
}
function requireAuth(req, res, next) {
  if (!req.session.userId) return res.redirect('/login?next=' + encodeURIComponent(req.originalUrl))
  next()
}
function requireAdmin(req, res, next) {
  const user = req.session.userId ? getUserPublic(req.session.userId) : null
  if (!user || user.role !== 'admin') return res.status(403).render('error', { title: 'Forbidden', message: 'Admin access required.' })
  next()
}

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 50, standardHeaders: true, legacyHeaders: false })

app.get('/', (req, res) => res.render('home', { title: 'FROGGY' }))
app.get('/register', (req, res) => { if (req.session.userId) return res.redirect('/account'); res.render('register', { title: 'Register', error: null }) })
app.post('/register', authLimiter, csrf, (req, res) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase()
    const password = String(req.body.password || '')
    const displayName = String(req.body.displayName || '').trim()
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Valid email is required.')
    if (password.length < 8) throw new Error('Password must be at least 8 characters.')
    if (displayName.length < 2 || displayName.length > 32) throw new Error('Display name must be 2-32 characters.')
    if (getUserByEmail(email)) throw new Error('An account with this email already exists.')
    const user = createUser({ email, password, displayName })
    req.session.userId = user.id
    res.redirect('/account')
  } catch (e) {
    res.status(400).render('register', { title: 'Register', error: e.message || String(e) })
  }
})

app.get('/login', (req, res) => { if (req.session.userId) return res.redirect('/account'); res.render('login', { title: 'Login', error: null, next: req.query.next || '/account' }) })
app.post('/login', authLimiter, csrf, (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase()
  const password = String(req.body.password || '')
  const next = String(req.body.next || '/account')
  const user = getUserByEmail(email)
  if (!user || !verifyPassword(password, user.password_hash)) {
    return res.status(401).render('login', { title: 'Login', error: 'Invalid email or password.', next })
  }
  req.session.userId = user.id
  res.redirect(next.startsWith('/') ? next : '/account')
})
app.post('/logout', csrf, (req, res) => { req.session.destroy(() => res.redirect('/')) })

app.get('/account', requireAuth, (req, res) => {
  const user = getUserPublic(req.session.userId)
  const launcherCode = req.session.launcherCode || null
  req.session.launcherCode = null
  res.render('account', { title: 'Account', user, error: null, success: null, launcherCode })
})
app.post('/account/profile', requireAuth, csrf, (req, res) => {
  try {
    const displayName = String(req.body.displayName || '').trim()
    if (displayName.length < 2 || displayName.length > 32) throw new Error('Display name must be 2-32 characters.')
    updateProfile(req.session.userId, { displayName })
    const user = getUserPublic(req.session.userId)
    res.render('account', { title: 'Account', user, error: null, success: 'Profile updated.', launcherCode: null })
  } catch (e) {
    const user = getUserPublic(req.session.userId)
    res.status(400).render('account', { title: 'Account', user, error: e.message || String(e), success: null, launcherCode: null })
  }
})

// Discord OAuth
app.get('/auth/discord', requireAuth, (req, res) => {
  try {
    if (!discordConfigured()) throw new Error('Discord OAuth is not configured on the server.')
    const state = createOAuthState('discord_link', req.session.userId)
    res.redirect(getDiscordAuthorizeUrl(state))
  } catch (e) {
    const user = getUserPublic(req.session.userId)
    res.status(400).render('account', { title: 'Account', user, error: e.message || String(e), success: null, launcherCode: null })
  }
})
app.get('/auth/discord/callback', async (req, res) => {
  try {
    const { code, state, error } = req.query
    if (error) throw new Error(String(error))
    const st = consumeOAuthState(String(state || ''), 'discord_link')
    if (!st || !st.user_id) throw new Error('Invalid or expired OAuth state.')
    req.session.userId = st.user_id
    const token = await exchangeDiscordCode(String(code || ''))
    const discordUser = await fetchDiscordUser(token.access_token)
    linkDiscordToUser(st.user_id, discordUser)
    const user = getUserPublic(req.session.userId)
    res.render('account', { title: 'Account', user, error: null, success: 'Discord account linked successfully.', launcherCode: null })
  } catch (e) {
    if (!req.session.userId) return res.status(400).render('error', { title: 'Discord Link Error', message: e.message || String(e) })
    const user = getUserPublic(req.session.userId)
    res.status(400).render('account', { title: 'Account', user, error: e.message || String(e), success: null, launcherCode: null })
  }
})
app.post('/auth/discord/unlink', requireAuth, csrf, (req, res) => {
  unlinkDiscord(req.session.userId)
  const user = getUserPublic(req.session.userId)
  res.render('account', { title: 'Account', user, error: null, success: 'Discord account disconnected.', launcherCode: null })
})

// Launcher linking
app.get('/connect-launcher', requireAuth, (req, res) => {
  const user = getUserPublic(req.session.userId)
  res.render('connect-launcher', { title: 'Connect Launcher', user, launcherCode: null, error: null })
})
app.post('/connect-launcher/code', requireAuth, csrf, (req, res) => {
  const user = getUserPublic(req.session.userId)
  const { code, expiresInMinutes } = createLauncherLinkCode(req.session.userId)
  res.render('connect-launcher', { title: 'Connect Launcher', user, launcherCode: { code, expiresInMinutes }, error: null })
})

// Launcher API (for desktop app)
app.post('/api/launcher/exchange', authLimiter, (req, res) => {
  const code = String(req.body?.code || '').trim()
  if (!code) return res.status(400).json({ error: 'Code is required.' })
  const result = exchangeLauncherLinkCode(code)
  if (!result) return res.status(400).json({ error: 'Invalid, expired, or already-used code.' })
  res.json({ token: result.token, expiresAt: result.expiresAt, user: result.user })
})
app.get('/api/launcher/me', (req, res) => {
  const auth = String(req.headers.authorization || '')
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : ''
  if (!token) return res.status(401).json({ error: 'Missing token.' })
  const user = getSessionUser(token)
  if (!user) return res.status(401).json({ error: 'Invalid or expired session.' })
  res.json({ user })
})
app.post('/api/launcher/logout', (req, res) => {
  const auth = String(req.headers.authorization || '')
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : ''
  if (token) revokeSessionToken(token)
  res.json({ ok: true })
})

// Admin
app.get('/admin', requireAuth, requireAdmin, (req, res) => {
  const users = db.prepare(`
    SELECT u.id,u.email,u.display_name,u.role,u.created_at,u.updated_at,
           d.discord_id,d.discord_username,d.discord_avatar,d.linked_at
    FROM users u LEFT JOIN discord_accounts d ON d.user_id=u.id
    ORDER BY u.created_at DESC LIMIT 200
  `).all()
  res.render('admin', { title: 'Admin', users })
})

// --- Updates / releases ---
const releasesDir = path.resolve(process.cwd(), 'data', 'releases')
if (!fs.existsSync(releasesDir)) fs.mkdirSync(releasesDir, { recursive: true })

function requireUpdateApiKey(req, res, next) {
  const expected = (process.env.UPDATE_API_KEY || '').trim()
  const got = String(req.headers['x-froggy-api-key'] || '').trim()
  if (!expected) return res.status(503).json({ error: 'UPDATE_API_KEY is not configured on server.' })
  if (!got || got !== expected) return res.status(401).json({ error: 'Invalid API key.' })
  next()
}
function normalizeVersion(v='') { return String(v).trim().replace(/^v/i,'') }
function compareVersions(a,b){
  const pa = normalizeVersion(a).split('.').map(n=>parseInt(n,10)||0)
  const pb = normalizeVersion(b).split('.').map(n=>parseInt(n,10)||0)
  for (let i=0;i<Math.max(pa.length,pb.length);i++){ const da=pa[i]||0, dbb=pb[i]||0; if (da>dbb) return 1; if (da<dbb) return -1 } return 0
}

app.get('/api/updates/latest', (req,res)=>{
  const channel = String(req.query.channel || 'stable')
  const current = normalizeVersion(String(req.query.current || '0.0.0'))
  const rows = db.prepare('SELECT * FROM releases WHERE channel=? ORDER BY published_at DESC').all(channel)
  const row = rows.sort((x,y)=>compareVersions(y.version,x.version))[0]
  if (!row) return res.json({ updateAvailable:false, latest:null, current })
  const latest = { ...row, screenshot_urls: JSON.parse(row.screenshot_urls||'[]'), mandatory: !!row.mandatory }
  const updateAvailable = compareVersions(latest.version, current) > 0
  res.json({ updateAvailable, latest, current })
})

app.get('/releases/files/:name', (req,res)=>{
  const name = path.basename(String(req.params.name||''))
  const file = path.join(releasesDir, name)
  if (!fs.existsSync(file)) return res.status(404).send('Not found')
  res.download(file, name)
})

app.post('/api/updates/upload', requireUpdateApiKey, express.raw({ type: '*/*', limit: '300mb' }), (req,res)=>{
  try {
    const name = path.basename(String(req.query.name || req.headers['x-file-name'] || '')).replace(/[^A-Za-z0-9._-]/g,'_')
    if (!name) return res.status(400).json({ error: 'name query param is required' })
    if (!req.body || !Buffer.isBuffer(req.body) || req.body.length === 0) return res.status(400).json({ error: 'file body required' })
    const file = path.join(releasesDir, name)
    fs.writeFileSync(file, req.body)
    const sha256 = crypto.createHash('sha256').update(req.body).digest('hex')
    const downloadUrl = `${BASE_URL}/releases/files/${encodeURIComponent(name)}`
    res.json({ ok:true, name, downloadUrl, sha256, sizeBytes: req.body.length })
  } catch (e) { res.status(500).json({ error: e?.message || String(e) }) }
})

app.post('/api/updates/publish', requireUpdateApiKey, (req,res)=>{
  try {
    const body = req.body || {}
    const version = normalizeVersion(body.version)
    if (!version) return res.status(400).json({ error: 'version is required' })
    const title = String(body.title || `FROGGY ${version}`).trim()
    const notes = String(body.notes || '').trim()
    const screenshot_urls = Array.isArray(body.screenshotUrls) ? body.screenshotUrls.map(String).slice(0,10) : []
    const download_url = String(body.downloadUrl || '').trim()
    if (!download_url) return res.status(400).json({ error: 'downloadUrl is required' })
    const channel = String(body.channel || 'stable').trim() || 'stable'
    const sha256 = String(body.sha256 || '').trim() || null
    const size_bytes = Number(body.sizeBytes || 0) || null
    const mandatory = body.mandatory ? 1 : 0
    const now = nowIso()
    const id = nanoid()
    const existing = db.prepare('SELECT id FROM releases WHERE version=?').get(version)
    if (existing) {
      db.prepare(`UPDATE releases SET channel=?, title=?, notes=?, screenshot_urls=?, download_url=?, sha256=?, size_bytes=?, mandatory=?, published_at=? WHERE version=?`)
        .run(channel, title, notes, JSON.stringify(screenshot_urls), download_url, sha256, size_bytes, mandatory, now, version)
    } else {
      db.prepare(`INSERT INTO releases (id,version,channel,title,notes,screenshot_urls,download_url,sha256,size_bytes,mandatory,published_at,created_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`).run(id, version, channel, title, notes, JSON.stringify(screenshot_urls), download_url, sha256, size_bytes, mandatory, now, now)
    }
    const row = db.prepare('SELECT * FROM releases WHERE version=?').get(version)
    res.json({ ok:true, release: { ...row, screenshot_urls: JSON.parse(row.screenshot_urls||'[]'), mandatory: !!row.mandatory } })
  } catch (e) { res.status(500).json({ error: e?.message || String(e) }) }
})

app.get('/health', (_req, res) => res.json({ ok: true, time: nowIso() }))

app.use((req, res) => res.status(404).render('error', { title: 'Not Found', message: 'Page not found.' }))
app.use((err, _req, res, _next) => {
  console.error(err)
  res.status(500).render('error', { title: 'Error', message: 'Internal server error.' })
})

app.listen(PORT, () => {
  console.log(`FROGGY website running on ${BASE_URL} (port ${PORT})`)
})
