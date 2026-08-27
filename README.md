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
- **Canopy scan** — upload a leaf photo → sweeping scan strips → lesion bloom → verdict.
- **Setup guide** — step-by-step Raspberry Pi probe installation (+ field cautions).
- **Live soil / X-ray view** — N·P·K + temperature/moisture/pH dashboard with glow markers.
- **Water ledger** — daily evapotranspiration budget, rain, and ETA math.
- **Sow verdict** — top-3 crop recommendation + expected yield + sowing guidance.
- **Weather strip** — rolling 6-day forecast ticker.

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
cd krishidristi
python -m http.server 8123
# open http://localhost:8123
```

### Backend wiring / demo fallback

The frontend polls the API at `http://localhost:8000` (configurable). If the
backend is unreachable, it automatically falls back to an **onboard demo
simulation** so the whole experience still works offline.

Apply your own backend base at runtime without editing code:

```url
http://localhost:8123/?api=http://localhost:8000
```

All configurable knobs — API base, poll cadence, demo telemetry ranges, crop
cards, soil types — live in [js/config.js](js/config.js).

### Local integration test

The `tests/mock_api.py` fastAPI stub serves the exact backend contract:

```bash
python. -m uvicorn tests.mock_api:app --port 8010
# then:  http://localhost:8123/?api=http://localhost:8010
```

## API contract (expected from the backend)

| Endpoint | Params | Returns |
|----------|--------|---------|
| `GET /api/sensor-data` | – | latest `{ npk:{…}, soil:{…} }` readings |
| `GET /api/predict` | `soil_type` | `{ top_crops:[…], expected_yield }` |

## Design

- Locked palette: **#F4F1E8 paper / #20301C ink / #2E6B34 forest** family, flat & asymmetric.
- Scroll narrative: canopy scan first → descent → dark root-view dashboard → water → verdict/weather.
- `?motion=on|off` overrides the OS reduced-motion preference (test hook).

Built in West Bengal, for Indian fields 🇮🇳