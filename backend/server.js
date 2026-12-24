import express from 'express';
import { createServer } from 'node:http';
import { WebSocketServer } from 'ws';
import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { writeFileSync, existsSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { initLeak } from './leak.js';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dir = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dir, '..');
const PORT = Number(process.env.PORT || 3400);
mkdirSync(join(ROOT, 'data'), { recursive: true });

const db = new DatabaseSync(join(ROOT, 'data', 'world.db'));
db.exec(`
PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS players (
  id TEXT PRIMARY KEY, name TEXT, x REAL, y REAL, z REAL, cosmetics TEXT,
  collected TEXT, inventory TEXT, missions TEXT, blocks TEXT, buds INTEGER DEFAULT 0,
  updated INTEGER
);
CREATE TABLE IF NOT EXISTS blocks (player TEXT, x REAL, y REAL, z REAL, m TEXT, ts INTEGER, PRIMARY KEY (player, x, y, z));
CREATE TABLE IF NOT EXISTS finds (id INTEGER PRIMARY KEY AUTOINCREMENT, player TEXT, item TEXT, ts INTEGER);
CREATE TABLE IF NOT EXISTS creators (
  image TEXT, featured INTEGER DEFAULT 0, billboard TEXT,
  slug TEXT PRIMARY KEY, name TEXT, role TEXT DEFAULT 'CREATOR', bio TEXT, kick TEXT, discord TEXT,
  social TEXT, color TEXT DEFAULT '#39ff9b', outfit TEXT, hangout TEXT, live INTEGER DEFAULT 0, sort INTEGER DEFAULT 100
);
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT, body TEXT, starts INTEGER, x REAL, z REAL, ts INTEGER
);
CREATE TABLE IF NOT EXISTS hunt_custom (
  id INTEGER PRIMARY KEY AUTOINCREMENT, type TEXT, x REAL, z REAL, note TEXT, ts INTEGER
);
CREATE TABLE IF NOT EXISTS friends (
  player TEXT, friend TEXT, ts INTEGER, PRIMARY KEY (player, friend)
);
CREATE TABLE IF NOT EXISTS announcements (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT, body TEXT, ts INTEGER, pinned INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS achievements (player TEXT, key TEXT, ts INTEGER, PRIMARY KEY (player, key));
CREATE TABLE IF NOT EXISTS story (player TEXT PRIMARY KEY, step INTEGER DEFAULT 0, ts INTEGER);
CREATE TABLE IF NOT EXISTS accounts (
  username TEXT PRIMARY KEY, display TEXT, player_id TEXT UNIQUE,
  pass_salt TEXT, pass_hash TEXT, recovery_salt TEXT, recovery_hash TEXT,
  created INTEGER, last_login INTEGER
);
CREATE TABLE IF NOT EXISTS account_sessions (
  token_hash TEXT PRIMARY KEY, username TEXT, expires INTEGER, created INTEGER
);
CREATE TABLE IF NOT EXISTS account_saves (
  username TEXT PRIMARY KEY, payload TEXT, updated INTEGER
);
`);

const app = express();
app.use(express.json({ limit: '512kb' }));

// cross-origin use from the static host (GitHub Pages) — allowlist only,
// bearer tokens (no cookies) so credentialed CORS is never needed.
const ALLOWED_ORIGINS = new Set(
  (process.env.CORS_ORIGINS || 'https://goldengoatgardenssa.github.io,http://localhost:3400,http://127.0.0.1:3400')
    .split(',').map((s) => s.trim()).filter(Boolean)
);
app.use((req, res, next) => {
  const origin = req.headers.origin || '';
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    res.set('access-control-allow-origin', origin);
    res.set('vary', 'origin');
  }
  res.set('access-control-allow-headers', 'content-type,authorization');
  res.set('access-control-allow-methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
  if (req.method === 'OPTIONS') return res.status(204).end();
  next();
});
app.use(express.static(join(ROOT, 'public')));
app.use('/vendor/three', express.static(join(ROOT, 'node_modules', 'three', 'build')));

for (const sql of [
  'ALTER TABLE creators ADD COLUMN image TEXT',
  'ALTER TABLE creators ADD COLUMN featured INTEGER DEFAULT 0',
  'ALTER TABLE creators ADD COLUMN billboard TEXT',
]) { try { db.exec(sql); } catch {} }

const clean = (s, n) => String(s || '').slice(0, n);

/* ---------------- player accounts (sign-in + cloud save) ----------------
   Username + password (scrypt-hashed), recovery code shown once at signup,
   bearer session tokens stored only as SHA-256 hashes. Guest play and the
   legacy guest save below keep working; an account owns its player_id so
   nobody else can overwrite that save. */
