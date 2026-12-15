/* Halftone field: thick dots on the right shrinking steadily to the left; dots scatter from the cursor and spring back */
(() => {
  const canvas = document.getElementById("halftone");
  const btn = document.querySelector(".learn-more");
  const ctx = canvas.getContext("2d");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const STEP = 16;            // dot spacing (px)
  const MAX_R = STEP * 0.45;  // largest dot radius (far right, nearly touching)
  const MIN_R = 1.1;          // smallest dot, fills every gap across the page
  const REACH = 0.12;         // dots vanish at this fraction of page width from the left
  const RADIUS = 130;         // cursor influence radius
  const PUSH = 7;             // how hard dots are thrown
  const SPRING = 0.035, DAMP = 0.9;

  // Fixed "heavy" clusters: big dots at each point that taper out to small dots around it.
  // u, v = position as a fraction of the screen (0-1); R = reach in px; s = strength (0-1)
  const SEEDS = [
    { u: 0.90, v: 0.16, R: 250, s: 1.0 },   // top right
    { u: 0.80, v: 0.80, R: 270, s: 1.0 },   // bottom right
    { u: 0.52, v: 0.22, R: 200, s: 0.9 },   // upper middle
    { u: 0.50, v: 0.82, R: 220, s: 0.9 },   // lower middle
    { u: 0.30, v: 0.55, R: 180, s: 0.9 },   // left of center
    { u: 0.12, v: 0.85, R: 200, s: 1.0 },   // bottom left
    { u: 0.12, v: 0.18, R: 200, s: 1.0 },   // top left
    { u: 2 / 3, v: 0.5, R: 280, s: 1.0 }    // around the Learn more button (thick ring, tapering out)
  ];
  // Denser band linking two clusters (indexes into SEEDS): a ridge of heavier dots between them
  const BRIDGES = [{ a: 0, b: 1, R: 170, s: 0.7 }];
  // Heavier dots along the right border, tapering inward
  const EDGE = { R: 230, s: 0.6 };

  // Two drifting balls that mirror each other: one swells dots to full size, the other shrinks them away.
  // They start at opposite spots and travel in opposite directions.
  const ang0 = Math.random() * 6.2832;
  const BALLS = [
    { R: 300, speed: 55, ang: ang0,           grow: true,  x: null, y: null },
    { R: 210, speed: 55, ang: ang0 + Math.PI, grow: false, x: null, y: null }
  ];
  // Three more, each with its own size, speed, start point and heading
  const rnd = (lo, hi) => lo + Math.random() * (hi - lo);
  BALLS.push(
    { R: 500, speed: 80, ang: rnd(0, 6.2832), grow: true,  x: null, y: null },
    { R: 230, speed: 58, ang: rnd(0, 6.2832), grow: true,  x: null, y: null }
  );

  const BOOM_MS = 950;       // length of the click burst before the next page opens
  let boom = 0;              // timestamp when the burst started (0 = not bursting)

  let w, h, dpr, bx, by, br, n, hx, hy, hr, ox, oy, vx, vy, qz;
  const mouse = { x: -999, y: -999, on: false };
  const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

  // The round button follows the copy box: beside it on wide screens (never left of the two-thirds mark), below it on narrow ones
  function placeButton() {
    const cp = document.querySelector(".hero-copy");
    if (!cp) return;
    const q = cp.getBoundingClientRect(), R = btn.offsetWidth / 2 || 64;
    let x, y;
    if (innerWidth > 900) { x = Math.min(Math.max(innerWidth * 2 / 3, q.right + R + 70), innerWidth - R - 24); y = q.top + q.height / 2; }
    else { x = innerWidth / 2; y = Math.min(q.bottom + R + 36, innerHeight - R - 24); }
    btn.style.left = x + "px"; btn.style.top = y + "px";
    document.documentElement.style.setProperty("--bx", x + "px"); document.documentElement.style.setProperty("--by", y + "px");
  }

  function build() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = innerWidth; h = innerHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = getComputedStyle(document.body).getPropertyValue("--dot").trim() || "#2a2fbd";
    if (BALLS[0].x === null) {
      BALLS[0].x = w * (0.2 + Math.random() * 0.6); BALLS[0].y = 120 + (h - 240) * Math.random();
      BALLS[1].x = w - BALLS[0].x; BALLS[1].y = h - BALLS[0].y + 68 - 0;   // opposite side of the screen
      for (const B of BALLS.slice(2)) { B.x = rnd(0.1, 0.9) * w; B.y = 120 + (h - 240) * Math.random(); }
    }
    for (const B of BALLS) { B.x = Math.min(w, B.x); B.y = Math.min(h - 40, Math.max(120, B.y)); }
    placeButton();
    const r = btn.getBoundingClientRect();
    bx = r.left + r.width / 2; by = r.top + r.height / 2; br = r.width / 2 + 6;

    const pts = [], rowH = STEP * 0.866;
    for (let row = 0, y = 0; y < h + STEP; row++, y = row * rowH)
      for (let x = (row % 2) * STEP / 2; x < w + STEP; x += STEP) {
        const t = x / w;
        const k = smooth(REACH, 1, t);                    // soft S-curve: small on the left, full on the right
        // Soft-union of all heavy areas: overlaps blend instead of forming creases
        const lift = d => { const q = 1 - d; return q * q * (3 - 2 * q); };   // smooth peak and smooth edge
        let keep = 1;
        for (const sd of SEEDS) {
          const d = Math.hypot(x - sd.u * w, y - sd.v * h) / sd.R;
          if (d < 1) keep *= 1 - lift(d) * sd.s;
        }
        for (const bg of BRIDGES) {
          const A = SEEDS[bg.a], B = SEEDS[bg.b];
          const ax = A.u * w, ay = A.v * h, abx = B.u * w - ax, aby = B.v * h - ay;
          const q = Math.min(1, Math.max(0, ((x - ax) * abx + (y - ay) * aby) / (abx * abx + aby * aby)));
          const d = Math.hypot(x - (ax + abx * q), y - (ay + aby * q)) / bg.R;
          if (d < 1) keep *= 1 - lift(d) * bg.s;
        }
        const de = (w - x) / EDGE.R;
        if (de < 1) keep *= 1 - lift(de) * EDGE.s;
        const blob = 1 - keep;
        // light overall gradient + heavy clusters that fade out to small dots
        let rad = Math.min(MAX_R, MAX_R * 0.55 * k + MAX_R * blob * (0.45 + 0.55 * t));
        rad = MIN_R + rad * (1 - MIN_R / MAX_R);                     // never smaller than the lowest dot
        const dB = Math.hypot(x - bx, y - by);
        if (dB < br + 6) continue;                                   // none over the button
        if (rad < 0.3) continue;
        pts.push(x, y, rad);
      }
    n = pts.length / 3;
    hx = new Float32Array(n); hy = new Float32Array(n); hr = new Float32Array(n);
    ox = new Float32Array(n); oy = new Float32Array(n); vx = new Float32Array(n); vy = new Float32Array(n);
    for (let i = 0; i < n; i++) { hx[i] = pts[i * 3]; hy[i] = pts[i * 3 + 1]; hr[i] = pts[i * 3 + 2]; }
    // quiet zone: dots calm down behind the headline and copy so the text stays easy to read
    const cp = document.querySelector(".hero-copy"), q = cp ? cp.getBoundingClientRect() : null;
    qz = new Float32Array(n).fill(1);
    if (q && q.width) for (let i = 0; i < n; i++) {
      const dx = Math.max(q.left - 24 - hx[i], 0, hx[i] - (q.right + 24)), dy = Math.max(q.top - 24 - hy[i], 0, hy[i] - (q.bottom + 24));
      qz[i] = smooth(0, 110, Math.hypot(dx, dy));
    }
    draw();
    requestAnimationFrame(() => canvas.classList.add("ready"));
  }

  function draw() {
    ctx.clearRect(0, 0, w, h);
    // Click burst: dots rush outward from the button and swell as if flying at the viewer, then fade
    const p = boom ? Math.min(1, (performance.now() - boom) / BOOM_MS) : 0;
    const E = 5.5 * Math.pow(p, 2.2);
    ctx.globalAlpha = 1 - smooth(0.6, 1, p);
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      let px = hx[i] + ox[i], py = hy[i] + oy[i];
      if (!reduce) {
        if (mouse.on) {
          const dx = px - mouse.x, dy = py - mouse.y, d2 = dx * dx + dy * dy;
          if (d2 < RADIUS * RADIUS && d2 > 0.01) {
            const d = Math.sqrt(d2), f = (1 - d / RADIUS) ** 2 * PUSH;
            vx[i] += dx / d * f; vy[i] += dy / d * f;
          }
        }
        vx[i] = (vx[i] - ox[i] * SPRING) * DAMP; vy[i] = (vy[i] - oy[i] * SPRING) * DAMP;
        ox[i] += vx[i]; oy[i] += vy[i];
        px = hx[i] + ox[i]; py = hy[i] + oy[i];
      }
      // the drifting balls push nearby dots toward full size (grow) or toward the smallest dot (shrink)
      let base = hr[i];
      for (const B of BALLS) {
        const ex = hx[i] - B.x, ey = hy[i] - B.y, ed = ex * ex + ey * ey;
        if (ed < B.R * B.R) {
          const q = Math.min(1, (1 - Math.sqrt(ed) / B.R) / 0.95), l = q * q * (3 - 2 * q);
          base += ((B.grow ? MAX_R * 1.15 : MIN_R) - base) * l;
        }
      }
      const disp = Math.hypot(ox[i], oy[i]);
      base = MIN_R + (base - MIN_R) * qz[i];
      let r = base * (1 - Math.min(0.55, disp / 300));
      r *= smooth(br + 6, br + 30, Math.hypot(px - bx, py - by));   // keep the button clear
      r -= 0.25; if (r < 0.15) continue;      // dots shrink smoothly to nothing
      if (p > 0) {
        const ddx = px - bx, ddy = py - by, dd = Math.hypot(ddx, ddy);
        const v = ((i * 2654435761) >>> 0) / 4294967296;                  // steady per-dot variety
        const sc = 1 + E * (0.4 + 0.6 * v) * (1 + 2.2 * Math.exp(-dd / 220));   // nearest dots rush the most
        px = bx + ddx * sc; py = by + ddy * sc; r *= sc;
        if (px < -r || px > w + r || py < -r || py > h + r) continue;
      }
      ctx.moveTo(px + r, py); ctx.arc(px, py, r, 0, 6.2832);
    }
    ctx.fill();
  }

  let last = 0;
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0); last = now;
    const hdr = document.querySelector(".site-header")?.offsetHeight || 0;
    for (const B of BALLS) {
      const m = B.R * 0.35, top = hdr + m;            // stay in view, below the nav bar
      B.ang += (Math.random() - 0.5) * 0.7 * dt;       // gentle wandering
      B.x += Math.cos(B.ang) * B.speed * dt; B.y += Math.sin(B.ang) * B.speed * dt;
      if (B.x < m || B.x > w - m) { B.ang = Math.PI - B.ang; B.x = Math.min(w - m, Math.max(m, B.x)); }
      if (B.y < top || B.y > h - m) { B.ang = -B.ang; B.y = Math.min(h - m, Math.max(top, B.y)); }
    }
    draw();
    if (!document.hidden) requestAnimationFrame(loop);
  }

  addEventListener("pointermove", e => { mouse.x = e.clientX; mouse.y = e.clientY; mouse.on = true; });
  document.documentElement.addEventListener("mouseleave", () => { mouse.on = false; });
  addEventListener("pointerup", e => { if (e.pointerType !== "mouse") mouse.on = false; });
  btn.addEventListener("click", e => {
    if (reduce || boom || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;   // normal link behavior
    e.preventDefault();
    boom = performance.now(); mouse.on = false;
    document.body.classList.add("leaving");
    setTimeout(() => { location.href = btn.href; }, BOOM_MS + 60);
  });
  addEventListener("pageshow", e => { if (e.persisted) { boom = 0; document.body.classList.remove("leaving"); } });
  addEventListener("resize", build);
  let rq = 0;   // rebuild whenever the copy box changes size (wrapping, font load, window resize)
  const cpBox = document.querySelector(".hero-copy");
  if (cpBox && "ResizeObserver" in window) new ResizeObserver(() => { if (!rq) rq = requestAnimationFrame(() => { rq = 0; build(); }); }).observe(cpBox);
  document.addEventListener("visibilitychange", () => { if (!document.hidden && !reduce) requestAnimationFrame(loop); });
  document.fonts?.ready.then(build);
  build();
  if (!reduce) requestAnimationFrame(loop);
})();
