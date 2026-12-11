# Shared timeline backend (Supabase)

The shared timeline saves entries to **Supabase** so they persist across visits and devices.

## One-time setup

1. Create a free project at [supabase.com](https://supabase.com).
2. In **SQL Editor**, run the contents of `supabase/shared_timeline.sql`.
3. In **Database → Publications**, ensure `supabase_realtime` includes `shared_timeline_entries` (Supabase often adds this when you toggle **Realtime** for the table under **Database → Tables**).
4. **Project Settings → API**: copy **Project URL** and **anon public** key.
5. Copy the example config:
   ```bash
   cp assets/js/shared-timeline-config.example.js assets/js/shared-timeline-config.js
   ```
6. Paste your URL and anon key into `assets/js/shared-timeline-config.js` and **commit that file** so GitHub Pages serves it (use only the **anon** key, never the service role key).
7. Deploy the site.

## Security note

Anyone who obtains the anon key and table name could add rows (same as many static apps). The page URL and password are your main privacy layer. To tighten later, add a Supabase Edge Function that checks a write secret.

## Local testing

Serve the site over HTTP (e.g. `python3 -m http.server`) so the Supabase client can run; opening `file://` may block requests.