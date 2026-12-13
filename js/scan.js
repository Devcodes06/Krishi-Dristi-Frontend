/* ============================================================
   scan.js — leaf-disease scan wired to POST /api/scan.
   User picks a leaf photo; it is shrunk client-side (max side
   1024 px, JPEG 0.85) and sent to the backend. The model returns
   top-3 candidates (no localization — no lesion markers).
   Live mode: real model result. Demo mode: simulated result
   labelled "DEMO RESULT - NOT A REAL DIAGNOSIS".
   ============================================================ */
(function () {
  const api = KRISHI.api;
  const bus = KRISHI.bus;
  const $ = id => document.getElementById(id);
  const MAX_SIDE = 1024;
  const QUALITY = 0.85;
  let scanning = false;

  // The 14 crops the model covers (from disease_model/labels.json).
  const SUPPORTED_CROPS = [
    "Apple", "Blueberry", "Cherry", "Corn (maize)", "Grape", "Orange",
    "Peach", "Pepper (bell)", "Potato", "Raspberry", "Soybean", "Squash",
    "Strawberry", "Tomato"
  ];

  const wrap = $("scan-img-wrap");
  const statusEl = $("scan-status");
  const btn = $("scan-btn");
  const replaceBtn = $("scan-replace");
  const modelTag = $("scan-model-tag");

  function setStatus(t) { if (statusEl) statusEl.textContent = t; }

  // Resize client-side to max side MAX_SIDE, JPEG QUALITY, return a Blob.
  function resizeToJpegBlob(file) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        let w = img.naturalWidth, h = img.naturalHeight;
        if (Math.max(w, h) > MAX_SIDE) {
          const s = MAX_SIDE / Math.max(w, h);
          w = Math.round(w * s); h = Math.round(h * s);
        }
        canvas.width = w; canvas.height = h;
        canvas.getContext("2d").drawImage(img, 0, 0, w, h);
        canvas.toBlob(b => resolve(b), "image/jpeg", QUALITY);
        URL.revokeObjectURL(img.src);
      };
      img.onerror = () => reject(new Error("could not read image"));
      img.src = URL.createObjectURL(file);
    });
  }

  function humanError(status) {
    if (status === 413) return "Image too large (max 6 MB). Please choose a smaller photo.";
    if (status === 415) return "That file isn't a readable JPEG/PNG/WEBP image. Please upload a leaf photo.";
    if (status === 429) return "Too many scans this minute. Wait a moment and try again.";
    if (status === 503) return "Disease scanner isn't available on the station right now. Try again shortly.";
    if (status === 401) return "Please sign in again.";
    return "Scan failed. Please try again.";
  }

  function showScanError(status) {
    setStatus("SCAN ERROR");
    scanning = false;
    if (btn) {
      btn.disabled = false;
      btn.textContent = "RETRY SCAN";
    }
    if (replaceBtn) replaceBtn.disabled = false;
    const msg = humanError(status);
    const note = $("vd-note");
    if (note) note.textContent = msg;
    const panel = $("verdict-panel");
    if (panel) panel.classList.remove("is-pending");
    const badge = $("vd-badge");
    if (badge) badge.textContent = "ERROR";
    const name = $("vd-name");
    if (name) name.textContent = "—";
    const conf = $("vd-conf");
    if (conf) conf.textContent = "0.0";
    if (modelTag) modelTag.textContent = "demo";
    bus.emit("scan", "error");
  }

  function renderDemoResult() {
    // Simulated result, clearly labelled as a demo — never a real diagnosis.
    const label = "Tomato___healthy";
    const top = [
      { label, crop: "Tomato", condition: "healthy", healthy: true, confidence: 0.88 },
      { label: "Tomato___Early_blight", crop: "Tomato", condition: "Early blight", healthy: false, confidence: 0.08 },
      { label: "Tomato___Late_blight", crop: "Tomato", condition: "Late blight", healthy: false, confidence: 0.04 }
    ];
    setStatus("DEMO RESULT");
    renderResult(top, "ok", true);
  }

  function cropChip(condition) {
    return /healthy/i.test(condition) ? "sev-ok" : "sev-warn";
  }

  function renderResult(top, status, demo) {
    setStatus(status === "uncertain" ? "SWEEP UNCERTAIN" : "SWEEP COMPLETE");
    scanning = false;
    if (btn) { btn.disabled = false; btn.textContent = "RESCAN CANOPY"; }
    if (replaceBtn) replaceBtn.disabled = false;

    const panel = $("verdict-panel");
    if (panel) panel.classList.remove("is-pending");

    const badge = $("vd-badge");
    if (badge) badge.textContent = demo ? "DEMO RESULT — NOT A REAL DIAGNOSIS" : (status === "uncertain" ? "UNCERTAIN" : "MODEL · mobilenetv2-plantvillage-38");

    const first = top && top[0];
    const nameEl = $("vd-name");
    if (nameEl) nameEl.textContent = first ? (first.crop + " — " + first.condition) : "—";

    const sev = $("vd-sev");
    if (sev) {
      const healthy = status !== "uncertain" && first && first.healthy;
      sev.textContent = status === "uncertain" ? "UNSURE" : healthy ? "HEALTHY" : "DISEASED";
      sev.className = "chip " + (healthy ? "sev-ok" : "sev-warn");
    }

    const confEl = $("vd-conf");
    if (confEl && first) confEl.textContent = Math.round(first.confidence * 100);

    // Other two candidates.
    const latin = $("vd-latin");
    if (latin && top && top.length > 1) {
      latin.textContent = top.slice(1).map(c => c.crop + " — " + c.condition + " (" + Math.round(c.confidence * 100) + "%)").join("  ·  ");
    } else if (latin) {
      latin.textContent = "no alternative candidates";
    }

    // Backend warnings.
    const note = $("vd-note");
    if (note) {
      if (status === "uncertain") {
        note.textContent = "Not sure — retake the photo in good light, one leaf close up.";
      } else if (top && top[0] && top[0].healthy) {
        note.textContent = "Canopy looks clean. Rescan after the next irrigation cycle or any weather front.";
      } else {
        note.textContent = "Confirm with a second photo or a local extension officer before acting.";
      }
    }

    if (modelTag) modelTag.textContent = demo ? "demo" : "mobilenetv2-plantvillage-38";
    bus.emit("scan", "done");
  }

  function runLiveScan(blob) {
    scanning = true;
    if (btn) { btn.disabled = true; btn.textContent = "SCANNING…"; }
    if (replaceBtn) replaceBtn.disabled = true;
    const panel = $("verdict-panel");
    if (panel) panel.classList.add("is-pending");
    [ "vd-name", "vd-latin", "vd-note" ].forEach(id => { const e = $(id); if (e) e.textContent = ""; });

    // Keep the scan-line animation sweeping while we wait.
    const scanLine = $("scan-line");
    if (scanLine) { scanLine.style.opacity = "1"; scanLine.style.top = "0%"; }

    api.scan(blob).then(data => {
      if (scanLine) { scanLine.style.opacity = "0"; }
      renderResult(data.top, data.status, false);
    }).catch(err => {
      if (scanLine) { scanLine.style.opacity = "0"; }
      const status = Number(String(err).replace("HTTP ", "")) || 0;
      showScanError(status);
    });
  }

  async function handleFile(file) {
    if (!file || !file.type.startsWith("image/")) return;
    try {
      setStatus("PREPARING IMAGE…");
      const blob = await resizeToJpegBlob(file);
      const img = $("scan-img");
      const oldPreview = img.src;
      img.onload = () => {
        if (oldPreview.startsWith("blob:")) URL.revokeObjectURL(oldPreview);
        if ($("upload-block")) { $("upload-block").hidden = true; $("upload-block").style.display = "none"; }
        if (wrap) { wrap.hidden = false; wrap.style.display = "block"; }
        if (replaceBtn) replaceBtn.hidden = false;
        setStatus("SPECIMEN LOADED — SWEEP READY");
      };
      img.src = URL.createObjectURL(blob);
      // store blob for the scan button
      wrap._pendingBlob = blob;
    } catch (e) {
      setStatus("COULD NOT READ IMAGE");
    }
  }

  async function attemptScan() {
    if (scanning) return;
    const blob = wrap && wrap._pendingBlob;
    if (!blob) {
      setStatus("NO IMAGE — UPLOAD A LEAF FIRST");
      return;
    }
    const isLocalhost =
      location.hostname === "localhost" || location.hostname === "127.0.0.1";
    const apiConfigured = isLocalhost || !!KRISHI.CONFIG.PROD_API_BASE;
    const loggedIn = !!api.token();
    if (!apiConfigured || !loggedIn) {
      // Demo mode: simulated result, prominently labelled.
      setStatus("DEMO MODE");
      renderDemoResult();
      return;
    }
    runLiveScan(blob);
  }

  function init() {
    const block = $("upload-block"), file = $("leaf-file");
    if (block && file) {
      block.addEventListener("click", () => file.click());
      file.addEventListener("change", function () {
        handleFile(this.files && this.files[0]);
      });
    }
    if (replaceBtn && file) {
      replaceBtn.addEventListener("click", () => {
        file.value = "";
        file.click();
      });
    }
    if (btn) btn.addEventListener("click", attemptScan);
    if (modelTag) modelTag.textContent = "demo";

    // Reflect live/demo mode from the shared bus.
    bus.on("mode", () => {
      // nothing to do here; scan result drives its own panel
    });
  }

  KRISHI.scan = { init, attemptScan, handleFile, SUPPORTED_CROPS };
})();
