# Deployment

## Shape

`backend/server.js` serves `public/` plus `/api` and `/ws` (SQLite saves, creators, events, uploads, realtime).
Build the client with `npm run build` (copies `frontend/` + `assets/` + `audio/` into `public/`).

## A. Full game — any Node free tier (recommended)

Render / Fly.io / Railway / a VPS:

1. set env `ADMIN_PASS` and `PORT=3400`
2. `npm ci && npm run build && npm start`
3. mount a volume at `data/` so saves and uploaded images survive redeploys

## B. Static client — Cloudflare Pages / Netlify / Vercel / GitHub Pages

1. build command `npm run build`, publish directory `public`
2. the game plays and saves to localStorage
3. `/api` and `/ws` are absent, so no cloud saves, chat, directory, leaderboard or admin

## Android

`android/` is a WebView shell — set `GAME_URL` in `app/build.gradle`, build with Android Studio.

## Env

| key | meaning |
| --- | --- |
| `PORT` | http port |
| `ADMIN_PASS` | admin dashboard password (change it) |
| `SESSION_SECRET` | optional, keeps admin logins across restarts |

## Schema changes

Add guarded statements so old databases upgrade in place:

```js
try { db.exec('ALTER TABLE creators ADD COLUMN image TEXT'); } catch {}
```
