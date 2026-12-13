/* ============================================================
   KrishiDrishti · field intelligence console
   config.js — every knob lives here
   ------------------------------------------------------------
   Demo keys are placeholders by design; swap real ones in
   before wiring paid endpoints. `?api=<base>` overrides
   API_BASE (used by integration tests).
   ============================================================ */
window.KRISHI = window.KRISHI || {};

// Tailscale Funnel URL of the Pi backend (no trailing slash).
const PROD_API_BASE = "https://pi.taildd6ed8.ts.net";

KRISHI.CONFIG = {
  NAME: "KrishiDrishti",

  PROD_API_BASE: PROD_API_BASE,

  API_BASE: (function () {
    const queryApi = new URLSearchParams(location.search).get("api");
    const isLocalhost =
      location.hostname === "localhost" || location.hostname === "127.0.0.1";
    // ?api= override is only honoured on localhost so a deployed build never
    // accidentally points at a developer's local backend.
    if (queryApi && isLocalhost) return queryApi;
    if (PROD_API_BASE) return PROD_API_BASE;
    return "http://localhost:8000";
  })(),
  POLL_MS: 5000,
  TIMEOUT_MS: 3500,

  KEYS: {
    cnn: "DEMO_KRISHIDRISHTI_CNN_0000",
    weather: "DEMO_KRISHIDRISHTI_WX_00000"
  },

  SOIL_TYPES: [
    "Alluvial Soil",
    "Alluvial & Red/Yellow Soil",
    "Black Soil",
    "Coastal Alluvial Soil",
    "Laterite Soil",
    "Mountainous Soil",
    "Red & Laterite Soil",
    "Red Soil",
    "Red and Laterite Soil",
    "Sandy Soil",
    "Terai Alluvial Soil"
  ],
  DEFAULT_SOIL: "Alluvial Soil",

  // Exact validation values from the backend, including its Bardhaman alias.
  DISTRICTS: [
    "Alipurduar", "Bankura", " Bardhaman", "Birbhum", "Cooch Behar",
    "Dakshin Dinajpur", "Darjeeling", "Hooghly", "Howrah", "Jalpaiguri",
    "Jhargram", "Kalimpong", "Kolkata", "Malda", "Murshidabad", "Nadia",
    "North 24 Parganas", "Paschim Medinipur (West Medinipur)",
    "Purba Medinipur (East Medinipur)", "Purulia", "Siliguri",
    "South 24 Parganas", "Uttar Dinajpur (North Dinajpur)"
  ],
  SEASONS: ["Autumn", "Kharif", "Rabi", "Summer", "Whole Year", "Winter"],

  DEMO: {
    npk: { nitrogen: [68, 132], phosphorus: [24, 62], potassium: [32, 84] },
    soil: { temperature: [21.5, 30.5], moisture: [36, 74], ph: [5.9, 7.5] }
  },

  WATER: {
    CAPACITY_MM: 90,
    START_MM: 61,
    TICK_MS: 2000,
    ET_MM_PER_TICK: [0.06, 0.24],   // evapotranspiration drain per tick
    RAIN_CHANCE: 0.05,
    RAIN_MM: [1.5, 5.0],
    DAILY_ET_MM: 4.2                // agronomic assumption for ETA math
  },

  WX_DAYS: ["MON", "TUE", "WED", "THU", "FRI", "SAT"],

  CROPS: {
    rice: { season: "Kharif · Jun–Jul sow", water: "standing water ~5cm", tip: "Transplant 21-day seedlings; keep bunds sealed." },
    wheat: { season: "Rabi · Nov–Dec sow", water: "4–5 irrigations", tip: "Sow 15–18cm rows; top-dress N at tillering." },
    maize: { season: "Kharif / Rabi", water: "moderate, well-drained", tip: "Dibble sow 20×15cm; hoe at knee-high stage." },
    cotton: { season: "Kharif · Apr–Jun sow", water: "deep, infrequent", tip: "Space 90×60cm; scout pink bollworm weekly." },
    sugarcane: { season: "Feb–Mar / Oct plant", water: "heavy, 12–14 irrigations", tip: "Earthing-up at 90 days; trash-mulch to hold moisture." },
    chickpea: { season: "Rabi · Oct sow", water: "residual moisture only", tip: "Seed-treat with Rhizobium; never waterlog." },
    mungbean: { season: "Summer / Kharif", water: "light, frequent", tip: "Pick pods in 2–3 rounds; watch whitefly." },
    mustard: { season: "Rabi · Sep–Oct sow", water: "one pre-flower irrigation", tip: "Thin at 15 days; catch aphid colonies early." },
    banana: { season: "Year-round in Bengal", water: "high, weekly", tip: "Prop plants at bunch stage; strip suckers to flower." },
    potato: { season: "Rabi · Oct–Nov plant", water: "light but regular", tip: "Earth up at 25–30 days; stop water 10 days before haulm cutting." },
    jute: { season: "Kharif · Feb–Apr sow", water: "retting water at harvest", tip: "Harvest 100–110 DAS; arrange retting bundles." },
    groundnut: { season: "Kharif / Summer", water: "critical at pegging", tip: "Apply gypsum at flowering for pod fill." }
  },
  GENERIC_TIP: "Match sowing window to local rainfall onset; validate with a soil test before fertilising."
};

/* ---------- shared mutable state ---------- */
KRISHI.state = {
  mode: "boot",        // boot | live | demo
  sensor: null,        // { npk:{nitrogen,phosphorus,potassium}, soil:{temperature,moisture,ph} }
  prediction: null,    // { top_crops:[{crop,probability}], expected_yield }
  history: [],         // [{t, moisture}] sparkline feed
  stationConfig: null,
  samples: 0,
  lastUpdate: 0,
  lastError: null
};

/* ---------- micro event bus ---------- */
KRISHI.bus = (function () {
  const map = {};
  return {
    on(type, fn) { (map[type] = map[type] || []).push(fn); },
    emit(type, data) { (map[type] || []).forEach(fn => { try { fn(data); } catch (e) { console.error("[bus]", type, e); } }); }
  };
})();

/* ---------- shared helpers ---------- */
KRISHI.util = {
  rand(min, max) { return Math.random() * (max - min) + min; },
  clamp(v, min, max) { return Math.min(max, Math.max(min, v)); },
  fmt(v, dec) { return Number(v).toFixed(dec == null ? 1 : dec); },
  /* ?motion=on|off overrides the OS setting (test hook) */
  reducedMotion() {
    const q = new URLSearchParams(location.search).get("motion");
    if (q === "on") return false;
    if (q === "off") return true;
    return matchMedia("(prefers-reduced-motion: reduce)").matches;
  }
};
