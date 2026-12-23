# Architecture

## Client

`frontend/js/game.js` owns the loop: three.js renderer, third-person controller, camera rig,
build/craft, vehicles, saves and UI wiring. It imports:

- `world.js` — terrain, nine districts, roads, buildings, chunk groups, colliders, resource nodes
- `hunt.js` — collectible types, rarities, spawn scatter, vault puzzle
- `progression.js` — missions, XP table, achievements, daily/weekly challenges
- `community.js` — creator row, billboards, portals (fed by `/api/creators`)
- `/audio/sfx.js` — WebAudio blips

Everything is client-side state in `state`, `huntProgress` and `prog`. The only server data is
saves, creator/event/drop rows, uploads and the websocket.

## Server

`backend/server.js` is one express process:

| route | auth | purpose |
| --- | --- | --- |
| `GET /api/load/:id`, `POST /api/save` | none | save blob per player id |
| `GET /api/creators`, `/api/events`, `/api/drops`, `/api/announcements` | none | public content |
| `POST /api/friends` | none | friend list per player |
| `GET /api/leaderboard` | none | buds ranking |
| `POST /api/admin/login` | password | sets a signed cookie |
| `/api/admin/*` | cookie | create/edit content, uploads |
| `/ws` | none | presence + chat |

SQLite tables: `players`, `creators`, `events`, `announcements`, `drops`, `friends`.
Uploads land in `data/uploads` and are served from `/uploads`.

## Extension points

- **Shared building** — blocks already round-trip through the save blob; move them to their own
  table plus a `blocks` websocket channel to broadcast placement.
- **Creator art on billboards** — `community.js` already loads `creator.image` into the sign
  material; only the upload pipeline needs finishing.
- **Properties** — `state.lots` records the player's lot; a `lots` table with an owner column
  would let others visit.
- **Events** — `events` rows drive the board; a start/end column plus a scheduler would run them.

## Data flow for a find

`hunt.js` scatters entries → `collect()` in `game.js` marks taken, pays buds, writes the book,
fires achievements and `save()` → server stores the id in `collected` → next load removes taken
items. Location tracking lives in `huntProgress.found` and feeds the map.
