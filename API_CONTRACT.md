# KrishiDrishti API Contract

Single source of truth for the Rasp-Backend FastAPI API and the Krishi-Dristi-Frontend
vanilla-JS client. This file governs every endpoint name, request/response shape,
auth rule, validator range, and config key.

No field may be renamed without editing this file FIRST and reporting it to the human.

---

## Auth

- `POST /api/auth/login`
  - Body: `{"username": str, "password": str}`
  - Response: `{"token": str, "expires_in": int}`
- All endpoints except `/api/health` and `/api/auth/login` require header:
  `Authorization: Bearer <token>`.
- Env vars: `ADMIN_USERNAME`, `ADMIN_PASSWORD_HASH` (bcrypt), `JWT_SECRET`,
  `ALLOWED_ORIGINS` (comma-separated; no wildcard in production).

---

## Endpoints

### GET /api/health

Response:
```json
{
  "status": "ok",
  "uptime_s": int,
  "sensor_mode": "mock" | "real",
  "last_snapshot_ts": float | null,
  "db_ok": bool
}
```

### GET /api/latest

Response: `LatestPayload` (see below).

### GET /api/history?limit=int&since=float

- `limit`: default 120, max 1000
- `since`: unix timestamp, optional

Response:
```json
{
  "device_id": str,
  "items": [ HistoryItem ]
}
```

### GET /api/config

Response:
```json
{
  "device_id": str,
  "district": str,
  "season": str,
  "soil_type": str
}
```

### PUT /api/config

Body: any of `{"district": str, "season": str, "soil_type": str}`.
- Validate `season` against `["Autumn", "Kharif", "Rabi", "Summer", "Whole Year", "Winter"]`.
- Validate `soil_type` and `district` against the lists in `krishi_model/INPUT_CONTRACT.md`.
- Persist to `config.json`.

Response: updated config object (same shape as GET /api/config).

---

## LatestPayload

```json
{
  "device_id": "krishi-001",
  "timestamp": <unix seconds float>,
  "status": "ok" | "degraded" | "warming_up" | "stale",
  "sensor": {
    "npk": {
      "nitrogen": float,
      "phosphorus": float,
      "potassium": float
    },
    "soil": {
      "temperature": float,
      "moisture": float,
      "ph": float,
      "ec": float
    },
    "water": {
      "level_percent": float | null
    }
  },
  "prediction": {
    "top_crops": [
      {
        "crop": str,
        "confidence": float,          // 0-1
        "expected_yield_kg_ha": float | null,
        "yield_note": str | null
      }
    ],
    "warnings": [ str ],
    "method": str
  } | null,
  "config": {
    "district": str,
    "season": str,
    "soil_type": str
  }
}
```

Status semantics:
- `"stale"` — last snapshot older than `3 x snapshot_seconds`.
- `"warming_up"` — no snapshot yet.
- `"degraded"` — too few valid readings; `prediction` is `null`.
- After field settings change, `prediction` is `null` until a result for the current district, season, and soil type is available.

`HistoryItem` = `{"timestamp": float, "sensor": <same shape as above>, "top_crop": str|null, "confidence": float|null}`

---

## Units and validator ranges

Reject a reading outside these as invalid:

| Field | Range | Unit |
|-------|-------|------|
| nitrogen | 0–500 | mg/kg |
| phosphorus | 0–500 | mg/kg |
| potassium | 0–1000 | mg/kg |
| ph | 3.0–10.0 | — |
| moisture | 0–100 | % |
| soil temperature | -5–60 | °C |
| ec | 0–20000 | uS/cm |
| water level | 0–100 | % (may be null — sensor not connected) |

### Frontend conversions (frontend performs these; backend never does)

- `confidence * 100` → percent
- `yield kg/ha / 1000` → t/ha

---

## config.json (Rasp-Backend root)

```json
{
  "device_id": "krishi-001",
  "district": "Hooghly",
  "season": "Kharif",
  "soil_type": "Alluvial Soil",
  "snapshot_seconds": 10,
  "min_valid_reads_per_snapshot": 3,
  "history_retention_days": 60
}
```

---

## Env vars (all, in `.env.example`)

`SENSOR_MODE=mock\|real ; DEVICE_ID ; DB_PATH=./data/krishi.db ; CONFIG_PATH=./config.json ; LOG_DIR=./logs ; SOIL_PORT=/dev/ttyUSB0 ; NPK_PORT=/dev/ttyUSB1` plus the auth vars:
`ADMIN_USERNAME`, `ADMIN_PASSWORD_HASH`, `JWT_SECRET`, `ALLOWED_ORIGINS`.

