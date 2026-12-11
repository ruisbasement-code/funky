import { css, hex, mix, noise1D, rgba, rng, smooth } from './color';

/**
 * Procedural "alpine poster" painter. Every button, card and loading screen
 * gets its backdrop from here so the whole front end shares one art direction
 * without shipping any image files.
 */

export interface RidgeLayer {
  /** Base line of the layer, 0 = top of canvas, 1 = bottom. */
  base: number;
  /** Max peak height as a fraction of canvas height. */
  height: number;
  peaks: number;
  lit: string;
  shade: string;
  /** Color the layer fades to at its base. */
  low: string;
  /** 0 = rounded hills, 1 = sharp alpine peaks. */
  sharp: number;
  /** Rocky ribs running down from the summits. */
  ribs?: boolean;
  /** A guaranteed signature summit (fractions of width / layer height). */
  hero?: { x: number; w: number; h: number; lean: number };
}

export interface SceneSpec {
  sky: [string, string, string];
  sun?: { x: number; y: number; r: number; color: string; glow: string };
  stars?: number;
  aurora?: boolean;
  /** Which side light comes from: -1 = left, 1 = right. */
  light: -1 | 1;
  layers: RidgeLayer[];
  mist: string;
  trees?: { color: string; snow: string; rows: number; hill: string; hillShade: string };
  snowfall?: number;
  carvedLine?: boolean;
  vignette?: number;
  grain?: boolean;
}

