import session from 'express-session'
import { db, nowIso } from './db.js'

export class SqliteSessionStore extends session.Store {
  get(sid, cb) {
    try {
      const row = db.prepare('SELECT sess, expires_at FROM web_sessions WHERE sid=?').get(sid)
      if (!row) return cb(null, null)
      if (new Date(row.expires_at).getTime() < Date.now()) { db.prepare('DELETE FROM web_sessions WHERE sid=?').run(sid); return cb(null, null) }
      cb(null, JSON.parse(row.sess))
    } catch (e) { cb(e) }
  }
  set(sid, sess, cb) {
    try {
      const maxAge = sess?.cookie?.maxAge || (14*24*60*60*1000)
      const expires = new Date(Date.now() + maxAge).toISOString()
      db.prepare(`INSERT INTO web_sessions (sid,sess,expires_at) VALUES (?,?,?)
        ON CONFLICT(sid) DO UPDATE SET sess=excluded.sess, expires_at=excluded.expires_at`).run(sid, JSON.stringify(sess), expires)
      cb?.(null)
    } catch (e) { cb?.(e) }
  }
  destroy(sid, cb) {
    try { db.prepare('DELETE FROM web_sessions WHERE sid=?').run(sid); cb?.(null) } catch (e) { cb?.(e) }
  }
  touch(sid, sess, cb) { this.set(sid, sess, cb) }
}
