# KrishiDrishti — Frontend (Field Intelligence Console)

The browser frontend of KrishiDrishti: a field-intelligence console for farmers.
It turns a probe's worth of soil readings and a single leaf image into plain
guidance — what your soil holds, what your leaf is fighting, when to water,
and what to sow next. Built in West Bengal, for Indian fields 🇮🇳.

> This repo is the **frontend only** — no build step, all vanilla. The REST
> backend that serves `/api/*` lives in the sister backend repo.

---

## Features

- **Hero** — field photography + farmer-focused copy, smooth GSAP/Lenis scroll narrative.
- **Canopy scan** — upload a leaf photo → client-side resize → POST `/api/scan` → top-3 disease candidates with confidence, healthy/diseased chip, and backend warnings. Live model in live mode; clearly-labelled "DEMO RESULT — NOT A REAL DIAGNOSIS" in demo mode. No lesion localization (the model gives no bounding boxes).
- **Setup guide** — step-by-step Raspberry Pi probe installation (+ field cautions).
- **Live soil / X-ray view** — N·P·K + temperature/moisture/pH dashboard with glow markers.
- **Water ledger** — daily evapotranspiration budget, rain, and ETA math.
- **Sow verdict** — top-3 crop recommendation + expected yield + sowing guidance.
- **Weather strip** — current conditions and six days of forecasts from [Open-Meteo](https://open-meteo.com/). After location access, the browser sends coordinates rounded to two decimal places. The free API is for non-commercial use.

## Tech stack

| Layer      | Tool |
|------------|------|
| Markup     | Semantic HTML5 |
| Styling    | Vanilla CSS (design tokens in `css/tokens.css`) |
| Logic      | Vanilla JS (`js/`, modular by concern) |
| Motion     | Vendored GSAP + ScrollTrigger (no npm) |
| Scroll     | Vendored Lenis |
| Build      | None (static server only) |

## Project layout

```
krishidristi/
├── index.html
├── css/
│   ├── tokens.css       # design tokens (paper/ink/forest palette)
│   ├── base.css
│   ├── components.css   # buttons, chips, meters, ticker
│   └── sections.css
├── js/
│   ├── config.js        # every knob lives here (API base, keys, soil types, crops)
│   ├── api.js           # fetch layer + LIVE↔DEMO fallback
│   ├── demo.js          # offline demo telemetry
│   ├── main.js          # boot & orchestration
│   ├── canvas.js / motion.js / ticker.js
│   ├── scan.js / dashboard.js / water.js / weather.js / advisory.js
├── vendor/
│   ├── gsap.min.js
│   ├── ScrollTrigger.min.js
│   └── lenis.min.js
├── assets/
│   ├── hero-trees.jpg   # hero canopy photo
│   └── root-xray.jpg    # root cross-section view
└── tests/
    └── mock_api.py      # tiny FastAPI stand-in for the backend contract
```

## Getting started

Zero build step. Serve the folder and open it:

```bash
cd Krishi-Dristi-Frontend
python -m http.server 8123
# open http://localhost:8123
```

### Backend wiring / API configuration

The frontend talks to the KrishiDrishti backend REST API (`/api/auth/login`,
`/api/latest`, `/api/config`, `/api/history`, `/api/health`).

**API base resolution order:**
1. The `?api=` query parameter — honoured **only** when `location.hostname`
   is `localhost` or `127.0.0.1` (so a deployed build never points at a
   developer's local backend).
2. `PROD_API_BASE` in [js/config.js](js/config.js) — set this to your Tailscale
   Funnel URL (no trailing slash) for production deployments.
3. Fallback `http://localhost:8000` for local development.

If you are **not** on localhost and `PROD_API_BASE` is empty, the frontend
stays in demo mode and shows an "API not configured" banner — it will not call
any API endpoint.

Apply your own backend base at runtime (localhost only):

```url
http://localhost:8123/?api=http://localhost:8000
```

All configurable knobs — API base, poll cadence, demo telemetry ranges, crop
cards, soil types — live in [js/config.js](js/config.js).

### Authentication

`/api/latest`, `/api/config` and `/api/history` require a bearer token. On
first load the login overlay appears; enter your station credentials (POST
`/api/auth/login`) and the token is stored in `sessionStorage`. A 401 response
clears the token and re-shows the overlay.

### Local integration test

The `tests/mock_api.py` FastAPI stub serves the exact backend contract
(login, `/api/latest`, `/api/config`, `/api/history`, `/api/health`) with dummy
data:

```bash
python -m uvicorn tests.mock_api:app --port 8010
# then:  http://localhost:8123/?api=http://localhost:8010
```

## API contract (expected from the backend)

| Endpoint | Auth | Returns |
|----------|------|---------|
| `POST /api/auth/login` | No | `{ token, expires_in }` |
| `GET /api/latest` | Yes | `LatestPayload` — `{ status, sensor, prediction, config }` |
| `GET /api/history?limit=&since=` | Yes | `{ device_id, items:[HistoryItem] }` |
| `GET /api/config` | Yes | `{ device_id, district, season, soil_type }` |
| `PUT /api/config` | Yes | Updated config (validate season / soil_type / district) |
| `POST /api/scan` | Yes | `{ device_id, timestamp, status, top:[{label,crop,condition,healthy,confidence}], model:{name,version}, warnings }` — 413/415/422/429/503 on error |
| `GET /api/health` | No | `{ status, uptime_s, sensor_mode, last_snapshot_ts, db_ok }` |

Frontend performs conversions the backend never does: `confidence * 100` →
percent; `yield kg/ha / 1000` → t/ha.

## Design

- Locked palette: **#F4F1E8 paper / #20301C ink / #2E6B34 forest** family, flat & asymmetric.
- Scroll narrative: canopy scan first → descent → dark root-view dashboard → water → verdict/weather.
- `?motion=on|off` overrides the OS reduced-motion preference (test hook).

Built in West Bengal, for Indian fields 🇮🇳