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
  let suggestSeasonOnLoad = true;

  function districtLabel(value) {
    return value.trim() === "Bardhaman" ? "Purba Bardhaman" : value.trim();
  }
  let saving = false;
  let locating = false;
  let loginLocationPending = true;
  let loginFix = null;
  let positionRequest = null;

  function populateSelect(select, values) {
    select.add(new Option("Choose…", ""));
    values.forEach(value => select.add(new Option(values === C.DISTRICTS ? districtLabel(value) : value.trim(), value)));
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
    if (suggestSeasonOnLoad) {
      suggestSeasonOnLoad = false;
      const season = KRISHI.fieldGuide.season();
      if (season !== config.season) {
        $("field-season").value = season;
        dirty = true;
        $("field-settings-status").textContent = "Calendar suggests " + season + ". Confirm to update the station.";
      }
    }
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
      $("location-notice").hidden = true;
      $("geo-status").textContent = "Use GPS at your field to check the station district and season again.";
      if (changed) S.prediction = null;
      status.textContent = "Saved " + districtLabel(S.stationConfig.district) + " · " + S.stationConfig.season + ".";
      renderPrediction();
      await KRISHI.api.pollNow();
    } catch {
      status.textContent = "Could not save the station settings. Try again.";
    } finally {
      saving = false;
      syncFieldSettings();
    }
  }

  function locationStatus(message) {
    $("geo-status").textContent = message;
    const notice = $("location-notice");
    notice.hidden = false;
    notice.textContent = message + " View field settings →";
  }

  function readLocation(precise) {
    return new Promise((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(resolve, reject, {
        enableHighAccuracy: precise, timeout: precise ? 8000 : 7000,
        maximumAge: precise ? 0 : 120000
      });
    });
  }

  function getPosition() {
    if (!positionRequest) {
      positionRequest = readLocation(true).catch(error => {
        if (error.code !== 2 && error.code !== 3) throw error;
        return readLocation(false);
      }).then(position => {
        if (KRISHI.api.token()) KRISHI.bus.emit("weather-position", position.coords);
        return position;
      }, error => {
        KRISHI.bus.emit("weather-location-error", error);
        throw error;
      }).finally(() => { positionRequest = null; });
    }
    return positionRequest;
  }

  function locationError(error) {
    if (error.code === 1) return "Location blocked. Allow location in site settings and enable device location, then retry.";
    if (error.code === 3) return "GPS timed out. Check device location settings or use the saved station district.";
    return "Location unavailable. Check your device’s location settings and try again.";
  }

  async function prepareLocation() {
    loginLocationPending = false;
    loginFix = null;
    if (!navigator.geolocation || !window.isSecureContext) {
      KRISHI.bus.emit("weather-location-error", {});
      locationStatus("Location requires a browser with location support on HTTPS or localhost.");
      return;
    }
    locationStatus("Allow location to suggest your district. Open-Meteo uses your approximate location for weather.");
    try {
      const position = await getPosition();
      if (locating || !KRISHI.api.token()) return;
      loginFix = position;
      locationStatus("Location ready. Select Suggest from GPS to fill your district.");
    } catch (error) {
      if (!locating) locationStatus(locationError(error));
    }
  }

  async function requestLocation() {
    if (locating || saving) return;
    locating = true;
    syncFieldSettings();
    $("field-settings-status").textContent = "";
    locationStatus("Checking your district…");
    const season = KRISHI.fieldGuide.season();
    let message;
    let position;
    let matched = false;
    $("field-season").value = season;
    dirty = true;
    try {
      // Reuse the sign-in fix once. Later attempts always request a fresh reading.
      position = loginFix && Date.now() - loginFix.timestamp < 30000
        ? loginFix : await getPosition();
      loginFix = null;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10000);
      let map;
      try {
        const response = await fetch("maps/west-bengal.json", { signal: controller.signal });
        if (!response.ok) throw new Error("Map unavailable");
        map = await response.json();
      } finally {
        clearTimeout(timer);
      }
      const match = KRISHI.fieldGuide.locate(map, position.coords);
      if (match.district) {
        matched = true;
        $("field-district").value = match.district;
        message = "GPS suggests " + districtLabel(match.district) + " · " + season + ". Review and confirm to update the station.";
      } else if (match.uncertain) {
        message = "Location accuracy is about " + Math.ceil(position.coords.accuracy) +
          " m. A district boundary is nearby. Try a more precise location or check the district manually.";
      } else if (match.name) {
        message = match.name + " has no exact model match. Check the station district.";
      } else {
        message = "Location outside the West Bengal map. Check the station district.";
      }
    } catch (error) {
      message = position ? "District map unavailable. Reload the dashboard and retry." : locationError(error);
    } finally {
      locating = false;
      syncFieldSettings();
      locationStatus(message + (matched ? "" : " Calendar selected " + season + "."));
    }
  }

  /* ---- prediction rendering ---- */
  function renderPrediction() {
    const P = S.prediction;
    const crops = P?.top_crops || [];
    const rowsWrap = $("crop-rows");
    if (!rowsWrap) return;
    const previous = new Map(Array.from(rowsWrap.children, row => [row.dataset.crop, row]));
    const order = [];

    crops.forEach((c, i) => {
      const meta = C.CROPS[c.crop] || {};
      const confPct = Math.round(c.confidence * 100);
      const existing = previous.get(c.crop);
      if (existing) {
        existing.querySelector(".crop-row__rank").textContent = "0" + (i + 1);
        existing.querySelector(".bar > span").style.width = confPct + "%";
        existing.querySelector(".crop-row__pct b").textContent = confPct.toFixed(1) + "%";
        order.push(existing);
        return;
      }
      const row = document.createElement("article");
      row.dataset.crop = c.crop;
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
      order.push(row);
    });
    if (order.length !== rowsWrap.children.length || order.some((row, i) => row !== rowsWrap.children[i])) {
      rowsWrap.replaceChildren(...order);
    }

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
        const field = districtLabel(config.district) + " · " + config.season;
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
    KRISHI.bus.on("weather-refresh", () => {
      if (KRISHI.api.token()) getPosition().catch(() => {}); // Error already reported on the bus.
    });
    KRISHI.bus.on("auth", prepareLocation);
    KRISHI.bus.on("data", mode => {
      if (loginLocationPending && mode === "live") prepareLocation();
      syncFieldSettings();
      renderPrediction();
    });
  }

  KRISHI.advisory = { init, renderPrediction };
})();
