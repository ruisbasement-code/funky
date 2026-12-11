// Procedural vegetation & rock geometry for the winter mountain map.
// All geometry is unit-scaled (scale per instance) and carries position/normal/color.
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// ---------------------------------------------------------------------------
// Deterministic helpers
// ---------------------------------------------------------------------------
function hash1(n) {
  // Integer-ish hash -> [0,1)
  let x = Math.imul((n | 0) ^ 0x9e3779b9, 0x85ebca6b);
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

function mulberry32(seed) {
  let a = (seed | 0) + 0x6d2b79f5;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash3(ix, iy, iz, seed) {
  return hash1(ix * 73856093 ^ iy * 19349663 ^ iz * 83492791 ^ seed * 2654435761);
}

const smooth = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smoothstep = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

// Smooth 3D value noise in [-1,1]
function valueNoise3(x, y, z, seed = 0) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = smooth(x - ix), fy = smooth(y - iy), fz = smooth(z - iz);
  const h = (a, b, c) => hash3(ix + a, iy + b, iz + c, seed);
  const x00 = lerp(h(0, 0, 0), h(1, 0, 0), fx);
  const x10 = lerp(h(0, 1, 0), h(1, 1, 0), fx);
  const x01 = lerp(h(0, 0, 1), h(1, 0, 1), fx);
  const x11 = lerp(h(0, 1, 1), h(1, 1, 1), fx);
  return lerp(lerp(x00, x10, fy), lerp(x01, x11, fy), fz) * 2 - 1;
}

function fbm3(x, y, z, seed = 0, octaves = 3) {
  let sum = 0, amp = 0.5, freq = 1, norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise3(x * freq, y * freq, z * freq, seed + i * 101);
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return sum / norm;
}

// ---------------------------------------------------------------------------
// Spruce / subalpine fir
// ---------------------------------------------------------------------------
const SNOW = [0.85, 0.88, 0.92];
const FOLIAGE = [0.05, 0.11, 0.07];
const FOLIAGE_DARK = [0.018, 0.04, 0.028];
const TRUNK = [0.06, 0.035, 0.022];

class MeshBuilder {
  constructor() {
    this.pos = [];
    this.nrm = [];
    this.col = [];
    this.idx = [];
    this.count = 0;
  }
  vert(p, n, c) {
    this.pos.push(p[0], p[1], p[2]);
    this.nrm.push(n[0], n[1], n[2]);
    this.col.push(c[0], c[1], c[2]);
    return this.count++;
  }
  tri(a, b, c) {
    this.idx.push(a, b, c);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }
}

function normalize3(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

function mixColor(a, b, t) {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

/**
 * Narrow-spired conifer (Engelmann spruce / subalpine fir), height 1, base at y=0.
 * @param {{lod?: number}} opts lod 0 = hero (~900 tris), lod 1 = far (~100 tris)
 */
export function createSpruceGeometry({ lod = 0 } = {}) {
  const hi = lod === 0;
  const tiers = hi ? 8 : 5;
  const seg = hi ? 14 : 6;
  // radial rings on the upper skirt; denser in the outer band, which is the part
  // left visible below the overlapping tier above
  const ringU = hi ? [0.32, 0.6, 0.8, 1.0] : [0.6, 1.0];
  const rows = ringU.length;
  const maxR = 0.115; // -> width ~0.23, height:width ~4.3
  const bottomY = 0.07; // bare trunk below
  const mb = new MeshBuilder();

  // --- trunk (mostly hidden; visible at the base) ---
  const trunkSeg = hi ? 6 : 4;
  const trunkTop = 0.45;
  const tr0 = 0.016, tr1 = 0.008;
  const tBase = mb.count;
  for (let i = 0; i <= trunkSeg; i++) {
    const a = (i / trunkSeg) * Math.PI * 2;
    const c = Math.cos(a), s = Math.sin(a);
    mb.vert([c * tr0, -0.02, s * tr0], [c, 0, s], TRUNK);
    mb.vert([c * tr1, trunkTop, s * tr1], [c, 0.1, s], mixColor(TRUNK, [0.03, 0.02, 0.014], 0.6));
  }
  for (let i = 0; i < trunkSeg; i++) {
    const a = tBase + i * 2, b = a + 1, c = a + 2, d = a + 3;
    mb.tri(a, b, c);
    mb.tri(b, d, c);
  }

  // --- foliage tiers ---
  // Tier base heights distributed with slightly tighter spacing toward the top.
  const span = 1 - bottomY;
  for (let t = 0; t < tiers; t++) {
    const f0 = t / tiers;
    const f1 = (t + 1) / tiers;
    // ease spacing so upper tiers are a bit shorter
    const yBase = bottomY + span * (1 - Math.pow(1 - f0, 1.15));
    const yNext = bottomY + span * (1 - Math.pow(1 - f1, 1.15));
    const isTop = t === tiers - 1;
    // overlapping tiers: apex of this tier goes well above the next tier's base
    const yTop = isTop ? 1.0 : Math.min(1.0, yNext + (yNext - yBase) * 0.95);
    const h = yTop - yBase;
    // spire profile: radius as function of base height (narrow, slightly convex)
    const hn = (yBase - bottomY) / span;
    let R = maxR * Math.pow(1 - hn, 0.85) * (0.92 + 0.16 * hash1(t * 17 + 3));
    if (isTop) R = Math.max(R, maxR * 0.22);
    const rot = hash1(t * 31 + 7) * Math.PI * 2;
    const droop = h * (0.18 + 0.08 * hash1(t * 13 + 1));

    // per-segment rim jitter (deterministic), smoothed between neighbours
    const jr = [], jy = [];
    for (let s = 0; s < seg; s++) {
      const lobe = hi ? (s % 2 ? -0.12 : 0.1) : 0;
      jr.push((hash1(t * 977 + s * 31 + 11) - 0.5) * 0.42 + lobe);
      jy.push((hash1(t * 577 + s * 17 + 5) - 0.5) * 0.4);
    }
    const jitterR = (s) => {
      const p = (s - 1 + seg) % seg, n = (s + 1) % seg;
      return 1 + 0.5 * jr[s] + 0.25 * (jr[p] + jr[n]);
    };
    const jitterY = (s) => jy[s] * h * 0.25;

    // Sphere-ish normal center on the axis, below the tier: soft lighting.
    const nCenterY = yBase - h * 0.35;
    const foliageNormal = (x, y, z, upBias) => {
      const n = normalize3([x, (y - nCenterY) * 0.9, z]);
      return normalize3([n[0], n[1] + upBias, n[2]]);
    };

    const colorFor = (n, u, y, x, z, under) => {
      // darker deep inside the skirt (small u), brighter toward branch tips
      let c = mixColor(FOLIAGE_DARK, FOLIAGE, under ? 0.15 : smoothstep(0.3, 0.95, u));
      // subtle per-vertex hue/brightness variation
      const v = 0.88 + 0.24 * (valueNoise3(x * 40, y * 40, z * 40, 3) * 0.5 + 0.5);
      c = [c[0] * v, c[1] * (v * 0.97 + 0.03), c[2] * v];
      if (!under) {
        // patchy snow lying on the upward-facing shelves; branch tips stay greener
        const patch = valueNoise3(x * 30 + t * 3.1, y * 30, z * 30, 9);
        let snow;
        if (hi) {
          snow = smoothstep(-0.1, 0.2, patch) * smoothstep(0.5, 0.8, n[1]);
          snow *= 1 - 0.8 * smoothstep(0.82, 1.0, u);
        } else {
          // far LOD: few vertices, so use an even average coverage instead of patches
          snow = (u < 0.7 ? 0.45 : 0.04) * smoothstep(0.4, 0.8, n[1]) + 0.08 * patch;
        }
        c = mixColor(c, SNOW, clamp01(snow * 0.95));
      }
      return c;
    };

    // Upper surface: apex fan + radial rows
    const apex = [0, yTop, 0];
    const apexN = [0, 1, 0];
    const apexIdx = mb.vert(apex, apexN, colorFor([0, 1, 0], 0, yTop, 0, 0, false));
    const ringStart = [];
    let rimPts = [];
    for (let r = 1; r <= rows; r++) {
      const u = ringU[r - 1];
      ringStart.push(mb.count);
      for (let s = 0; s < seg; s++) {
        const a = rot + (s / seg) * Math.PI * 2;
        const jR = lerp(1, jitterR(s), u);
        const rad = R * u * jR;
        // profile: convex toward the rim (drooping branches)
        let y = yTop - (h - droop) * (0.55 * u + 0.45 * u * u) - droop * Math.pow(u, 3);
        y += jitterY(s) * u * u;
        const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
        const n = foliageNormal(x, y, z, 0.25 * (1 - u));
        const p = [x, y, z];
        mb.vert(p, n, colorFor(n, u, y, x, z, false));
        if (r === rows) rimPts.push(p);
      }
    }
    // apex fan
    for (let s = 0; s < seg; s++) {
      const a = ringStart[0] + s, b = ringStart[0] + ((s + 1) % seg);
      mb.tri(apexIdx, b, a);
    }
    // rows
    for (let r = 0; r < rows - 1; r++) {
      const r0 = ringStart[r], r1 = ringStart[r + 1];
      for (let s = 0; s < seg; s++) {
        const s1 = (s + 1) % seg;
        mb.tri(r0 + s, r0 + s1, r1 + s);
        mb.tri(r0 + s1, r1 + s1, r1 + s);
      }
    }

    // Underside: close the skirt back to the trunk so it is never see-through.
    const underY = yBase + h * 0.32;
    const underIdx = mb.vert([0, underY, 0], [0, -1, 0], FOLIAGE_DARK);
    const rimUnder = mb.count;
    for (let s = 0; s < seg; s++) {
      const p = rimPts[s];
      const n = normalize3([p[0] * 4, -0.6, p[2] * 4]);
      const c = mixColor(FOLIAGE_DARK, FOLIAGE, 0.35);
      mb.vert(p, n, c);
    }
    for (let s = 0; s < seg; s++) {
      const s1 = (s + 1) % seg;
      mb.tri(underIdx, rimUnder + s, rimUnder + s1);
    }
  }

  const g = mb.build();
  g.name = `spruce_lod${lod}`;
  return g;
}

// ---------------------------------------------------------------------------
// Rocks / boulders
// ---------------------------------------------------------------------------
const ROCK = [0.18, 0.17, 0.16];

/**
 * Weathered boulder ~1 unit across, ~0.6 tall, bottom flattened and resting at y=0.
 * @param {{seed?: number, detail?: number}} opts
 */
export function createRockGeometry({ seed = 1, detail = 3 } = {}) {
  const rand = mulberry32(seed * 7919 + 13);
  let g = new THREE.IcosahedronGeometry(1, detail);
  g.deleteAttribute('normal');
  g.deleteAttribute('uv');
  g = mergeVertices(g, 1e-5);

  const pos = g.attributes.position;
  const nSeed = (seed * 131) | 0;
  const off = [rand() * 100, rand() * 100, rand() * 100];

  // Random cutting planes (biased horizontal-ish so rocks look stratified/blocky)
  const cuts = [];
  const nCuts = 2 + Math.floor(rand() * 3);
  for (let i = 0; i < nCuts; i++) {
    const theta = rand() * Math.PI * 2;
    const elev = (rand() * 2 - 1) * 0.9; // sin of elevation
    const ce = Math.sqrt(1 - elev * elev);
    cuts.push({
      n: [Math.cos(theta) * ce, elev, Math.sin(theta) * ce],
      d: 0.55 + rand() * 0.25,
    });
  }
  // Non-uniform overall proportions per seed
  const sx = 0.85 + rand() * 0.35;
  const sz = 0.75 + rand() * 0.3;

  const disp = new Float32Array(pos.count);
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    // low-frequency smooth displacement
    const n1 = fbm3(v.x * 1.1 + off[0], v.y * 1.1 + off[1], v.z * 1.1 + off[2], nSeed, 3);
    const n2 = valueNoise3(v.x * 2.6 + off[1], v.y * 2.6 + off[2], v.z * 2.6 + off[0], nSeed + 7);
    const k = 1 + 0.28 * n1 + 0.06 * n2;
    disp[i] = n1;
    v.multiplyScalar(k);
    // planar cuts with a soft knee (faceted but smooth edges)
    for (const c of cuts) {
      const dist = v.x * c.n[0] + v.y * c.n[1] + v.z * c.n[2];
      const over = dist - c.d;
      if (over > -0.08) {
        // soft clamp: smooth-min between plane and surface
        const kk = 0.08;
        const sm = over > kk ? over : ((over + kk) * (over + kk)) / (4 * kk);
        v.x -= c.n[0] * sm * 0.92;
        v.y -= c.n[1] * sm * 0.92;
        v.z -= c.n[2] * sm * 0.92;
      }
    }
    v.x *= sx;
    v.z *= sz;
    pos.setXYZ(i, v.x, v.y, v.z);
  }

  // Flatten bottom
  let minY = Infinity;
  const floorY = -0.35;
  for (let i = 0; i < pos.count; i++) {
    let y = pos.getY(i);
    if (y < floorY) y = floorY + (y - floorY) * 0.08;
    pos.setY(i, y);
    minY = Math.min(minY, y);
  }
  // Normalize: ~1 unit across, height squashed to ~0.6, bottom at y=0
  g.computeBoundingBox();
  const bb = g.boundingBox;
  const across = Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z);
  const s = 1 / across;
  const cx = (bb.max.x + bb.min.x) / 2, cz = (bb.max.z + bb.min.z) / 2;
  const heightScale = 0.6 / ((bb.max.y - bb.min.y) * s);
  for (let i = 0; i < pos.count; i++) {
    pos.setXYZ(
      i,
      (pos.getX(i) - cx) * s,
      (pos.getY(i) - minY) * s * heightScale,
      (pos.getZ(i) - cz) * s
    );
  }
  pos.needsUpdate = true;
  g.computeVertexNormals();

  // Colors
  const nrm = g.attributes.normal;
  const colors = new Float32Array(pos.count * 3);
  const tint = (rand() - 0.5) * 0.04; // per-rock warm/cool shift
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const ny = nrm.getY(i);
    const var1 = fbm3(x * 3 + off[2], y * 3, z * 3, nSeed + 21, 3);
    const var2 = valueNoise3(x * 9, y * 9, z * 9, nSeed + 33);
    // crevices (inward displacement) darker, strata banding subtle
    const cav = 0.82 + 0.18 * clamp01(0.5 + disp[i] * 1.5);
    const band = 1 + 0.05 * Math.sin(y * 22 + var1 * 3);
    const b = (0.88 + 0.2 * var1 + 0.06 * var2) * cav * band;
    let r = ROCK[0] * b * (1 + tint), gg = ROCK[1] * b, bl = ROCK[2] * b * (1 - tint);
    // darker / damp near the ground
    const ground = 0.75 + 0.25 * smoothstep(0.0, 0.12, y);
    r *= ground; gg *= ground; bl *= ground;
    // snow cap
    const snow = smoothstep(0.68, 0.9, ny + var1 * 0.2 + var2 * 0.06) * smoothstep(0.05, 0.2, y);
    colors[i * 3] = lerp(r, SNOW[0], snow);
    colors[i * 3 + 1] = lerp(gg, SNOW[1], snow);
    colors[i * 3 + 2] = lerp(bl, SNOW[2], snow);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.computeBoundingBox();
  g.computeBoundingSphere();
  g.name = `rock_${seed}`;
  return g;
}

// ---------------------------------------------------------------------------
// Materials
// ---------------------------------------------------------------------------
export function createSpruceMaterial() {
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.85,
    metalness: 0,
  });
  const uniforms = { uTime: { value: 0 } };
  mat.userData.uniforms = uniforms;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        {
          #ifdef USE_INSTANCING
            vec3 instPos = instanceMatrix[3].xyz;
          #else
            vec3 instPos = vec3(0.0);
          #endif
          float hY = max(position.y, 0.0);
          float sway = hY * hY;
          float ph = uTime * 1.1 + instPos.x * 0.37 + instPos.z * 0.23;
          // ~0.0035 unit at the tip => ~5 cm on a 15 m tree
          transformed.x += sway * (sin(ph) * 0.0025 + sin(ph * 2.3 + 1.7) * 0.001);
          transformed.z += sway * (sin(ph * 0.83 + 0.6) * 0.002 + sin(ph * 3.1) * 0.0007);
        }`
      );
  };
  mat.customProgramCacheKey = () => 'spruce-wind-v1';
  return mat;
}

export function createRockMaterial() {
  return new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.9,
    metalness: 0,
  });
}
