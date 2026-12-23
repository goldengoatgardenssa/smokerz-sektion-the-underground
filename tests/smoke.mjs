// Smoke test: boots the server on a scratch port and checks the surfaces that matter.
import { spawn } from 'node:child_process';
import { setTimeout as wait } from 'node:timers/promises';

const PORT = 3555;
const base = `http://127.0.0.1:${PORT}`;
const srv = spawn('node', ['backend/server.js'], { env: { ...process.env, PORT: String(PORT), ADMIN_PASS: 'test', STATE_DB: '' } });

let failed = 0;
const check = (name, ok) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`); if (!ok) failed++; };

try {
  for (let i = 0; i < 40; i++) {
    try { await fetch(base + '/'); break; } catch { await wait(250); }
  }
  check('index served', (await fetch(base + '/')).status === 200);
  check('client bundle', (await fetch(base + '/js/game.js')).status === 200);
  check('audio module', (await fetch(base + '/audio/sfx.js')).status === 200);
  check('logo asset', (await fetch(base + '/assets/logo.svg')).status === 200);
  check('world data', (await fetch(base + '/js/world.js')).status === 200);
  check('admin page', (await fetch(base + '/admin.html')).status === 200);
  check('creators api', (await fetch(base + '/api/creators')).ok);
  check('events api', (await fetch(base + '/api/events')).ok);
  check('leaderboard api', (await fetch(base + '/api/leaderboard')).ok);
  check('admin api locked', (await fetch(base + '/api/admin/me')).ok);
  const bad = await fetch(base + '/api/events', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"title":"x"}' });
  check('event write needs auth', bad.status === 401);
  const ok = await fetch(base + '/api/admin/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"pass":"test"}' });
  check('admin login', ok.ok);
  const uname = 'smoke_' + Math.random().toString(36).slice(2, 8);
  const reg = await fetch(base + '/api/auth/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: uname, password: 'smoke-pass-1', display: 'Smoke', playerId: 'psmoke' + uname }) }).then((r) => r.json());
  check('account register', Boolean(reg.ok && reg.token && reg.recoveryCode));
  const dup = await fetch(base + '/api/auth/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: uname, password: 'smoke-pass-1' }) });
  check('duplicate username rejected', dup.status === 409);
  const badLogin = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: uname, password: 'wrong-pass' }) });
  check('wrong password rejected', badLogin.status === 401);
  const login = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: uname, password: 'smoke-pass-1' }) }).then((r) => r.json());
  check('account login', Boolean(login.ok && login.token));
  const authH = { 'content-type': 'application/json', authorization: `Bearer ${login.token}` };
  const put = await fetch(base + '/api/account/save', { method: 'POST', headers: authH, body: JSON.stringify({ save: { buds: 123, collected: ['h1'] } }) });
  check('cloud save write', put.ok);
  const got = await fetch(base + '/api/account/save', { headers: authH }).then((r) => r.json());
  check('cloud save read back', got.found && got.save.buds === 123);
  const noAuth = await fetch(base + '/api/account/save');
  check('cloud save needs sign-in', noAuth.status === 401);
  const steal = await fetch(base + '/api/save', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: reg.playerId, buds: 999999 }) });
  check('account save cannot be overwritten by guest', steal.status === 403);
  const rec = await fetch(base + '/api/auth/recover', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: uname, recoveryCode: reg.recoveryCode, password: 'smoke-pass-2' }) }).then((r) => r.json());
  check('recovery code resets password', Boolean(rec.ok && rec.recoveryCode && rec.recoveryCode !== reg.recoveryCode));
} finally {
  srv.kill();
  console.log(failed ? `\n${failed} failed` : '\nall passed');
  process.exit(failed ? 1 : 0);
}
