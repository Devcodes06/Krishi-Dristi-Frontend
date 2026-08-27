/* ============================================================
   ticker.js — live sensor marquee under the masthead.
   Two identical item sets; CSS translates the track -50% for
   a seamless loop. Values update in place on every data event.
   ============================================================ */
(function () {
  const track = document.getElementById("ticker-track");
  if (!track) return;

  function item(key, label) {
    const s = document.createElement("span");
    s.className = "ticker__item";
    const b = document.createElement("b");
    b.dataset.tk = key;
    b.textContent = "––";
    s.appendChild(b);
    s.appendChild(document.createTextNode(" " + label));
    return s;
  }

  function chip() {
    const s = document.createElement("span");
    s.className = "ticker__item ticker__item--chip";
    s.textContent = "FIELD TELEMETRY";
    return s;
  }

  function buildSet() {
    const frag = document.createDocumentFragment();
    frag.appendChild(chip());
    frag.appendChild(item("n", "N·ppm"));
    frag.appendChild(item("p", "P·ppm"));
    frag.appendChild(item("k", "K·ppm"));
    frag.appendChild(item("m", "MOISTURE·%"));
    frag.appendChild(item("t", "SOIL·°C"));
    frag.appendChild(item("h", "pH"));
    frag.appendChild(item("c", "TOP-CROP"));
    return frag;
  }

  track.appendChild(buildSet());
  track.appendChild(buildSet()); // duplicate for seamless wrap

  function set(key, val) {
    track.querySelectorAll('[data-tk="' + key + '"]').forEach(el => {
      el.textContent = val;
    });
  }

  function render() {
    const S = KRISHI.state;
    if (!S.sensor) return;
    set("n", Math.round(S.sensor.npk.nitrogen));
    set("p", Math.round(S.sensor.npk.phosphorus));
    set("k", Math.round(S.sensor.npk.potassium));
    set("m", Math.round(S.sensor.soil.moisture) + "%");
    set("t", KRISHI.util.fmt(S.sensor.soil.temperature, 1) + "°");
    set("h", KRISHI.util.fmt(S.sensor.soil.ph, 2));
    set("c", (S.prediction && S.prediction.top_crops[0])
      ? S.prediction.top_crops[0].crop.toUpperCase()
      : "––");
  }

  KRISHI.bus.on("data", render);
})();
