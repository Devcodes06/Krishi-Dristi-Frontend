/* ============================================================
   water.js — dedicated WATER section.
   Flat SVG column tracks plant-available water (mm): drains via
   evapotranspiration, refills on rain events, publishes a
   hold/irrigate call with ETA math, blends toward live moisture.
   ============================================================ */
(function () {
  const C = KRISHI.CONFIG.WATER;
  const U = KRISHI.util;
  let mm = C.START_MM;

  function el(id) { return document.getElementById(id); }

  function callFor(v) {
    if (v < 25) return { txt: "IRRIGATE NOW", cls: "alert" };
    if (v < 45) {
      const h = Math.max(6, Math.round((v / C.DAILY_ET_MM) * 24));
      return { txt: "IRRIGATE WITHIN " + h + "H", cls: "warn" };
    }
    if (v < 70) return { txt: "HOLD IRRIGATION", cls: "ok" };
    return { txt: "AT CAPACITY — WATCH DRAINAGE", cls: "info" };
  }

  function render() {
    const pct = U.clamp((mm / C.CAPACITY_MM) * 100, 0, 100);
    const fill = el("water-fill");
    if (fill) {
      /* tank interior: y 21→299 (278 tall). Fill grows from the BOTTOM. */
      const targetH = 278 * pct / 100;
      if (window.gsap && !U.reducedMotion()) {
        gsap.to(fill, {
          attr: { y: 299 - targetH, height: targetH },
          duration: 1.1, ease: "power2.out", overwrite: true
        });
      } else {
        fill.setAttribute("y", String(299 - targetH));
        fill.setAttribute("height", String(targetH));
      }
    }
    const num = el("water-num");
    if (num) KRISHI.motion.tickNumber(num, mm, 1);
    const meter = el("water-meter");
    if (meter) meter.style.width = pct + "%";
    const call = el("water-call");
    if (call) {
      const c = callFor(mm);
      call.textContent = c.txt;
      call.className = "chip sev-" + c.cls;
    }
    const eta = el("water-eta");
    if (eta) {
      eta.textContent = mm > 25
        ? "~" + Math.round(((mm - 25) / C.DAILY_ET_MM) * 24) + "h until stress point"
        : "stress point reached";
    }
  }

  function tick() {
    if (Math.random() < C.RAIN_CHANCE) {
      mm += U.rand(C.RAIN_MM[0], C.RAIN_MM[1]);
    } else {
      mm -= U.rand(C.ET_MM_PER_TICK[0], C.ET_MM_PER_TICK[1]);
    }
    mm = U.clamp(mm, 4, C.CAPACITY_MM);
    render();
  }

  function init() {
    render();
    setInterval(tick, C.TICK_MS);

    /* blend toward the live moisture reading whenever data lands */
    KRISHI.bus.on("data", function () {
      const s = KRISHI.state.sensor;
      if (!s) return;
      const badge = document.getElementById("sim-badge-water");
      if (badge) badge.style.display = KRISHI.state.mode === "demo" ? "inline" : "none";
      const target = (s.soil.moisture / 100) * C.CAPACITY_MM;
      mm = mm * 0.7 + target * 0.3;
      render();
    });
  }

  KRISHI.water = { init };
})();
