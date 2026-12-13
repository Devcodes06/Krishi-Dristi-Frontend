import time
import uuid
from fastapi import FastAPI, HTTPException, status, Header, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
import uvicorn

app = FastAPI()
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

DUMMY_TOKEN = "demo-token-" + uuid.uuid4().hex[:16]

# Contract-state held in memory for the demo session.
STATE = {
    "device_id": "krishi-001",
    "district": "Hooghly",
    "season": "Kharif",
    "soil_type": "Alluvial Soil",
    "snapshot_seconds": 10,
    "hits": 0,
}

VALID_SEASONS = ["Autumn", "Kharif", "Rabi", "Summer", "Whole Year", "Winter"]
VALID_SOIL_TYPES = [
    "Alluvial Soil", "Alluvial & Red/Yellow Soil", "Black Soil",
    "Coastal Alluvial Soil", "Laterite Soil", "Mountainous Soil",
    "Red & Laterite Soil", "Red Soil", "Red and Laterite Soil",
    "Sandy Soil", "Terai Alluvial Soil",
]
VALID_DISTRICTS = [
    "Hooghly", "Bankura", "Purulia", " Bardhaman", "Alipurduar",
    "Birbhum", "Cooch Behar", "Dakshin Dinajpur", "Darjeeling",
    "Howrah", "Jalpaiguri", "Jhargram", "Kalimpong", "Kolkata",
    "Malda", "Murshidabad", "Nadia", "North 24 Parganas",
    "Paschim Medinipur (West Medinipur)",
    "Purba Medinipur (East Medinipur)", "Siliguri",
    "South 24 Parganas", "Uttar Dinajpur (North Dinajpur)",
]


@app.post("/api/auth/login")
def login(body: dict):
    username = body.get("username", "") if isinstance(body, dict) else ""
    password = body.get("password", "") if isinstance(body, dict) else ""
    if username == "admin" and password == "demopass123":
        return {"token": DUMMY_TOKEN, "expires_in": 43200}
    raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="invalid credentials")


@app.get("/api/latest")
def latest():
    """Return a contract-shaped LatestPayload."""
    STATE["hits"] += 1
    ts = time.time()
    sensor = {
        "npk": {
            "nitrogen": round(40 + (STATE["hits"] % 20), 2),
            "phosphorus": round(25 + (STATE["hits"] % 15), 2),
            "potassium": round(50 + (STATE["hits"] % 25), 2),
        },
        "soil": {
            "temperature": round(26.0 + (STATE["hits"] % 5) * 0.5, 2),
            "moisture": round(45.0 + (STATE["hits"] % 12), 2),
            "ph": round(6.5 + (STATE["hits"] % 4) * 0.1, 2),
            "ec": round(800 + (STATE["hits"] % 300), 2),
        },
        "water": {"level_percent": round(55.0 + (STATE["hits"] % 30), 2)},
    }
    prediction = {
        "top_crops": [
            {"crop": "jute", "confidence": 0.91, "expected_yield_kg_ha": 2600.0, "yield_note": None},
            {"crop": "rice", "confidence": 0.06, "expected_yield_kg_ha": 2900.0, "yield_note": None},
            {"crop": "blackgram", "confidence": 0.03, "expected_yield_kg_ha": 1400.0, "yield_note": None},
        ],
        "warnings": [],
        "method": "demo_inference",
    }
    return {
        "device_id": STATE["device_id"],
        "timestamp": ts,
        "status": "ok",
        "sensor": sensor,
        "prediction": prediction,
        "config": {
            "district": STATE["district"],
            "season": STATE["season"],
            "soil_type": STATE["soil_type"],
        },
    }


@app.get("/api/config")
def config_get():
    return {
        "device_id": STATE["device_id"],
        "district": STATE["district"],
        "season": STATE["season"],
        "soil_type": STATE["soil_type"],
    }


@app.put("/api/config")
def config_put(body: dict):
    if not isinstance(body, dict):
        raise HTTPException(status_code=422, detail="body must be a JSON object")
    unknown = set(body.keys()) - {"district", "season", "soil_type"}
    if unknown:
        raise HTTPException(
            status_code=422,
            detail="unknown config keys: " + str(sorted(unknown)),
        )
    if "season" in body and body["season"] not in VALID_SEASONS:
        raise HTTPException(
            status_code=422,
            detail="invalid season '" + str(body["season"]) + "'. Allowed: " + str(VALID_SEASONS),
        )
    if "soil_type" in body and body["soil_type"] not in VALID_SOIL_TYPES:
        raise HTTPException(
            status_code=422,
            detail="invalid soil_type '" + str(body["soil_type"]) + "'. Allowed: " + str(VALID_SOIL_TYPES),
        )
    if "district" in body and body["district"] not in VALID_DISTRICTS:
        raise HTTPException(
            status_code=422,
            detail="invalid district '" + str(body["district"]) + "'. Allowed: " + str(VALID_DISTRICTS),
        )
    for key in ("district", "season", "soil_type"):
        if key in body:
            STATE[key] = body[key]
    return {
        "device_id": STATE["device_id"],
        "district": STATE["district"],
        "season": STATE["season"],
        "soil_type": STATE["soil_type"],
    }


@app.get("/api/history")
def history(limit: int = 120, since: float | None = None):
    """Return a short history list shaped per HistoryItem."""
    now = time.time()
    items = []
    for i in range(min(limit, 5)):
        ts = now - (4 - i) * 11.0
        items.append({
            "timestamp": ts,
            "sensor": {
                "npk": {"nitrogen": 40.0, "phosphorus": 25.0, "potassium": 50.0},
                "soil": {"temperature": 26.0, "moisture": 45.0, "ph": 6.5, "ec": 800.0},
                "water": {"level_percent": 55.0},
            },
            "status": "ok",
            "top_crop": "jute",
            "confidence": 0.9,
        })
    return {"device_id": STATE["device_id"], "items": items}


@app.get("/api/health")
def health():
    return {"status": "ok", "uptime_s": int(time.time()), "sensor_mode": "mock",
            "last_snapshot_ts": time.time(), "db_ok": True}


@app.post("/api/scan")
def scan(image: UploadFile = File(None), authorization: str = Header(None)):
    """Contract-shaped scan stub for local integration testing."""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="missing or invalid token")
    if image is None:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="no image file provided")
    data = image.file.read()
    if len(data) == 0:
        raise HTTPException(status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, detail="empty file")
    top = [
        {"label": "Tomato___healthy", "crop": "Tomato", "condition": "healthy",
         "healthy": True, "confidence": 0.92},
        {"label": "Tomato___Early_blight", "crop": "Tomato", "condition": "Early blight",
         "healthy": False, "confidence": 0.06},
        {"label": "Tomato___Late_blight", "crop": "Tomato", "condition": "Late blight",
         "healthy": False, "confidence": 0.02},
    ]
    return {
        "device_id": STATE["device_id"],
        "timestamp": time.time(),
        "status": "ok",
        "top": top,
        "model": {"name": "mobilenetv2-plantvillage-38", "version": "stub-1.0.0"},
        "warnings": ["Model covers only its 14 crops: " + ", ".join(
            ["Apple","Blueberry","Cherry","Corn (maize)","Grape","Orange",
             "Peach","Pepper (bell)","Potato","Raspberry","Soybean","Squash",
             "Strawberry","Tomato"])],
    }


if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=8010, log_level="warning")
