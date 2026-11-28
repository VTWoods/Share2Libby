# Self-Hosting Share2Libby with Docker & Caddy

Share2Libby is a stateless Next.js standalone PWA designed to run in Docker behind an HTTPS reverse proxy such as Caddy. HTTPS is required on mobile devices to install the PWA and register it as a native Share Target.

## 1. Configure Environment

```bash
cp examples/docker/.env.example examples/docker/.env
```

Edit `examples/docker/.env` and set `APP_URL` to your HTTPS domain (and optionally `NEXT_PUBLIC_DEFAULT_LIBBY_LIBRARY`).

## 2. Start the Container

```bash
docker compose -f examples/docker/docker-compose.yml up -d --build
```

Verify the health endpoint:

```bash
curl http://127.0.0.1:3000/api/health
```

## 3. Reverse Proxy with Caddy

Add the block from `examples/caddy/Caddyfile` to your Caddy configuration, replacing `share2libby.example.com` with your domain, and reload Caddy.

## 4. Install on Android / iOS

Open your HTTPS URL on your phone, tap **Install** in the top bar (or Chrome's **Install app** menu), and Share2Libby will register as a system Share Target so you can share directly from StoryGraph!
