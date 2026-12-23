# Multiplayer

## What ships

- **Presence** — every client broadcasts its position on `/ws`; the server fans out a 120 ms
  snapshot to everyone and caps the room at 80 peers.
- **Avatars** — remote players render as a compact rig built from their chosen colour, with a
  nameplate; positions are interpolated and clamped server-side to the world bounds.
- **Chat** — Enter toggles the input. Lines are rate-limited to one per 900 ms, sanitised, capped
  at 160 chars, and the last 40 are replayed to anyone joining. Speaking pops a bubble over the
  speaker's head.
- **Emotes** — keys 1-4 or the on-screen buttons send wave / dance / point / smoke; the server
  relays them with a 4 s lifetime so peers animate the correct avatar.
- **Join / leave** — explicit events so peers appear and disappear cleanly instead of ghosting.
- **Streams** — the streams panel lists every creator from the database, polls `/api/kick/:slug`
  for live state, and embeds `player.kick.com/<slug>` in an iframe so the world is watchable
  without leaving the game.

## Server rules

`backend/server.js` validates everything it relays: coordinates clamped to ±420 and y to −5..90,
yaw clamped, emote names checked against a set, chat shape-checked and rate-limited. Peers above
the cap get closed rather than degrading the room.

## Shared building

Blocks are server state. `POST /api/blocks` writes them to the `blocks` table keyed by player and
cell, and the same endpoint broadcasts put/delete events over `/ws`, so a block you place appears
on every client in range within a frame. Clients stream blocks in a 52 m radius around their
chunk and drop anything past 88 m, which keeps the scene small while builds persist between
sessions. Ownership is stored per row, so a future lot system can gate placement to an owner.

## Not built yet

- Property visits — you cannot yet walk into someone else's lot as a guest.
- Interest management beyond a 140 m render cut: everyone receives every snapshot.
- Moderation tools (kick/mute), accounts, and persistence of presence.

## Path to shared building

1. `POST /api/blocks` upserts `{player,x,y,z,m}` into a `blocks` table.
2. Load blocks per chunk around the player instead of all of them.
3. Broadcast `{t:'block',…}` / `{t:'unblock',…}` on `/ws`; clients merge into `state.blocks`.
4. Gate placement to the lot owner once properties have owners.