const USERNAME_RE = /^[a-z0-9_]{3,20}$/;
const hashSecret = (secret, salt) => scryptSync(String(secret), salt, 64).toString('hex');
const secretOk = (secret, salt, hash) => {
  if (!salt || !hash) return false;
  const a = Buffer.from(hashSecret(secret, salt));
  const b = Buffer.from(hash);
  return a.length === b.length && timingSafeEqual(a, b);
};
const tokenHash = (t) => createHash('sha256').update(String(t)).digest('hex');
const authAttempts = new Map(); // ip -> {n, until}
function authRateLimited(req) {
  const ip = req.ip || req.socket?.remoteAddress || 'x';
  const rec = authAttempts.get(ip);
  return Boolean(rec && rec.until > Date.now());
}
function authFailed(req) {
  const ip = req.ip || req.socket?.remoteAddress || 'x';
  const rec = authAttempts.get(ip) || { n: 0, until: 0 };
  rec.n++;
  if (rec.n >= 8) { rec.until = Date.now() + 10 * 60 * 1000; rec.n = 0; }
  authAttempts.set(ip, rec);
}
function issuePlayerToken(username) {
  const token = randomBytes(32).toString('hex');
  db.prepare('INSERT INTO account_sessions (token_hash, username, expires, created) VALUES (?,?,?,?)')
    .run(tokenHash(token), username, Date.now() + 30 * 24 * 3600 * 1000, Date.now());
  return token;
}
function accountOf(req) {
  const m = /^Bearer ([a-f0-9]{64})$/.exec(String(req.headers.authorization || ''));
  if (!m) return null;
  const row = db.prepare(
    `SELECT a.username, a.display, a.player_id FROM account_sessions s
     JOIN accounts a ON a.username = s.username
     WHERE s.token_hash = ? AND s.expires > ?`
  ).get(tokenHash(m[1]), Date.now());
  return row || null;
}
const accountOwnerOf = (playerId) =>
  db.prepare('SELECT username FROM accounts WHERE player_id = ?').get(clean(playerId, 40)) || null;

app.post('/api/auth/register', (req, res) => {
  if (authRateLimited(req)) return res.status(429).json({ error: 'too many tries — wait a few minutes' });
  const username = clean(req.body?.username, 20).trim().toLowerCase();
  const display = clean(req.body?.display, 24).trim() || username;
  const password = String(req.body?.password || '');
  if (!USERNAME_RE.test(username)) return res.status(400).json({ error: 'username: 3-20 letters, numbers or _' });
  if (password.length < 8 || password.length > 128) return res.status(400).json({ error: 'password needs 8+ characters' });
  if (db.prepare('SELECT 1 FROM accounts WHERE username = ?').get(username)) {
    return res.status(409).json({ error: 'that username is taken' });
  }
  // adopt the guest id the player already has, so their existing save becomes theirs
  let playerId = clean(req.body?.playerId, 40);
  if (!/^[a-z0-9_-]{4,40}$/i.test(playerId) || accountOwnerOf(playerId)) {
    playerId = 'p' + randomBytes(8).toString('hex');
  }
  const passSalt = randomBytes(16).toString('hex');
  const recoveryCode = randomBytes(6).toString('hex').toUpperCase().replace(/(.{4})(.{4})(.{4})/, '$1-$2-$3');
  const recSalt = randomBytes(16).toString('hex');
  const now = Date.now();
  db.prepare(
    `INSERT INTO accounts (username, display, player_id, pass_salt, pass_hash, recovery_salt, recovery_hash, created, last_login)
     VALUES (?,?,?,?,?,?,?,?,?)`
  ).run(username, display, playerId, passSalt, hashSecret(password, passSalt),
    recSalt, hashSecret(recoveryCode.replace(/-/g, ''), recSalt), now, now);
  res.json({ ok: true, token: issuePlayerToken(username), username, display, playerId, recoveryCode });
});

app.post('/api/auth/login', (req, res) => {
  if (authRateLimited(req)) return res.status(429).json({ error: 'too many tries — wait a few minutes' });
  const username = clean(req.body?.username, 20).trim().toLowerCase();
  const row = db.prepare('SELECT * FROM accounts WHERE username = ?').get(username);
  if (!row || !secretOk(String(req.body?.password || ''), row.pass_salt, row.pass_hash)) {
    authFailed(req);
    return res.status(401).json({ error: 'wrong username or password' });
  }
  db.prepare('UPDATE accounts SET last_login = ? WHERE username = ?').run(Date.now(), username);
  res.json({ ok: true, token: issuePlayerToken(username), username, display: row.display, playerId: row.player_id });
});

app.post('/api/auth/recover', (req, res) => {
  if (authRateLimited(req)) return res.status(429).json({ error: 'too many tries — wait a few minutes' });
  const username = clean(req.body?.username, 20).trim().toLowerCase();
  const code = String(req.body?.recoveryCode || '').replace(/[^a-z0-9]/gi, '').toUpperCase();
  const password = String(req.body?.password || '');
  if (password.length < 8 || password.length > 128) return res.status(400).json({ error: 'password needs 8+ characters' });
  const row = db.prepare('SELECT * FROM accounts WHERE username = ?').get(username);
  if (!row || !secretOk(code, row.recovery_salt, row.recovery_hash)) {
    authFailed(req);
    return res.status(401).json({ error: 'wrong username or recovery code' });
  }
  const passSalt = randomBytes(16).toString('hex');
  const recoveryCode = randomBytes(6).toString('hex').toUpperCase().replace(/(.{4})(.{4})(.{4})/, '$1-$2-$3');
  const recSalt = randomBytes(16).toString('hex');
  db.prepare('UPDATE accounts SET pass_salt = ?, pass_hash = ?, recovery_salt = ?, recovery_hash = ? WHERE username = ?')
    .run(passSalt, hashSecret(password, passSalt), recSalt, hashSecret(recoveryCode.replace(/-/g, ''), recSalt), username);
  db.prepare('DELETE FROM account_sessions WHERE username = ?').run(username);
  res.json({ ok: true, token: issuePlayerToken(username), username, display: row.display, playerId: row.player_id, recoveryCode });
});

