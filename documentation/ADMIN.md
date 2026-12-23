# Admin dashboard

`/admin.html`, password from `ADMIN_PASS`, session cookie for 8 hours.

Tabs: creators, events, announcements, drops. Actions are plain REST calls to `/api/admin/*`
with the cookie; image upload posts multipart to `/api/admin/upload` and returns the served path.

- **Creators** — slug, name, role, bio, colour, kick, discord, social, image, live flag, featured
  flag, x/z position for their building on Creator Row.
- **Events** — title, body, starts_at; shown on the community board.
- **Announcements** — title, body; shown on the board.
- **Drops** — type id, x/z, district, rarity; a manual extra collectible.

Nothing needs a rebuild: the client re-reads the APIs on each open.
Sessions are in memory, so a restart logs you out; set `SESSION_SECRET` to sign with a stable key.
