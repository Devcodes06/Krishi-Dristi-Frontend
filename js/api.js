/* ============================================================
   api.js — contract-shaped fetch layer with bearer auth.
   Polls GET /api/latest every POLL_MS.
   Auth: token kept in sessionStorage; attached to every request
   except login and health. 401 → clear session + show login overlay.
   ============================================================ */
(function () {
  const C = KRISHI.CONFIG, S = KRISHI.state, bus = KRISHI.bus;

  const LOGIN_KEY = "krishi_token";
  let configRevision = 0;
  let pollingTimer;

  function token() {
    try { return sessionStorage.getItem(LOGIN_KEY); } catch (e) { return null; }
  }

  function storeToken(t) {
    try { sessionStorage.setItem(LOGIN_KEY, t); } catch (e) {}
  }

  function clearToken() {
    try { sessionStorage.removeItem(LOGIN_KEY); } catch (e) {}
  }

  function showLogin(show) {
    const ov = document.getElementById("login-overlay");
    if (ov) ov.style.display = show ? "flex" : "none";
  }

  async function fetchJSON(url, { method = "GET", body, auth = true, timeoutMs } = {}) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs || C.TIMEOUT_MS);
    const headers = {};
    if (body) headers["Content-Type"] = "application/json";
    const t = token();
    if (auth && t) headers["Authorization"] = "Bearer " + t;
    try {
      const res = await fetch(url, {
        method, headers,
        body: body ? JSON.stringify(body) : undefined,
        signal: ctrl.signal
      });
      if (res.status === 401) {
        clearToken();
        showLogin(true);
        throw new Error("401");
      }
      if (!res.ok) throw new Error("HTTP " + res.status);
      const ct = res.headers.get("content-type") || "";
      if (ct.includes("application/json")) return await res.json();
      return await res.text();
    } finally {
      clearTimeout(timer);
    }
  }

  /* ---------- contract endpoints ---------- */
  async function login(username, password) {
    const data = await fetchJSON(C.API_BASE + "/api/auth/login", {
      method: "POST", body: { username, password }, auth: false
    });
    storeToken(data.token);
    bus.emit("auth", "ok");
    return data;
  }

  async function latest() {
    return await fetchJSON(C.API_BASE + "/api/latest");
  }

  async function configGet() {
    return await fetchJSON(C.API_BASE + "/api/config");
  }

  async function configPut(patch) {
    const config = await fetchJSON(C.API_BASE + "/api/config", { method: "PUT", body: patch });
    configRevision++;
    return config;
  }

  async function history({ limit = 120, since } = {}) {
    const qs = new URLSearchParams();
    if (limit != null) qs.set("limit", limit);
    if (since != null) qs.set("since", since);
    const url = C.API_BASE + "/api/history" + (qs.toString() ? "?" + qs.toString() : "");
    return await fetchJSON(url);
  }

  /* ---------- leaf-disease scan ---------- */
  async function scan(imageFile) {
    const formData = new FormData();
    formData.append("image", imageFile);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), C.TIMEOUT_MS);
    const headers = {};
    const t = token();
    if (t) headers["Authorization"] = "Bearer " + t;
    try {
      const res = await fetch(C.API_BASE + "/api/scan", {
        method: "POST", headers, body: formData, signal: ctrl.signal
      });
      if (res.status === 401) {
        clearToken();
        showLogin(true);
        throw new Error("401");
      }
      if (!res.ok) throw new Error("HTTP " + res.status);
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  }

  /* ---------- normalize contract payload to legacy state shape ---------- */
  function normalize(sd) {
    const num = v => Number(v);
    return {
      npk: {
        nitrogen: num(sd.npk.nitrogen),
        phosphorus: num(sd.npk.phosphorus),
        potassium: num(sd.npk.potassium)
      },
      soil: {
        temperature: num(sd.soil.temperature),
        moisture: num(sd.soil.moisture),
        ph: num(sd.soil.ph),
        ec: num(sd.ec)
      },
      water: {
        level_percent: sd.water == null ? null : num(sd.water.level_percent)
      }
    };
  }

  function pushHistory(sensor) {
    S.history.push({ t: Date.now(), moisture: sensor.soil.moisture });
    if (S.history.length > 120) S.history.shift();
  }

  function applyLive(data) {
    const reconnecting = S.mode !== "live";
    if (S.mode === "demo") S.history = [];
    S.mode = "live";
    S.failures = 0;
    S.sensor = normalize(data.sensor);
    S.prediction = data.prediction;
    S.stationConfig = data.config;
    S.latestStatus = data.status;
    pushHistory(S.sensor);
    S.samples++;
    S.lastUpdate = data.timestamp ? data.timestamp * 1000 : Date.now();
    S.lastError = null;
    bus.emit("data", "live");
    if (reconnecting) {
      bus.emit("mode", "live");
      fetchJSON(C.API_BASE + "/api/health", { auth: false }).then(health => {
        if (S.mode === "live" && health.sensor_mode === "mock") bus.emit("mode", "mock");
      }).catch(() => {}); // Latest readings are still available if health is unavailable.
    }
  }

  function enterDemo(err) {
    S.failures = (S.failures || 0) + 1;
    S.lastError = String(err && err.message ? err.message : err);
    const first = S.mode !== "demo";
    S.mode = "demo";
    S.latestStatus = "offline";
    S.sensor = KRISHI.demo.simulateSensor(first ? null : S.sensor);
    if (first) KRISHI.demo.seedHistory(S.sensor.soil.moisture);
    pushHistory(S.sensor);
    S.lastUpdate = Date.now();
    S.prediction = KRISHI.demo.cropPrediction(S.sensor);
    if (first) bus.emit("mode", "demo");
    bus.emit("data", "demo");
  }

  async function pollNow() {
    if (!token()) {
      showLogin(true);
      return;
    }
    const revision = configRevision;
    try {
      const data = await latest();
      if (revision !== configRevision) return;
      if (!data || data.error) throw new Error(data.error || "malformed payload");
      applyLive(data);
    } catch (err) {
      if (token() && revision === configRevision) enterDemo(err);
    }
  }

  function startPolling() {
    pollNow();
    if (!pollingTimer) pollingTimer = setInterval(pollNow, C.POLL_MS);
  }

  KRISHI.api = {
    startPolling,
    pollNow,
    login,
    latest,
    configGet,
    configPut,
    history,
    scan,
    token,
    showLogin,
    normalize
  };
})();