app.get('/api/auth/me', (req, res) => {
  const a = accountOf(req);
  if (!a) return res.status(401).json({ error: 'signed out' });
  res.json({ ok: true, username: a.username, display: a.display, playerId: a.player_id });
});

app.post('/api/auth/logout', (req, res) => {
  const m = /^Bearer ([a-f0-9]{64})$/.exec(String(req.headers.authorization || ''));
  if (m) db.prepare('DELETE FROM account_sessions WHERE token_hash = ?').run(tokenHash(m[1]));
  res.json({ ok: true });
});

app.get('/api/account/save', (req, res) => {
  const a = accountOf(req);
  if (!a) return res.status(401).json({ error: 'sign in first' });
  const row = db.prepare('SELECT payload, updated FROM account_saves WHERE username = ?').get(a.username);
  if (!row) return res.json({ found: false });
  try { return res.json({ found: true, updated: row.updated, save: JSON.parse(row.payload) }); }
  catch { return res.json({ found: false }); }
});

app.post('/api/account/save', (req, res) => {
  const a = accountOf(req);
  if (!a) return res.status(401).json({ error: 'sign in first' });
  const payload = JSON.stringify(req.body?.save || {}).slice(0, 400000);
  db.prepare(
    `INSERT INTO account_saves (username, payload, updated) VALUES (?,?,?)
     ON CONFLICT(username) DO UPDATE SET payload = excluded.payload, updated = excluded.updated`
  ).run(a.username, payload, Date.now());
  res.json({ ok: true, updated: Date.now() });
});

app.post('/api/save', (req, res) => {
  const b = req.body || {};
  const id = clean(b.id, 40) || 'anon';
  const owner = accountOwnerOf(id);
  if (owner && accountOf(req)?.username !== owner.username) {
    return res.status(403).json({ error: 'that save belongs to a signed-in account' });
  }
  db.prepare(
    `INSERT INTO players (id, name, x, y, z, cosmetics, collected, inventory, missions, blocks, buds, updated)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET name=excluded.name, x=excluded.x, y=excluded.y, z=excluded.z,
       cosmetics=excluded.cosmetics, collected=excluded.collected, inventory=excluded.inventory,
       missions=excluded.missions, blocks=excluded.blocks, buds=excluded.buds, updated=excluded.updated`
  ).run(
    id, clean(b.name, 24), Number(b.x) || 0, Number(b.y) || 0, Number(b.z) || 0,
    JSON.stringify(b.cosmetics || {}).slice(0, 800),
    JSON.stringify(b.collected || []).slice(0, 8000),
    JSON.stringify(b.inventory || {}).slice(0, 2000),
    JSON.stringify(b.missions || {}).slice(0, 2000),
    JSON.stringify(b.blocks || []).slice(0, 200000),
    Number(b.buds) || 0, Date.now()
  );
  res.json({ ok: true });
});

app.get('/api/load/:id', (req, res) => {
  const owner = accountOwnerOf(req.params.id);
  if (owner && accountOf(req)?.username !== owner.username) {
    return res.status(403).json({ found: false, error: 'that save belongs to a signed-in account' });
  }
  const row = db.prepare('SELECT * FROM players WHERE id = ?').get(clean(req.params.id, 40));
  if (!row) return res.json({ found: false });
  const parse = (v, f) => { try { return JSON.parse(v); } catch { return f; } };
  res.json({
    found: true, name: row.name, x: row.x, y: row.y, z: row.z, buds: row.buds,
    cosmetics: parse(row.cosmetics, {}), collected: parse(row.collected, []),
    inventory: parse(row.inventory, {}), missions: parse(row.missions, {}), blocks: parse(row.blocks, []),
  });
});

app.post('/api/find', (req, res) => {
  db.prepare('INSERT INTO finds (player, item, ts) VALUES (?, ?, ?)').run(clean(req.body?.player, 24), clean(req.body?.item, 40), Date.now());
  res.json({ ok: true });
});

app.get('/api/players', (_req, res) => {
  const rows = db.prepare('SELECT id, name, x, y, z, cosmetics FROM players ORDER BY updated DESC LIMIT 25').all();
  res.json(rows.map((r) => ({ ...r, cosmetics: (() => { try { return JSON.parse(r.cosmetics); } catch { return {}; } })() })));
});

/* ---------------- shared building ---------------- */
const blockWrites = new Map();

app.get('/api/blocks', (req, res) => {
  const x = clampNum(req.query.x, -WORLD_LIMIT, WORLD_LIMIT);
  const z = clampNum(req.query.z, -WORLD_LIMIT, WORLD_LIMIT);
  const r = Math.min(90, Math.max(8, Number(req.query.r) || 48));
  const rows = db.prepare(
    'SELECT player, x, y, z, m FROM blocks WHERE x BETWEEN ? AND ? AND z BETWEEN ? AND ? LIMIT 900'
  ).all(x - r, x + r, z - r, z + r);
  res.json(rows);
});

