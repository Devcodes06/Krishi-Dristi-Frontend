# Vercel deployment — KrishiDrishti frontend

This repo is a vanilla-JS frontend (no build step, no npm). Vercel deploys
it as a static site from the `rework` branch.

## 1. Set PROD_API_BASE in js/config.js

Open `js/config.js` and set the top-level constant:

```js
// Production backend: the Tailscale Funnel URL, no trailing slash.
// Leave empty ("") to stay in DEMO mode (no API calls, "API not configured" banner).
const PROD_API_BASE = "https://<your-ts-net-url>.ts.net";
```

`PROD_API_BASE` is resolved AFTER the `?api=` query parameter, which is
honoured ONLY when `location.hostname` is "localhost" or "127.0.0.1" — a
deployed build never points at a developer's local backend.

If you are not on localhost and `PROD_API_BASE` is empty, the frontend does
not call any API: it shows a visible "API not configured" banner and stays
in DEMO mode.

Never put secrets (passwords, JWT secrets, tokens) in `config.js`.

## 2. Commit and push the branch

```bash
git add js/config.js
git commit -m "feat: set PROD_API_BASE for production"
git push origin rework
```

## 3. Deploy on Vercel

- Import this repo in Vercel (or link it via the Vercel CLI).
- Framework preset: "Other" (static site).
- Build command: none / leave blank.
- Output directory: repo root (where `index.html` lives).
- Deploy the `rework` branch as the production deployment, or create a
  preview deployment per PR.

Vercel serves `index.html` at the root. The vanilla-JS app loads and
contacts `PROD_API_BASE` directly from the browser.

## 4. Confirm CORS in browser devtools

Open the deployed frontend in a browser. Open DevTools → Network, then:

1. Load the page → you should see `OPTIONS /api/health` followed by
   `GET /api/health` with header `Access-Control-Allow-Origin:
   https://krishidristi.vercel.app`.
2. Log in → `POST /api/auth/login` returns `{"token":...}`.
3. Open Console and confirm no CORS errors:
   - `Access to fetch at '...' from origin 'https://krishidristi.vercel.app'`
     has been blocked by CORS policy — this means `ALLOWED_ORIGINS` on the
     backend does not include your Vercel origin.

If CORS is blocked, add your Vercel origin to `ALLOWED_ORIGINS` in the
backend `.env`, restart the backend, and redeploy. No wildcard (`*`) is
allowed in production — the backend refuses to start otherwise.

## 5. Confirm production origin in backend config

The backend `.env` must include:

```
ALLOWED_ORIGINS=https://krishidristi.vercel.app
APP_ENV=prod
```

This matches the value documented in the backend's `.env.example` and is
verified by `scripts/e2e_check.py` (CORS allowed-origin check).
