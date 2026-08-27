/* ============================================================
   weather.js — 6-day forecast strip. Demo stub shaped like a
   real forecast payload; swap in an endpoint + key later
   (CONFIG.KEYS.weather).
   ============================================================ */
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

  function init() {
    const wrap = document.getElementById("wx-strip");
    if (!wrap) return;
    const days = KRISHI.demo.forecast();
    wrap.innerHTML = "";
    days.forEach(function (d) {
      const card = document.createElement("div");
      card.className = "wx-card";
      card.innerHTML =
        '<span class="wx-day">' + d.day + "</span>" +
        iconSvg(d.icon) +
        '<span class="wx-hi"><b>' + d.hi + "°</b> / " + d.lo + "°</span>" +
        '<span class="wx-rain">RAIN ' + d.rain_mm + "MM</span>" +
        '<span class="wx-hum">RH ' + d.humidity + "%</span>";
      wrap.appendChild(card);
    });
    const src = document.getElementById("wx-src");
    if (src) src.textContent = "forecast: simulated · demo key " + KRISHI.CONFIG.KEYS.weather.slice(0, 18) + "…";
  }

  KRISHI.weather = { init };
})();
