# Multiplayer

Implemented: `/ws` presence (position broadcast every 90 ms, peers lerped in), chat with a rate
limit, friends stored per player, buds leaderboard.

Not implemented: shared building, property visits, synced hunts, region sharding.

## Path to shared building

1. `POST /api/blocks` upserting `{player,x,y,z,m}` into a `blocks` table.
2. Load blocks for a ~4-chunk radius around the player instead of all of them.
3. Broadcast `{t:'block', ...}` on `/ws` from the endpoint; clients merge into `state.blocks`.
4. Deletes send `{t:'unblock'}` and the server removes the row.

## Path to property visits

`state.lots` already names a lot per player. Add an owner column, treat visits as a read-only
block stream for that lot, and gate placement to the owner. The build ghost becomes view-only
during a visit.

## Presence cost

Naive broadcast is O(n²) frames. At ~40 concurrent that is fine; past that, bucket players by
district chunk and only broadcast inside the bucket.