app.post('/api/blocks', (req, res) => {
  const id = clean(req.body?.id, 40);
  if (!id) return res.status(400).json({ error: 'no id' });
  const now = Date.now();
  if (now - (blockWrites.get(id) || 0) < 120) return res.json({ ok: true });
  blockWrites.set(id, now);

  const puts = Array.isArray(req.body?.puts) ? req.body.puts.slice(0, 40) : [];
  const dels = Array.isArray(req.body?.dels) ? req.body.dels.slice(0, 40) : [];
  const ins = db.prepare('INSERT OR REPLACE INTO blocks (player, x, y, z, m, ts) VALUES (?, ?, ?, ?, ?, ?)');
  const del = db.prepare('DELETE FROM blocks WHERE x = ? AND y = ? AND z = ? AND player = ?');

  const cleanPuts = [];
  for (const p of puts) {
    const x = Math.round(clampNum(p.x, -WORLD_LIMIT, WORLD_LIMIT));
    const y = Math.round(clampNum(p.y, -5, 90));
    const z = Math.round(clampNum(p.z, -WORLD_LIMIT, WORLD_LIMIT));
    const m = clean(p.m, 12);
    if (!m) continue;
    ins.run(id, x, y, z, m, now);
    cleanPuts.push({ x, y, z, m });
  }
  const cleanDels = [];
  for (const d of dels) {
    const x = Math.round(clampNum(d.x, -WORLD_LIMIT, WORLD_LIMIT));
    const y = Math.round(clampNum(d.y, -5, 90));
    const z = Math.round(clampNum(d.z, -WORLD_LIMIT, WORLD_LIMIT));
    del.run(x, y, z, id);
    cleanDels.push({ x, y, z });
  }
  if (cleanPuts.length || cleanDels.length) {
    broadcast({ t: 'blocks', id, puts: cleanPuts, dels: cleanDels });
  }
  res.json({ ok: true });
});

/* ---------------- kick live status (cached proxy) ---------------- */
const kickCache = new Map();
app.get('/api/kick/:slug', async (req, res) => {
  const slug = String(req.params.slug || '').toLowerCase();
  if (!/^[a-z0-9_]{2,30}$/.test(slug)) return res.status(400).json({ error: 'bad slug' });
  const hit = kickCache.get(slug);
  if (hit && Date.now() - hit.at < 20000) return res.json(hit.data);
  let data = { slug, live: null, title: '', viewers: 0, url: `https://kick.com/${slug}` };
  try {
    const r = await fetch(`https://kick.com/api/v2/channels/${slug}`, {
      headers: { 'user-agent': 'Mozilla/5.0 (compatible; smokerz-ug/1.0)', accept: 'application/json' },
      signal: AbortSignal.timeout(6000),
    });
    if (r.ok) {
      const j = await r.json();
      const ls = j.livestream || null;
      data = {
        slug,
        live: Boolean(ls),
        title: (ls && ls.session_title) || j.user?.bio || '',
        viewers: (ls && ls.viewer_count) || 0,
        thumb: (ls && ls.thumbnail?.url) || j.banner_image?.url || '',
        url: `https://kick.com/${slug}`,
      };
    }
  } catch {}
  kickCache.set(slug, { at: Date.now(), data });
  res.json(data);
});

app.get('/api/leaderboard', (_req, res) => {
  const rows = db.prepare("SELECT name, buds, json_array_length(collected) AS finds FROM players WHERE name != '' ORDER BY finds DESC, buds DESC LIMIT 10").all();
  res.json(rows);
});




/* ---------------- leaked-code dashboard ---------------- */
const leak = initLeak(ROOT);
const leakU = (req) => String(req.query.u || req.body?.u || 'anon').slice(0, 40);

app.get('/api/leak/feed', (req, res) => res.json(leak.feed(req.query, leakU(req))));
app.get('/api/leak/stats', (_req, res) => res.json(leak.stats()));
app.get('/api/leak/code/:platform/:code', (req, res) => {
  const hit = leak.code(req.params.platform, String(req.params.code).toUpperCase());
  if (!hit) return res.status(404).json({ found: false });
  res.json(hit);
});
app.get('/api/leak/id/:id', (req, res) => res.json(leak.id(req.params.id) || { found: false }));
app.get('/api/leak/claims', (req, res) => res.json(leak.claims(leakU(req))));
app.post('/api/leak/claim', (req, res) => {
  const state = leak.claim(leakU(req), Number(req.body?.id), String(req.body?.state || 'claimed'));
  if (!state) return res.status(400).json({ ok: false });
  res.json({ ok: true, state });
});
app.get('/api/leak/prefs', (req, res) => res.json(leak.prefs(leakU(req))));
app.post('/api/leak/prefs', (req, res) => {
  const u = leakU(req); const b = req.body || {};
  const cur = leak.prefs(u);
  db.prepare(`INSERT INTO leak_prefs (user, min_value, currency, density, theme, muted, alerts, quiet)
    VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(user) DO UPDATE SET min_value=excluded.min_value, currency=excluded.currency,
    density=excluded.density, theme=excluded.theme, muted=excluded.muted, alerts=excluded.alerts, quiet=excluded.quiet`)
    .run(u, Number(b.min_value ?? cur.min_value), String(b.currency ?? cur.currency), String(b.density ?? cur.density),
      String(b.theme ?? cur.theme), JSON.stringify(b.muted ?? cur.muted), JSON.stringify(b.alerts ?? cur.alerts), String(b.quiet ?? cur.quiet));
  res.json({ ok: true });
});
app.get('/api/leak/ops', (_req, res) => res.json(leak.ops()));
app.get(['/leak', '/code/:platform/:code'], (_req, res) => res.sendFile(join(ROOT, 'public', 'leak.html')));

