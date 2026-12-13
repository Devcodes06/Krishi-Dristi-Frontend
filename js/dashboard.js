/* ============================================================
   dashboard.js — SUBTERRANEAN root-view instrument cards.
   Six readings from the Pi feed, animated meters, deltas,
   root-glow coupling, and a moisture history sparkline.
   ============================================================ */
(function () {
  const CARDS = [
    { path: ["npk", "nitrogen"],     val: "rd-n",  meter: "mt-n", delta: "dl-n", unit: "ppm", min: 0, max: 160, dec: 0 },
    { path: ["npk", "phosphorus"],   val: "rd-p",  meter: "mt-p", delta: "dl-p", unit: "ppm", min: 0, max: 80,  dec: 0 },
    { path: ["npk", "potassium"],    val: "rd-k",  meter: "mt-k", delta: "dl-k", unit: "ppm", min: 0, max: 110, dec: 0 },
    { path: ["soil", "temperature"], val: "rd-t",  meter: "mt-t", delta: "dl-t", unit: "°C",  min: 10, max: 45,  dec: 1 },
    { path: ["soil", "ph"],          val: "rd-h",  meter: "mt-h", delta: "dl-h", unit: "",    min: 4,  max: 9,   dec: 2 },
    { path: ["soil", "moisture"],    val: "rd-m",  meter: "mt-m", delta: "dl-m", unit: "%",   min: 0,  max: 100, dec: 1 }
  ];

  const prev = {};
  let sparkCtx = null;

  function get(obj, path) { return path.reduce((o, k) => (o ? o[k] : undefined), obj); }

  function pct(v, min, max) {
    return KRISHI.util.clamp(((v - min) / (max - min)) * 100, 2, 100);
  }

  function deltaClass(el, d) {
    if (!el) return;
    el.classList.remove("up", "down", "flat");
    el.classList.add(d > 0.001 ? "up" : d < -0.001 ? "down" : "flat");
    el.textContent = d > 0.001 ? "▲" : d < -0.001 ? "▼" : "■";
  }

  function renderGlows(sensor) {
    const map = [
      ["glow-n", get(sensor, ["npk", "nitrogen"]), 0, 160],
      ["glow-p", get(sensor, ["npk", "phosphorus"]), 0, 80],
      ["glow-k", get(sensor, ["npk", "potassium"]), 0, 110],
      ["glow-w", get(sensor, ["soil", "moisture"]), 0, 100]
    ];
    map.forEach(([id, v, mn, mx]) => {
      const el = document.getElementById(id);
      if (el) el.style.opacity = String(0.12 + 0.5 * pct(v, mn, mx) / 100);
    });
  }

  function render(sensor) {
    CARDS.forEach(c => {
      const v = get(sensor, c.path);
      if (v == null || isNaN(v)) return;
      const valEl = document.getElementById(c.val);
      const meter = document.getElementById(c.meter);
      KRISHI.motion.tickNumber(valEl, v, c.dec);
      const label = document.querySelector('[data-reading="' + c.val + '"] b');
      if (label) label.textContent = Number(v).toFixed(c.dec);
      if (meter) meter.style.width = pct(v, c.min, c.max) + "%";
      deltaClass(document.getElementById(c.delta), v - (prev[c.val] ?? v));
      prev[c.val] = v;
    });
    renderGlows(sensor);
    drawSpark();

    const upd = document.getElementById("dash-updated");
    if (upd) {
      const s = Math.round((Date.now() - KRISHI.state.lastUpdate) / 1000);
      upd.textContent = s <= 1 ? "last packet: just now" : "last packet: " + s + "s ago";
    }
  }

  function drawSpark() {
    const cv = document.getElementById("moisture-spark");
    if (!cv) return;
    if (!sparkCtx) sparkCtx = cv.getContext("2d");
    const ctx = sparkCtx;
    const H = KRISHI.state.history;
    ctx.clearRect(0, 0, cv.width, cv.height);
    if (H.length < 2) return;

    const pad = 4;
    const stepX = (cv.width - pad * 2) / (H.length - 1);
    const yOf = m => cv.height - pad - ((KRISHI.util.clamp(m, 20, 85) - 20) / 65) * (cv.height - pad * 2);

    ctx.strokeStyle = "rgba(32,48,28,0.75)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    H.forEach((pt, i) => {
      const x = pad + i * stepX;
      const y = yOf(pt.moisture);
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    });
    ctx.stroke();

    /* endpoint marker in accent */
    const lastPt = H[H.length - 1];
    ctx.fillStyle = "#2E6B34";
    ctx.beginPath();
    ctx.arc(pad + (H.length - 1) * stepX, yOf(lastPt.moisture), 3, 0, Math.PI * 2);
    ctx.fill();
  }

  setInterval(() => {
    if (KRISHI.state.lastUpdate && document.getElementById("dash-updated")) {
      const s = Math.round((Date.now() - KRISHI.state.lastUpdate) / 1000);
      document.getElementById("dash-updated").textContent =
        s <= 1 ? "last packet: just now" : "last packet: " + s + "s ago";
    }
  }, 1000);

  KRISHI.dashboard = { render, drawSpark };
})();
