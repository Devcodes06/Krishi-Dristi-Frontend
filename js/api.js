/* ============================================================
   api.js — live polling with automatic demo fallback.
   Polls GET {API_BASE}/api/predict?soil_type=X every POLL_MS.
   Success → LIVE mode. Failure → DEMO mode, simulation takes
   over, polling keeps trying so the page flips back on recovery.
   ============================================================ */
(function () {
  const C = KRISHI.CONFIG, S = KRISHI.state, bus = KRISHI.bus;

  async function fetchJSON(url, timeoutMs) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, { signal: ctrl.signal });
      if (!res.ok) throw new Error("HTTP " + res.status);
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  }

  function normalize(sd) {
    const num = v => Number(v);
    return {
      npk: {
        nitrogen:   num(sd.npk.nitrogen),
        phosphorus: num(sd.npk.phosphorus),
        potassium:  num(sd.npk.potassium)
      },
      soil: {
        temperature: num(sd.soil.temperature),
        moisture:    num(sd.soil.moisture),
        ph:          num(sd.soil.ph)
      }
    };
  }

  function pushHistory(sensor) {
    S.history.push({ t: Date.now(), moisture: sensor.soil.moisture });
    if (S.history.length > 120) S.history.shift();
  }

  function applyLive(data) {
    const wasLive = S.mode === "live";
    S.mode = "live";
    S.failures = 0;
    S.sensor = normalize(data.sensor_data);
    S.prediction = (data.prediction && data.prediction.top_crops)
      ? data.prediction
      : KRISHI.demo.cropPrediction(S.sensor);
    pushHistory(S.sensor);
    S.samples++;
    S.lastUpdate = Date.now();
    S.lastError = null;
    bus.emit("data", "live");
    if (!wasLive) bus.emit("mode", "live");
  }

  function advanceDemo() {
    S.sensor = KRISHI.demo.simulateSensor(S.sensor);
    S.prediction = KRISHI.demo.cropPrediction(S.sensor);
    pushHistory(S.sensor);
    S.samples++;
    S.lastUpdate = Date.now();
  }

  function enterDemo(err) {
    S.failures = (S.failures || 0) + 1;
    S.lastError = String(err && err.message ? err.message : err);
    if (S.mode !== "demo") {
      S.mode = "demo";
      if (!S.sensor) {
        S.sensor = KRISHI.demo.simulateSensor(null);
        KRISHI.demo.seedHistory(S.sensor.soil.moisture);
      }
      if (!S.prediction) S.prediction = KRISHI.demo.cropPrediction(S.sensor);
      bus.emit("mode", "demo");
      bus.emit("data", "demo");
    } else {
      advanceDemo();
      bus.emit("data", "demo");
    }
  }

  async function pollNow() {
    const url = C.API_BASE + "/api/predict?soil_type=" + encodeURIComponent(S.soilType);
    try {
      const data = await fetchJSON(url, C.TIMEOUT_MS);
      if (!data || data.error || !data.sensor_data) {
        throw new Error((data && data.error) || "malformed payload");
      }
      applyLive(data);
    } catch (err) {
      enterDemo(err);
    }
  }

  function startPolling() {
    pollNow();
    setInterval(pollNow, C.POLL_MS);
  }

  KRISHI.api = { startPolling, pollNow };
})();
