/* ============================================================
   main.js — bootstrap & wiring.
   Order matters: motion substrate → UI modules → status chip →
   data fan-out → API polling.
   ============================================================ */
(function () {
  function boot() {
    /* 1 · motion substrate */
    KRISHI.motion.initLenis();
    KRISHI.motion.initReveals();
    KRISHI.motion.initDeepTheme();
    KRISHI.motion.initParallax();

    /* 2 · UI modules (ticker self-builds via its own IIFE) */
    KRISHI.scan.init();
    KRISHI.water.init();
    KRISHI.advisory.init();
    KRISHI.weather.init();

    /* 3 · status chip */
    const chip = document.getElementById("status-chip");

    function paintChip(mode) {
      if (chip) {
        chip.classList.remove("mode-boot", "mode-live", "mode-demo");
        chip.classList.add("mode-" + mode);
        const txt = chip.querySelector(".txt");
        if (txt) txt.textContent = mode.toUpperCase();
      }
      const note = document.getElementById("status-note");
      if (note) {
        note.textContent =
          mode === "live" ? "pi_ingestion_backend · streaming" :
          mode === "demo" ? "backend unreachable · onboard simulation running" :
                            "reaching for pi_ingestion_backend…";
      }
    }

    KRISHI.bus.on("mode", paintChip);

    /* 4 · data fan-out */
    KRISHI.bus.on("data", function () {
      KRISHI.dashboard.render(KRISHI.state.sensor);
      const stamp = document.getElementById("foot-stamp");
      if (stamp) {
        stamp.textContent = "last packet " + new Date(KRISHI.state.lastUpdate).toLocaleTimeString();
      }
    });

    /* 5 · footer clock */
    function clock() {
      const el = document.getElementById("foot-time");
      if (el) el.textContent = new Date().toLocaleTimeString();
    }
    clock();
    setInterval(clock, 30000);

    /* 6 · start polling (mode events flip the chip) */
    paintChip("boot");
    KRISHI.api.startPolling();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
