/* ============================================================
   main.js — bootstrap & wiring.
   Order matters: motion substrate → UI modules → status chip →
   data fan-out → API polling.
   ============================================================ */
(function () {
  function boot() {
    // Cached or unavailable animation code must never block login or telemetry.
    const motion = KRISHI.motion || {};
    KRISHI.motion = motion;
    if (typeof motion.tickNumber !== "function") {
      motion.tickNumber = (element, value, decimals = 1) => {
        if (element) element.textContent = Number(value).toFixed(decimals);
      };
    }
    for (const name of ["initLenis", "initReveals", "initDeepTheme", "initParallax", "initFieldMotion"]) {
      try {
        motion[name]?.();
      } catch (error) {
        console.warn("Skipped animation", name, error.name);
      }
    }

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
        chip.classList.add(mode === "mock" ? "mode-demo" : "mode-" + mode);
        const txt = chip.querySelector(".txt");
        if (txt) txt.textContent = mode.toUpperCase();
      }
      const note = document.getElementById("status-note");
      if (note) {
        note.textContent =
          mode === "live" ? "station connected" :
          mode === "mock" ? "Simulated sensors · station model" :
          mode === "demo" ? "backend unreachable · onboard simulation running" :
                            "waiting for station credentials…";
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

    /* 5 · login form wiring */
    const form = document.getElementById("login-form");
    if (form) {
      form.addEventListener("submit", async function (ev) {
        ev.preventDefault();
        const errEl = document.getElementById("login-error");
        if (errEl) errEl.textContent = "";
        try {
          await KRISHI.api.login(
            document.getElementById("login-user").value,
            document.getElementById("login-pass").value
          );
          KRISHI.api.showLogin(false);
          KRISHI.api.startPolling();
        } catch (e) {
          if (errEl) errEl.textContent = "Invalid credentials";
        }
      });
    }

    /* 6 · start polling only if authenticated AND API is configured;
         otherwise show the "API not configured" banner and stay in demo. */
    paintChip("boot");
    const isLocalhost =
      location.hostname === "localhost" || location.hostname === "127.0.0.1";
    const apiConfigured =
      isLocalhost || !!KRISHI.CONFIG.PROD_API_BASE;
    const banner = document.getElementById("api-banner");
    if (!apiConfigured && banner) {
      banner.style.display = "flex";
    }
    if (KRISHI.api.token() && apiConfigured) {
      KRISHI.api.startPolling();
    } else {
      KRISHI.api.showLogin(true);
    }

    /* 7 · footer clock */
    function clock() {
      const el = document.getElementById("foot-time");
      if (el) el.textContent = new Date().toLocaleTimeString();
    }
    clock();
    setInterval(clock, 30000);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