/* ---------------- story: THE SUPPLY RUN ---------------- */
const STORY = [
  { title: 'Bad blood at the HQ', hint: 'talk to Traystrees50 outside the HQ', reward: 60 },
  { title: 'Pull the manifest', hint: 'crack the BONDED warehouse at the docks', reward: 120 },
  { title: 'Get it decoded', hint: 'pay the bazaar decoder', reward: 140 },
  { title: 'Plant the relay', hint: 'set the decoder on the tunnel relay', reward: 180 },
  { title: 'Take the courier seal', hint: 'win the seal at the arena pit', reward: 220 },
  { title: 'Run it to Creator Row', hint: 'hand the seal to MoonbootMurphy', reward: 400 },
];

const storyOf = (id) => (db.prepare('SELECT step FROM story WHERE player = ?').get(id) || { step: 0 }).step;

app.get('/api/story/:id', (req, res) => {
  const id = clean(req.params.id, 40);
  const step = storyOf(id);
  res.json({ step, total: STORY.length, beat: STORY[step] || null, done: step >= STORY.length });
});

app.post('/api/story', (req, res) => {
  const id = clean(req.body?.id, 40);
  const step = Number(req.body?.step) || 0;
  if (!id) return res.json({ ok: false });
  if (step !== storyOf(id)) return res.json({ ok: false, step: storyOf(id) });
  const beat = STORY[step];
  db.prepare('INSERT INTO story (player, step, ts) VALUES (?, ?, ?) ON CONFLICT(player) DO UPDATE SET step=excluded.step, ts=excluded.ts')
    .run(id, step + 1, Date.now());
  res.json({ ok: true, step: step + 1, reward: beat?.reward || 0, done: step + 1 >= STORY.length, next: STORY[step + 1] || null });
});

/* ---------------- achievements + weekly event ---------------- */
const ACH = {
  first_find: { name: 'First Pull', blurb: 'Find your first item', buds: 25 },
  ten_finds: { name: 'Sweeper', blurb: 'Find 10 items', buds: 80 },
  quarter_hunt: { name: 'Quarter Hunt', blurb: 'Find 10 of 40', buds: 120 },
  full_hunt: { name: 'The GOAT', blurb: 'Find every item', buds: 500 },
  level_5: { name: 'Known Face', blurb: 'Reach level 5', buds: 100 },
  level_10: { name: 'Underground Royalty', blurb: 'Reach level 10', buds: 250 },
  rich_500: { name: 'Buds Heavy', blurb: 'Hold 500 buds', buds: 60 },
  builder_10: { name: 'Architect', blurb: 'Place 10 blocks', buds: 70 },
  cartographer: { name: 'Cartographer', blurb: 'Visit all nine districts', buds: 150 },
  arena_champ: { name: 'Pit Champion', blurb: 'Step into the arena pit', buds: 100 },
  shopaholic: { name: 'Regular', blurb: 'Buy 5 times from any shop', buds: 60 },
  crew_up: { name: 'Crewed Up', blurb: 'Add a friend', buds: 40 },
};

app.post('/api/achievements', (req, res) => {
  const id = clean(req.body?.id, 40);
  const key = clean(req.body?.key, 30);
  if (!id || !/^[a-z0-9_]{2,30}$/.test(key)) return res.json({ ok: false });
  const had = db.prepare('SELECT 1 FROM achievements WHERE player = ? AND key = ?').get(id, key);
  if (had) return res.json({ ok: true, fresh: false });
  db.prepare('INSERT INTO achievements (player, key, ts) VALUES (?, ?, ?)').run(id, key, Date.now());
  res.json({ ok: true, fresh: true, reward: ACH[key]?.buds || 0, name: ACH[key]?.name || key });
});

app.get('/api/achievements/:id', (req, res) => {
  const rows = db.prepare('SELECT key, ts FROM achievements WHERE player = ? ORDER BY ts DESC').all(clean(req.params.id, 40));
  res.json(rows.map((r) => ({ key: r.key, ts: r.ts, name: ACH[r.key]?.name || r.key, blurb: ACH[r.key]?.blurb || '', buds: ACH[r.key]?.buds || 0 })));
});

app.get('/api/achievements', (_req, res) => res.json(Object.entries(ACH).map(([key, a]) => ({ key, ...a }))));

// patient-derived level so the server and client agree
const levelOf = (finds, buds) => 1 + Math.floor(Math.sqrt(Math.max(0, finds) * 2 + Math.max(0, buds) / 25));

