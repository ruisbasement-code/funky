import { makeCanvas, paintScene, SCENES, type SceneName } from '../art/painter';
import { h } from './dom';

/**
 * Full-screen painted mountain behind the menus: three parallax layers that
 * drift with the pointer, plus live snowfall on top.
 */
export class Backdrop {
  readonly el = h('div', { class: 'backdrop' });
  private layers: HTMLCanvasElement[] = [];
  private snow = h('canvas', { class: 'backdrop-snow' });
  private flakes: { x: number; y: number; r: number; vy: number; vx: number; ph: number }[] = [];
  private mx = 0;
  private my = 0;
  private cx = 0;
  private cy = 0;
  private scene: SceneName;

  constructor(scene: SceneName = 'alpenglow', private seed = 11) {
    this.scene = scene;
    this.paint();
    this.el.appendChild(this.snow);
    window.addEventListener('pointermove', (e) => {
      this.mx = e.clientX / window.innerWidth - 0.5;
      this.my = e.clientY / window.innerHeight - 0.5;
    });
    let t: number | undefined;
    window.addEventListener('resize', () => {
      clearTimeout(t);
      t = window.setTimeout(() => this.paint(), 250);
    });
    requestAnimationFrame(this.loop);
  }

  private paint() {
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    // paint a little larger than the viewport so parallax never shows edges
    const w = Math.round(window.innerWidth * 1.08 * dpr);
    const hgt = Math.round(window.innerHeight * 1.08 * dpr);
    const parts = ['sky', 'far', 'near'] as const;
    const fresh = parts.map((part, i) => {
      const c = makeCanvas(w, hgt);
      c.className = `backdrop-layer l${i}`;
      paintScene(c, SCENES[this.scene], { seed: this.seed, part });
      return c;
    });
    this.layers.forEach((l) => l.remove());
    this.layers = fresh;
    this.el.prepend(...fresh);
    this.snow.width = window.innerWidth;
    this.snow.height = window.innerHeight;
    const n = Math.round((window.innerWidth * window.innerHeight) / 9000);
    this.flakes = Array.from({ length: n }, () => this.flake(true));
  }

  private flake(anywhere = false) {
    const r = Math.pow(Math.random(), 2.5) * 2.6 + 0.6;
    return {
      x: Math.random() * window.innerWidth,
      y: anywhere ? Math.random() * window.innerHeight : -10,
      r,
      vy: 12 + r * 14,
      vx: -6 - Math.random() * 8,
      ph: Math.random() * 6.28,
    };
  }

  private last = performance.now();
  private loop = (now: number) => {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.cx += (this.mx - this.cx) * dt * 2.5;
    this.cy += (this.my - this.cy) * dt * 2.5;
    const depth = [6, 14, 28];
    this.layers.forEach((l, i) => {
      l.style.transform = `translate3d(${-this.cx * depth[i]}px, ${-this.cy * depth[i] * 0.5}px, 0)`;
    });

    const ctx = this.snow.getContext('2d')!;
    ctx.clearRect(0, 0, this.snow.width, this.snow.height);
    ctx.fillStyle = '#fff';
    for (const f of this.flakes) {
      f.ph += dt;
      f.y += f.vy * dt;
      f.x += (f.vx + Math.sin(f.ph * 1.3) * 10) * dt;
      if (f.y > this.snow.height + 10 || f.x < -10) Object.assign(f, this.flake(), { x: Math.random() * (this.snow.width + 200) });
      ctx.globalAlpha = 0.35 + f.r * 0.15;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    requestAnimationFrame(this.loop);
  };
}
