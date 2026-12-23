# DEPLOY

## Shape of the app
Static client (`public/`) + tiny Node API (`server.js`: SQLite saves, creators, events, uploads, `/ws` realtime).
Two hosting modes:

### A. Full game (recommended) — any Node free tier
Render / Fly.io / Railway free tier, or a VPS:
1. push the repo, set env `ADMIN_PASS` and `PORT`
2. build: `npm install`; start: `npm start`
3. attach a disk if you want `data/` (saves, uploaded images) to survive redeploys
Works because the server is one process serving `public/` plus `/api` and `/ws`.

### B. Static client only — Cloudflare Pages / Netlify / Vercel / GitHub Pages
1. publish directory: `public`
2. the game boots and plays; saves fall back to `localStorage`
3. without `server.js` you lose: cloud saves, creator directory, events, chat, leaderboard, admin — because `/api` and `/ws` are absent
No build step is needed; it is plain HTML/CSS/JS with an import map to `three`.

## Cloudflare Pages specifics
`wrangler pages deploy public` — or connect the repo with build command `none` and output `public`.
Cloudflare's free tier also runs the API if you convert `server.js` into a Worker (SQLite would become D1).

## GitHub Pages
Push `public/` to a repo branch and enable Pages. Works, same static limits as B.

## Note on `node:sqlite`
`server.js` imports `node:sqlite`, so the host needs Node 22+ (`NODE_OPTIONS=--experimental-sqlite` on older 22 builds).

## Future updates
1. `git pull`, `npm install`, restart the service.
2. Content changes need no deploy: creators, events, drops, announcements all go through `/admin.html`.
3. Schema changes: add `ALTER TABLE` guarded statements (see the creator columns) so existing DBs upgrade in place.
