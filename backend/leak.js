// Leaked.GG-style code dashboard — original Smokerz Sektion build.
import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';

export const PLATFORMS = ['stake', 'shuffle', 'thrill', 'rainbet', 'goated', 'winna', 'razed', 'gamba', 'qzino', 'degen', 'other'];
const BRANDS = {
  stake: ['STAKE', 'stake.com'], shuffle: ['SHUFFLE'], thrill: ['THRILL'],
  rainbet: ['RAINBET'], goated: ['GOATED'], winna: ['WINNA'], razed: ['RAZED'],
  gamba: ['GAMBA'], qzino: ['QZINO'], degen: ['DEGEN'], other: ['OTHER'],
};
const REQS = ['', '', '', 'new accounts', 'deposit required', 'wager 1x', 'KYC', 'code only'];
const SRC = ['affiliate', 'streamer', 'contest', 'giveaway', 'bounty', 'mission'];

let rngState = 918273645;
const rnd = () => {
  rngState = (rngState * 1103515245 + 12345) & 0x7fffffff;
  return rngState / 0x7fffffff;
};
const pick = (a) => a[Math.floor(rnd() * a.length)];
const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const genCode = () => Array.from({ length: 10 }, () => alphabet[Math.floor(rnd() * alphabet.length)]).join('');

