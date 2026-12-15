# My Rare Store — frontend

## Designer / frontend-only setup (no Postgres)

You do **not** need pgAdmin or a local database. The live site API already serves live data.

```bash
cp .env.development.local.example .env.development.local
npm install
npm run dev
```

Open `http://localhost:5173`.

| File | Value | Why |
|---|---|---|
| `.env.development` | `VITE_API_URL=/api` | Browser talks to Vite (same origin) |
| `.env.development.local` | `VITE_DEV_API_PROXY=https://myrarestore.com` | Vite forwards `/api` to live backend |

**Do not** set `VITE_API_URL=https://myrarestore.com/api` in the browser. That is cross-origin, and live CORS rejects `localhost` → Network shows **500**.

Flow that works:

`browser → localhost:5173/api/... → Vite proxy → myrarestore.com/api/...` (live DB)

## Optional: call live API URL directly from the browser

Only if someone updates **live** backend env on the VPS:

```dotenv
CLIENT_ORIGIN=https://myrarestore.com,http://localhost:5173
COOKIE_SAME_SITE=none
COOKIE_SECURE=true
```

Then restart the live API. After that, `VITE_API_URL=https://myrarestore.com/api` can work from localhost. Prefer the proxy setup above — no VPS change needed.

## Production build

`.env.production` keeps `VITE_API_URL=/api` for same-origin deploy behind nginx.