export const SCENES = {
  alpenglow: {
    sky: ['#24285e', '#b4688f', '#ffc79a'],
    sun: { x: 0.78, y: 0.56, r: 0.05, color: '#fff1d6', glow: '#ff9d6b' },
    light: 1,
    layers: [
      { base: 0.66, height: 0.28, peaks: 7, lit: '#d79ab5', shade: '#7c5f99', low: '#8a6aa0', sharp: 0.6 },
      { base: 0.76, height: 0.42, peaks: 4, lit: '#ffd9c2', shade: '#6d5a9c', low: '#4f4a86', sharp: 0.9, ribs: true, hero: { x: 0.3, w: 0.3, h: 1, lean: -0.2 } },
      { base: 0.9, height: 0.3, peaks: 4, lit: '#fff0e2', shade: '#5c5797', low: '#353a72', sharp: 0.7, ribs: true },
    ],
    mist: '#c78fae',
    trees: { color: '#161634', snow: '#e9d9ec', rows: 2, hill: '#f3e6f0', hillShade: '#8d86bc' },
    snowfall: 40,
    vignette: 0.45,
    grain: true,
  },
  goldenHour: {
    sky: ['#3a2c6e', '#e26d6d', '#ffd08a'],
    sun: { x: 0.22, y: 0.48, r: 0.07, color: '#fff4d1', glow: '#ffae5c' },
    light: -1,
    layers: [
      { base: 0.62, height: 0.24, peaks: 6, lit: '#f2a07f', shade: '#8a5a8f', low: '#9a6a8c', sharp: 0.6 },
      { base: 0.92, height: 0.62, peaks: 2, lit: '#fff0d8', shade: '#6e5a98', low: '#3b3366', sharp: 1, ribs: true, hero: { x: 0.58, w: 0.42, h: 1, lean: 0.25 } },
    ],
    mist: '#e9a17f',
    carvedLine: true,
    snowfall: 18,
    vignette: 0.4,
    grain: true,
  },
  bluebird: {
    sky: ['#0d4fa8', '#3e95e6', '#cdeaff'],
    sun: { x: 0.18, y: 0.18, r: 0.04, color: '#ffffff', glow: '#bfe4ff' },
    light: -1,
    layers: [
      { base: 0.6, height: 0.26, peaks: 6, lit: '#eef7ff', shade: '#8fb2dc', low: '#a7c6ea', sharp: 0.7 },
      { base: 0.78, height: 0.4, peaks: 4, lit: '#ffffff', shade: '#7c9fd0', low: '#6f93c6', sharp: 0.9, ribs: true, hero: { x: 0.6, w: 0.32, h: 1, lean: -0.15 } },
    ],
    mist: '#cfe6ff',
    trees: { color: '#0d3a3f', snow: '#f4fbff', rows: 3, hill: '#ffffff', hillShade: '#a9c4e6' },
    vignette: 0.35,
    grain: true,
  },
  aurora: {
    sky: ['#040a1c', '#0b2142', '#1c4a6a'],
    stars: 260,
    aurora: true,
    light: 1,
    layers: [
      { base: 0.7, height: 0.26, peaks: 6, lit: '#5d8fb8', shade: '#20385e', low: '#1a3354', sharp: 0.7 },
      { base: 0.86, height: 0.36, peaks: 4, lit: '#b9d8f2', shade: '#2a4670', low: '#132743', sharp: 0.9, ribs: true },
    ],
    mist: '#1f5070',
    trees: { color: '#030b18', snow: '#7fa4c8', rows: 2, hill: '#9fc0de', hillShade: '#2d4a72' },
    snowfall: 30,
    vignette: 0.5,
    grain: true,
  },
  blueHour: {
    sky: ['#17223f', '#3c5585', '#9db3d6'],
    light: -1,
    layers: [
      { base: 0.6, height: 0.3, peaks: 6, lit: '#a8bde0', shade: '#5a6f9e', low: '#7f93bf', sharp: 0.8 },
      { base: 0.76, height: 0.36, peaks: 5, lit: '#d6e2f6', shade: '#4d6191', low: '#596d9c', sharp: 0.9, ribs: true },
      { base: 0.95, height: 0.28, peaks: 3, lit: '#eef3fc', shade: '#46598a', low: '#2c3b63', sharp: 0.6, ribs: true },
    ],
    mist: '#8fa5cc',
    snowfall: 90,
    vignette: 0.45,
    grain: true,
  },
  dusk: {
    sky: ['#1c1442', '#74378a', '#ff8b5e'],
    sun: { x: 0.62, y: 0.66, r: 0.06, color: '#ffe0b8', glow: '#ff6a4d' },
    light: 1,
    layers: [
      { base: 0.68, height: 0.3, peaks: 6, lit: '#e88f9a', shade: '#5e3b84', low: '#6e4489', sharp: 0.7 },
      { base: 0.88, height: 0.48, peaks: 3, lit: '#ffd3c0', shade: '#4b3878', low: '#2a2152', sharp: 1, ribs: true, hero: { x: 0.7, w: 0.35, h: 1, lean: 0.2 } },
    ],
    mist: '#c45e86',
    trees: { color: '#120c2a', snow: '#d4b5d6', rows: 1, hill: '#f6d8d8', hillShade: '#6c4f93' },
    snowfall: 24,
    vignette: 0.5,
    grain: true,
  },
  whiteout: {
    sky: ['#55657d', '#99a8bc', '#d9e1ea'],
    light: -1,
    layers: [
      { base: 0.64, height: 0.3, peaks: 5, lit: '#cdd6e2', shade: '#8996ab', low: '#aab6c6', sharp: 0.8 },
      { base: 0.84, height: 0.44, peaks: 4, lit: '#f3f6fa', shade: '#7d8ba3', low: '#8794aa', sharp: 1, ribs: true },
    ],
    mist: '#c3ccd8',
    trees: { color: '#22303d', snow: '#eef2f6', rows: 2, hill: '#f7f9fb', hillShade: '#a3afc0' },
    snowfall: 220,
    vignette: 0.4,
    grain: true,
  },
} satisfies Record<string, SceneSpec>;

export type SceneName = keyof typeof SCENES;

interface PaintOpts {
  seed?: number;
  /** Paint only part of the scene, for parallax: 'sky' | 'far' | 'near'. */
  part?: 'all' | 'sky' | 'far' | 'near';
  /** Extra scale for snowflake / detail size, handy for small buttons. */
  detail?: number;
}

export function makeCanvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

