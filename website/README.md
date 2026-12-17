# FROGGY Website / Account Backend (Scaffold)

This folder is a **scaffold** for the FROGGY website + launcher account system.  
It is **not a finished/production backend** and has **not been end-to-end tested**.

## Required flows (official / secure)

### Discord OAuth2 (official)
- Use Discord OAuth2 Authorization Code flow on the backend.
- Validate `state` and redirect URI.
- Never expose Discord client secret or tokens to frontend/launcher.
- Store tokens server-side (encrypted) only if needed; prefer minimal scopes.
- Fetch user identity via official Discord API (`/users/@me`) on backend.
- Create/update a FROGGY profile linked to Discord user ID.
- Allow disconnect/reconnect.

### FROGGY Launcher linking
- Launcher opens website `/connect-launcher`.
- Website authenticates user (Discord/FROGGY account).
- Website issues a short-lived launcher link code (one-time) via secure backend.
- Launcher exchanges code for a session token over HTTPS (backend endpoint) and stores it securely.
- Launcher fetches profile via authenticated API.
- Support logout / expired session / revoke.

## Suggested environment variables (backend)
- `DISCORD_CLIENT_ID`
- `DISCORD_CLIENT_SECRET`
- `DISCORD_REDIRECT_URI`
- `SESSION_SECRET`
- `DATABASE_URL`
- `APP_BASE_URL`

## Security rules
- No passwords collected for Discord.
- No tokens in frontend code.
- HTTPS only in production.
- Validate OAuth state, redirect URI, and session expiry.
- Rate-limit auth endpoints.
- Audit log connect/disconnect events.

## Status
- Launcher-side UI/hooks: present (real local state + opens configured website URL).
- Website/backend implementation: TODO.
- End-to-end website+launcher account flow: **NOT TESTED / NOT COMPLETE**.
