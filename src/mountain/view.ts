import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Line2 } from 'three/examples/jsm/lines/Line2.js';
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { DIFF_COLOR, type MountainData, type Run, type Zone } from './data';

/**
 * Stylised 3D relief of the mountain for the drop-in map: painted snow shading,
 * soft contour lines, forest and rock from the baked masks, and fat run lines on top.
 * No labels are drawn in 3D; the screen puts a few HTML pins over it instead.
 */

const TERRAIN_VS = /* glsl */ `
varying vec3 vW;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const TERRAIN_FS = /* glsl */ `
uniform sampler2D uNormal, uMask;
uniform vec2 uOrigin, uSize;
uniform vec3 uSun;
uniform vec3 uFocus;      // x, z, radius
uniform float uFocusAmt;  // 0 overview .. 1 zone view
varying vec3 vW;

float hash(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){
  vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.0-2.0*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),u.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x), u.y);
}
float fbm(vec2 p){ float a=0.5, s=0.0; for(int k=0;k<4;k++){ s+=a*noise(p); p=p*2.03+vec2(17.1,9.3); a*=0.5; } return s; }

void main() {
  vec2 uv = (vW.xz - uOrigin) / uSize;
  vec3 n = normalize(texture2D(uNormal, uv).xyz * 2.0 - 1.0);
  vec4 m = texture2D(uMask, uv);
  float lit = dot(n, uSun);
  // painted three-tone snow ramp: lavender shade, cool mid, warm light
  float t = smoothstep(-0.25, 0.95, lit + (fbm(vW.xz*0.01)-0.5)*0.08);
  vec3 shade = vec3(0.47, 0.50, 0.74);
  vec3 mid = vec3(0.80, 0.84, 0.95);
  vec3 light = vec3(1.0, 0.975, 0.94);
  vec3 snow = t < 0.55 ? mix(shade, mid, t/0.55) : mix(mid, light, (t-0.55)/0.45);
  snow *= mix(0.86, 1.0, m.b);
  // rock bands
  float rn = fbm(vW.xz*0.018);
  float rock = smoothstep(0.42, 0.62, m.r + (rn-0.5)*0.32);
  vec3 rockC = mix(vec3(0.30, 0.27, 0.36), vec3(0.62, 0.56, 0.60), t);
  // forest: stippled so it reads as painted trees rather than a flat fill
  float tn = fbm(vW.xz*0.09);
  float tree = smoothstep(0.22, 0.5, m.g + (tn-0.5)*0.4);
  float speck = step(0.55, noise(vW.xz*0.32));
  vec3 treeC = mix(vec3(0.16, 0.27, 0.34), vec3(0.33, 0.47, 0.48), t*0.8 + speck*0.25);
  vec3 col = mix(snow, rockC, rock*0.8);
  col = mix(col, treeC, tree*(0.62 + speck*0.2));
  // soft contours every 40 m, a little stronger every 200 m
  float hc = vW.y / 40.0;
  float c1 = 1.0 - min(abs(fract(hc - 0.5) - 0.5) / max(fwidth(hc), 1e-4), 1.0);
  float hc5 = vW.y / 200.0;
  float c5 = 1.0 - min(abs(fract(hc5 - 0.5) - 0.5) / max(fwidth(hc5), 1e-4) * 0.7, 1.0);
  col *= 1.0 - c1*0.07 - c5*0.12;
  // zone focus: everything outside the zone sinks back into a cool haze
  float d = length(vW.xz - uFocus.xy);
  float inF = 1.0 - smoothstep(uFocus.z*0.85, uFocus.z*1.7, d);
  col = mix(col, mix(col, vec3(0.32, 0.36, 0.58), 0.55), uFocusAmt * (1.0 - inF));
  // ragged painted edge so the map floats like a diorama
  vec2 e = min(uv, 1.0 - uv) * uSize;
  float edge = min(e.x, e.y) - fbm(vW.xz*0.003)*320.0 + 120.0;
  float a = smoothstep(0.0, 160.0, edge);
  if (a < 0.01) discard;
  gl_FragColor = vec4(col, a);
}`;

type LineSet = { under: Line2; over: Line2 };

export interface PickResult {
  zone?: Zone;
  run?: Run;
}

export class MountainView {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(34, 1, 40, 40000);
  readonly controls: OrbitControls;
  readonly el: HTMLCanvasElement;
  private terrain!: THREE.Mesh;
  private terrainMat!: THREE.ShaderMaterial;
  private mats: LineMaterial[] = [];
  private runLines = new Map<Run, LineSet>();
  private runSamples = new Map<Run, THREE.Vector3[]>();
  private zoneOf = new Map<Run, Zone>();
  private raf = 0;
  private clock = new THREE.Timer();
  private tween: { p0: THREE.Vector3; t0: THREE.Vector3; p1: THREE.Vector3; t1: THREE.Vector3; k: number; dur: number } | null = null;
  private focusAmt = 0;
  private focusGoal = 0;
  private resize = new ResizeObserver(() => this.fit());
  private viewRight = 0;
  onFrame: () => void = () => {};

  // view state that decides how lines look
  hoverZone: Zone | null = null;
  activeZone: Zone | null = null;
  hoverRun: Run | null = null;
  selectedRun: Run | null = null;

  constructor(private data: MountainData, private host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    this.renderer.setClearColor(0x000000, 0);
    this.el = this.renderer.domElement;
    this.el.className = 'mtn-canvas';
    host.appendChild(this.el);
    this.controls = new OrbitControls(this.camera, this.el);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.screenSpacePanning = false;
    this.controls.minDistance = 500;
    this.controls.maxDistance = 8000;
    this.controls.minPolarAngle = 0.3;
    this.controls.maxPolarAngle = 1.2;
    this.controls.zoomToCursor = true;
    this.controls.addEventListener('start', () => (this.tween = null));
  }

  async init(normalUrl: string, maskUrl: string) {
    const { meta, heights } = this.data;
    const loader = new THREE.TextureLoader();
    const tex = (u: string) =>
      loader.loadAsync(u).then((t) => {
        t.flipY = false;
        t.colorSpace = THREE.NoColorSpace;
        t.anisotropy = 8;
        return t;
      });
    const [normal, mask] = await Promise.all([tex(normalUrl), tex(maskUrl)]);

    // terrain grid at half resolution (~7 m), plenty for a map
    const S = 2;
    const W = meta.width;
    const H = meta.height;
    const nx = Math.floor((W - 1) / S) + 1;
    const nz = Math.floor((H - 1) / S) + 1;
    const pos = new Float32Array(nx * nz * 3);
    for (let j = 0; j < nz; j++)
      for (let i = 0; i < nx; i++) {
        const k = j * nx + i;
        const gi = Math.min(i * S, W - 1);
        const gj = Math.min(j * S, H - 1);
        pos[k * 3] = meta.x0 + (gi / (W - 1)) * meta.sizeX;
        pos[k * 3 + 1] = heights[gj * W + gi];
        pos[k * 3 + 2] = meta.z0 + (gj / (H - 1)) * meta.sizeZ;
      }
    const idx = new Uint32Array((nx - 1) * (nz - 1) * 6);
    let p = 0;
    for (let j = 0; j < nz - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const a = j * nx + i;
        idx[p++] = a;
        idx[p++] = a + nx;
        idx[p++] = a + 1;
        idx[p++] = a + 1;
        idx[p++] = a + nx;
        idx[p++] = a + nx + 1;
      }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeBoundingSphere();
    this.terrainMat = new THREE.ShaderMaterial({
      vertexShader: TERRAIN_VS,
      fragmentShader: TERRAIN_FS,
      transparent: true,
      // push the snow back a touch so draped run lines never dip under it
      polygonOffset: true,
      polygonOffsetFactor: 3,
      polygonOffsetUnits: 6,
      uniforms: {
        uNormal: { value: normal },
        uMask: { value: mask },
        uOrigin: { value: new THREE.Vector2(meta.x0, meta.z0) },
        uSize: { value: new THREE.Vector2(meta.sizeX, meta.sizeZ) },
        // low sun from the south: side light across the east faces gives the relief depth
        uSun: { value: new THREE.Vector3(-0.35, 0.55, 0.75).normalize() },
        uFocus: { value: new THREE.Vector3(0, 0, 1e5) },
        uFocusAmt: { value: 0 },
      },
    });
    this.terrain = new THREE.Mesh(geo, this.terrainMat);
    this.scene.add(this.terrain);

    // faint context lines: unzoned pistes and cat tracks
    for (const e of this.data.extras) {
      const l = this.line(this.drape(e.path), e.catTrack ? 0xffffff : 0xffffff, e.catTrack ? 1 : 1.2, e.catTrack ? 0.22 : 0.3);
      l.renderOrder = 1;
      this.scene.add(l);
    }
    // lifts: thin dark lines
    for (const lift of this.data.lifts) {
      if (lift.line.length < 2) continue;
      const pts = lift.line.map(([x, z]) => new THREE.Vector3(x, 0, z));
      // straight cable between the two ends, lifted clear of the snow
      const a = pts[0];
      const b = pts[pts.length - 1];
      const ya = this.data.heightAt(a.x, a.z) + 12;
      const yb = this.data.heightAt(b.x, b.z) + 12;
      const cable = pts.map((q, i) => {
        const t = i / (pts.length - 1);
        q.y = Math.max(ya + (yb - ya) * t, this.data.heightAt(q.x, q.z) + 10);
        return q;
      });
      const l = this.line(cable, 0x1d2550, 1.6, 0.75);
      l.renderOrder = 2;
      this.scene.add(l);
    }
    // runs
    for (const z of this.data.zones)
      for (const r of z.list) {
        const pts = this.drape(r.path);
        this.runSamples.set(r, pts);
        this.zoneOf.set(r, z);
        const under = this.line(pts, 0xffffff, 4, 0);
        const over = this.line(pts, 0xffffff, 2, 0.6);
        under.renderOrder = 3;
        over.renderOrder = 4;
        this.scene.add(under, over);
        this.runLines.set(r, { under, over });
      }

    this.resize.observe(this.host);
    this.fit();
    this.frameOverview(true);
    this.loop();
  }

  /** Sample a path every ~8 m and drape it on the snow. */
  private drape(path: [number, number][]) {
    const out: THREE.Vector3[] = [];
    for (let i = 0; i < path.length - 1; i++) {
      const [ax, az] = path[i];
      const [bx, bz] = path[i + 1];
      const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 8));
      for (let k = 0; k < n; k++) {
        const x = ax + ((bx - ax) * k) / n;
        const z = az + ((bz - az) * k) / n;
        out.push(new THREE.Vector3(x, this.data.heightAt(x, z) + 6, z));
      }
    }
    const [lx, lz] = path[path.length - 1];
    out.push(new THREE.Vector3(lx, this.data.heightAt(lx, lz) + 6, lz));
    return out;
  }

  private line(pts: THREE.Vector3[], color: number, width: number, opacity: number) {
    const g = new LineGeometry();
    g.setPositions(pts.flatMap((p) => [p.x, p.y, p.z]));
    const m = new LineMaterial({ color, linewidth: width, transparent: true, opacity, depthWrite: false, worldUnits: false });
    m.resolution.set(this.host.clientWidth || 1, this.host.clientHeight || 1);
    this.mats.push(m);
    return new Line2(g, m);
  }

  /** Width (px) of the panel covering the right of the canvas, so framing centres in the open area. */
  setViewRight(px: number) {
    this.viewRight = px;
    this.fit();
  }

  private fit() {
    const w = this.host.clientWidth || 1;
    const h = this.host.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // shift the projection centre into the middle of the uncovered area
    this.camera.setViewOffset(w, h, this.viewRight / 2, 0, w, h);
    this.camera.updateProjectionMatrix();
    for (const m of this.mats) m.resolution.set(w, h);
  }

  /** Camera looking west at the mountain's east faces, like a classic trail map. */
  private goal(cx: number, cz: number, radius: number) {
    const w = Math.max(1, (this.host.clientWidth || 1) - this.viewRight);
    const h = this.host.clientHeight || 1;
    const vfov = THREE.MathUtils.degToRad(this.camera.fov);
    const hfov = 2 * Math.atan(Math.tan(vfov / 2) * (w / h));
    const dist = (radius / Math.sin(Math.min(vfov, hfov) / 2)) * 0.95;
    const target = new THREE.Vector3(cx, this.data.heightAt(cx, cz) - 40, cz);
    const az = THREE.MathUtils.degToRad(58);
    const el = THREE.MathUtils.degToRad(radius > 1500 ? 60 : 50);
    const dir = new THREE.Vector3(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el));
    return { pos: target.clone().addScaledVector(dir, dist), target };
  }

  private flyTo(g: { pos: THREE.Vector3; target: THREE.Vector3 }, instant = false) {
    if (instant) {
      this.camera.position.copy(g.pos);
      this.controls.target.copy(g.target);
      this.controls.update();
      this.tween = null;
      return;
    }
    this.tween = { p0: this.camera.position.clone(), t0: this.controls.target.clone(), p1: g.pos, t1: g.target, k: 0, dur: 1.1 };
  }

  frameOverview(instant = false) {
    // frame every area's runs (the lower east side is mostly the ride-out to the village)
    const b = this.data.zones.map((z) => z.bounds);
    const x0 = Math.min(...b.map((q) => q[0]));
    const z0 = Math.min(...b.map((q) => q[1]));
    const x1 = Math.max(...b.map((q) => q[2]));
    const z1 = Math.max(...b.map((q) => q[3]));
    this.flyTo(this.goal((x0 + x1) / 2, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0) * 0.4), instant);
    this.focusGoal = 0;
  }

  frameZone(z: Zone) {
    const [x0, z0, x1, z1] = z.bounds;
    const cx = (x0 + x1) / 2;
    const cz = (z0 + z1) / 2;
    const r = Math.max(480, Math.hypot(x1 - x0, z1 - z0) / 2);
    this.flyTo(this.goal(cx, cz, r * 1.05));
    const u = this.terrainMat.uniforms;
    (u.uFocus.value as THREE.Vector3).set(cx, cz, r);
    this.focusGoal = 1;
  }

  /** Screen position of a world x/z point (px from the canvas' top-left), or null when off-screen / behind. */
  project(x: number, z: number, lift = 0): { x: number; y: number } | null {
    const v = new THREE.Vector3(x, this.data.heightAt(x, z) + lift, z).project(this.camera);
    if (v.z > 1 || v.z < -1) return null;
    return { x: ((v.x + 1) / 2) * (this.host.clientWidth || 1), y: ((1 - v.y) / 2) * (this.host.clientHeight || 1) };
  }

  /** Terrain point under a screen position. */
  groundAt(px: number, py: number): THREE.Vector3 | null {
    const w = this.host.clientWidth || 1;
    const h = this.host.clientHeight || 1;
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2((px / w) * 2 - 1, -(py / h) * 2 + 1), this.camera);
    // march the ray against the height field (cheaper and steadier than a mesh raycast)
    const o = ray.ray.origin;
    const d = ray.ray.direction;
    let t = 0;
    let prev = o.y - this.data.heightAt(o.x, o.z);
    for (let i = 0; i < 600; i++) {
      t += Math.max(4, prev * 0.5);
      const p = o.clone().addScaledVector(d, t);
      const m = this.data.meta;
      if (p.x < m.x0 - 50 || p.x > m.x0 + m.sizeX + 50 || p.z < m.z0 - 50 || p.z > m.z0 + m.sizeZ + 50) {
        if (p.y < this.data.meta.hmin) return null;
        continue;
      }
      const gap = p.y - this.data.heightAt(p.x, p.z);
      if (gap < 0) return p;
      prev = gap;
    }
    return null;
  }

  /** Nearest run line to a screen position, within maxPx. Only runs of the given zone. */
  pickRun(px: number, py: number, zone: Zone, maxPx = 14): Run | null {
    const w = this.host.clientWidth || 1;
    const h = this.host.clientHeight || 1;
    let best: Run | null = null;
    let bestD = maxPx;
    const v = new THREE.Vector3();
    for (const r of zone.list) {
      const pts = this.runSamples.get(r)!;
      let prev: { x: number; y: number } | null = null;
      for (let i = 0; i < pts.length; i += 2) {
        v.copy(pts[i]).project(this.camera);
        const cur = { x: ((v.x + 1) / 2) * w, y: ((1 - v.y) / 2) * h };
        if (prev) {
          const d = segDist(px, py, prev.x, prev.y, cur.x, cur.y);
          if (d < bestD) {
            bestD = d;
            best = r;
          }
        }
        prev = cur;
      }
    }
    return best;
  }

  /** Zone whose runs pass closest to a ground point (within 350 m). */
  zoneNear(p: THREE.Vector3): Zone | null {
    let best: Zone | null = null;
    let bestD = 350;
    for (const z of this.data.zones)
      for (const r of z.list)
        for (const [x, zz] of r.path) {
          const d = Math.hypot(x - p.x, zz - p.z);
          if (d < bestD) {
            bestD = d;
            best = z;
          }
        }
    return best;
  }

  /** Re-style every run line for the current hover / zone / selection. */
  restyle() {
    for (const [r, { under, over }] of this.runLines) {
      const z = this.zoneOf.get(r)!;
      const um = under.material as LineMaterial;
      const om = over.material as LineMaterial;
      const col = new THREE.Color(DIFF_COLOR[r.difficulty ?? 'black'] ?? '#1b1f33');
      if (!this.activeZone) {
        const hot = this.hoverZone === z;
        om.color.copy(hot ? col : new THREE.Color(0xffffff));
        om.opacity = hot ? 1 : 0.55;
        om.linewidth = hot ? 2.6 : 1.4;
        um.opacity = hot ? 0.95 : 0;
        um.linewidth = 5.5;
      } else if (this.activeZone === z) {
        const sel = this.selectedRun === r;
        const hot = this.hoverRun === r;
        const dim = !!this.selectedRun && !sel && !hot;
        om.color.copy(col);
        om.opacity = dim ? 0.55 : 1;
        om.linewidth = sel ? 5.5 : hot ? 4.5 : 3;
        um.color.set(0xffffff);
        um.opacity = dim ? 0.4 : 0.95;
        um.linewidth = sel ? 11 : hot ? 9 : 6.5;
        under.renderOrder = sel ? 5 : hot ? 5 : 3;
        over.renderOrder = sel ? 6 : hot ? 6 : 4;
      } else {
        om.color.set(0xffffff);
        om.opacity = 0.18;
        om.linewidth = 1.2;
        um.opacity = 0;
      }
    }
  }

  private loop = () => {
    this.clock.update();
    const dt = Math.min(0.05, this.clock.getDelta());
    if (this.tween) {
      const tw = this.tween;
      tw.k = Math.min(1, tw.k + dt / tw.dur);
      const e = tw.k < 0.5 ? 4 * tw.k ** 3 : 1 - (-2 * tw.k + 2) ** 3 / 2;
      this.camera.position.lerpVectors(tw.p0, tw.p1, e);
      this.controls.target.lerpVectors(tw.t0, tw.t1, e);
      if (tw.k >= 1) this.tween = null;
    }
    // keep the orbit point over the mountain
    const t = this.controls.target;
    const m = this.data.meta;
    t.x = THREE.MathUtils.clamp(t.x, m.x0 + m.sizeX * 0.1, m.x0 + m.sizeX * 0.9);
    t.z = THREE.MathUtils.clamp(t.z, m.z0 + m.sizeZ * 0.1, m.z0 + m.sizeZ * 0.9);
    this.controls.update();
    this.focusAmt += (this.focusGoal - this.focusAmt) * Math.min(1, dt * 4);
    this.terrainMat.uniforms.uFocusAmt.value = this.focusAmt;
    this.renderer.render(this.scene, this.camera);
    this.onFrame();
    this.raf = requestAnimationFrame(this.loop);
  };

  dispose() {
    cancelAnimationFrame(this.raf);
    this.resize.disconnect();
    this.controls.dispose();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
      else mat?.dispose();
    });
    const u = this.terrainMat?.uniforms;
    (u?.uNormal.value as THREE.Texture | undefined)?.dispose();
    (u?.uMask.value as THREE.Texture | undefined)?.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.el.remove();
  }
}

function segDist(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax;
  const dy = by - ay;
  const l2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}
