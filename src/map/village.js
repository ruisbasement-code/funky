import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Teton Village and the on-mountain lodges, from OpenStreetMap footprints baked into
 * public/map/village.json (tools/map/village.py). Same look as the lift stations: stone plinth,
 * board-and-batten timber walls, warm lit windows, dark steel roofs under a thick snow load.
 *
 * createVillage({ data, getHeightAt, sunDir }) -> { group, update(dt, camera), dispose() }
 */
export function createVillage({ data, getHeightAt }) {
  const group = new THREE.Group(); group.name = 'village';
  const FLOOR = 3.1, PLINTH = 1.1;

  // ---------- materials (palette shared with src/lifts/materials.js) ----------
  const wallMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0, side: THREE.DoubleSide });
  wallMat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aWall; varying vec4 vWall;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWall = aWall;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec4 vWall;
float vHash(vec2 p){ p = fract(p*vec2(127.1,311.7)); p += dot(p,p+34.2); return fract(p.x*p.y); }
float vWin; float vLit;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  {
    // vWall: x = metres along the wall, y = metres above the pad, z = storeys, w = wall seed / style
    float u = vWall.x, v = vWall.y, levels = floor(vWall.z + 0.5);
    float seed = floor(vWall.w * 10.0 + 0.5); // quantised: interpolated varyings jitter in the low bits and the hash amplifies it
    float lodge = step(3.5, levels);
    vWin = 0.0; vLit = 0.0;
    if (v < ${PLINTH.toFixed(2)}) {
      // stone plinth: rough coursed blocks
      vec2 b = vec2(u*1.6 + floor(v*2.4)*0.5, v*2.4);
      float j = vHash(floor(b) + seed);
      diffuseColor.rgb = mix(vec3(0.24,0.22,0.2), vec3(0.42,0.39,0.35), j);
      float mortar = smoothstep(0.08, 0.0, min(fract(b.x), fract(b.y)));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16,0.15,0.14), mortar*0.7);
    } else {
      // board-and-batten timber, a little weathered toward the bottom
      float batten = smoothstep(0.035, 0.0, abs(fract(u/0.6)-0.5)-0.44);
      diffuseColor.rgb *= mix(1.0, 0.72, batten);
      diffuseColor.rgb *= 0.92 + 0.08*vHash(vec2(floor(u/0.6), seed));
      // windows: one band per storey
      float fl = floor((v - ${PLINTH.toFixed(2)}) / ${FLOOR.toFixed(2)});
      float fv = (v - ${PLINTH.toFixed(2)}) - fl*${FLOOR.toFixed(2)};
      float pitch = mix(3.4, 2.9, lodge), ww = mix(1.25, 1.7, lodge);
      float col = floor(u / pitch), fu = u - col*pitch;
      float inWin = step(abs(fu - pitch*0.5), ww*0.5) * step(0.75, fv) * step(fv, 2.35) * step(fl, levels - 0.5);
      float frame = inWin * (1.0 - step(abs(fu - pitch*0.5), ww*0.5 - 0.09) * step(0.84, fv) * step(fv, 2.26));
      float mull = inWin * step(abs(fu - pitch*0.5), 0.04);
      vWin = inWin * (1.0 - frame) * (1.0 - mull);
      float h = vHash(vec2(col + seed*1.37, fl + seed*0.71));
      vLit = vWin * step(0.62, h) * (0.6 + 0.4*vHash(vec2(fl, col)));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16,0.11,0.07), frame + mull);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05,0.07,0.09), vWin);
    }
  }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, 0.95, vWin);')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n  reflectedLight.directSpecular *= 0.0; // matte walls; also hides shadow-map speckle on glass')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += vec3(1.0,0.55,0.22) * vLit * 1.0 + vec3(0.10,0.15,0.22) * (vWin - vLit) * 0.9;');
  };
  wallMat.customProgramCacheKey = () => 'jh-village-walls-v6';

  const snowMat = new THREE.MeshStandardMaterial({ color: 0xf1f5fa, roughness: 0.62, metalness: 0, side: THREE.DoubleSide });
  const fasciaMat = new THREE.MeshStandardMaterial({ color: 0x2a2f34, roughness: 0.6, metalness: 0.25, side: THREE.DoubleSide });
  const timberMat = new THREE.MeshStandardMaterial({ color: 0x6a4a30, roughness: 0.82, metalness: 0, side: THREE.DoubleSide });
  const timberDarkMat = new THREE.MeshStandardMaterial({ color: 0x3e2a1c, roughness: 0.85, metalness: 0 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x7d776f, roughness: 0.95, metalness: 0 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x23272b, roughness: 0.5, metalness: 0.6 });

  const walls = [], snow = [], fascia = [], timber = [], timberDark = [], stone = [];
  const chimneys = [];
  const tmpC = new THREE.Color();

  // ---------- helpers ----------
  const quad = (arr, a, b, c, d) => arr.push(a, b, c, a, c, d); // a..d are [x,y,z]
  function geoFromTris(tris) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(tris.flat(), 3));
    g.computeVertexNormals(); return g;
  }
  function box(list, w, h, d, x, y, z, ry = 0) {
    const g = new THREE.BoxGeometry(w, h, d); g.rotateY(ry); g.translate(x, y, z); list.push(g.toNonIndexed());
  }

  // ---------- buildings ----------
  const wallPos = [], wallCol = [], wallAttr = [];
  let seed = 0;
  for (const b of data.buildings) {
    seed = (seed + 0.618034) % 1;
    let p = b.p.map(([x, z]) => new THREE.Vector2(x, z));
    if (THREE.ShapeUtils.isClockWise(p)) p = p.reverse();
    const base = b.base, eave = base + PLINTH + b.levels * FLOOR + 0.3, foot = base - 4;
    // wall tint: timber shades, some painted/stained a bit darker or lighter; a few stone-clad lodges
    const tone = b.kind === 'lodge' ? 0.9 + seed * 0.2 : 0.8 + seed * 0.35;
    tmpC.setHex(0x6a4a30).multiplyScalar(tone);
    if (b.kind === 'lodge' && seed > 0.7) tmpC.setHex(0x8a7f72); // stone/stucco upper walls on some hotels
    let run = 0;
    for (let i = 0; i < p.length; i++) {
      const a = p[i], c = p[(i + 1) % p.length];
      const L = a.distanceTo(c); if (L < 0.05) continue;
      const v0 = foot - base, v1 = eave - base;
      // two triangles, outward-facing for CCW footprint in x/z (y up)
      const A = [a.x, foot, a.y], B = [c.x, foot, c.y], C = [c.x, eave, c.y], D = [a.x, eave, a.y];
      const uv = [[run, v0], [run + L, v0], [run + L, v1], [run, v0], [run + L, v1], [run, v1]];
      for (const P of [A, C, B, A, D, C]) wallPos.push(...P);
      for (const k of [0, 2, 1, 0, 5, 2]) wallAttr.push(uv[k][0], uv[k][1], b.levels, seed * 10);
      for (let k = 0; k < 6; k++) wallCol.push(tmpC.r, tmpC.g, tmpC.b);
      run += L;
    }

    // roof on the oriented box (with overhang); flat roofs follow the footprint
    const [ox, oz, ux, uz, hu0, hv0] = b.obb;
    const u = new THREE.Vector2(ux, uz), v = new THREE.Vector2(-uz, ux);
    const ov = b.kind === 'cabin' ? 0.7 : 1.1;
    const hu = hu0 + ov, hv = hv0 + ov;
    const P = (su, sv, y) => [ox + u.x * su + v.x * sv, y, oz + u.y * su + v.y * sv];
    const tSnow = 0.35;
    if (b.roof === 'flat') {
      const tri = THREE.ShapeUtils.triangulateShape(p, []);
      const top = [];
      for (const [i, j, k] of tri) top.push([p[i].x, eave + tSnow, p[i].y], [p[k].x, eave + tSnow, p[k].y], [p[j].x, eave + tSnow, p[j].y]);
      snow.push(geoFromTris(top));
      // parapet band
      const band = [];
      for (let i = 0; i < p.length; i++) {
        const a = p[i], c = p[(i + 1) % p.length];
        quad(band, [a.x, eave - 0.2, a.y], [c.x, eave - 0.2, c.y], [c.x, eave + 0.55, c.y], [a.x, eave + 0.55, a.y]);
      }
      fascia.push(geoFromTris(band));
    } else {
      const pitch = b.roof === 'gable' ? (b.kind === 'cabin' ? 0.75 : 0.62) : 0.5; // rise/run
      const rh = hv * pitch;
      const ridge = b.roof === 'gable' ? hu : Math.max(0.01, hu - hv);
      const y0 = eave - ov * pitch, y1 = y0 + rh;
      const top = [], under = [], ends = [];
      // two long slopes
      for (const s of [-1, 1]) {
        const e0 = P(-hu, s * hv, y0), e1 = P(hu, s * hv, y0), r1 = P(ridge, 0, y1), r0 = P(-ridge, 0, y1);
        const lift = (q) => [q[0], q[1] + tSnow, q[2]];
        if (s > 0) quad(top, lift(e1), lift(e0), lift(r0), lift(r1)); else quad(top, lift(e0), lift(e1), lift(r1), lift(r0));
        if (s > 0) quad(under, e0, e1, r1, r0); else quad(under, e1, e0, r0, r1);
        // eave fascia
        quad(under, e0, e1, [e1[0], e1[1] + tSnow, e1[2]], [e0[0], e0[1] + tSnow, e0[2]]);
      }
      if (b.roof === 'gable') {
        for (const s of [-1, 1]) {
          const a = P(s * hu, -hv, y0), c = P(s * hu, hv, y0), r = P(s * hu, 0, y1);
          // gable triangle (timber) set back to the wall line
          const a2 = P(s * hu0, -hv0, eave - 0.01), c2 = P(s * hu0, hv0, eave - 0.01), r2 = P(s * hu0, 0, eave + (hv0) * pitch);
          ends.push(...(s > 0 ? [a2, r2, c2] : [a2, c2, r2]));
          // snow edge on the verge
          quad(under, a, r, [r[0], r[1] + tSnow, r[2]], [a[0], a[1] + tSnow, a[2]]);
          quad(under, r, c, [c[0], c[1] + tSnow, c[2]], [r[0], r[1] + tSnow, r[2]]);
        }
      } else {
        for (const s of [-1, 1]) {
          const a = P(s * hu, -hv, y0), c = P(s * hu, hv, y0), r = P(s * ridge, 0, y1);
          const lift = (q) => [q[0], q[1] + tSnow, q[2]];
          top.push(...(s > 0 ? [lift(a), lift(r), lift(c)] : [lift(a), lift(c), lift(r)]));
          under.push(...(s > 0 ? [a, c, r] : [a, r, c]));
          quad(under, a, c, [c[0], c[1] + tSnow, c[2]], [a[0], a[1] + tSnow, a[2]]);
        }
      }
      snow.push(geoFromTris(top)); fascia.push(geoFromTris(under));
      if (ends.length) timber.push(geoFromTris(ends));
      // chimney on houses and cabins (stone, with a snow cap)
      if (b.kind !== 'lodge' && seed > 0.35) {
        const cxz = P(ridge * 0.45, hv0 * 0.25, 0);
        const ch = y1 - hv0 * 0.25 * pitch + 1.6;
        box(stone, 0.9, ch - y0 + 0.5, 0.9, cxz[0], (ch + y0) / 2, cxz[2]);
        box(snow, 1.05, 0.25, 1.05, cxz[0], ch + 0.25, cxz[2]);
        chimneys.push(new THREE.Vector3(cxz[0], ch + 0.5, cxz[2]));
      }
    }

    // timber deck on the on-mountain lodges (Corbet's Cabin, the Gondola summit, Casper, Solitude)
    if (b.mountain && b.kind !== 'cabin' || b.name === "Corbet's Cabin") {
      const dw = hu0 + 4.5, dd = hv0 + 4.5, ry = -Math.atan2(uz, ux);
      const dy = base + 0.45;
      box(timber, dw * 2, 0.3, dd * 2, ox, dy, oz, ry);
      for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const q = P(su * (dw - 0.3), sv * (dd - 0.3), 0); const g = getHeightAt(q[0], q[2]);
        const hgt = Math.max(0.6, dy - g + 0.2); box(timberDark, 0.35, hgt, 0.35, q[0], dy - hgt / 2, q[2]);
      }
      // railing
      for (const sv of [-1, 1]) { const q = P(0, sv * dd, 0); box(timberDark, dw * 2, 0.12, 0.12, q[0], dy + 1.05, q[2], ry); }
      for (const su of [-1, 1]) { const q = P(su * dw, 0, 0); box(timberDark, 0.12, 0.12, dd * 2, q[0], dy + 1.05, q[2], ry); }
      for (let k = -6; k <= 6; k++) for (const sv of [-1, 1]) { const q = P((k / 6) * dw, sv * dd, 0); box(timberDark, 0.1, 1.0, 0.1, q[0], dy + 0.55, q[2]); }
      // picnic tables on the deck's downhill side
      for (let k = -2; k <= 2; k++) {
        const q = P((k / 2.5) * (dw - 2), (dd - 2.2), 0);
        box(timber, 2.0, 0.08, 0.8, q[0], dy + 0.9, q[2], ry);
        for (const s of [-1, 1]) { const q2 = P((k / 2.5) * (dw - 2), dd - 2.2 + s * 0.7, 0); box(timber, 2.0, 0.06, 0.3, q2[0], dy + 0.55, q2[2], ry); }
      }
    }
  }

  const wg = new THREE.BufferGeometry();
  wg.setAttribute('position', new THREE.Float32BufferAttribute(wallPos, 3));
  wg.setAttribute('color', new THREE.Float32BufferAttribute(wallCol, 3));
  wg.setAttribute('aWall', new THREE.Float32BufferAttribute(wallAttr, 4));
  wg.computeVertexNormals();
  const add = (geo, mat, name) => {
    if (!geo) return null;
    const m = new THREE.Mesh(geo, mat); m.name = name; m.castShadow = true; m.receiveShadow = true; group.add(m); return m;
  };
  const merge = (list) => (list.length ? mergeGeometries(list.map((g) => { g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; }), false) : null);
  add(wg, wallMat, 'village-walls');
  add(merge(snow), snowMat, 'village-roof-snow');
  add(merge(fascia), fasciaMat, 'village-roof');
  add(merge(timber), timberMat, 'village-timber');
  add(merge(timberDark), timberDarkMat, 'village-timber-dark');
  add(merge(stone), stoneMat, 'village-stone');

  // ---------- street lamps: instanced posts + warm glow sprites ----------
  const lamps = data.lamps || [];
  const postGeo = new THREE.CylinderGeometry(0.07, 0.1, 4.2, 6); postGeo.translate(0, 2.1, 0);
  const headGeo = new THREE.BoxGeometry(0.42, 0.5, 0.42); headGeo.translate(0, 4.35, 0);
  const posts = new THREE.InstancedMesh(postGeo, steelMat, lamps.length);
  const heads = new THREE.InstancedMesh(headGeo, new THREE.MeshStandardMaterial({ color: 0x1b1d20, emissive: 0xffb36b, emissiveIntensity: 1.4, roughness: 0.5 }), lamps.length);
  const m4 = new THREE.Matrix4();
  const glowPos = new Float32Array(lamps.length * 3);
  lamps.forEach(([x, z], i) => {
    const y = getHeightAt(x, z) - 0.1; m4.makeTranslation(x, y, z); posts.setMatrixAt(i, m4); heads.setMatrixAt(i, m4);
    glowPos.set([x, y + 4.3, z], i * 3);
  });
  posts.castShadow = true; posts.computeBoundingSphere(); heads.computeBoundingSphere();
  posts.name = 'village-lamps'; group.add(posts, heads);
  const glowTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,214,160,1)'); r.addColorStop(0.25, 'rgba(255,170,90,0.45)'); r.addColorStop(1, 'rgba(255,150,60,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const glowGeo = new THREE.BufferGeometry(); glowGeo.setAttribute('position', new THREE.BufferAttribute(glowPos, 3));
  const glow = new THREE.Points(glowGeo, new THREE.PointsMaterial({ map: glowTex, size: 3.2, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55 }));
  glow.name = 'village-lamp-glow'; group.add(glow);

  // ---------- chimney smoke: slow soft puffs ----------
  const PUFFS = 6, smokeN = chimneys.length * PUFFS;
  const smokePos = new Float32Array(smokeN * 3), smokeAge = new Float32Array(smokeN);
  for (let i = 0; i < smokeN; i++) smokeAge[i] = (i % PUFFS) / PUFFS + Math.random() * 0.1;
  const smokeTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(235,238,242,0.55)'); r.addColorStop(0.6, 'rgba(225,230,236,0.22)'); r.addColorStop(1, 'rgba(220,225,232,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const smokeGeo = new THREE.BufferGeometry(); smokeGeo.setAttribute('position', new THREE.BufferAttribute(smokePos, 3));
  const smoke = new THREE.Points(smokeGeo, new THREE.PointsMaterial({ map: smokeTex, size: 4.5, sizeAttenuation: true, transparent: true, depthWrite: false, opacity: 0.5 }));
  smoke.name = 'village-smoke'; smoke.frustumCulled = false; group.add(smoke);
  const wind = new THREE.Vector3(1.0, 0, 0.35);
  function update(dt) {
    for (let c = 0; c < chimneys.length; c++) {
      const o = chimneys[c];
      for (let k = 0; k < PUFFS; k++) {
        const i = c * PUFFS + k; let a = smokeAge[i] + dt / 9; if (a > 1) a -= 1; smokeAge[i] = a;
        smokePos[i * 3] = o.x + wind.x * a * 7 + Math.sin(a * 6 + c) * 0.4;
        smokePos[i * 3 + 1] = o.y + a * 7;
        smokePos[i * 3 + 2] = o.z + wind.z * a * 7;
      }
    }
    smokeGeo.attributes.position.needsUpdate = true;
  }

  function dispose() {
    group.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    glowTex.dispose(); smokeTex.dispose();
  }
  return { group, update, dispose, count: data.buildings.length };
}
