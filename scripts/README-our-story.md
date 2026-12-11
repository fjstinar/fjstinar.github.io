# Encrypted “our story” page

The vertical story **and** Supabase credentials for the shared timeline are **not** stored in plain text in git. Only `assets/data/our-story.enc.json` is committed (AES-256-GCM, key from your page password via PBKDF2).

## Source file shape (local only)

`scripts/our-story.source.json` is **gitignored**. See `our-story.source.example.json` for the structure:

- `story` — header, events, footer (the “Our story” tab)
- `sharedTimeline` — `supabaseUrl` and `supabaseAnonKey` (unlocked with the same password)

## Edit and deploy

1. Edit `scripts/our-story.source.json`.
2. Re-encrypt:

```bash
OUR_STORY_PASSWORD='your-password' node scripts/encrypt-our-story.mjs
```

3. Commit `assets/data/our-story.enc.json` (and HTML/CSS/JS). Do **not** commit the source file or password.

## First-time setup on a new machine

Restore `our-story.source.json` from a private backup.

## Security note

This keeps the story and Supabase **anon/publishable** key out of the public repo. After someone unlocks the page, the key exists in the browser (sessionStorage / memory), same as the story text. Brute-forcing the password recovers both. Tighten Supabase with Auth + RLS if you need stronger backend protection.