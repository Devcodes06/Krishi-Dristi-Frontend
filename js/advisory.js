/* ============================================================
   advisory.js — VERDICT section.
   Soil-type chips → PUT /api/config on change.
   Reads /api/latest → prediction.top_crops; confidence (0-1)
   converted to percent; expected_yield_kg_ha converted to t/ha.
   Location is NOT optional: requested on load via the
   browser's permission popup; page works regardless of answer.
   ============================================================ */
(function () {
  const C = KRISHI.CONFIG;
  const $ = id => document.getElementById(id);
  const chips = [];

  function buildChips(container) {
    if (!container) return;
    C.SOIL_TYPES.forEach(st => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "chip chip--soil";
      b.dataset.soil = st;
      b.textContent = st.toUpperCase();
      if (st === C.DEFAULT_SOIL) {
        b.classList.add("is-active");
        KRISHI.state.soilType = st;
      }
      b.addEventListener("click", () => selectSoil(b));
      container.appendChild(b);
      chips.push(b);
    });
  }

  async function selectSoil(btn) {
    chips.forEach(c => c.classList.remove("is-active"));
    btn.classList.add("is-active");
    KRISHI.state.soilType = btn.dataset.soil;
    try {
      await KRISHI.api.configPut({ soil_type: btn.dataset.soil });
    } catch (e) {
      // 401 → login overlay shown by api.js; other errors are non-fatal.
      console.error("config PUT failed", e);
    }
  }

  /* ---- geolocation: asked once, on load, via the browser popup ---- */
  function geoStatus(t) { const e = $("geo-status"); if (e) e.textContent = t; }

  function requestLocation() {
    const coords = $("geo-coords");
    if (!("geolocation" in navigator)) {
      geoStatus("This browser can't share location — advisory runs region-generic.");
      return;
    }
    geoStatus("Asking your browser for your field's location…");
    navigator.geolocation.getCurrentPosition(
      pos => {
        const la = pos.coords.latitude.toFixed(4);
        const lo = pos.coords.longitude.toFixed(4);
        KRISHI.state.location = { lat: +la, lon: +lo };
        geoStatus("Field located — advisory tuned to your area.");
        if (coords) coords.textContent = la + "° N · " + lo + "° E";
      },
      err => {
        geoStatus(
          err.code === 1
            ? "Location blocked — allow it in the address bar to tune the advisory."
            : "Location unavailable — advisory runs region-generic."
        );
      },
      { enableHighAccuracy: false, timeout: 12000, maximumAge: 600000 }
    );
  }

  /* ---- prediction rendering ---- */
  function renderPrediction() {
    const P = KRISHI.state.prediction;
    if (!P || !P.top_crops || !P.top_crops.length) return;
    const rowsWrap = $("crop-rows");
    if (!rowsWrap) return;
    rowsWrap.innerHTML = "";

    P.top_crops.forEach((c, i) => {
      const meta = C.CROPS[c.crop] || {};
      const confPct = Math.round(c.confidence * 100);
      const row = document.createElement("article");
      row.className = "crop-row";
      row.innerHTML =
        '<span class="crop-row__rank">0' + (i + 1) + "</span>" +
        '<h3 class="crop-row__name">' + String(c.crop).toUpperCase() + "</h3>" +
        '<div class="crop-row__conf"><div class="bar"><span style="width:' +
        confPct + '%"></span></div></div>' +
        '<span class="crop-row__pct"><b>' + confPct.toFixed(1) + "%</b></span>" +
        '<p class="crop-row__meta"><strong>' + (meta.season || "seasonal") +
        "</strong> · water: " + (meta.water || "—") + "</p>" +
        '<p class="crop-row__tip">' + (meta.tip || C.GENERIC_TIP) + "</p>";
      rowsWrap.appendChild(row);
    });

    // First warning (if any) as a small muted mono line under the crop list.
    const warningsBox = $("api-warnings");
    if (warningsBox) {
      warningsBox.innerHTML = "";
      if (P.warnings && P.warnings.length > 0) {
        const line = document.createElement("div");
        line.className = "api-warning";
        line.textContent = P.warnings[0];
        warningsBox.appendChild(line);
      }
    }

    // Status chip text from /api/latest.status (ok / degraded / stale / warming_up).
    const statusBox = $("api-status");
    if (statusBox) {
      statusBox.textContent = (KRISHI.state.latestStatus || "—").toUpperCase();
      statusBox.className = "mono";
      const s = KRISHI.state.latestStatus;
      if (s === "ok") statusBox.classList.add("sev-ok");
      else if (s === "degraded") statusBox.classList.add("sev-warn");
      else if (s === "stale") statusBox.classList.add("sev-warn");
      else if (s === "warming_up") statusBox.classList.add("sev-info");
    }

    if (window.gsap && !KRISHI.util.reducedMotion()) {
      document.querySelectorAll(".crop-row__conf .bar > span").forEach(span => {
        gsap.fromTo(span, { scaleX: 0 },
          { scaleX: 1, duration: 0.8, ease: "power3.out", transformOrigin: "left center", overwrite: true });
      });
    }

    const yieldKgHa = P.top_crops[0].expected_yield_kg_ha;
    const yieldT = Number.isFinite(yieldKgHa) ? yieldKgHa / 1000 : null;
    const el = $("yield-num");
    if (el) KRISHI.motion.tickNumber(el, yieldT != null ? yieldT : 0, 2);
    const bar = $("yield-bar-fill");
    if (bar) {
      bar.style.width = KRISHI.util.clamp((yieldT || 0) * 12, 4, 96) + "%";
    }
    const src = $("advice-src");
    if (src) {
      const loc = KRISHI.state.location
        ? " · @ " + KRISHI.state.location.lat + "°N " + KRISHI.state.location.lon + "°E"
        : "";
      src.textContent = (KRISHI.state.mode === "live"
        ? "inference: live · station stream" : "inference: onboard simulation (demo)") + loc;
    }
  }

  function init() {
    buildChips($("soil-chips"));
    const go = $("advise-btn");
    if (go) go.addEventListener("click", () => KRISHI.api.pollNow());
    requestLocation();
    renderPrediction();
    KRISHI.bus.on("data", renderPrediction);
  }

  KRISHI.advisory = { init, renderPrediction };
})();
