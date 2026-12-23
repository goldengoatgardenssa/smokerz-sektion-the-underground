# SMOKERZ SEKTION: THE UNDERGROUND
presented by Traystrees50 · SELFMADE

Browser 3D open world: drive, build, craft, hunt 40 hidden items, run missions to the HQ.
Runs on three.js with a Node/express save back-end.

## Run
1. Node 24+
2. `npm install`
3. `node server.js` → http://localhost:3400

Windows one-click: `start.bat`.

## Controls
- WASD / arrows, Space jump, mouse-drag or wheel = look and zoom
- E interact (pick up, gather wood/stone, HQ hand-in)
- F enter/leave car or bike
- B build mode (click place, right-click remove), C crafting
- Esc pause · mobile: left stick, right buttons

## Systems
- world: procedural hills, city grid, roads, HQ, trees, rocks, tufts, distant ridge
- progress: localStorage + server (/api/save, /api/load) — position, finds, inventory, missions, placed blocks, buds
- social: /api/players ghosts, /api/leaderboard, Discord/Kick links
- 5 missions: find HQ, 5 eggs, deliver 3 seeds, drive 200 m, place 6 blocks

## Layout
- `server.js` save/leaderboard API, SQLite in `data/`
- `public/game.js` world, controls, systems
- `public/index.html`, `public/style.css` shell, HUD, menu, mobile pad

## World (chunk 03)
Six connected districts on one road graph (ring + spokes): The Sektion, The Trap District,
The Greenlands, Goat Estates, The Lost Tunnels, Creator Row. Terrain is height-mapped per
district, props are bucketed into 40u chunks and culled past 210u. Enterable interiors sit on
a lower shelf and are reached by doors: apartments, shops, arcade, lounge, vault, houses,
property office, studios, garage, HQ. Shops sell stock for buds, the vault pays a one-off
legendary reward. Day/night runs a 8-minute cycle driving sun, sky dome, fog and exposure;
rain toggles with fog squeeze, lakes use animated water, trees sway.

## Multiplayer + admin (chunk 09)
Realtime on the same HTTP server via `ws` at `/ws`: side handshake, 7Hz position broadcast,
capsule peers with name tags, chat (Enter, 900ms rate limit), live player count, friend flags
in SQLite. Admin is cookie-gated (`ADMIN_PASS`, HMAC-signed session cookie, HttpOnly) with
`/admin.html` covering creators, image upload (png/jpg/webp, 1.5MB), featured flags, events,
hunt drop placement and announcements. Featured creators and admin-placed drops reach the game
without a rebuild.

## Community (chunk 08)
Creator data lives in SQLite, never in code. `ADMIN_KEY` (default `smoke`) guards the dashboard at
`/admin.html`: add/edit/delete creators, set live flags, post and delete announcements. The game
pulls `/api/creators` and `/api/announcements` at load and refreshes every 60s. The Traystrees50
HQ is a real building with the founder NPC, gold GOAT statue, studio screen (opens Kick), Discord
portal, trophy wall and creator directory board; each creator gets a billboard, an NPC and a
profile card built from their row (Kick/Discord/social buttons). Only supplied links are seeded.

## Progression (chunk 07)
XP curve with 40 levels, level-up unlocks (block styles, hats, vehicles, GOAT outfit) and an
on-screen XP bar. Fourteen-entry mission journal across HUNT/EXPLORE/SECRET/DRIVE/DELIVERY/BUILD
with per-mission progress, tracking, and a projected world marker (beacon + label) pointing at
the objective. Two checkpoint time trials with fail timers, parcel delivery between HQ and the
Trap/Creator Row, block-variety competition scoring, ten achievements over real statistics,
and a stats panel. Daily/weekly challenges from chunk 06 remain in force.

## The hunt (chunk 06)
Twelve collectible classes across six rarities (common → mythic), each with its own model,
bud value and hint. Discovery pops the model, plays a WebAudio blip that rises with rarity,
fires a rarity-coloured notification, writes a collection-book entry and a map-tracker point.
Book and tracker live behind the HUD "book" button, with counts, hints and taken/pending
squares. Three levers in the Lost Tunnels solve a puzzle that spawns a mythic stash.
Daily and weekly challenges are seeded from the date and pay buds on completion; completing a
whole class pays 150 and marks the book entry.

## Building and property (chunk 05)
Eight-style hotbar (1-8 keys or tap) with per-style costs, 2u grid snap, stacking on existing
blocks, live ghost preview that turns red on an invalid cell, and half-cost refund on removal.
Rare nodes: fibre in the Greenlands, scrap in the Trap, crystal in the Tunnels, each on a 25 s
respawn. Goat Estates lots are purchasable for buds, ring-marked and locked to their owner;
building is allowed inside the Sektion or on a lot you own. Placeables include working lamps
(point lights) and planters; furniture recipes added to the workbench.

## Character and vehicles (chunk 04)
Stances: walk, run, sprint (Shift / mobile »), crouch (Ctrl or X, halves speed, lowers camera),
jump with coyote time, four camera modes on V (first person through far chase), head bob and
cadence-scaled limb swing. Wardrobe (pause → wardrobe) sells hoodie/pants/sneaker colours,
hats, chain, shades and the gold GOAT outfit with horns; all applied to swappable rig parts.
Five vehicle classes with distinct acceleration, top speed and steering (sports, muscle,
motorcycle, dirt bike, ATV); garage section unlocks them for buds and delivers them to you.

## Chunk 01 status
Playable: world, third-person movement, vehicles, hunting, gathering, building, crafting,
missions, HQ, saves, ghosts, mobile controls. Verified in a real browser: pickup, craft,
place block, drive, save round-trip, restore after reload.

Next chunks: interiors, NPCs, multiplayer presence, events calendar, cosmetics shop,
soundtrack, mission authoring.
