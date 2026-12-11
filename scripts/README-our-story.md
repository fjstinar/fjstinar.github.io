# Encrypted “our story” page

The timeline text is **not** stored in plain text in git. Only `assets/data/our-story.enc.json` is committed (AES-256-GCM, key from your password via PBKDF2).

## Edit the story (local only)

1. Edit `scripts/our-story.source.json` (this file is **gitignored**).
2. Re-encrypt:

```bash
OUR_STORY_PASSWORD='your-password' node scripts/encrypt-our-story.mjs
```

3. Commit `assets/data/our-story.enc.json` (and any HTML/CSS/JS changes). Do **not** commit the source file or the password.

## First-time setup on a new machine

Copy `our-story.source.json` from your private backup, or decrypt is impossible without re-authoring content.

## Security note

This hides the story from casual GitHub readers. Someone can still brute-force a weak password against the encrypted blob, or read the story in the browser after unlocking. Use a long, unguessable password for meaningful protection.