export function paintScene(canvas: HTMLCanvasElement, spec: SceneSpec, opts: PaintOpts = {}) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const W = canvas.width;
  const H = canvas.height;
  const seed = opts.seed ?? 7;
  const part = opts.part ?? 'all';
  const detail = opts.detail ?? 1;
  const S = Math.min(W, H) / 600; // detail scale reference
  const r = rng(seed);

  const doSky = part === 'all' || part === 'sky';
  const lastFar = Math.max(0, spec.layers.length - 2);
  const doLayer = (i: number) =>
    part === 'all' || (part === 'sky' && i < lastFar) || (part === 'far' && i === lastFar) || (part === 'near' && i > lastFar);
  const doNear = part === 'all' || part === 'near';

  ctx.clearRect(0, 0, W, H);

  if (doSky) paintSky(ctx, W, H, spec, r);

  const peaksOfMain: { x: number; y: number }[] = [];
  spec.layers.forEach((layer, i) => {
    const lr = rng(seed * 31 + i * 101);
    const rd = ridge(W, H, layer, seed * 13 + i * 7, lr);
    const heights = rd.heights;
    if (i === spec.layers.length - 1 || i === lastFar) {
      // remember the tallest summit of the hero layer for the carved line
      let best = 0;
      for (let x = 1; x < W; x++) if (heights[x] > heights[best]) best = x;
      peaksOfMain.push({ x: best, y: H * layer.base - heights[best] });
    }
    if (!doLayer(i)) return;
    paintRidge(ctx, W, H, layer, rd, spec, lr, S, i / Math.max(1, spec.layers.length - 1));
  });

  if (spec.carvedLine && doNear && peaksOfMain.length) {
    const p = peaksOfMain[peaksOfMain.length - 1];
    paintCarvedLine(ctx, W, H, p, spec.light, S);
  }

  if (spec.trees && doNear) paintForest(ctx, W, H, spec, rng(seed * 5 + 3), S);

  if (doNear && spec.snowfall) paintSnowfall(ctx, W, H, spec.snowfall, rng(seed * 3 + 1), S * detail);
  if (doNear && spec.vignette) paintVignette(ctx, W, H, spec.vignette);
  if (doNear && spec.grain) paintGrain(ctx, W, H);
}

