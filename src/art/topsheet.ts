import type { Brand, Discipline } from '../data/brands';
import { noise1D, rgba, rng } from './color';

/**
 * Paints the topsheet graphic for a board or ski. The same canvas is used as
 * the 3D texture on the rider and as the flat preview in the gear screen.
 */
export function paintTopsheet(
  canvas: HTMLCanvasElement,
  brand: Brand,
  colorway: number,
  kind: Discipline,
  opts: { outline?: boolean } = {},
) {
  const ctx = canvas.getContext('2d')!;
  const W = canvas.width;
  const H = canvas.height;
  const cw = brand.colorways[colorway] ?? brand.colorways[0];
  ctx.clearRect(0, 0, W, H);
  ctx.save();

  if (opts.outline) {
    outlinePath(ctx, W, H, kind);
    ctx.clip();
  }

  ctx.fillStyle = cw.base;
  ctx.fillRect(0, 0, W, H);
  paintMotif(ctx, W, H, brand, cw);

  // wordmark
  const wm = brand.wordmark;
  const text = wm.upper ? brand.name.toUpperCase() : brand.name;
  const family = wm.weight >= 700 ? 'Unbounded' : '"Manrope Variable", Manrope';
  let size = H * (kind === 'ski' ? 0.5 : 0.36);
  ctx.font = `${wm.italic ? 'italic ' : ''}${wm.weight} ${size}px ${family}`;
  ctx.letterSpacing = `${wm.spacing * size}px`;
  const maxW = W * 0.46;
  const measured = ctx.measureText(text).width;
  if (measured > maxW) {
    size *= maxW / measured;
    ctx.font = `${wm.italic ? 'italic ' : ''}${wm.weight} ${size}px ${family}`;
    ctx.letterSpacing = `${wm.spacing * size}px`;
  }
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillStyle = cw.ink;
  ctx.fillText(text, W * 0.5, H * 0.52);

  // model name near the tail
  const model = kind === 'ski' ? brand.ski.name : brand.snowboard.name;
  const small = H * (kind === 'ski' ? 0.26 : 0.13);
  ctx.font = `700 ${small}px "Manrope Variable", Manrope`;
  ctx.letterSpacing = `${small * 0.2}px`;
  ctx.textAlign = 'left';
  ctx.fillStyle = rgba(cw.ink, 0.85);
  ctx.fillText(model.toUpperCase(), W * 0.08, H * (kind === 'ski' ? 0.5 : 0.78));
  ctx.restore();
  ctx.letterSpacing = '0px';

  if (opts.outline) {
    // subtle edge and gloss
    ctx.save();
    outlinePath(ctx, W, H, kind);
    ctx.lineWidth = Math.max(2, H * 0.03);
    ctx.strokeStyle = 'rgba(20,24,40,0.55)';
    ctx.stroke();
    ctx.clip();
    const gloss = ctx.createLinearGradient(0, 0, 0, H);
    gloss.addColorStop(0, 'rgba(255,255,255,0.28)');
    gloss.addColorStop(0.45, 'rgba(255,255,255,0.04)');
    gloss.addColorStop(1, 'rgba(0,0,0,0.12)');
    ctx.fillStyle = gloss;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }
}

function outlinePath(ctx: CanvasRenderingContext2D, W: number, H: number, kind: Discipline) {
  ctx.beginPath();
  if (kind === 'snowboard') {
    const r = H * 0.5;
    const waist = H * 0.04; // sidecut
    ctx.moveTo(r, 0);
    ctx.quadraticCurveTo(W / 2, waist, W - r, 0);
    ctx.arc(W - r, r, r, -Math.PI / 2, Math.PI / 2);
    ctx.quadraticCurveTo(W / 2, H - waist, r, H);
    ctx.arc(r, r, r, Math.PI / 2, -Math.PI / 2);
  } else {
    // ski: pointed shovel at the right, squared twin tail on the left
    const tip = H * 1.6;
    const tail = H * 0.5;
    ctx.moveTo(tail, 0);
    ctx.lineTo(W - tip, H * 0.02);
    ctx.quadraticCurveTo(W, 0, W, H * 0.5);
    ctx.quadraticCurveTo(W, H, W - tip, H * 0.98);
    ctx.lineTo(tail, H);
    ctx.arc(tail, H / 2, H / 2, Math.PI / 2, -Math.PI / 2);
  }
  ctx.closePath();
}