app.get('/api/week', (_req, res) => {
  const week = Math.floor(Date.now() / 604800000);
  const roster = [
    { kind: 'buds', label: 'DOUBLE BUDS', blurb: 'every pickup pays double', mult: 2 },
    { kind: 'mythic', label: 'LEGEND WEEK', blurb: 'rare spawns are denser', mult: 1 },
    { kind: 'xp', label: 'XP SURGE', blurb: 'double XP on everything', mult: 2 },
    { kind: 'market', label: 'MARKET WEEK', blurb: 'shops are 25% off', mult: 0.75 },
  ];
  res.json({ week, ...roster[week % roster.length] });
});

app.get('/api/profile/:id', (req, res) => {
  const row = db.prepare('SELECT id, name, buds, collected, updated FROM players WHERE id = ?').get(clean(req.params.id, 40));
  if (!row) return res.json({ found: false });
  let finds = 0;
  try { finds = JSON.parse(row.collected || '[]').length; } catch {}
  const ach = db.prepare('SELECT key FROM achievements WHERE player = ?').all(row.id).map((r) => r.key);
  const rank = db.prepare('SELECT COUNT(*) AS n FROM players WHERE json_array_length(collected) > ?').get(finds).n;
  res.json({
    found: true, name: row.name, buds: row.buds, finds, level: levelOf(finds, row.buds),
    xp: finds * 10 + Math.floor(row.buds / 5), rank: rank + 1, achievements: ach, joined: row.updated,
  });
});

/* ---------------- creators + announcements ---------------- */
const ADMIN_PASS = (process.env.ADMIN_PASS || process.env.ADMIN_KEY || '').trim(); // no default: set ADMIN_PASS to enable admin
const SECRET = process.env.SESSION_SECRET || randomBytes(16).toString('hex');
const sessions = new Set();
const cookieOf = (req) => (String(req.headers.cookie || '').match(/(?:^|; )adm=([^;]+)/) || [])[1] || '';

function sign(v) { return createHmac('sha256', SECRET).update(v).digest('hex').slice(0, 32); }
function issueSession(res) {
  const raw = randomBytes(12).toString('hex');
  sessions.add(raw);
  res.set('set-cookie', `adm=${raw}.${sign(raw)}; HttpOnly; Path=/; SameSite=None; Secure; Max-Age=604800`);
}
const adminOk = (req) => {
  const c = cookieOf(req);
  const [raw, mac] = c.split('.');
  if (raw && mac && sessions.has(raw) && timingSafeEqual(Buffer.from(sign(raw)), Buffer.from(mac))) return true;
  const key = String(req.headers['x-admin-key'] || req.query.key || '');
  if (key && ADMIN_PASS && key === ADMIN_PASS) return true;
  return false;
};

app.post('/api/admin/login', (req, res) => {
  if (!ADMIN_PASS || String(req.body?.pass || '') !== ADMIN_PASS) return res.status(401).json({ error: 'bad password' });
  issueSession(res);
  res.json({ ok: true });
});
app.get('/api/admin/me', (req, res) => res.json({ admin: adminOk(req) }));
app.post('/api/admin/logout', (req, res) => {
  const [raw] = cookieOf(req).split('.');
  sessions.delete(raw);
  res.set('set-cookie', 'adm=; Max-Age=0; Path=/');
  res.json({ ok: true });
});

// uploads
mkdirSync(join(ROOT, 'data', 'uploads'), { recursive: true });
app.use('/uploads', express.static(join(ROOT, 'data', 'uploads')));
app.post('/api/admin/upload', (req, res) => {
  if (!adminOk(req)) return res.status(401).json({ error: 'admin only' });
  const m = /^data:image\/(png|jpe?g|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(req.body?.data || ''));
  if (!m) return res.status(400).json({ error: 'png/jpg/webp base64 required' });
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > 1_500_000) return res.status(400).json({ error: 'too big (1.5mb max)' });
  const name = `${Date.now().toString(36)}-${randomBytes(4).toString('hex')}.${m[1] === 'jpg' ? 'jpg' : m[1]}`;
  writeFileSync(join(ROOT, 'data', 'uploads', name), buf);
  res.json({ ok: true, url: `/uploads/${name}` });
});

