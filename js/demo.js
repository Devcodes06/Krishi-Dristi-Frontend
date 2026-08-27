/* ============================================================
   demo.js — offline simulation engine.
   Keeps every meter breathing when the Pi/backend is unreachable,
   and produces model-shaped predictions so the UI behaves the
   same in demo as in live.
   ============================================================ */
(function () {
  const C = KRISHI.CONFIG, U = KRISHI.util;

  /* random walk bounded to an agronomic range */
  function walk(prev, range, volatility) {
    const [min, max] = range;
    if (prev == null || isNaN(prev)) return U.rand(min, max);
    const drift = (Math.random() - 0.5) * 2 * volatility * (max - min);
    return U.clamp(prev + drift, min, max);
  }

  function simulateSensor(prev) {
    const d = C.DEMO;
    const p = prev || {};
    const npk = p.npk || {}, soil = p.soil || {};
    return {
      npk: {
        nitrogen:   walk(npk.nitrogen,   d.npk.nitrogen,   0.04),
        phosphorus: walk(npk.phosphorus, d.npk.phosphorus, 0.05),
        potassium:  walk(npk.potassium,  d.npk.potassium,  0.04)
      },
      soil: {
        temperature: walk(soil.temperature, d.soil.temperature, 0.02),
        moisture:    walk(soil.moisture,    d.soil.moisture,    0.03),
        ph:          walk(soil.ph,          d.soil.ph,          0.015)
      }
    };
  }

  /* Agronomy-band scoring — same nutrient profile lifts the same
     crops, so demo output feels like a trained model, not dice. */
  function cropPrediction(sensor) {
    const n = sensor.npk.nitrogen,
          p = sensor.npk.phosphorus,
          k = sensor.npk.potassium,
          pH = sensor.soil.ph,
          moist = sensor.soil.moisture,
          temp = sensor.soil.temperature;

    const scores = {
      rice:      (moist - 45) * 0.9  + (n - 80) * 0.35 + ((pH >= 5.5 && pH <= 7)   ? 14 : 0),
      wheat:     (n - 70) * 0.30     + (temp < 26 ? 16 : 0) + ((pH >= 6 && pH <= 7.5) ? 12 : 0),
      maize:     (n - 75) * 0.28     + (temp - 24) * 1.1  + (moist - 50) * 0.20,
      cotton:    (k - 50) * 0.40     + (temp - 25) * 0.9  + (pH >= 6 ? 8 : 0),
      potato:    (moist - 40) * 0.35 + (temp < 25 ? 14 : 0) + (p - 35) * 0.30,
      mustard:   (pH - 6) * 9        + (temp < 25 ? 12 : 0) + (n - 60) * 0.12,
      chickpea:  (p - 30) * 0.35     + (moist < 55 ? 10 : -4) + (pH >= 6 ? 9 : 0),
      mungbean:  (temp - 26) * 1.2   + (moist - 45) * 0.18 + (p - 28) * 0.20,
      sugarcane: (moist - 55) * 0.7  + (n - 90) * 0.30 + (temp - 25) * 0.5,
      jute:      (moist - 55) * 0.6  + (temp - 27) * 1.3 + (pH <= 7 ? 8 : 0),
      banana:    (moist - 58) * 0.6  + (k - 55) * 0.35 + (temp - 26) * 0.6,
      groundnut: (p - 32) * 0.30     + (moist - 48) * 0.22 + ((pH >= 5.5 && pH <= 7) ? 9 : 0)
    };

    const ranked = Object.entries(scores)
      .map(([crop, s]) => ({ crop, s: Math.max(s, -20) }))
      .sort((a, b) => b.s - a.s)
      .slice(0, 3);

    /* softmax, then sharpen so the leader clearly leads */
    const exps = ranked.map(r => Math.exp(r.s / 12));
    const total = exps.reduce((a, b) => a + b, 0);
    let probs = exps.map(e => Math.pow(e / total, 1.6));
    const t2 = probs.reduce((a, b) => a + b, 0);
    probs = probs.map(pr => (pr / t2) * 100);

    const expected_yield =
      1.8 + (n / 100) * 1.4 + (moist / 100) * 1.1 + (probs[0] / 100) * 1.6;

    return {
      top_crops: ranked.map((r, i) => ({
        crop: r.crop,
        probability: Math.round(probs[i] * 10) / 10
      })),
      expected_yield: Math.round(expected_yield * 100) / 100
    };
  }

  function forecast() {
    const icons = ["sun", "sun", "cloud", "rain", "cloud", "storm"];
    return C.WX_DAYS.map((day, i) => ({
      day,
      icon: icons[(i + Math.floor(Math.random() * 2)) % icons.length],
      hi: Math.round(U.rand(27, 35)),
      lo: Math.round(U.rand(17, 24)),
      rain_mm: Math.round(U.rand(0, 14)),
      humidity: Math.round(U.rand(48, 88))
    }));
  }

  function seedHistory(moisture) {
    KRISHI.state.history = [];
    let m = moisture - 8;
    const now = Date.now();
    for (let i = 24; i >= 0; i--) {
      m += U.rand(-2.2, 3.0);
      m = U.clamp(m, 25, 82);
      KRISHI.state.history.push({ t: now - i * 120000, moisture: m });
    }
  }

  KRISHI.demo = { simulateSensor, cropPrediction, forecast, seedHistory };
})();
