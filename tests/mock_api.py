import time
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
import uvicorn

app = FastAPI()
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

STATE = {"soil_type": None, "hits": 0}

@app.get("/api/predict")
def predict(soil_type: str = ""):
    STATE["soil_type"] = soil_type
    STATE["hits"] += 1
    return {
        "sensor_data": {
            "npk": {"nitrogen": 108 + (STATE["hits"] % 5), "phosphorus": 41.2, "potassium": 66.9},
            "soil": {"temperature": 26.4, "moisture": 58.3, "ph": 6.55}
        },
        "prediction": {
            "top_crops": [
                {"crop": "rice", "probability": 72.4},
                {"crop": "wheat", "probability": 18.1},
                {"crop": "maize", "probability": 9.5}
            ],
            "expected_yield": 4.87
        }
    }

@app.get("/state")
def state():
    return STATE

uvicorn.run(app, host="127.0.0.1", port=8010, log_level="warning")