// events
app.get('/api/events', (_req, res) => res.json(db.prepare('SELECT * FROM events ORDER BY starts ASC LIMIT 20').all()));
app.post('/api/events', (req, res) => {
  if (!adminOk(req)) return res.status(401).json({ error: 'admin only' });
  const b = req.body || {};
  if (!b.title) return res.status(400).json({ error: 'title required' });
  db.prepare('INSERT INTO events (title, body, starts, x, z, ts) VALUES (?,?,?,?,?,?)')
    .run(clean(b.title, 90), clean(b.body, 400), Number(b.starts) || 0, Number(b.x) || 0, Number(b.z) || 0, Date.now());
  res.json({ ok: true });
});
app.delete('/api/events/:id', (req, res) => {
  if (!adminOk(req)) return res.status(401).json({ error: 'admin only' });
  db.prepare('DELETE FROM events WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

// custom collectible spawns + featured
app.get('/api/hunt/custom', (_req, res) => res.json(db.prepare('SELECT * FROM hunt_custom ORDER BY id DESC LIMIT 100').all()));
app.post('/api/hunt/custom', (req, res) => {
  if (!adminOk(req)) return res.status(401).json({ error: 'admin only' });
  const b = req.body || {};
  if (!b.type) return res.status(400).json({ error: 'type required' });
  db.prepare('INSERT INTO hunt_custom (type, x, z, note, ts) VALUES (?,?,?,?,?)')
    .run(clean(b.type, 24), Number(b.x) || 0, Number(b.z) || 0, clean(b.note, 120), Date.now());
  res.json({ ok: true });
});
app.delete('/api/hunt/custom/:id', (req, res) => {
  if (!adminOk(req)) return res.status(401).json({ error: 'admin only' });
  db.prepare('DELETE FROM hunt_custom WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});
app.post('/api/creators/:slug/featured', (req, res) => {
  if (!adminOk(req)) return res.status(401).json({ error: 'admin only' });
  db.prepare('UPDATE creators SET featured = ? WHERE slug = ?').run(req.body?.on ? 1 : 0, clean(req.params.slug, 40));
  res.json({ ok: true });
});
const slugify = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);

app.get('/api/creators', (_req, res) => {
  res.json(db.prepare('SELECT * FROM creators ORDER BY sort, name').all());
});

app.get('/api/announcements', (_req, res) => {
  res.json(db.prepare('SELECT * FROM announcements ORDER BY pinned DESC, ts DESC LIMIT 20').all());
});

app.post('/api/creators', (req, res) => {
  if (!adminOk(req)) return res.status(401).json({ error: 'bad admin key' });
  const b = req.body || {};
  if (!b.name) return res.status(400).json({ error: 'name required' });
  const slug = slugify(b.slug || b.name);
  const row = {
    slug, name: clean(b.name, 40), role: clean(b.role, 20) || 'CREATOR', bio: clean(b.bio, 400),
    kick: clean(b.kick, 160), discord: clean(b.discord, 160), social: clean(b.social, 160),
    color: clean(b.color, 12) || '#39ff9b',
    outfit: JSON.stringify(b.outfit || {}).slice(0, 600), hangout: clean(b.hangout, 80),
    live: b.live ? 1 : 0, sort: Number(b.sort) || 100, image: clean(b.image, 200),
    featured: b.featured ? 1 : 0, billboard: clean(b.billboard, 140),
  };
  db.prepare(`INSERT INTO creators (slug,name,role,bio,kick,discord,social,color,outfit,hangout,live,sort,image,featured,billboard)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(slug) DO UPDATE SET name=excluded.name, role=excluded.role, bio=excluded.bio, kick=excluded.kick,
      discord=excluded.discord, social=excluded.social, color=excluded.color, outfit=excluded.outfit,
      hangout=excluded.hangout, live=excluded.live, sort=excluded.sort, image=excluded.image,
      featured=excluded.featured, billboard=excluded.billboard`)
    .run(row.slug, row.name, row.role, row.bio, row.kick, row.discord, row.social, row.color, row.outfit, row.hangout, row.live, row.sort, row.image, row.featured, row.billboard);
  res.json({ ok: true, slug });
});

app.delete('/api/creators/:slug', (req, res) => {
  if (!adminOk(req)) return res.status(401).json({ error: 'bad admin key' });
  db.prepare('DELETE FROM creators WHERE slug = ?').run(clean(req.params.slug, 40));
  res.json({ ok: true });
});

app.post('/api/creators/:slug/live', (req, res) => {
  if (!adminOk(req)) return res.status(401).json({ error: 'bad admin key' });
  db.prepare('UPDATE creators SET live = ? WHERE slug = ?').run(req.body?.live ? 1 : 0, clean(req.params.slug, 40));
  res.json({ ok: true });
});

app.post('/api/announcements', (req, res) => {
  if (!adminOk(req)) return res.status(401).json({ error: 'bad admin key' });
  const b = req.body || {};
  if (!b.title) return res.status(400).json({ error: 'title required' });
  db.prepare('INSERT INTO announcements (title, body, ts, pinned) VALUES (?,?,?,?)')
    .run(clean(b.title, 90), clean(b.body, 600), Date.now(), b.pinned ? 1 : 0);
  res.json({ ok: true });
});

app.delete('/api/announcements/:id', (req, res) => {
  if (!adminOk(req)) return res.status(401).json({ error: 'bad admin key' });
  db.prepare('DELETE FROM announcements WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

/* seed the real, supplied links only */
{
  const seed = [
    { slug: 'traystrees50', name: 'Traystrees50', role: 'FOUNDER', bio: 'Founder of the Sektion. Runs the underground.', kick: 'https://kick.com/traystrees50', discord: 'https://discord.gg/UQNa3x7ZUM', color: '#39ff9b', sort: 1 },
    { slug: 'moonbootmurphy', name: 'MoonbootMurphy', role: 'CREATOR', bio: 'Sektion crew.', kick: 'https://www.kick.com/moonbootmurphy', discord: '', color: '#a06bff', sort: 10 },
    { slug: 'wino87', name: 'Wino87', role: 'CREATOR', bio: 'Sektion crew.', kick: 'https://kick.com/wino87', discord: 'https://discord.gg/8gD8Fd8Zbw', color: '#e8b53c', sort: 11 },
    { slug: 'perpertium', name: 'Perpertium', role: 'CREATOR', bio: 'Players Edge.', kick: 'https://kick.com/perpertium', discord: 'https://discord.gg/t4hm7uYP2R', color: '#7fd7ff', sort: 12 },
    { slug: 'ladylotus', name: 'LadyLotus', role: 'CREATOR', bio: 'Sektion crew.', kick: '', discord: 'https://discord.gg/ladylotus', color: '#ff9ecb', sort: 13 },
  ];
  const ins = db.prepare(`INSERT INTO creators (slug,name,role,bio,kick,discord,color,sort) VALUES (?,?,?,?,?,?,?,?)
    ON CONFLICT(slug) DO NOTHING`);
  for (const c of seed) ins.run(c.slug, c.name, c.role, c.bio, c.kick, c.discord, c.color, c.sort);
  if (!db.prepare('SELECT 1 FROM announcements LIMIT 1').get()) {
    db.prepare('INSERT INTO announcements (title, body, ts, pinned) VALUES (?,?,?,1)')
      .run('Season 1 is live', 'The Underground is open. Hunt, build, drive. Welcome code SELFMADE.', Date.now());
  }
}

/* ---------------- friends ---------------- */
app.get('/api/friends/:id', (req, res) => {
  res.json(db.prepare('SELECT friend FROM friends WHERE player = ?').all(clean(req.params.id, 40)).map((r) => r.friend));
});
app.post('/api/friends', (req, res) => {
  const p = clean(req.body?.player, 40), f = clean(req.body?.friend, 40);
  if (!p || !f) return res.status(400).json({ error: 'player+friend required' });
  if (req.body?.on) db.prepare('INSERT OR IGNORE INTO friends (player, friend, ts) VALUES (?,?,?)').run(p, f, Date.now());
  else db.prepare('DELETE FROM friends WHERE player = ? AND friend = ?').run(p, f);
  res.json({ ok: true });
});

/* ---------------- realtime ---------------- */
const server = createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });
const EMOTES = new Set(['wave', 'dance', 'point', 'smoke']);
const live = new Map();
const chatHistory = [];
const MAX_PEERS = 80;
const WORLD_LIMIT = 520;

const clampNum = (v, lo, hi) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : 0;
};

wss.on('connection', (ws) => {
  ws.state = { id: '', name: 'guest', x: 0, y: 0, z: 0, yaw: 0, color: '#39ff9b' };
  live.set(ws, ws.state);
  if (live.size > MAX_PEERS) { ws.close(); return; }
  ws.send(JSON.stringify({ t: 'welcome', count: live.size, history: chatHistory.slice(-12) }));

  ws.on('message', (raw) => {
    let m;
    try { m = JSON.parse(raw.toString().slice(0, 2000)); } catch { return; }
    if (m.t === 'hi') {
      ws.state.id = clean(m.id, 40);
      ws.state.name = clean(m.name, 20) || 'guest';
      ws.state.color = clean(m.color, 12) || '#39ff9b';
      ws.state.x = Number(m.x) || 0; ws.state.z = Number(m.z) || 0;
      broadcast({ t: 'join', id: ws.state.id, name: ws.state.name });
      ws.send(JSON.stringify({ t: 'you', id: ws.state.id }));
    } else if (m.t === 'pos') {
      ws.state.x = clampNum(m.x, -WORLD_LIMIT, WORLD_LIMIT);
      ws.state.y = clampNum(m.y, -5, 90);
      ws.state.z = clampNum(m.z, -WORLD_LIMIT, WORLD_LIMIT);
      ws.state.yaw = clampNum(m.yaw, -7, 7);
    } else if (m.t === 'emote') {
      const kind = clean(m.kind, 12);
      if (!EMOTES.has(kind)) return;
      ws.state.emote = kind;
      ws.state.emoteAt = Date.now();
      broadcast({ t: 'emote', id: ws.state.id, kind });
    } else if (m.t === 'chat') {
      const text = clean(m.text, 160).replace(/[<>]/g, '');
      if (!text) return;
      const now = Date.now();
      if (now - (ws.lastChat || 0) < 900) return;
      ws.lastChat = now;
      const line = { name: ws.state.name, text, ts: now };
      chatHistory.push(line);
      if (chatHistory.length > 40) chatHistory.shift();
      broadcast({ t: 'chat', ...line });
    }
  });
  ws.on('close', () => {
    live.delete(ws);
    if (ws.state.id) broadcast({ t: 'leave', id: ws.state.id, name: ws.state.name });
  });
  ws.on('error', () => live.delete(ws));
});

function broadcast(obj) {
  const data = JSON.stringify(obj);
  for (const ws of live.keys()) if (ws.readyState === 1) ws.send(data);
}

setInterval(() => {
  const now = Date.now();
  const people = [...live.values()]
    .filter((s) => s.id)
    .map((s) => ({
      id: s.id, name: s.name, x: s.x, y: s.y, z: s.z, yaw: s.yaw, color: s.color,
      emote: now - (s.emoteAt || 0) < 4000 ? s.emote : '',
    }));
  broadcast({ t: 'peers', n: people.length + 1, people });
}, 120);

server.listen(PORT, () => console.log(`[underground] http://localhost:${PORT}  · realtime on /ws`));