function paintSky(ctx: CanvasRenderingContext2D, W: number, H: number, spec: SceneSpec, r: ReturnType<typeof rng>) {
  const g = ctx.createLinearGradient(0, 0, 0, H * 0.85);
  g.addColorStop(0, spec.sky[0]);
  g.addColorStop(0.55, spec.sky[1]);
  g.addColorStop(1, spec.sky[2]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  if (spec.stars) {
    for (let i = 0; i < spec.stars; i++) {
      const x = r.next() * W;
      const y = Math.pow(r.next(), 1.6) * H * 0.7;
      const s = r.range(0.4, 1.4) * Math.max(1, W / 900);
      ctx.fillStyle = `rgba(255,255,255,${r.range(0.25, 0.95) * (1 - y / (H * 0.8))})`;
      ctx.beginPath();
      ctx.arc(x, y, s, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (spec.aurora) paintAurora(ctx, W, H, r);

  if (spec.sun) {
    const { x, y, r: rad, color, glow } = spec.sun;
    const cx = x * W;
    const cy = y * H;
    const R = rad * Math.max(W, H);
    const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 9);
    halo.addColorStop(0, rgba(glow, 0.75));
    halo.addColorStop(0.25, rgba(glow, 0.28));
    halo.addColorStop(1, rgba(glow, 0));
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, W, H);
    const disc = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
    disc.addColorStop(0, color);
    disc.addColorStop(0.85, color);
    disc.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = disc;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fill();
  }

  // soft horizon haze
  const haze = ctx.createLinearGradient(0, H * 0.35, 0, H * 0.75);
  haze.addColorStop(0, rgba(spec.mist, 0));
  haze.addColorStop(1, rgba(spec.mist, 0.35));
  ctx.fillStyle = haze;
  ctx.fillRect(0, 0, W, H);
}

function paintAurora(ctx: CanvasRenderingContext2D, W: number, H: number, r: ReturnType<typeof rng>) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const bands = [
    { y: 0.22, amp: 0.07, hue: ['#29ffb0', '#1b8cff'], len: 0.24, a: 0.22 },
    { y: 0.32, amp: 0.05, hue: ['#7dff8a', '#8a4dff'], len: 0.2, a: 0.16 },
    { y: 0.15, amp: 0.04, hue: ['#3fe3ff', '#ff5ad1'], len: 0.14, a: 0.1 },
  ];
  for (const b of bands) {
    const n = noise1D(Math.floor(r.next() * 1e6));
    const step = Math.max(1, Math.round(W / 500));
    for (let x = 0; x < W; x += step) {
      const t = x / W;
      const yy = H * (b.y + n(t * 4) * b.amp + Math.sin(t * 5 + b.y * 20) * b.amp * 0.6);
      const len = H * b.len * (0.6 + 0.4 * (n(t * 9 + 40) * 0.5 + 0.5));
      const g = ctx.createLinearGradient(0, yy - len, 0, yy + len * 0.15);
      const intensity = b.a * (0.5 + 0.5 * Math.max(0, n(t * 3 + 10) + 0.4));
      g.addColorStop(0, rgba(b.hue[1], 0));
      g.addColorStop(0.7, rgba(b.hue[1], intensity * 0.6));
      g.addColorStop(0.93, rgba(b.hue[0], intensity));
      g.addColorStop(1, rgba(b.hue[0], 0));
      ctx.fillStyle = g;
      ctx.fillRect(x, yy - len, step, len * 1.15);
    }
  }
  ctx.restore();
}

function ridge(W: number, H: number, layer: RidgeLayer, seed: number, r: ReturnType<typeof rng>) {
  const n = noise1D(seed);
  const peaks: Peak[] = Array.from({ length: layer.peaks }, () => ({
    cx: r.range(-0.1, 1.1) * W,
    w: r.range(0.16, 0.38) * W,
    h: r.range(0.45, 1) * H * layer.height,
    lean: r.range(-0.55, 0.55),
  }));
  if (layer.hero) {
    peaks.push({ cx: layer.hero.x * W, w: layer.hero.w * W, h: layer.hero.h * H * layer.height, lean: layer.hero.lean });
  }
  const power = 1 + layer.sharp * 0.9;
  const heights = new Float32Array(W + 2);
  for (let x = 0; x < W + 2; x++) {
    let h = H * layer.height * 0.12;
    for (const p of peaks) {
      const d = 1 - Math.abs(x - p.cx) / p.w;
      if (d > 0) h = Math.max(h, p.h * Math.pow(d, power));
    }
    const t = x / W;
    h += (n(t * 9) * 0.6 + n(t * 23 + 50) * 0.3 + n(t * 61 + 90) * 0.1) * H * layer.height * 0.07;
    heights[x] = Math.max(0, h);
  }
  return { heights, peaks, power };
}

interface Peak {
  cx: number;
  w: number;
  h: number;
  /** How far the summit's spine drifts sideways as it runs downhill. */
  lean: number;
}

function paintRidge(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  layer: RidgeLayer,
  rd: ReturnType<typeof ridge>,
  spec: SceneSpec,
  r: ReturnType<typeof rng>,
  S: number,
  depth: number,
) {
  const { heights, peaks, power } = rd;
  const baseY = H * layer.base;
  const lit = hex(layer.lit);
  const shade = hex(layer.shade);
  const jitter = noise1D(Math.floor(r.next() * 1e6));
  const light = spec.light;

  // 1. Facet shading, per pixel. Each summit owns the slope below it; its
  //    "spine" runs downhill and leans, so lit and shaded faces meet along
  //    diagonal ridgelines instead of vertical curtains.
  let minTop = H;
  for (let x = 0; x < W; x++) minTop = Math.min(minTop, baseY - heights[x]);
  const y0 = Math.max(0, Math.floor(minTop));
  const img = ctx.getImageData(0, y0, W, H - y0);
  const d = img.data;
  const soft = 1.8 * S;
  for (let x = 0; x < W; x++) {
    const top = baseY - heights[x];
    const slope = (heights[x + 1] - heights[Math.max(0, x - 1)]) * 0.5;
    const slopeT = smooth(-0.35, 0.35, slope * -light);
    for (let y = Math.max(y0, Math.floor(top)); y < H; y++) {
      // find the summit whose cone dominates this pixel
      let best = -1;
      let bestV = 0;
      let bestSx = 0;
      for (let k = 0; k < peaks.length; k++) {
        const p = peaks[k];
        const apex = baseY - p.h;
        if (y < apex) continue;
        const sx = p.cx + p.lean * (y - apex);
        const q = 1 - Math.abs(x - sx) / p.w;
        if (q <= 0) continue;
        const v = p.h * Math.pow(q, power) - (y - apex) * 0.15;
        if (v > bestV) {
          bestV = v;
          best = k;
          bestSx = sx;
        }
      }
      let t: number;
      const wob = jitter(y / (36 * S) + x / (300 * S)) * 7 * S;
      if (best >= 0) {
        const side = (bestSx - x) * -light + wob; // >0 on the face turned to the light
        t = smooth(-soft, soft, side);
        // blend in the crest's own slope right at the top for crisp cornices
        const nearTop = 1 - smooth(0, 26 * S, y - top);
        t = t * (1 - nearTop * 0.5) + slopeT * nearTop * 0.5;
      } else {
        t = 0.45 + slopeT * 0.2;
      }
      // faces darken a touch with depth below the crest
      const fall = 1 - smooth(0, H * 0.5, y - top) * 0.18;
      const c = mix(shade, lit, t * fall);
      const cov = y === Math.floor(top) ? 1 - (top - Math.floor(top)) : 1;
      const o = ((y - y0) * W + x) * 4;
      if (d[o + 3] === 0) {
        d[o] = c[0];
        d[o + 1] = c[1];
        d[o + 2] = c[2];
        d[o + 3] = cov * 255;
      } else {
        d[o] = d[o] + (c[0] - d[o]) * cov;
        d[o + 1] = d[o + 1] + (c[1] - d[o + 1]) * cov;
        d[o + 2] = d[o + 2] + (c[2] - d[o + 2]) * cov;
        d[o + 3] = Math.max(d[o + 3], cov * 255);
      }
    }
  }
  ctx.putImageData(img, 0, y0);

  // 2. clip to the ridge so the remaining details stay on the mountain
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let x = 0; x <= W; x += 2) ctx.lineTo(x, baseY - heights[x]);
  ctx.lineTo(W, H);
  ctx.closePath();
  ctx.clip();

  // rocky ribs and couloirs running down from each summit
  if (layer.ribs) {
    for (const p of peaks) {
      const apexY = baseY - p.h;
      const count = 2 + Math.floor(r.next() * 3);
      for (let i = 0; i < count; i++) {
        const spread = r.range(0.25, 0.9) * (r.next() < 0.5 ? -1 : 1);
        const dirX = p.lean + spread;
        const len = p.h * r.range(0.25, 0.65);
        let x = p.cx + r.range(-6, 6) * S;
        let y = apexY + r.range(6, 22) * S;
        ctx.beginPath();
        ctx.moveTo(x, y);
        const steps = 12;
        for (let k = 0; k < steps; k++) {
          const dy = len / steps;
          y += dy;
          x += dirX * dy + r.range(-2.5, 2.5) * S;
          ctx.lineTo(x, y);
        }
        ctx.strokeStyle = css(mix(shade, '#1d2140', 0.3), r.range(0.16, 0.32));
        ctx.lineWidth = r.range(1, 2.6) * S;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke();
      }
    }
  }

  // 3. fade toward the base color (atmospheric depth)
  let maxH = 0;
  for (let x = 0; x < W; x++) maxH = Math.max(maxH, heights[x]);
  const fade = ctx.createLinearGradient(0, baseY - maxH * 0.55, 0, baseY + H * 0.06);
  fade.addColorStop(0, rgba(layer.low, 0));
  fade.addColorStop(1, rgba(layer.low, 0.95));
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, W, H);

  // distant layers sit further back in the haze
  if (depth < 1) {
    ctx.fillStyle = rgba(spec.mist, 0.18 * (1 - depth));
    ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();

  // 4. mist pooling in the valley in front of the layer
  const mist = ctx.createLinearGradient(0, baseY - H * 0.08, 0, baseY + H * 0.1);
  mist.addColorStop(0, rgba(spec.mist, 0));
  mist.addColorStop(0.45, rgba(spec.mist, 0.5));
  mist.addColorStop(1, rgba(spec.mist, 0));
  ctx.fillStyle = mist;
  ctx.fillRect(0, baseY - H * 0.08, W, H * 0.18);
}

