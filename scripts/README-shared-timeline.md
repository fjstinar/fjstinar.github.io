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

## Prevent free-tier auto-pause (7-day inactivity)

Supabase pauses free projects after about a week **without database activity**. Auth health checks do **not** count — you need a real PostgREST query.

This repo includes **`.github/workflows/supabase-keepalive.yml`**, which runs **daily** and runs `SELECT` on `shared_timeline_entries` (same table the app uses).

1. On GitHub: **Settings → Secrets and variables → Actions → New repository secret**
2. Add:
   - `SUPABASE_URL` — e.g. `https://YOUR_REF.supabase.co`
   - `SUPABASE_ANON_KEY` — your anon / publishable key (same as in `our-story.source.json`)
3. Optionally run once manually: **Actions → Supabase keep-alive → Run workflow**

Secrets stay in GitHub only; they are not committed. GitHub may disable scheduled workflows if the repository has no commits for ~60 days — push occasionally or use **Run workflow** if needed.

Upgrading to Supabase **Pro** also avoids pausing (paid projects are not auto-paused).