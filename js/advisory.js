/* ============================================================
   advisory.js — VERDICT section.
   Applies station field settings and renders live crop predictions.
   Browser coordinates are matched locally on request.
   ============================================================ */
(function () {
  const C = KRISHI.CONFIG;
  const S = KRISHI.state;
  const $ = id => document.getElementById(id);
  const chips = [];
  let soilType = C.DEFAULT_SOIL;
  let dirty = false;
  let saving = false;
  let locating = false;

  function populateSelect(select, values) {
    select.add(new Option("Choose…", ""));
    values.forEach(value => select.add(new Option(value.trim(), value)));
  }

  function chooseSoil(value) {
    soilType = value;
    chips.forEach(chip => {
      const selected = chip.dataset.soil === value;
      chip.classList.toggle("is-active", selected);
      chip.setAttribute("aria-pressed", String(selected));
    });
  }

  function buildChips(container) {
    if (!container) return;
    C.SOIL_TYPES.forEach(st => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "chip chip--soil";
      b.dataset.soil = st;
      b.textContent = st.toUpperCase();
      b.addEventListener("click", () => {
        chooseSoil(st);
        dirty = true;
      });
      container.appendChild(b);
      chips.push(b);
    });
    chooseSoil(soilType);
  }

  function syncFieldSettings() {
    const config = S.stationConfig;
    $("field-settings-inputs").disabled = saving || locating || !config || !!S.lastError || !KRISHI.api.token();
    if (!config || dirty || saving) return;

    const district = $("field-district");
    const districtOption = C.DISTRICTS.find(value => value.trim() === config.district.trim());
    district.value = districtOption || "";
    $("field-season").value = config.season;
    chooseSoil(config.soil_type);
  }

  async function saveFieldSettings(event) {
    event.preventDefault();
    if (saving || $("field-settings-inputs").disabled) return;
    const patch = {
      district: $("field-district").value,
      season: $("field-season").value,
      soil_type: soilType
    };
    const status = $("field-settings-status");
    const changed = Object.keys(patch).some(key => patch[key] !== S.stationConfig[key]);
    saving = true;
    syncFieldSettings();
    status.textContent = "Saving station settings…";
    try {
      S.stationConfig = await KRISHI.api.configPut(patch);
      dirty = false;
      $("geo-status").textContent = "Use GPS at your field to check the station district and season again.";
      if (changed) S.prediction = null;
      status.textContent = "Saved " + S.stationConfig.district.trim() + " · " + S.stationConfig.season + ".";
      renderPrediction();
      await KRISHI.api.pollNow();
    } catch {
      status.textContent = "Could not save the station settings. Try again.";
    } finally {
      saving = false;
      syncFieldSettings();
    }
  }

  async function requestLocation() {
    if (locating || saving) return;
    locating = true;
    syncFieldSettings();
    $("field-settings-status").textContent = "";
    const status = $("geo-status");
    status.textContent = "Checking your location…";
    const season = KRISHI.fieldGuide.season();
    let district = "";
    let message;
    try {
      const position = await new Promise((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true, timeout: 12000, maximumAge: 0
        });
      });
      const response = await fetch("maps/west-bengal.json", { signal: AbortSignal.timeout(10000) });
      if (!response.ok) throw new Error("Map unavailable");
      const match = KRISHI.fieldGuide.locate(await response.json(), position.coords);
      district = match.district || "";
      if (district) message = "GPS suggests " + district + ".";
      else if (match.uncertain) message = "Too close to a boundary or GPS accuracy is low.";
      else if (match.name) message = match.name + " has no exact model match.";
      else message = "Location outside the West Bengal map.";
    } catch (error) {
      message = error.code === 1 ? "Location permission denied." : "Location or map unavailable.";
    } finally {
      $("field-district").value = district;
      $("field-season").value = season;
      dirty = true;
      locating = false;
      syncFieldSettings();
      status.textContent = message + " The calendar suggests " + season + ". " +
        (district ? "Review both for your station before applying." : "Choose the district and check the season before applying.");
    }
  }

  /* ---- prediction rendering ---- */
  function renderPrediction() {
    const P = S.prediction;
    const crops = P?.top_crops || [];
    const rowsWrap = $("crop-rows");
    if (!rowsWrap) return;
    rowsWrap.innerHTML = "";

    crops.forEach((c, i) => {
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
      if (P?.warnings?.length) {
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

    const yieldKgHa = crops[0]?.expected_yield_kg_ha;
    const yieldT = Number.isFinite(yieldKgHa) ? yieldKgHa / 1000 : null;
    const el = $("yield-num");
    if (el) {
      if (yieldT === null) el.textContent = "––";
      else KRISHI.motion.tickNumber(el, yieldT, 2);
    }
    const bar = $("yield-bar-fill");
    if (bar) {
      bar.style.width = KRISHI.util.clamp((yieldT || 0) * 12, 4, 96) + "%";
    }
    const src = $("advice-src");
    if (src) {
      const config = S.stationConfig;
      if (S.lastError) src.textContent = "Station offline · demo mode";
      else if (config) {
        const field = config.district.trim() + " · " + config.season;
        src.textContent = crops.length ? "Station advice · " + field : "Waiting for advice · " + field;
      } else src.textContent = "Waiting for station advice…";
    }
  }

  function init() {
    populateSelect($("field-district"), C.DISTRICTS);
    populateSelect($("field-season"), C.SEASONS);
    buildChips($("soil-chips"));
    const form = $("field-settings");
    form.addEventListener("change", () => { dirty = true; });
    form.addEventListener("submit", saveFieldSettings);
    $("geo-locate").addEventListener("click", requestLocation);
    renderPrediction();
    KRISHI.bus.on("data", () => {
      syncFieldSettings();
      renderPrediction();
    });
  }

  KRISHI.advisory = { init, renderPrediction };
})();