function paintCarvedLine(
  ctx: CanvasRenderingContext2D,
  _W: number,
  H: number,
  peak: { x: number; y: number },
  light: number,
  S: number,
) {
  const start = { x: peak.x + light * 6 * S, y: peak.y + 24 * S };
  const pts: { x: number; y: number }[] = [start];
  let x = start.x;
  let y = start.y;
  const turns = 7;
  const span = H - start.y;
  for (let i = 1; i <= turns; i++) {
    y = start.y + (span * i) / turns;
    x = start.x + Math.sin(i * 1.7) * (18 + i * 10) * S - light * i * 8 * S;
    pts.push({ x, y });
  }
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const draw = () => {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length - 1; i++) {
      const mx = (pts[i].x + pts[i + 1].x) / 2;
      const my = (pts[i].y + pts[i + 1].y) / 2;
      ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
    }
    ctx.stroke();
  };
  ctx.strokeStyle = 'rgba(70,50,110,0.35)';
  ctx.lineWidth = 3.5 * S;
  ctx.translate(1.5 * S, 1.5 * S);
  draw();
  ctx.translate(-1.5 * S, -1.5 * S);
  ctx.shadowColor = 'rgba(255,240,220,0.9)';
  ctx.shadowBlur = 8 * S;
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 2 * S;
  draw();
  ctx.restore();
}

