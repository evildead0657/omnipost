# OmniPost — Public Domain Deployment Guide

OmniPost has zero npm dependencies and uses Node.js built-in `node:sqlite` (`Node >= 22.5`), so it deploys cleanly on any VPS, Railway, Render, or Fly.io with your custom domain.

## Required Environment Variables (Cloud / Public)
- `HOST=0.0.0.0`
- `PORT=7979` (or platform-injected `PORT`)
- `PUBLIC_BASE_URL=https://post.yourdomain.com`
- `OMNIPOST_DATA_DIR=/app/data` (mount a persistent disk/volume here so SQLite & media uploads persist across restarts)
- Set a **PIN lock** in OmniPost Settings before exposing publicly so unauthorized visitors cannot access your dashboard.

## Option A: PaaS (Railway / Render / Fly.io)
1. Connect your **private** GitHub repo `evildead0657/omnipost`.
2. Deploy using the included `Dockerfile` (or Build: none, Start: `HOST=0.0.0.0 node server/index.mjs`).
3. Mount a persistent volume at `/app/data`.
4. Add your custom domain in the platform dashboard and point your domain's `CNAME` / `A` record to the host.

## Option B: VPS + Custom Domain (Caddy Automatic HTTPS)
```bash
git clone https://github.com/evildead0657/omnipost.git
cd omnipost
cp .env.example .env
# Edit .env: HOST=127.0.0.1, PORT=7979, PUBLIC_BASE_URL=https://post.yourdomain.com
node server/index.mjs
```
Then put Caddy in front for automatic SSL:
```caddyfile
post.yourdomain.com {
    reverse_proxy 127.0.0.1:7979
}
```

## Health Check
- `GET /api/health` -> returns `200 OK` JSON.
