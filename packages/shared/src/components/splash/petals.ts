import { RING, T } from "./timeline";

/**
 * Lightweight 2-D petal + mote engine for the splash. One canvas, pre-rendered petal sprites, three depth layers,
 * a gusting wind, and a "gather" phase where hero petals spiral into the emblem. Adapts down on slow devices.
 */
interface Petal { x: number; y: number; layer: 0 | 1 | 2; size: number; rot: number; spin: number; flip: number; flipSpeed: number; sway: number; swaySpeed: number; sprite: number; age: number; life: number; slot: number; hero: null | { start: number; x0: number; y0: number; phi0: number } }
interface Mote { x: number; y: number; r: number; v: number; ph: number }

const PALETTE: [string, string][] = [["#ffd3f6", "#d98cff"], ["#f0c4ff", "#a978ff"], ["#dccbff", "#9a7bff"], ["#ffc2ea", "#c07bff"], ["#e7d7ff", "#b79cff"]];
const LAYERS = [
  { scale: 0.55, fall: 34, drift: 0.9, alpha: 0.55, blur: 1.2 },   // far
  { scale: 1.0, fall: 52, drift: 1.5, alpha: 0.85, blur: 0 },       // mid
  { scale: 1.9, fall: 84, drift: 2.3, alpha: 0.9, blur: 2.2 },     // near, soft-focus
] as const;

const ease = (x: number) => x * x * (3 - 2 * x);
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

function makeSprite(c0: string, c1: string, blur: number): HTMLCanvasElement {
  const cv = document.createElement("canvas"); cv.width = 72; cv.height = 52;
  const g = cv.getContext("2d")!;
  if (blur && "filter" in g) g.filter = `blur(${blur}px)`;
  g.translate(10, 26); g.scale(1.3, 1.3);
  const grad = g.createLinearGradient(0, 0, 40, 0); grad.addColorStop(0, c0); grad.addColorStop(1, c1);
  g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(7, -15, 27, -17, 39, -7); g.lineTo(34, 0); g.lineTo(39, 7); g.bezierCurveTo(27, 17, 7, 15, 0, 0); g.closePath();
  g.fillStyle = grad; g.fill();
  g.strokeStyle = "rgba(255,255,255,.28)"; g.lineWidth = 0.8; g.beginPath(); g.moveTo(2, 0); g.lineTo(30, 0); g.stroke();
  return cv;
}

export interface PetalField { stop(): void }

