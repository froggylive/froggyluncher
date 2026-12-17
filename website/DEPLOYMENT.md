# FROGGY Website Deployment (VPS)

This guide assumes you deploy the code from this repo's `website/` folder. Do **not** store secrets in git.

## 1. Inspect VPS (do not break existing services)
```bash
uname -a
lsb_release -a || cat /etc/os-release
which node npm nginx pm2 docker || true
ss -tulpn
ls -la /var/www /srv /opt || true
systemctl list-units --type=service --state=running | head -n 50
```
Back up existing configs before editing:
```bash
sudo mkdir -p /root/backups/froggy-$(date +%F)
sudo cp -a /etc/nginx /root/backups/froggy-$(date +%F)/nginx || true
```

## 2. Install Node.js (if missing, example for Debian/Ubuntu)
Use your distro's preferred Node LTS method. Example:
```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs
node -v && npm -v
```

## 3. Upload code
From your local machine (PowerShell example, SSH key recommended):
```powershell
scp -P <SSH_PORT> -r .\website\ <USER>@<VPS_HOST>:/opt/froggy-website
```
Or use rsync/git clone.

## 4. Configure environment
```bash
cd /opt/froggy-website
cp .env.example .env
# edit .env with real values
nano .env
```
Required:
- `SESSION_SECRET` (long random)
- `APP_BASE_URL` (public https URL)
- Discord vars if using Discord linking

Generate secret:
```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

## 5. Install & test locally on VPS
```bash
cd /opt/froggy-website
npm ci --omit=dev
npm run start
# or: PORT=3000 node --env-file=.env src/server.js
curl http://127.0.0.1:3000/health
```

## 6. systemd service
Create `/etc/systemd/system/froggy-website.service`:
```ini
[Unit]
Description=FROGGY Website
After=network.target

[Service]
Type=simple
WorkingDirectory=/opt/froggy-website
EnvironmentFile=/opt/froggy-website/.env
ExecStart=/usr/bin/node src/server.js
Restart=always
RestartSec=5
User=www-data
Group=www-data

[Install]
WantedBy=multi-user.target
```
Then:
```bash
sudo mkdir -p /opt/froggy-website/data
sudo chown -R www-data:www-data /opt/froggy-website
sudo systemctl daemon-reload
sudo systemctl enable --now froggy-website
sudo systemctl status froggy-website --no-pager
curl http://127.0.0.1:3000/health
```

## 7. Nginx reverse proxy (do not break existing sites)
Add a new site config (example `/etc/nginx/sites-available/froggy.conf`):
```nginx
server {
    listen 80;
    server_name luncher.itsfroggy.com;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```
Enable safely:
```bash
sudo ln -s /etc/nginx/sites-available/froggy.conf /etc/nginx/sites-enabled/froggy.conf
sudo nginx -t
sudo systemctl reload nginx
```

## 8. HTTPS (Let's Encrypt)
If domain points to VPS:
```bash
sudo apt-get install -y certbot python3-certbot-nginx
sudo certbot --nginx -d luncher.itsfroggy.com
```

## 9. Discord Developer Portal setup
1. Go to https://discord.com/developers/applications
2. Create/select your FROGGY app.
3. OAuth2 → add Redirect URL: `https://luncher.itsfroggy.com/auth/discord/callback`
4. Copy Client ID and Client Secret into `.env` (`DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `DISCORD_REDIRECT_URI`).
5. Restart service: `sudo systemctl restart froggy-website`

## 10. Admin setup
- The **first registered account** becomes admin automatically.
- Register your admin account first, then disable open registration if desired (code change/policy).

## 11. Backups
```bash
sudo systemctl stop froggy-website
sudo cp -a /opt/froggy-website/data /root/backups/froggy-data-$(date +%F-%H%M)
sudo systemctl start froggy-website
```
SQLite DB file: `/opt/froggy-website/data/froggy.db`

## 12. Updates
```bash
cd /opt/froggy-website
# upload new code
npm ci --omit=dev
sudo systemctl restart froggy-website
sudo systemctl status froggy-website --no-pager
```

## Launcher integration endpoints
- `POST /api/launcher/exchange` `{ "code": "..." }` -> `{ token, expiresAt, user }`
- `GET /api/launcher/me` with `Authorization: Bearer <token>`
- `POST /api/launcher/logout` with bearer token
- Website page for users: `/connect-launcher`