function paintForest(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  spec: SceneSpec,
  r: ReturnType<typeof rng>,
  S: number,
) {
  const t = spec.trees!;
  const n = noise1D(Math.floor(r.next() * 1e6));
  // snowy foreground hill
  const hillY = (x: number) => H * (0.9 + n(x / W * 2.5) * 0.05 + (x / W - 0.5) * 0.03 * spec.light);
  const g = ctx.createLinearGradient(0, H * 0.82, 0, H);
  g.addColorStop(0, t.hill);
  g.addColorStop(1, t.hillShade);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let x = 0; x <= W; x += 4) ctx.lineTo(x, hillY(x));
  ctx.lineTo(W, H);
  ctx.fill();

  for (let row = 0; row < t.rows; row++) {
    const scale = (0.55 + row * 0.35) * S;
    const count = Math.round((W / (38 * scale)) * 0.55);
    const rowShift = (t.rows - 1 - row) * 0.035 * H;
    const fade = (t.rows - 1 - row) / Math.max(1, t.rows);
    for (let i = 0; i < count; i++) {
      const x = r.next() * W;
      // clusters: thin trees out where the noise is low
      if (n(x / W * 6 + row * 10) < -0.25) continue;
      const base = hillY(x) - rowShift + r.range(-4, 10) * S;
      const h = r.range(46, 92) * scale;
      paintTree(ctx, x, base, h, t.color, t.snow, spec.mist, fade * 0.55, spec.light, r);
    }
  }
}

function paintTree(
  ctx: CanvasRenderingContext2D,
  x: number,
  base: number,
  h: number,
  color: string,
  snow: string,
  mist: string,
  haze: number,
  light: number,
  r: ReturnType<typeof rng>,
) {
  const body = css(mix(color, mist, haze));
  const snowC = css(mix(snow, mist, haze * 0.6));
  const tiers = 4;
  const w = h * 0.42;
  for (let i = 0; i < tiers; i++) {
    const t0 = i / tiers;
    const yTop = base - h + t0 * h * 0.78;
    const yBot = yTop + h * 0.36;
    const half = w * (0.35 + t0 * 0.65) * 0.5;
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(x, yTop);
    ctx.quadraticCurveTo(x - half * 0.5, yBot - h * 0.12, x - half, yBot);
    ctx.quadraticCurveTo(x, yBot - h * 0.04, x + half, yBot);
    ctx.quadraticCurveTo(x + half * 0.5, yBot - h * 0.12, x, yTop);
    ctx.fill();
    // snow resting on the lit side of each tier
    ctx.fillStyle = snowC;
    ctx.beginPath();
    const side = -light;
    ctx.moveTo(x, yTop + h * 0.02);
    ctx.quadraticCurveTo(x + side * half * 0.4, yBot - h * 0.16, x + side * half * 0.92, yBot - h * 0.03);
    ctx.quadraticCurveTo(x + side * half * 0.45, yBot - h * 0.09 - r.range(0, h * 0.03), x + side * half * 0.05, yTop + h * 0.12);
    ctx.fill();
  }
  ctx.fillStyle = body;
  ctx.fillRect(x - h * 0.02, base - h * 0.06, h * 0.04, h * 0.08);
}

function paintSnowfall(ctx: CanvasRenderingContext2D, W: number, H: number, count: number, r: ReturnType<typeof rng>, S: number) {
  const n = Math.round(count * (W * H) / (1200 * 700));
  for (let i = 0; i < Math.max(count * 0.15, n); i++) {
    const x = r.next() * W;
    const y = r.next() * H;
    const size = Math.pow(r.next(), 3) * 4 * S + 0.6 * S;
    ctx.fillStyle = `rgba(255,255,255,${r.range(0.25, 0.8)})`;
    ctx.beginPath();
    ctx.arc(x, y, size, 0, Math.PI * 2);
    ctx.fill();
  }
}

