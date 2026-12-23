// Player accounts: sign in / create / recover, cloud save, guest fallback.
// Talks to the backend when it is reachable; on the static GitHub Pages host
// (no API) accounts live in a hashed local vault on this device instead, so
// sign-in still restores your session here. The UI says which mode is active.
import { API } from './api.js';

const TOKEN_KEY = 'sz-token';
const USER_KEY = 'sz-user';
const VAULT_KEY = 'sz-vault'; // local accounts: {username: {salt, hash, recSalt, recHash, playerId, display, save}}
const SESSION_KEY = 'sz-local-session';

export const auth = {
  mode: 'unknown', // 'cloud' | 'device' | 'guest'
  username: localStorage.getItem(USER_KEY) || '',
  token: localStorage.getItem(TOKEN_KEY) || '',
};

const enc = new TextEncoder();
async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', enc.encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
const randHex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, '0')).join('');
const vault = () => { try { return JSON.parse(localStorage.getItem(VAULT_KEY) || '{}'); } catch { return {}; } };
const saveVault = (v) => localStorage.setItem(VAULT_KEY, JSON.stringify(v));

async function api(path, opts = {}) {
  const res = await fetch(API(path), {
    ...opts,
    headers: { 'content-type': 'application/json', ...(auth.token ? { authorization: `Bearer ${auth.token}` } : {}), ...(opts.headers || {}) },
  });
  const data = await res.json().catch(() => null);
  if (!data || typeof data !== 'object' || (!('ok' in data) && !('error' in data) && !('found' in data))) {
    throw new Error('api-offline');
  }
  return { status: res.status, data };
}

export async function apiReachable() {
  try {
    const { data } = await api('/api/auth/me');
    return Boolean(data);
  } catch { return false; }
}

function remember(username, token, mode) {
  auth.username = username;
  auth.mode = mode;
  localStorage.setItem(USER_KEY, username);
  if (token) { auth.token = token; localStorage.setItem(TOKEN_KEY, token); }
  if (mode === 'device') localStorage.setItem(SESSION_KEY, username);
}

export async function register(username, password, display, playerId) {
  username = username.trim().toLowerCase();
  try {
    const { status, data } = await api('/api/auth/register', {
      method: 'POST', body: JSON.stringify({ username, password, display, playerId }),
    });
    if (!data.ok) return { error: data.error || `sign-up failed (${status})` };
    remember(data.username, data.token, 'cloud');
    return { ok: true, mode: 'cloud', playerId: data.playerId, display: data.display, recoveryCode: data.recoveryCode };
  } catch {
    // device vault fallback (static host)
    const v = vault();
    if (v[username]) return { error: 'that username is taken on this device' };
    const salt = randHex(16);
    const recoveryCode = randHex(6).toUpperCase().replace(/(.{4})(.{4})(.{4})/, '$1-$2-$3');
    const recSalt = randHex(16);
    v[username] = {
      salt, hash: await sha256(salt + password),
      recSalt, recHash: await sha256(recSalt + recoveryCode.replace(/-/g, '')),
      playerId, display: display || username, save: null, created: Date.now(),
    };
    saveVault(v);
    remember(username, '', 'device');
    return { ok: true, mode: 'device', playerId, display: v[username].display, recoveryCode };
  }
}

export async function login(username, password) {
  username = username.trim().toLowerCase();
  try {
    const { data } = await api('/api/auth/login', { method: 'POST', body: JSON.stringify({ username, password }) });
    if (!data.ok) return { error: data.error || 'sign-in failed' };
    remember(data.username, data.token, 'cloud');
    return { ok: true, mode: 'cloud', playerId: data.playerId, display: data.display };
  } catch {
    const rec = vault()[username];
    if (!rec) return { error: 'no account with that username on this device (cloud accounts need the game server)' };
    if ((await sha256(rec.salt + password)) !== rec.hash) return { error: 'wrong username or password' };
    remember(username, '', 'device');
    return { ok: true, mode: 'device', playerId: rec.playerId, display: rec.display };
  }
}

export async function recover(username, recoveryCode, password) {
  username = username.trim().toLowerCase();
  try {
    const { data } = await api('/api/auth/recover', {
      method: 'POST', body: JSON.stringify({ username, recoveryCode, password }),
    });
    if (!data.ok) return { error: data.error || 'recovery failed' };
    remember(data.username, data.token, 'cloud');
    return { ok: true, mode: 'cloud', playerId: data.playerId, display: data.display, recoveryCode: data.recoveryCode };
  } catch {
    const v = vault();
    const rec = v[username];
    const code = recoveryCode.replace(/[^a-z0-9]/gi, '').toUpperCase();
    if (!rec || (await sha256(rec.recSalt + code)) !== rec.recHash) return { error: 'wrong username or recovery code' };
    rec.salt = randHex(16);
    rec.hash = await sha256(rec.salt + password);
    const fresh = randHex(6).toUpperCase().replace(/(.{4})(.{4})(.{4})/, '$1-$2-$3');
    rec.recSalt = randHex(16);
    rec.recHash = await sha256(rec.recSalt + fresh.replace(/-/g, ''));
    saveVault(v);
    remember(username, '', 'device');
    return { ok: true, mode: 'device', playerId: rec.playerId, display: rec.display, recoveryCode: fresh };
  }
}

export async function restoreSession() {
  if (auth.token && auth.username) {
    try {
      const { data } = await api('/api/auth/me');
      if (data.ok) { auth.mode = 'cloud'; return { ok: true, mode: 'cloud', playerId: data.playerId, display: data.display, username: data.username }; }
    } catch { /* fall through to device session */ }
  }
  const localUser = localStorage.getItem(SESSION_KEY) || '';
  if (localUser && vault()[localUser]) {
    auth.username = localUser;
    auth.mode = 'device';
    const rec = vault()[localUser];
    return { ok: true, mode: 'device', playerId: rec.playerId, display: rec.display, username: localUser };
  }
  auth.mode = 'guest';
  return { ok: false };
}

export async function signOut() {
  try { if (auth.token) await api('/api/auth/logout', { method: 'POST', body: '{}' }); } catch {}
  auth.token = '';
  auth.username = '';
  auth.mode = 'guest';
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  localStorage.removeItem(SESSION_KEY);
}

export async function loadAccountSave() {
  if (auth.mode === 'cloud' && auth.token) {
    try {
      const { data } = await api('/api/account/save');
      if (data.found) return data.save;
    } catch {}
    return null;
  }
  if (auth.mode === 'device' && auth.username) return vault()[auth.username]?.save || null;
  return null;
}

export async function storeAccountSave(save) {
  if (auth.mode === 'cloud' && auth.token) {
    try { await api('/api/account/save', { method: 'POST', body: JSON.stringify({ save }) }); return true; }
    catch { return false; }
  }
  if (auth.mode === 'device' && auth.username) {
    const v = vault();
    if (v[auth.username]) { v[auth.username].save = save; saveVault(v); return true; }
  }
  return false;
}
