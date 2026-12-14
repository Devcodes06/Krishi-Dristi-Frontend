(function () {
  const ICONS = {
    sun:   '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9L7 7M17 17l2.1 2.1M19.1 4.9L17 7M7 17l-2.1 2.1"/>',
    cloud: '<path d="M6.5 18h11a3.5 3.5 0 0 0 .4-6.98A5.5 5.5 0 0 0 7.2 9.6 3.8 3.8 0 0 0 6.5 18z"/>',
    rain:  '<path d="M6.5 15h11a3.5 3.5 0 0 0 .4-6.98A5.5 5.5 0 0 0 7.2 6.6 3.8 3.8 0 0 0 6.5 15z"/><path d="M8.5 17.5l-1 3M12.5 17.5l-1 3M16.5 17.5l-1 3"/>',
    storm: '<path d="M6.5 14h11a3.5 3.5 0 0 0 .4-6.98A5.5 5.5 0 0 0 7.2 5.6 3.8 3.8 0 0 0 6.5 14z"/><path d="M13 14l-3 5h4l-2.5 4.5"/>'
  };

  function iconSvg(name) {
    return '<svg viewBox="0 0 24 24" class="wx-icon" aria-hidden="true">' +
      (ICONS[name] || ICONS.sun) + "</svg>";
  }

  // Rounded reference points from krishi_model/config/climate_normals_nasa.json.
  const stationPoints = {
    "Bardhaman": [23.23, 87.86],
    "Alipurduar": [26.49, 89.53],
    "Bankura": [23.23, 87.07],
    "Birbhum": [23.91, 87.52],
    "Cooch Behar": [26.32, 89.45],
    "Dakshin Dinajpur": [25.22, 88.77],
    "Darjeeling": [27.04, 88.27],
    "Hooghly": [22.9, 88.4],
    "Howrah": [22.6, 88.26],
    "Jalpaiguri": [26.54, 88.72],
    "Jhargram": [22.45, 86.98],
    "Kalimpong": [27.07, 88.47],
    "Kolkata": [22.57, 88.36],
    "Malda": [25.01, 88.14],
    "Murshidabad": [24.1, 88.27],
    "Nadia": [23.4, 88.5],
    "North 24 Parganas": [22.72, 88.48],
    "Paschim Medinipur (West Medinipur)": [22.43, 87.32],
    "Purba Medinipur (East Medinipur)": [22.3, 87.93],
    "Purulia": [23.33, 86.37],
    "Siliguri": [26.73, 88.4],
    "South 24 Parganas": [22.14, 88.54],
    "Uttar Dinajpur (North Dinajpur)": [25.62, 88.12],
  };
  let sourceLabel = "Device location";

  const dailyFields = [
    "weather_code", "temperature_2m_max", "temperature_2m_min",
    "rain_sum", "showers_sum", "relative_humidity_2m_mean"
  ];
  const currentFields = ["temperature_2m", "relative_humidity_2m", "rain", "showers"];
  const refreshMs = 15 * 60 * 1000;
  let activeRequest;
  let lastUrl;
  let updatedAt = 0;

  function iconFor(code) {
    if (code >= 95) return "storm";
    if (code >= 51 && (code < 70 || code >= 80 && code <= 82)) return "rain";
    return code <= 1 ? "sun" : "cloud";
  }

  function rainfall(rain, showers) {
    const total = rain + showers;
    return total > 0 && total < 0.1 ? "<0.1" : String(Math.round(total * 10) / 10);
  }

  function render({ current, daily, timezone }) {
    if (!currentFields.every(key => Number.isFinite(current[key])) ||
        !Number.isFinite(current.interval) || !/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(current.time) ||
        daily.time.length !== 6 || daily.time[0] !== current.time.slice(0, 10)) {
      throw new Error("Incomplete forecast");
    }
    const cards = document.createDocumentFragment();
    const dateLabel = new Intl.DateTimeFormat("en-GB", {
      weekday: "short", day: "numeric", month: "short", timeZone: "UTC"
    });
    daily.time.forEach((date, i) => {
      if (!dailyFields.every(key => Number.isFinite(daily[key][i]))) throw new Error("Missing daily value");
      const card = document.createElement("div");
      card.className = "wx-card";
      function line(name, text) {
        const span = document.createElement("span");
        span.className = name;
        span.textContent = text;
        card.appendChild(span);
      }
      line("wx-day", dateLabel.format(new Date(date + "T00:00:00Z")));
      card.insertAdjacentHTML("beforeend", iconSvg(iconFor(daily.weather_code[i])));
      line("wx-hi", Math.round(daily.temperature_2m_max[i]) + "° / " + Math.round(daily.temperature_2m_min[i]) + "°C");
      line("wx-rain", "RAIN " + rainfall(daily.rain_sum[i], daily.showers_sum[i]) + " mm");
      line("wx-hum", "AVG RH " + Math.round(daily.relative_humidity_2m_mean[i]) + "%");
      cards.appendChild(card);
    });
    document.getElementById("wx-strip").replaceChildren(cards);
    document.getElementById("wx-status").textContent =
      sourceLabel + " · Current estimate · " + current.time.slice(11) + " " + timezone + " · " +
      current.temperature_2m + "°C · " + current.relative_humidity_2m + "% RH · " +
      rainfall(current.rain, current.showers) + " mm rain in the last " + current.interval / 60 + " min";
  }

  function clearWeather(message) {
    activeRequest?.abort();
    activeRequest = null;
    lastUrl = null;
    updatedAt = 0;
    document.getElementById("wx-strip").replaceChildren();
    document.getElementById("wx-status").textContent = message;
    document.getElementById("wx-refresh").disabled = false;
  }

  async function load(url) {
    if (lastUrl === url && (activeRequest || Date.now() - updatedAt < refreshMs)) return;
    clearWeather("Fetching local weather…");
    lastUrl = url;
    const controller = new AbortController();
    activeRequest = controller;
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetch(url, {
        signal: controller.signal, credentials: "omit", referrerPolicy: "no-referrer"
      });
      if (!response.ok) throw new Error("Weather service unavailable");
      const data = await response.json();
      if (activeRequest !== controller || controller.signal.aborted) return;
      render(data);
      updatedAt = Date.now();
      KRISHI.bus.emit("forecast");
    } catch {
      if (activeRequest === controller) clearWeather("Weather unavailable. Check your connection and refresh.");
    } finally {
      clearTimeout(timer);
      if (activeRequest === controller) activeRequest = null;
    }
  }

  function init() {
    let locationMode = "pending";
    let fallbackTimer;
    let fallbackDistrict;
    const refresh = document.getElementById("wx-refresh");
    refresh.addEventListener("click", () => {
      if (!KRISHI.api.token()) return;
      clearWeather("Checking your location…");
      refresh.disabled = true;
      locationMode = "pending";
      fallbackDistrict = null;
      waitForLocation();
      KRISHI.bus.emit("weather-refresh");
    });
    function requestForecast(latitude, longitude, label) {
      const query = new URLSearchParams({
        latitude: latitude.toFixed(2), longitude: longitude.toFixed(2),
        current: currentFields.join(","), daily: dailyFields.join(","),
        timezone: "auto", forecast_days: "6"
      });
      if (label !== sourceLabel) clearWeather("Updating weather location…");
      sourceLabel = label;
      load("https://api.open-meteo.com/v1/forecast?" + query);
    }

    function stationWeather() {
      if (!KRISHI.api.token()) return;
      const district = KRISHI.state.stationConfig?.district?.trim();
      if (!district) return clearWeather("Waiting for the saved station district…");
      if (district === fallbackDistrict) return;
      fallbackDistrict = district;
      const point = stationPoints[district];
      if (!point) return clearWeather("Weather unavailable for this station. Retry location.");
      const name = district === "Bardhaman" ? "Purba Bardhaman" : district;
      requestForecast(point[0], point[1], "Station area · " + name);
    }

    function useStation() {
      clearTimeout(fallbackTimer);
      locationMode = "station";
      stationWeather();
    }
    // A permission prompt can stay open indefinitely. A later GPS fix still wins.
    function waitForLocation() {
      clearTimeout(fallbackTimer);
      fallbackTimer = setTimeout(useStation, 1500);
    }
    KRISHI.bus.on("weather-location-error", useStation);
    KRISHI.bus.on("data", () => {
      if (locationMode === "pending" && !fallbackTimer) waitForLocation();
      if (locationMode === "station") stationWeather();
    });
    KRISHI.bus.on("weather-position", ({ latitude, longitude }) => {
      clearTimeout(fallbackTimer);
      locationMode = "device";
      fallbackDistrict = null;
      requestForecast(latitude, longitude, "Device location");
    });
    function refreshIfDue() {
      if (lastUrl && !document.hidden && KRISHI.api.token()) load(lastUrl);
    }
    setInterval(refreshIfDue, 60000);
    document.addEventListener("visibilitychange", refreshIfDue);
  }

  KRISHI.weather = { init };
})();
