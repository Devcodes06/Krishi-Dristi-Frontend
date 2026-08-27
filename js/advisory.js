/* ============================================================
   advisory.js — VERDICT section.
   Soil-type chips + automatic browser geolocation → top-3
   crops with confidence bars, expected-yield ticker, tips.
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
      if (st === C.DEFAULT_SOIL) { b.classList.add("is-active"); KRISHI.state.soilType = st; }
      b.addEventListener("click", () => selectSoil(b));
      container.appendChild(b);
      chips.push(b);
    });
  }

  function selectSoil(btn) {
    chips.forEach(c => c.classList.remove("is-active"));
    btn.classList.add("is-active");
    KRISHI.state.soilType = btn.dataset.soil;
    KRISHI.api.pollNow();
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
      const row = document.createElement("article");
      row.className = "crop-row";
      row.innerHTML =
        '<span class="crop-row__rank">0' + (i + 1) + "</span>" +
        '<h3 class="crop-row__name">' + String(c.crop).toUpperCase() + "</h3>" +
        '<div class="crop-row__conf"><div class="bar"><span style="width:' +
          Math.round(c.probability) + '%"></span></div></div>' +
        '<span class="crop-row__pct"><b>' + Number(c.probability).toFixed(1) + "%</b></span>" +
        '<p class="crop-row__meta"><strong>' + (meta.season || "seasonal") +
          "</strong> · water: " + (meta.water || "—") + "</p>" +
        '<p class="crop-row__tip">' + (meta.tip || C.GENERIC_TIP) + "</p>";
      rowsWrap.appendChild(row);
    });

    if (window.gsap && !KRISHI.util.reducedMotion()) {
      document.querySelectorAll(".crop-row__conf .bar > span").forEach(span => {
        gsap.fromTo(span, { scaleX: 0 },
          { scaleX: 1, duration: 0.8, ease: "power3.out", transformOrigin: "left center", overwrite: true });
      });
    }

    KRISHI.motion.tickNumber($("yield-num"), P.expected_yield, 2);
    const bar = $("yield-bar-fill");
    if (bar && P.expected_yield != null) {
      bar.style.width = KRISHI.util.clamp(P.expected_yield * 12, 4, 96) + "%";
    }
    const src = $("advice-src");
    if (src) {
      const loc = KRISHI.state.location
        ? " · @ " + KRISHI.state.location.lat + "°N " + KRISHI.state.location.lon + "°E"
        : "";
      src.textContent = (KRISHI.state.mode === "live"
        ? "inference: live · pi_ingestion_backend" : "inference: onboard simulation (demo)") + loc;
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