---

## SQLite tables

Created automatically on first start; no migrations tool.

`snapshots(id INTEGER PK, device_id TEXT, ts REAL, n REAL, p REAL, k REAL,
temperature REAL, moisture REAL, ph REAL, ec REAL, water_level REAL NULL,
status TEXT)`

`predictions(id INTEGER PK, snapshot_id INTEGER FK, device_id TEXT, ts REAL,
payload_json TEXT)`

Index both tables on `(device_id, ts)`.

Rules:
- Every row carries `device_id` (multi-customer readiness).

---

## Model call

`krishi_model/src/predictor.py predict(...)`

Inputs `n`, `p`, `k`, `ph` come from the snapshot. `temperature`, `humidity`,
`rainfall`, `annual_rainfall` come from `krishi_model/src/climate_lookup.py`
using config `district` + `season`. `soil_type`, `district`, `season` come from
config.

---

## Additions (Phase 2)

### New env vars (mirrored in `.env.example`)

`APP_ENV=dev\|prod` (default `dev`) ; `JWT_EXPIRE_MINUTES` (default 720) ;
`MOCK_SEED` (mock source seed, deterministic when set) ; `MOCK_FAULT_RATE`
(0-1, default 0, injects bad/missing mock readings for validator testing).

### Error body format

FastAPI default: `{"detail": str}`.
- 401 — missing / bad / expired token on protected endpoints.
- 403 — never used.
- 422 — request validation failure (bad config values, unknown config keys,
  history limit above 1000).
- 429 — login rate limit exceeded (5 failed attempts per 60 s per client IP).
- 503 — auth not configured (JWT_SECRET or ADMIN_PASSWORD_HASH missing).

### Auth rule (updated)

`POST /api/auth/login` is public. All endpoints except `/api/health` and
`POST /api/auth/login` require `Authorization: Bearer <token>`.

---

## Additions (Phase 5)

### POST /api/scan
Auth required (`Authorization: Bearer <token>`).
Content-Type: `multipart/form-data` with exactly one file field named `image`.
Accepted image types: JPEG, PNG, WEBP (sniffed from file bytes, not only the
`Content-Type` header).
Max body: `SCAN_MAX_BYTES` (default 6291456 bytes = 6 MiB).

Response:
```json
{
  \"device_id\": str,
  \"timestamp\": float,
  \"status\": \"ok\" | \"uncertain\",
  \"top\": [
    {
      \"label\": str,
      \"crop\": str,
      \"condition\": str,
      \"healthy\": bool,
      \"confidence\": float   # 0-1
    }
  ],
  \"model\": {
    \"name\": \"mobilenetv2-plantvillage-38\",
    \"version\": str
  },
  \"warnings\": [ str ]
}
```
- `top` has exactly 3 items, sorted by confidence descending.
- `status` is `\"uncertain\"` when `top[0].confidence < SCAN_MIN_CONFIDENCE`
  (default 0.60), otherwise `\"ok\"`.
- `warnings` always includes a note that the model covers only its 14 crops;
  when `uncertain`, also includes a \"retake the photo\" note.
- `healthy` is `true` when the condition contains \"healthy\" (case-insensitive).
- `crop` / `condition` are parsed from the label (`crop___condition`, underscores
  to spaces, parenthetical artefacts stripped sensibly).

Errors (FastAPI default body `{\"detail\": str}`):
- 401 — no / invalid / expired token.
- 413 — request body larger than `SCAN_MAX_BYTES`.
- 415 — file is not JPEG/PNG/WEBP or is not a decodable image.
- 422 — no `image` file field present.
- 429 — more than 10 scans per minute per authenticated user (separate limiter
  from the login limiter).
- 503 `{\"detail\": \"scanner unavailable\"}` — the TFLite runtime or model failed
  to load (startup), or inference failed at request time.

### New env vars (mirrored in `.env.example`)
`DISEASE_MODEL_PATH=./disease_model/leaf_disease.tflite` ;
`DISEASE_LABELS_PATH=./disease_model/labels.json` ;
`SCAN_MAX_BYTES=6291456` (default 6 MiB) ;
`SCAN_MIN_CONFIDENCE=0.60` (default 0.60).

### Scanner startup
The scanner is loaded in `app/core/lifecycle.py` inside try/except. If the
runtime (`ai_edge_litert`, then `tflite_runtime`) or the model fails to load,
the scanner is marked unavailable; `GET /api/health` and the sensor pipeline
continue to work, and `POST /api/scan` returns 503.

### GET /api/health
Unchanged (no scan fields added).

