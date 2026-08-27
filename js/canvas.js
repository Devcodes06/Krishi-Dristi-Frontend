/* ============================================================
   canvas.js — the click-reactive field.
   Click above the fold-line: photosynthetic shoots climb.
   Click below: roots drive downward and branch.
   Flat strokes only — ink on paper, fading trails. The whole
   page sits on top of this canvas; every click sprouts somewhere.
   ============================================================ */
(function () {
  const cv = document.getElementById("bg-canvas");
  if (!cv) return;
  const ctx = cv.getContext("2d");
  const RM = KRISHI.util.reducedMotion();

  const SHOOTS = [], ROOTS = [];
  const MAX_LIMBS = 26;
  let W = 0, H = 0, raf = null, last = performance.now();

  const FADE_PAPER = "rgba(244,241,232,0.055)";
  const SHOOT_INK  = "rgba(46,107,52,0.50)";    // accent family
  const ROOT_INK   = "rgba(32,48,28,0.42)";     // deep green-ink

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight;
    cv.width = W * dpr;
    cv.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineCap = "round";
  }

  function makeLimb(x, y, dirDown) {
    const life = 150 + Math.random() * 130;
    return {
      x, y,
      angle: dirDown ? Math.PI / 2 : -Math.PI / 2,
      speed: 0.7 + Math.random() * 0.9,
      width: 1.6 + Math.random() * 1.2,
      life,
      maxLife: life + 30,
      age: 0,
      depth: 0,
      dirDown
    };
  }

  function spawn(x, y, n) {
    if (RM) return;
    const down = y > H * 0.62;
    const list = down ? ROOTS : SHOOTS;
    for (let i = 0; i < (n || 1); i++) {
      if (list.length >= MAX_LIMBS) list.shift();
      list.push(makeLimb(
        x + (Math.random() - 0.5) * 14,
        y + (Math.random() - 0.5) * 10,
        down
      ));
    }
    wake();
  }

  function step(list, ink) {
    const initial = list.length;
    for (let i = initial - 1; i >= 0; i--) {
      const b = list[i];
      if (!b) continue;
      const px = b.x, py = b.y;

      b.angle += (Math.random() - 0.5) * 0.24;
      b.angle += b.dirDown ? 0.012 : -0.012;   // grav-/phototropism
      b.x += Math.cos(b.angle) * b.speed;
      b.y += Math.sin(b.angle) * b.speed;
      b.age++;

      const fade = Math.max(0.12, 1 - b.age / b.maxLife);
      ctx.globalAlpha = fade;
      ctx.strokeStyle = ink;
      ctx.lineWidth = Math.max(0.4, b.width * (1 - b.depth * 0.22));
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.globalAlpha = 1;

      /* branching */
      if (b.age % 16 === 0 && b.depth < 3 && Math.random() < 0.5 && list.length < MAX_LIMBS) {
        list.push({
          x: b.x, y: b.y,
          angle: b.angle + (Math.random() < 0.5 ? -1 : 1) * (0.5 + Math.random() * 0.45),
          speed: b.speed * 0.92,
          width: b.width * 0.62,
          life: b.life * 0.62,
          maxLife: b.maxLife * 0.62,
          age: 0,
          depth: b.depth + 1,
          dirDown: b.dirDown
        });
      }

      b.life--;
      if (b.life <= 0 || b.x < -40 || b.x > W + 40 || b.y < -40 || b.y > H + 40) {
        list.splice(i, 1);
      }
    }
  }

  function frame(now) {
    const dt = now - last;
    last = now;
    void dt;
    ctx.fillStyle = FADE_PAPER;
    ctx.fillRect(0, 0, W, H);
    step(ROOTS, ROOT_INK);
    step(SHOOTS, SHOOT_INK);
    if (ROOTS.length || SHOOTS.length) {
      raf = requestAnimationFrame(frame);
    } else {
      raf = null;
    }
  }

  function wake() {
    if (!raf) {
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
  }

  /* ambient sprouts so the field breathes even untouched */
  if (!RM) {
    setInterval(() => {
      if (document.visibilityState !== "visible") return;
      if (ROOTS.length + SHOOTS.length > 8) return;
      spawn(Math.random() * W, Math.random() * H, 1);
    }, 3200);
  }

  addEventListener("pointerdown", e => spawn(e.clientX, e.clientY, 2), { passive: true });
  addEventListener("resize", resize);
  resize();

  KRISHI.canvas = { spawn };
})();
