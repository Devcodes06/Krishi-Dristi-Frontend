/* ============================================================
   motion.js — GSAP + ScrollTrigger + Lenis orchestration.
   Scroll reveals are the floor. The dark-zone theme flip and
   number tickers live here too.
   ============================================================ */
(function () {
  const U = KRISHI.util;
  const RM = U.reducedMotion();
  let gsapOK = false;

  if (window.gsap) {
    gsap.registerPlugin(window.ScrollTrigger || {});
    gsapOK = true;
  }

  /* ---- smooth scroll ---- */
  let lenis = null;
  function initLenis() {
    if (RM || !window.Lenis || !gsapOK) return;
    lenis = new Lenis({ duration: 1.15, smoothWheel: true });
    lenis.on("scroll", () => { if (window.ScrollTrigger) ScrollTrigger.update(); });
    function raf(time) { lenis.raf(time); requestAnimationFrame(raf); }
    requestAnimationFrame(raf);
  }

  /* ---- scroll reveals (floor, not feature) ---- */
  function initReveals() {
    if (!gsapOK || RM || !window.ScrollTrigger) return;
    gsap.utils.toArray("[data-reveal]").forEach(el => {
      gsap.from(el, {
        y: 34,
        autoAlpha: 0,
        duration: 0.9,
        ease: "power3.out",
        scrollTrigger: { trigger: el, start: "top 86%", once: true }
      });
    });
    gsap.utils.toArray("[data-reveal-stagger]").forEach(wrap => {
      gsap.from(wrap.children, {
        y: 26,
        autoAlpha: 0,
        duration: 0.7,
        stagger: 0.08,
        ease: "power3.out",
        scrollTrigger: { trigger: wrap, start: "top 84%", once: true }
      });
    });
  }

  /* ---- dark-zone inversion while SUBTERRANEAN is on screen ---- */
  function initDeepTheme() {
    if (!gsapOK || !window.ScrollTrigger) return;
    const zone = document.getElementById("subterranean");
    if (!zone) return;
    // Start from the section HEADING (not the padded section edge) so the
    // theme flips when the X-ray title arrives, not while Setup is still visible.
    const head = zone.querySelector(".sec-head") || zone;
    ScrollTrigger.create({
      trigger: head,
      start: "top 55%",
      endTrigger: zone,
      end: "bottom 45%",
      onToggle(self) {
        document.body.classList.toggle("theme-deep", self.isActive);
      }
    });
    // Images load after the first layout pass and shift section positions.
    window.addEventListener("load", () => ScrollTrigger.refresh());
  }

  /* ---- gentle parallax for strata bands & hero art ---- */
  function initParallax() {
    if (!gsapOK || RM || !window.ScrollTrigger) return;
    gsap.utils.toArray("[data-drift]").forEach(el => {
      const amt = parseFloat(el.dataset.drift) || 8;
      gsap.to(el, {
        y: amt,
        ease: "none",
        scrollTrigger: {
          trigger: el.closest("section") || el,
          start: "top bottom",
          end: "bottom top",
          scrub: true
        }
      });
    });
  }

  /* ---- animated number ticker (shared) ---- */
  const proxies = new WeakMap();
  function tickNumber(el, target, dec) {
    if (!el) return;
    if (RM || !gsapOK) { el.textContent = Number(target).toFixed(dec == null ? 1 : dec); return; }
    let p = proxies.get(el);
    if (!p) {
      p = { v: parseFloat(el.dataset.v) || 0 };
      proxies.set(el, p);
    }
    p.target = Number(target);
    el.dataset.v = String(target);
    gsap.to(p, {
      v: p.target,
      duration: 0.9,
      ease: "power2.out",
      overwrite: true,
      onUpdate() { el.textContent = p.v.toFixed(dec == null ? 1 : dec); }
    });
  }

  KRISHI.motion = { initLenis, initReveals, initDeepTheme, initParallax, tickNumber };
})();