function paintVignette(ctx: CanvasRenderingContext2D, W: number, H: number, amount: number) {
  const g = ctx.createRadialGradient(W / 2, H * 0.45, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75);
  g.addColorStop(0, 'rgba(8,10,30,0)');
  g.addColorStop(1, `rgba(8,10,30,${amount})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

function paintGrain(ctx: CanvasRenderingContext2D, W: number, H: number) {
  const img = ctx.getImageData(0, 0, W, H);
  const d = img.data;
  let s = 1234567;
  for (let i = 0; i < d.length; i += 4) {
    s = (s * 16807) % 2147483647;
    const g = ((s & 255) - 128) * 0.045;
    d[i] += g;
    d[i + 1] += g;
    d[i + 2] += g;
  }
  ctx.putImageData(img, 0, 0);
}

/** Topographic contour texture, used for the map tile. */
export function paintTopo(canvas: HTMLCanvasElement, seed = 3) {
  const ctx = canvas.getContext('2d')!;
  const W = canvas.width;
  const H = canvas.height;
  const r = rng(seed);
  const n1 = noise1D(seed + 9);
  const n2 = noise1D(seed + 19);
  const hills = Array.from({ length: 5 }, () => ({
    x: r.range(0, 1) * W,
    y: r.range(0, 1) * H,
    s: r.range(0.12, 0.3) * W,
    h: r.range(0.5, 1),
  }));
  const f = (x: number, y: number) => {
    let v = 0;
    for (const k of hills) {
      const dx = (x - k.x) / k.s;
      const dy = (y - k.y) / k.s;
      v += k.h * Math.exp(-(dx * dx + dy * dy));
    }
    return v + n1(x / W * 5 + y / H * 1.3) * 0.06 + n2(y / H * 5 - x / W) * 0.06;
  };
  const img = ctx.createImageData(W, H);
  const d = img.data;
  const levels = 18;
  const bgA = hex('#0d2737');
  const bgB = hex('#174552');
  const line = hex('#8fe9dc');
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const v = f(x, y) * levels;
      const gx = (f(x + 1, y) - f(x - 1, y)) * 0.5 * levels;
      const gy = (f(x, y + 1) - f(x, y - 1)) * 0.5 * levels;
      const g = Math.hypot(gx, gy) + 1e-5;
      const fr = v - Math.floor(v);
      const dist = Math.min(fr, 1 - fr) / g; // distance to nearest contour, px
      const major = Math.round(v) % 5 === 0;
      const width = major ? 1.3 : 0.7;
      const a = (1 - smooth(width * 0.5, width * 0.5 + 1, dist)) * (major ? 0.75 : 0.32);
      const bg = mix(bgA, bgB, Math.min(1, f(x, y) * 0.8));
      const o = (y * W + x) * 4;
      d[o] = bg[0] + (line[0] - bg[0]) * a;
      d[o + 1] = bg[1] + (line[1] - bg[1]) * a;
      d[o + 2] = bg[2] + (line[2] - bg[2]) * a;
      d[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  // survey grid
  const S = Math.min(W, H) / 300;
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 1;
  for (let x = 0; x < W; x += 40 * S) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }
  for (let y = 0; y < H; y += 40 * S) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }
}

const cache = new Map<string, string>();

/** Paints a scene to an object URL-safe data URL, cached by key. */
export function sceneURL(name: SceneName, w: number, h: number, seed = 7, detail = 1): string {
  const key = `${name}:${w}x${h}:${seed}:${detail}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const c = makeCanvas(w, h);
  paintScene(c, SCENES[name], { seed, detail });
  const url = c.toDataURL('image/jpeg', 0.9);
  cache.set(key, url);
  return url;
}

export function topoURL(w: number, h: number, seed = 3) {
  const key = `topo:${w}x${h}:${seed}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const c = makeCanvas(w, h);
  paintTopo(c, seed);
  const url = c.toDataURL('image/jpeg', 0.9);
  cache.set(key, url);
  return url;
}