export function initLeak(root) {
  const db = new DatabaseSync(join(root, 'data', 'world.db'));
  db.exec(`
    CREATE TABLE IF NOT EXISTS codes (
      id INTEGER PRIMARY KEY AUTOINCREMENT, platform TEXT, code TEXT UNIQUE, value_cents INTEGER,
      currency TEXT DEFAULT 'usd', tld TEXT, source TEXT, requirements TEXT,
      detected_at INTEGER, expires_at INTEGER, state TEXT DEFAULT 'active'
    );
    CREATE TABLE IF NOT EXISTS claims (
      id INTEGER PRIMARY KEY AUTOINCREMENT, user TEXT, code_id INTEGER, state TEXT, ts INTEGER,
      UNIQUE(user, code_id)
    );
    CREATE TABLE IF NOT EXISTS leak_prefs (
      user TEXT PRIMARY KEY, min_value INTEGER DEFAULT 200, currency TEXT DEFAULT 'usd',
      density TEXT DEFAULT 'cosy', theme TEXT DEFAULT 'matriarch', muted TEXT DEFAULT '[]',
      alerts TEXT DEFAULT '{}', quiet TEXT DEFAULT ''
    );
    CREATE TABLE IF NOT EXISTS detections (id INTEGER PRIMARY KEY AUTOINCREMENT, platform TEXT, ts INTEGER);
    CREATE INDEX IF NOT EXISTS codes_platform ON codes(platform, state);
    CREATE INDEX IF NOT EXISTS codes_detected ON codes(detected_at);
  `);

  const now = Date.now();
  const count = db.prepare('SELECT COUNT(*) n FROM codes').get().n;
  if (count < 200) {
    const ins = db.prepare(`INSERT OR IGNORE INTO codes
      (platform, code, value_cents, currency, tld, source, requirements, detected_at, expires_at, state)
      VALUES (?,?,?,?,?,?,?,?,?,?)`);
    for (let i = 0; i < 420; i++) {
      const platform = pick(PLATFORMS);
      const daysAgo = Math.floor(rnd() * 30);
      const detected = now - daysAgo * 86400000 - Math.floor(rnd() * 86400000);
      const ttl = (2 + Math.floor(rnd() * 46)) * 3600000;
      const expires = detected + ttl;
      const state = expires < now ? 'expired' : 'active';
      const cents = Math.round((rnd() ** 2) * 49000 + 500);
      ins.run(platform, genCode(), cents, 'usd', rnd() < 0.72 ? 'com' : 'us',
        pick(SRC), pick(REQS), detected, expires, state);
    }
    // keep a healthy live pool: the newest slice stays active with real futures
    const fresh = db.prepare('SELECT id FROM codes ORDER BY detected_at DESC LIMIT 150').all();
    const up = db.prepare('UPDATE codes SET state = ?, expires_at = ? WHERE id = ?');
    fresh.forEach((r, i) => up.run('active', now + (15 + (i % 40)) * 1800000, r.id));
    const dl = db.prepare('INSERT INTO detections (platform, ts) VALUES (?,?)');
    for (let i = 0; i < 900; i++) {
      const platform = pick(PLATFORMS);
      const t = now - Math.floor(rnd() * 30 * 86400000);
      dl.run(platform, t);
    }
  }

  db.exec("UPDATE codes SET state='expired' WHERE expires_at < " + now + " AND state='active'");

  const sweep = db.prepare("UPDATE codes SET state='expired' WHERE state='active' AND expires_at < ?");
  setInterval(() => sweep.run(Date.now()), 60000).unref?.();

  const parse = (s, f) => { try { return JSON.parse(s); } catch { return f; } };
  const userOf = (req) => String(req.query.u || req.body?.u || 'anon').slice(0, 40);

  const shape = (r) => ({
    id: r.id, platform: r.platform, brand: BRANDS[r.platform]?.[0] || r.platform,
    code: r.code, spoiler: r.code.slice(0, 2) + '••••' + r.code.slice(-2),
    value: r.value_cents / 100, currency: r.currency, tld: r.tld, source: r.source,
    requirements: r.requirements, detected: r.detected_at, expires: r.expires_at,
    state: r.expires_at < Date.now() ? 'expired' : r.state,
  });

  function where(q, u) {
    const w = []; const p = [];
    const list = String(q.platform || '').split(',').filter((x) => PLATFORMS.includes(x));
    if (list.length) { w.push(`platform IN (${list.map(() => '?').join(',')})`); p.push(...list); }
    if (q.tld === 'com' || q.tld === 'us') { w.push('tld = ?'); p.push(q.tld); }
    if (q.state === 'active' || q.state === 'expired') { w.push('(expires_at <= ?) = ?'); p.push(Date.now(), q.state === 'expired' ? 1 : 0); }
    if (q.min) { w.push('value_cents >= ?'); p.push(Math.round(Number(q.min) * 100)); }
    if (q.req === 'none') w.push("requirements = ''");
    if (q.req === 'any') w.push("requirements != ''");
    if (q.since) { w.push('detected_at >= ?'); p.push(Date.now() - Number(q.since) * 86400000); }
    if (q.q) { w.push('(code LIKE ? OR platform LIKE ?)'); const s = `%${q.q}%`.toUpperCase(); p.push(s, s); }
    if (q.claimed === 'yes' || q.claimed === 'no') {
      w.push(`${q.claimed === 'yes' ? '' : 'NOT '}EXISTS (SELECT 1 FROM claims c WHERE c.code_id = codes.id AND c.user = ?)`);
      p.push(u);
    }
    return { sql: w.length ? 'WHERE ' + w.join(' AND ') : '', p };
  }

  const ORDER = {
    newest: 'detected_at DESC', expiring: 'expires_at ASC',
    value: 'value_cents DESC', az: 'platform ASC, value_cents DESC',
  };

  function feed(q, u) {
    const w = where(q, u);
    const order = ORDER[q.sort] || ORDER.newest;
    const limit = Math.min(60, Number(q.limit) || 30);
    const off = Number(q.offset) || 0;
    const rows = db.prepare(`SELECT * FROM codes ${w.sql} ORDER BY ${order} LIMIT ? OFFSET ?`).all(...w.p, limit + 1, off);
    const more = rows.length > limit;
    return { items: rows.slice(0, limit).map(shape), more };
  }

  function stats() {
    const now = Date.now();
    const day = now - 86400000;
    const q = (sql, ...p) => db.prepare(sql).get(...p)?.n || 0;
    const det = db.prepare('SELECT platform, ts FROM detections WHERE ts > ?').all(now - 7 * 86400000);
    const byDay = {};
    const byPlatform = {};
    for (const d of det) {
      const k = new Date(d.ts).toISOString().slice(0, 10);
      byDay[k] = (byDay[k] || 0) + 1;
      byPlatform[d.platform] = (byPlatform[d.platform] || 0) + 1;
    }
    const posted = db.prepare('SELECT detected_at, expires_at FROM codes').all();
    const lat = posted.map((r) => Math.max(0, r.expires_at - r.detected_at)).sort((a, b) => a - b);
    return {
      active: q("SELECT COUNT(*) n FROM codes WHERE state='active' AND expires_at > ?", now),
      newToday: q('SELECT COUNT(*) n FROM codes WHERE detected_at > ?', day),
      expiring: q('SELECT COUNT(*) n FROM codes WHERE state=\'active\' AND expires_at < ?', now + 3600000),
      expired: q("SELECT COUNT(*) n FROM codes WHERE expires_at <= ?", now),
      generated: posted.length,
      medianLatencyMs: lat.length ? lat[Math.floor(lat.length / 2)] : 0,
      byDay, byPlatform,
    };
  }

  function claims(u) {
    const rows = db.prepare('SELECT c.code_id, c.state, c.ts, k.platform, k.code, k.value_cents, k.expires_at FROM claims c JOIN codes k ON k.id = c.code_id WHERE c.user = ? ORDER BY c.ts DESC LIMIT 200').all(u);
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const t = today.getTime();
    const todayN = rows.filter((r) => r.ts >= t).length;
    const ok = rows.filter((r) => r.state === 'claimed').length;
    const tried = rows.filter((r) => ['claimed', 'exhausted', 'expired'].includes(r.state)).length;
    let streak = 0;
    const days = new Set(rows.map((r) => new Date(r.ts).toISOString().slice(0, 10)));
    for (let i = 0; i < 400; i++) {
      const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
      if (days.has(d)) streak++; else if (i > 0) break;
    }
    return {
      today: todayN, total: rows.length, claimed: ok, exhausted: rows.filter((r) => r.state === 'exhausted').length,
      expired: rows.filter((r) => r.state === 'expired').length, skipped: rows.filter((r) => r.state === 'skipped').length,
      successRate: tried ? Math.round((ok / tried) * 100) : 0, streak,
      recent: rows.slice(0, 25).map((r) => ({ id: r.code_id, state: r.state, ts: r.ts, platform: r.platform, brand: BRANDS[r.platform]?.[0] || r.platform, spoiler: r.code.slice(0, 2) + '••••', value: r.value_cents / 100 })),
    };
  }

  function prefs(u) {
    let row = db.prepare('SELECT * FROM leak_prefs WHERE user = ?').get(u);
    if (!row) {
      db.prepare('INSERT INTO leak_prefs (user) VALUES (?)').run(u);
      row = db.prepare('SELECT * FROM leak_prefs WHERE user = ?').get(u);
    }
    return { ...row, muted: parse(row.muted, []), alerts: parse(row.alerts, {}) };
  }

  return {
    feed, stats, claims, prefs, shape, userOf, BRANDS, PLATFORMS,
    code: (platform, code) => {
      const r = db.prepare('SELECT * FROM codes WHERE platform = ? AND code = ?').get(platform, code);
      if (!r) return null;
      const siblings = db.prepare('SELECT * FROM codes WHERE platform = ? AND id != ? ORDER BY detected_at DESC LIMIT 3').all(platform, r.id);
      return { code: shape(r), siblings: siblings.map(shape) };
    },
    id: (id) => {
      const r = db.prepare('SELECT * FROM codes WHERE id = ?').get(Number(id));
      return r ? shape(r) : null;
    },
    claim: (u, id, state) => {
      if (!['claimed', 'exhausted', 'expired', 'skipped', 'clear'].includes(state)) return null;
      if (state === 'clear') { db.prepare('DELETE FROM claims WHERE user = ? AND code_id = ?').run(u, id); return 'clear'; }
      db.prepare(`INSERT INTO claims (user, code_id, state, ts) VALUES (?,?,?,?)
        ON CONFLICT(user, code_id) DO UPDATE SET state = excluded.state, ts = excluded.ts`).run(u, id, state, Date.now());
      return state;
    },
    ops: () => ({
      lanes: PLATFORMS.map((p) => {
        const n = db.prepare('SELECT COUNT(*) n FROM codes WHERE platform = ? AND state = \'active\' AND expires_at > ?').get(p, Date.now()).n;
        const back = db.prepare('SELECT MAX(detected_at) t FROM codes WHERE platform = ?').get(p).t || 0;
        return { platform: p, brand: BRANDS[p][0], active: n, lastDetect: back };
      }),
      bot: { uptime: process.uptime(), lanes: PLATFORMS.length, health: 'nominal' },
      proof: db.prepare('SELECT COUNT(*) n FROM codes').get().n,
      latencyMs: Math.round(stats().medianLatencyMs / 60000),
    }),
  };
}
