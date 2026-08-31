/* ============================================================
   scan.js — upload-driven canopy scan.
   User picks a leaf photo; it shows in the stage; the sweep
   runs over THEIR image; lesion markers + typed verdict follow.
   Diagnosis set is a demo stub shaped like a CNN response.
   ============================================================ */
(function () {
  const DIAGNOSES = [
    { badge: "DIAGNOSIS", name: "LEAF BLIGHT COMPLEX", latin: "Bipolaris oryzae · fungal",
      conf: [91, 97], severity: "moderate", n: 5,
      note: "Water-soaked margin lesions with narrow brown borders. Spread accelerates above 26°C on wet canopies — widen spacing and drain standing water before nightfall." },
    { badge: "DIAGNOSIS", name: "BROWN SPOT", latin: "Cochliobolus miyabeanus · fungal",
      conf: [87, 94], severity: "moderate", n: 6,
      note: "Numerous small round spots, dark margins, haloed. Classically a signal of depleted potassium — cross-check the K reading below before spraying." },
    { badge: "DIAGNOSIS", name: "LEAF RUST PUSTULES", latin: "Puccinia sp. · fungal",
      conf: [89, 96], severity: "watch", n: 6,
      note: "Raised cinnamon pustules, mostly lower canopy. Caught early — scout neighbouring plots; one protective spray at this stage usually contains it." },
    { badge: "VERDICT", name: "CANOPY CLEAN", latin: "no lesion signature",
      conf: [96, 99], severity: "none", n: 0,
      note: "Chlorophyll response uniform across all sampled sectors. Rescan after the next irrigation cycle or any weather front." }
  ];
  const SEV = { none: "ok", watch: "warn", moderate: "alert" };
  const $ = id => document.getElementById(id);
  let scanning = false;

  function setStatus(t) { const e = $("scan-status"); if (e) e.textContent = t; }

  function clearLesions() { const l = $("lesion-layer"); if (l) l.innerHTML = ""; }

  function bloomLesions(diag) {
    const layer = $("lesion-layer");
    const img = $("scan-img");
    if (!layer || !img) return;
    const W = img.clientWidth || 600, H = img.clientHeight || 400;
    for (let i = 0; i < diag.n; i++) {
      const d = document.createElement("span");
      d.className = "lesion";
      const r = 9 + Math.random() * 16;
      d.style.width = d.style.height = r * 2 + "px";
      d.style.left = (8 + Math.random() * 84) + "%";
      d.style.top = (10 + Math.random() * 76) + "%";
      layer.appendChild(d);
      if (window.gsap && !KRISHI.util.reducedMotion()) {
        gsap.from(d, { scale: 0, delay: 0.2 + i * 0.2, duration: 0.35, ease: "back.out(2)" });
      }
    }
  }

  function typeInto(el, text, cps) {
    if (!el) return Promise.resolve();
    if (KRISHI.util.reducedMotion() || !window.gsap) { el.textContent = text; return Promise.resolve(); }
    return new Promise(res => {
      const o = { n: 0 };
      gsap.to(o, { n: text.length, duration: text.length / cps, ease: "none",
        onUpdate() { el.textContent = text.slice(0, Math.round(o.n)); }, onComplete: res });
    });
  }

  function finishVerdict(diag) {
    const panel = $("verdict-panel");
    if (panel) panel.classList.remove("is-pending");
    const badge = $("vd-badge");
    if (badge) badge.textContent = diag.badge + " · MODEL KRISHIDR";
    const sev = $("vd-sev");
    if (sev) { sev.textContent = diag.severity.toUpperCase(); sev.className = "chip sev-" + (SEV[diag.severity] || "warn"); }
    KRISHI.motion.tickNumber($("vd-conf"), KRISHI.util.rand(diag.conf[0], diag.conf[1]), 1);
    typeInto($("vd-name"), diag.name, 26);
    const latin = $("vd-latin"); if (latin) latin.textContent = diag.latin;
    typeInto($("vd-note"), diag.note, 90);
    if (panel && window.gsap && !KRISHI.util.reducedMotion()) {
      gsap.from(panel, { x: -14, autoAlpha: 0, duration: 0.45, ease: "power2.out" });
    }
  }

  async function runScan() {
    const wrap = $("scan-img-wrap");
    if (!wrap || wrap.hidden) { setStatus("NO IMAGE — UPLOAD A LEAF FIRST"); return; }
    if (scanning) return;
    scanning = true;
    const btn = $("scan-btn");
    if (btn) { btn.disabled = true; btn.textContent = "SCANNING…"; }
    const diag = DIAGNOSES[Math.floor(Math.random() * DIAGNOSES.length)];
    const RM = KRISHI.util.reducedMotion();

    clearLesions();
    const panel = $("verdict-panel");
    if (panel) panel.classList.add("is-pending");
    ["vd-name", "vd-latin", "vd-note"].forEach(id => { const e = $(id); if (e) e.textContent = ""; });

    if (RM || !window.gsap) {
      bloomLesions(diag); setStatus("SWEEP COMPLETE"); finishVerdict(diag);
    } else {
      const tl = gsap.timeline();
      setStatus("CALIBRATING OPTICS…");
      tl.to("#scan-line", { opacity: 1, duration: 0.25 });
      tl.add(() => setStatus("SWEEPING SPECIMEN…"));
      tl.fromTo("#scan-line", { top: "0%" }, { top: "100%", duration: 1.5, ease: "sine.inOut" });
      tl.add(() => { bloomLesions(diag); setStatus("MODEL INFERENCE…"); }, "-=0.4");
      tl.to("#scan-line", { top: "0%", duration: 1.5, ease: "sine.inOut" });
      tl.to("#scan-line", { opacity: 0, duration: 0.3 });
      tl.add(() => { setStatus("SWEEP COMPLETE"); finishVerdict(diag); }, ">");
      await tl.then();
    }
    scanning = false;
    if (btn) { btn.disabled = false; btn.textContent = "RESCAN CANOPY"; }
  }

  function init() {
    const block = $("upload-block"), file = $("leaf-file");
    if (block && file) {
      block.addEventListener("click", () => file.click());
      file.addEventListener("change", () => {
        const f = file.files && file.files[0];
        if (!f || !f.type.startsWith("image/")) return;
        const img = $("scan-img");
        img.onload = () => {
          $("upload-block").hidden = true;
          $("upload-block").style.display = "none";
          $("scan-img-wrap").hidden = false;
          $("scan-img-wrap").style.display = "block";
          clearLesions();
          setStatus("SPECIMEN LOADED — SWEEP READY");
          const st = $("scan-stage-head-label");
          if (st) st.textContent = "SPECIMEN · " + f.name.slice(0, 26).toUpperCase();
          // runScan();   // commented out: user uploads image, sees it, clicks RESCAN CANOPY when ready
        };
        img.src = URL.createObjectURL(f);
      });
    }
    const btn = $("scan-btn");
    if (btn) btn.addEventListener("click", runScan);
  }

  KRISHI.scan = { init, runScan };
})();