export function startPetalField(canvas: HTMLCanvasElement, emblem: () => { cx: number; cy: number; size: number } | null): PetalField {
  const ctx = canvas.getContext("2d", { alpha: true });
  if (!ctx) return { stop() {} };
  const sprites = LAYERS.map((l) => PALETTE.map(([a, b]) => makeSprite(a, b, l.blur)));
  let W = 0, H = 0, dpr = 1, quality = 1, raf = 0, last = 0, slow = 0, gathered = false;
  const t0 = performance.now();
  const count = () => Math.round((W < 700 ? 24 : 40) * quality);
  const petals: Petal[] = [];
  const motes: Mote[] = [];

  const resize = () => {
    const r = canvas.getBoundingClientRect(); W = Math.max(1, r.width); H = Math.max(1, r.height);
    dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(2.6e6 / (W * H)));
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  };
  const spawn = (p: Petal, initial: boolean) => {
    const layer = p.layer;
    // wind blows from the branch in the top-left toward the lower right; start at the upper/left edges (or anywhere on first show)
    if (initial) { p.x = rnd(-0.05, 0.95) * W; p.y = rnd(-0.05, 0.7) * H; }
    else if (Math.random() < 0.55) { p.x = rnd(-0.1, 0.8) * W; p.y = -rnd(0.02, 0.12) * H; }
    else { p.x = -rnd(0.02, 0.1) * W; p.y = rnd(0, 0.6) * H; }
    p.size = (W < 700 ? 0.8 : 1) * LAYERS[layer].scale * rnd(0.7, 1.25) * Math.min(1, Math.max(0.7, H / 800));
    p.rot = rnd(0, 6.28); p.spin = rnd(-1.4, 1.4); p.flip = rnd(0, 6.28); p.flipSpeed = rnd(1.5, 3.5);
    p.sway = rnd(0, 6.28); p.swaySpeed = rnd(0.6, 1.6); p.sprite = Math.floor(Math.random() * PALETTE.length);
    p.age = 0; p.life = rnd(7, 12); p.hero = null;
  };
  for (let i = 0; i < 40; i++) {
    const p = { layer: (i % 5 === 0 ? 2 : i % 2 ? 1 : 0) as 0 | 1 | 2, slot: i } as Petal; spawn(p, true); p.age = -rnd(0, 0.6); petals.push(p);
  }
  for (let i = 0; i < 34; i++) motes.push({ x: Math.random(), y: Math.random(), r: rnd(0.6, 1.6), v: rnd(0.004, 0.012), ph: rnd(0, 6.28) });
  resize();
  const ro = new ResizeObserver(resize); ro.observe(canvas);

  const draw = (now: number) => {
    raf = requestAnimationFrame(draw);
    const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
    const t = (now - t0) / 1000;
    // adaptive quality: if frames stay slow, cut particle count and mote work
    if (dt > 1 / 38) slow++; else slow = Math.max(0, slow - 1);
    if (slow > 40 && quality > 0.5) { quality = 0.55; slow = 0; }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    const ramp = ease(clamp01((t - T.petalsIn) / (T.petalsFull - T.petalsIn)));
    const active = Math.round(count() * ramp);
    const em = emblem();
    const gust = Math.sin(t * 0.55) * 0.5 + Math.sin(t * 1.3 + 1.7) * 0.25;

    // motes
    if (quality > 0.6) {
      ctx.fillStyle = "#e8dcff";
      for (const m of motes) {
        m.y -= m.v * dt; if (m.y < -0.02) { m.y = 1.02; m.x = Math.random(); }
        ctx.globalAlpha = (0.15 + 0.35 * (Math.sin(t * 1.4 + m.ph) * 0.5 + 0.5)) * clamp01((t - 1.2) / 1.5);
        ctx.beginPath(); ctx.arc(m.x * W, m.y * H, m.r, 0, 6.283); ctx.fill();
      }
    }

    // choose hero petals once the gather begins
    if (t >= T.gather && em && !gathered) {
      gathered = true;
      const pool = petals.filter((p) => p.slot < active && p.layer > 0).slice(0, 16);
      pool.forEach((p, i) => { p.hero = { start: T.gather + i * T.heroStagger, x0: p.x, y0: p.y, phi0: (i / pool.length) * 6.283 }; });
    }

    for (const p of petals) {
      if (p.slot >= active) continue;
      const L = LAYERS[p.layer];
      p.age += dt; p.flip += p.flipSpeed * dt; p.rot += p.spin * dt;
      let alpha = L.alpha * clamp01(p.age / 0.9), scale = p.size, x: number, y: number;

      if (p.hero && em) {
        const u = clamp01((t - p.hero.start) / T.heroDur);
        if (u <= 0) { p.hero.x0 += (gust * 18 + 14) * dt; p.hero.y0 += L.fall * dt; x = p.hero.x0; y = p.hero.y0; }
        else {
          const a = RING.rx / 640 * em.size * 0.62, b = RING.ry / 640 * em.size * 0.62;
          const rho = 1.15 * (1 - u * u * u), phi = p.hero.phi0 + 6.283 * 1.15 * ease(u);
          const ox = Math.cos(phi) * a * rho, oy = Math.sin(phi) * b * rho, ang = (RING.rot * Math.PI) / 180;
          const tx = em.cx + ox * Math.cos(ang) + oy * Math.sin(ang), ty = em.cy - ox * Math.sin(ang) + oy * Math.cos(ang);
          const w = ease(clamp01(u / 0.4));
          x = p.hero.x0 + (tx - p.hero.x0) * w; y = p.hero.y0 + (ty - p.hero.y0) * w;
          scale *= 1 - 0.45 * u; alpha = Math.max(alpha, 0.9) * (1 - ease(clamp01((u - 0.78) / 0.22)));
          p.rot += 3.5 * dt;
          if (u >= 1) { spawn(p, false); p.age = -1.2; continue; }
        }
        p.x = x; p.y = y;
      } else {
        const wind = (30 + gust * 34 + Math.sin(p.y * 0.004 + t * 0.7) * 10) * L.drift;
        p.sway += p.swaySpeed * dt;
        p.x += (wind + Math.sin(p.sway) * 14 * L.drift) * dt;
        p.y += (L.fall + Math.cos(p.sway * 0.8) * 7) * dt;
        x = p.x; y = p.y;
        if (p.age > p.life - 1.4) alpha *= clamp01((p.life - p.age) / 1.4);
        if (p.age > p.life || x > W * 1.08 || y > H * 1.05) { spawn(p, false); continue; }
      }
      if (alpha <= 0.01) continue;
      const sp = sprites[p.layer][p.sprite], sy = 0.35 + 0.65 * Math.abs(Math.cos(p.flip));
      ctx.globalAlpha = alpha;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.translate(x, y); ctx.rotate(p.rot); ctx.scale(scale, scale * sy);
      ctx.drawImage(sp, -10, -26);
    }
    ctx.globalAlpha = 1;
  };
  raf = requestAnimationFrame(draw);
  return { stop() { cancelAnimationFrame(raf); ro.disconnect(); canvas.width = canvas.height = 0; sprites.flat().forEach((s) => { s.width = s.height = 0; }); petals.length = motes.length = 0; } };
}
