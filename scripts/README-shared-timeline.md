# Shared timeline backend (Supabase)

The shared timeline saves entries to **Supabase**. Credentials are **not** in a public JS file — they live inside the encrypted `our-story.enc.json` bundle and load when the page password is entered (see `scripts/README-our-story.md`).

## One-time setup

1. Create a free project at [supabase.com](https://supabase.com).
2. **SQL Editor** → run `supabase/shared_timeline.sql` (including `GRANT` lines).
3. Enable **Realtime** for `shared_timeline_entries` if you want live updates.
4. **Project Settings → API** → copy **Project URL** and **anon public** (or publishable) key.
5. Put them in `sharedTimeline` inside `scripts/our-story.source.json`, then re-run `encrypt-our-story.mjs` and commit the new `.enc.json`.

## Security note

The anon key is hidden from GitHub but still usable by anyone who unlocks the page or guesses the password. For stricter control, add Supabase Auth and RLS that disallow the `anon` role on this table.

## Local testing

Serve over HTTP (`python3 -m http.server`); `file://` may block API requests.