function paintMotif(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  brand: Brand,
  cw: Brand['colorways'][number],
) {
  const r = rng(brand.id.length * 977 + brand.name.charCodeAt(0));
  ctx.save();
  switch (brand.motif) {
    case 'chevrons': {
      ctx.fillStyle = cw.accent;
      const step = H * 0.55;
      for (let i = 0; i < 4; i++) {
        const x = W * 0.72 + i * step * 0.6;
        ctx.globalAlpha = 1 - i * 0.2;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + step * 0.35, 0);
        ctx.lineTo(x + step * 0.35 + H * 0.5, H / 2);
        ctx.lineTo(x + step * 0.35, H);
        ctx.lineTo(x, H);
        ctx.lineTo(x + H * 0.5, H / 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = rgba(cw.ink, 0.12);
      ctx.fillRect(0, H * 0.08, W, H * 0.04);
      ctx.fillRect(0, H * 0.88, W, H * 0.04);
      break;
    }
    case 'sunburst': {
      const cx = W * 0.82;
      const cy = H * 0.5;
      ctx.fillStyle = rgba(cw.accent, 0.85);
      for (let i = 0; i < 18; i++) {
        const a0 = (i / 18) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, W, a0, a0 + Math.PI / 36);
        ctx.fill();
      }
      ctx.fillStyle = cw.base;
      ctx.beginPath();
      ctx.arc(cx, cy, H * 0.32, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = cw.accent;
      ctx.beginPath();
      ctx.arc(cx, cy, H * 0.24, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'stripes': {
      ctx.fillStyle = cw.accent;
      for (let i = 0; i < 7; i++) {
        const x = W * 0.66 + i * H * 0.32;
        ctx.beginPath();
        ctx.moveTo(x, H);
        ctx.lineTo(x + H * 0.14, H);
        ctx.lineTo(x + H * 0.6, 0);
        ctx.lineTo(x + H * 0.46, 0);
        ctx.fill();
      }
      ctx.fillRect(0, H * 0.82, W * 0.62, H * 0.06);
      break;
    }
    case 'topo': {
      const n = noise1D(42);
      ctx.strokeStyle = rgba(cw.accent, 0.7);
      ctx.lineWidth = Math.max(1, H * 0.012);
      for (let k = 0; k < 16; k++) {
        ctx.beginPath();
        for (let a = 0; a <= 80; a++) {
          const ang = (a / 80) * Math.PI * 2;
          const rad = (k + 1) * H * 0.07 * (1 + n(ang * 1.5 + k * 0.3) * 0.3);
          const x = W * 0.8 + Math.cos(ang) * rad * 1.6;
          const y = H * 0.5 + Math.sin(ang) * rad;
          if (a === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      break;
    }
    case 'waves': {
      ctx.lineWidth = H * 0.07;
      ctx.lineCap = 'round';
      for (let k = 0; k < 6; k++) {
        ctx.strokeStyle = k % 2 ? rgba(cw.accent, 0.9) : rgba(cw.ink, 0.18);
        ctx.beginPath();
        for (let x = 0; x <= W; x += 6) {
          const y = H * (0.12 + k * 0.16) + Math.sin(x / (H * 0.35) + k) * H * 0.06;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.fillStyle = cw.base;
      ctx.fillRect(W * 0.3, H * 0.25, W * 0.4, H * 0.5);
      break;
    }
    case 'speckle': {
      for (let i = 0; i < (W * H) / 260; i++) {
        ctx.fillStyle = i % 5 === 0 ? rgba(cw.accent, 0.8) : rgba(cw.ink, r.range(0.05, 0.25));
        ctx.beginPath();
        ctx.arc(r.next() * W, r.next() * H, r.range(0.5, 2.4) * (H / 120), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = cw.accent;
      ctx.fillRect(W * 0.86, 0, H * 0.12, H);
      ctx.fillRect(W * 0.86 + H * 0.2, 0, H * 0.05, H);
      break;
    }
  }
  ctx.restore();
}
