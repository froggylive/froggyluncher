<div align="center">

<img src="src/renderer/src/assets/logo.png" alt="FROGGY Launcher" width="96" />

# FROGGY Launcher

**A premium Minecraft launcher and ecosystem — desktop launcher, website, and account system.**

[Website](https://luncher.itsfroggy.com) · [Download](https://luncher.itsfroggy.com) · [Report Issue](../../issues)

</div>

---

## About

FROGGY Launcher is an independent Minecraft launcher project built with **Electron + React + TypeScript**.  
It includes a desktop launcher, a FROGGY website/backend for accounts and Discord linking, and a custom update system.

> FROGGY is not affiliated with, endorsed by, or associated with Mojang Studios or Microsoft.  
> Minecraft is a trademark of Mojang Synergies AB / Microsoft.

## Features (current)

- **Launcher (desktop)**
  - Premium black/white FROGGY UI
  - Microsoft account sign-in (official device-code flow, developer-configured client ID)
  - Offline/local profiles (local testing only)
  - Vanilla + Fabric install/launch pipeline
  - Managed Java detection/download (Adoptium)
  - Instances, versions, downloads manager, logs
  - Mods (Modrinth search/install, enable/disable/remove with backup)
  - Local skin upload/preview (local profile)
  - Custom in-app update checker/downloader/installer
- **Website (`website/`)**
  - FROGGY account registration/login
  - Official Discord OAuth2 linking
  - Launcher account linking via one-time code
  - Admin dashboard (first registered user becomes admin)
  - Release/update API for launcher

## Screenshots

_Add screenshots in `docs/screenshots/` and link them here._

## Install (Windows)

1. Download the latest `FROGGY-Setup-x.x.x.exe` from Releases/website.
2. Run the installer.
3. Launch FROGGY.

## Development

### Requirements
- Node.js 20+ (Node 22 recommended)
- npm

### Run launcher
```bash
npm install
npm run dev
```

### Typecheck / build
```bash
npm run typecheck
npm run build
npm run package:win
```

## Website (local)

```bash
cd website
npm install
cp .env.example .env
# set SESSION_SECRET and other env values
npm start
```

See [`website/DEPLOYMENT.md`](website/DEPLOYMENT.md) for VPS deployment.

## Configuration

### Microsoft sign-in (launcher)
Set before starting FROGGY (do not ask users for this):
```powershell
$env:FROGGY_MS_CLIENT_ID="YOUR_AZURE_APPLICATION_CLIENT_ID"
npm run dev
```

### Website / updates
- `FROGGY_WEBSITE_URL` (launcher, defaults to `https://luncher.itsfroggy.com`)
- `UPDATE_API_KEY` (website server, used by publish script)
- `DISCORD_CLIENT_ID` / `DISCORD_CLIENT_SECRET` / `DISCORD_REDIRECT_URI` (website)

## Publishing launcher updates

```powershell
$env:FROGGY_WEBSITE_URL="https://luncher.itsfroggy.com"
$env:FROGGY_UPDATE_API_KEY="YOUR_UPDATE_API_KEY"
node scripts/publish-update.mjs --version 1.0.1 --file ".\release\FROGGY-Setup-1.0.1.exe" --title "FROGGY 1.0.1" --notes "What's new..."
```

## Security

- Do not commit `.env` files, tokens, API keys, or VPS credentials.
- Discord/Microsoft auth use official OAuth flows.
- The launcher never asks for Discord passwords.

## License

No license file is included yet. Add a `LICENSE` before publishing as open source.

## Credits

Developed and maintained by the FROGGY project. (Add creator/contact details here.)