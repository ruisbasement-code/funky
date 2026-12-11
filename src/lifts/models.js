import * as THREE from 'three';
import { Parts, compose } from './parts.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
/** open gable roof (two slabs, no end caps) with a snow layer; y = eave height at the wall line */
function roof(P, M, W, rh, L, x, y, z, ov = 1.2, ry = 0, t = 0.35) {
  const half = W / 2, ang = Math.atan2(rh, half), run = half + ov, len = run / Math.cos(ang);
  P.push(compose(x, y, z, 0, ry, 0));
  for (const s of [-1, 1]) {
    const cx = s * run / 2, cy = rh - (run / 2) * Math.tan(ang);
    P.box(M.roof, len, t, L + ov * 2, cx, cy, 0, 0, 0, -s * ang);
    P.box(M.snow, len - 0.1, t * 0.9, L + ov * 2 - 0.3, cx + s * Math.sin(ang) * t * 0.85, cy + Math.cos(ang) * t * 0.85, 0, 0, 0, -s * ang);
  }
  P.box(M.snow, 0.5, 0.35, L + ov * 2 - 0.3, 0, rh + t * 0.9, 0, 0, 0, Math.PI / 4);
  P.pop();
}

/** local frame: +z = forward, +y = up, +x = up × forward */
export function frameMatrix(origin, forward) {
  const f = forward.clone().setY(0).normalize(); const x = new THREE.Vector3().crossVectors(UP, f);
  return new THREE.Matrix4().makeBasis(x, UP, f).setPosition(origin);
}

// =====================================================================================
// Towers
// =====================================================================================

/** Monopole tower for chairlifts / gondola. H = rope height above base. */
export function chairTower(P, M, t, opt) {
  const { gauge, big = false, number = 1 } = opt;
  const H = t.height, half = gauge / 2;
  const rope = H;                            // rope sits on the sheaves
  const rw = big ? 0.25 : 0.2;               // sheave radius
  const armY = rope - rw * 2 - 0.42;         // crossarm centre height
  const rB = big ? 0.52 : 0.42, rT = big ? 0.4 : 0.32;
  const depth = Math.max(1.2, t.base.y - t.lowGround + 1.2);
  // footing (deep so it never floats on a slope)
  P.cyl(M.concrete, 0.78, 0.78 + (depth + 0.35) * 0.18, depth + 0.35, 0, 0.35 - (depth + 0.35) / 2, 0, 0, Math.PI / 4, 0, 4);
  P.cyl(M.darkSteel, rB + 0.2, rB + 0.2, 0.08, 0, 0.39, 0, 0, 0, 0, 16);
  for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; P.cyl(M.darkSteel, 0.035, 0.035, 0.14, Math.cos(a) * (rB + 0.12), 0.48, Math.sin(a) * (rB + 0.12), 0, 0, 0, 6); }
  // tapered pole with splice flanges
  const poleTop = armY - 0.15;
  P.cyl(M.towerPaint, rT, rB, poleTop - 0.43, 0, (poleTop + 0.43) / 2, 0, 0, 0, 0, 16);
  if (poleTop > 9) P.cyl(M.towerPaint, rB * 0.88 + 0.05, rB * 0.88 + 0.05, 0.07, 0, poleTop * 0.45, 0, 0, 0, 0, 16);
  // head: cap + crossarm + braces
  P.box(M.towerPaint, rT * 2.1, 0.95, rT * 2.1, 0, armY - 0.25, 0);
  const armL = gauge + 1.1;
  P.box(M.towerPaint, armL, 0.46, 0.38, 0, armY, 0);
  P.box(M.snow, armL - 0.05, 0.07, 0.3, 0, armY + 0.265, 0);
  for (const s of [-1, 1]) {
    P.member(M.towerPaint, V(0, armY - 1.7, 0), V(s * half * 0.62, armY - 0.2, 0), 0.16, 0.16);
  }
  // lightning spike
  P.cyl(M.darkSteel, 0.02, 0.03, 1.3, 0, armY + 0.85, 0, 0, 0, 0, 6);
  // catwalk + railing on the downhill side
  const cz = -0.75;
  P.box(M.galv, armL - 0.3, 0.05, 0.75, 0, armY - 0.3, cz);
  P.box(M.snow, armL - 0.4, 0.05, 0.62, 0, armY - 0.25, cz);
  const rx = (armL - 0.4) / 2;
  P.tube(M.yellow, V(-rx, armY + 0.75, cz - 0.36), V(rx, armY + 0.75, cz - 0.36), 0.03, 6);
  P.tube(M.yellow, V(-rx, armY + 0.25, cz - 0.36), V(rx, armY + 0.25, cz - 0.36), 0.025, 6);
  for (let k = 0; k <= 4; k++) { const x = -rx + (2 * rx * k) / 4; P.tube(M.yellow, V(x, armY - 0.3, cz - 0.36), V(x, armY + 0.78, cz - 0.36), 0.025, 6); }
  // ladder up the pole
  const lz = -(rB + 0.28);
  P.box(M.galv, 0.04, poleTop - 1.6, 0.05, -0.2, (poleTop + 1.6) / 2, lz);
  P.box(M.galv, 0.04, poleTop - 1.6, 0.05, 0.2, (poleTop + 1.6) / 2, lz);
  for (let y = 1.8; y < poleTop; y += 0.32) P.box(M.galv, 0.4, 0.03, 0.03, 0, y, lz);
  for (let y = 2.5; y < poleTop; y += 2.5) P.box(M.galv, 0.05, 0.05, Math.abs(lz) - rT * 0.8, 0, y, lz / 2 - 0.05);
  // tower number plate
  P.box(M.yellow, 0.42, 0.32, 0.02, 0, 3.4, rB - 0.02 + 0.03);
  // sheave trains (both rope sides); more wheels where the rope bends more
  const nW = THREE.MathUtils.clamp(Math.round(4 + Math.abs(t.bend) * 60), 4, big ? 12 : 10) & ~1;
  const sp = rw * 2.35;
  for (const s of [-1, 1]) {
    const x = s * half;
    P.box(M.towerPaint, 0.3, 0.5, 0.3, x, armY + 0.12, 0); // hanger link
    P.push(compose(x, rope - rw - 0.02, 0, -t.pitch, 0, 0));
    const len = nW * sp;
    P.box(M.darkSteel, 0.14, 0.2, len * 0.98, 0, -rw - 0.17, 0);
    P.box(M.darkSteel, 0.03, rw * 1.5, len * 0.9, -0.1, 0, 0);
    P.box(M.darkSteel, 0.03, rw * 1.5, len * 0.9, 0.1, 0, 0);
    for (let k = 0; k < nW; k++) {
      const z = (k - (nW - 1) / 2) * sp;
      P.cyl(M.rubber, rw, rw, 0.07, 0, 0, z, 0, 0, Math.PI / 2, 14);
      P.cyl(M.sheave, rw * 0.72, rw * 0.72, 0.11, 0, 0, z, 0, 0, Math.PI / 2, 10);
    }
    // rope catcher
    P.box(M.yellow, 0.05, 0.3, 0.35, 0.22, 0.05, len / 2 + 0.05);
    P.pop();
  }
  return number;
}

/** Lattice steel tower for the aerial tram. */
export function tramTower(P, M, t, opt) {
  const { gauge } = opt; const H = t.height; const half = gauge / 2;
  const headH = 3.2, legTop = H - headH - 0.6;
  const bx = Math.max(8, H * 0.28), bz = Math.max(6, H * 0.2), tx = 7.5, tz = 3.6;
  const depth = Math.max(1.5, t.base.y - t.lowGround + 1.5);
  const leg = (sx, sz, y) => { const u = y / legTop; return V(sx * THREE.MathUtils.lerp(bx, tx, u) / 2, y, sz * THREE.MathUtils.lerp(bz, tz, u) / 2); };
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const b = leg(sx, sz, 0);
    P.box(M.concrete, 2.4, depth + 0.6, 2.4, b.x, 0.6 - (depth + 0.6) / 2, b.z);
    P.member(M.towerPaint, leg(sx, sz, 0.6), leg(sx, sz, legTop), 0.55);
  }
  const panels = Math.max(3, Math.round(legTop / 7));
  for (let i = 0; i <= panels; i++) {
    const y0 = 0.6 + ((legTop - 0.6) * i) / panels, y1 = 0.6 + ((legTop - 0.6) * (i + 1)) / panels;
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let c = 0; c < 4; c++) {
      const [ax, az] = corners[c], [bx2, bz2] = corners[(c + 1) % 4];
      if (i > 0) P.member(M.towerPaint, leg(ax, az, y0), leg(bx2, bz2, y0), 0.26);
      if (i < panels) {
        P.member(M.towerPaint, leg(ax, az, y0), leg(bx2, bz2, y1), 0.2);
        P.member(M.towerPaint, leg(bx2, bz2, y0), leg(ax, az, y1), 0.2);
      }
    }
  }
  // head truss across the line
  const W = gauge + 6, yb = legTop, yt = legTop + headH;
  for (const y of [yb, yt]) for (const z of [-tz / 2, tz / 2]) P.member(M.towerPaint, V(-W / 2, y, z), V(W / 2, y, z), 0.42);
  const nH = 8;
  for (let k = 0; k <= nH; k++) {
    const x = -W / 2 + (W * k) / nH;
    for (const z of [-tz / 2, tz / 2]) P.member(M.towerPaint, V(x, yb, z), V(x, yt, z), 0.22);
    P.member(M.towerPaint, V(x, yt, -tz / 2), V(x, yt, tz / 2), 0.2);
    P.member(M.towerPaint, V(x, yb, -tz / 2), V(x, yb, tz / 2), 0.2);
    if (k < nH) for (const z of [-tz / 2, tz / 2]) P.member(M.towerPaint, V(x, (k % 2 ? yb : yt), z), V(x + W / nH, (k % 2 ? yt : yb), z), 0.16);
  }
  // deck + railing on top, snow on deck
  P.box(M.galv, W, 0.08, tz + 1.2, 0, yt + 0.25, 0);
  P.box(M.snow, W - 0.3, 0.12, tz + 0.8, 0, yt + 0.35, 0);
  for (const z of [-(tz + 1.2) / 2, (tz + 1.2) / 2]) {
    P.tube(M.yellow, V(-W / 2, yt + 1.3, z), V(W / 2, yt + 1.3, z), 0.04, 6);
    for (let k = 0; k <= 10; k++) P.tube(M.yellow, V(-W / 2 + (W * k) / 10, yt + 0.3, z), V(-W / 2 + (W * k) / 10, yt + 1.3, z), 0.03, 6);
  }
  // track rope saddles (curved shoes, pitched with the rope) + haul rope sheaves
  for (const s of [-1, 1]) {
    P.push(compose(s * half, H, 0, -t.pitch, 0, 0));
    for (const o of [-0.45, 0.45]) {
      P.rbox(M.darkSteel, 0.34, 0.7, 7.5, 0.12, o, -0.4, 0);
      P.box(M.galv, 0.5, 0.12, 7.2, o, -0.02, 0);
    }
    P.box(M.towerPaint, 1.8, 0.6, 2.2, 0, -1.05, 0);
    for (const z of [-2.6, 2.6]) P.cyl(M.sheave, 0.45, 0.45, 0.16, 0, -1.4, z, 0, 0, Math.PI / 2, 16);
    P.pop();
    P.member(M.towerPaint, V(s * half, yt + 0.3, 0), V(s * half, H - 1.4, 0), 0.6, 1.6);
  }
  // ladder up one leg face
  const a = leg(-1, -1, 0.6), b = leg(-1, -1, legTop);
  P.member(M.galv, a.clone().add(V(0.9, 0, -0.35)), b.clone().add(V(0.9, 0, -0.35)), 0.08);
  P.member(M.galv, a.clone().add(V(1.5, 0, -0.35)), b.clone().add(V(1.5, 0, -0.35)), 0.08);
}

// =====================================================================================
// Carriers (built at the rope: y=0 is the haul rope, +z = travel direction)
// =====================================================================================

export function chairGeometry(M, { seats = 4, color = 0x1d2c44, detach = true, lod = 0 }) {
  const P = new Parts(); const W = seats === 4 ? 2.2 : 1.18; const hw = W / 2;
  const seatM = M.seat(color);
  const frame = M.galv;
  if (lod === 1) {
    P.box(M.darkSteel, 0.2, 0.3, 0.5, 0, -0.1, 0);
    P.box(frame, 0.08, 2.2, 0.08, 0, -1.2, -0.25);
    P.box(seatM, W, 0.12, 0.5, 0, -2.66, -0.17);
    P.box(seatM, W, 0.5, 0.1, 0, -2.38, -0.46);
    P.box(frame, W, 0.06, 0.06, 0, -2.2, 0.35);
    return P.buildGeometry();
  }
  // grip (detachable grips have rollers on top)
  P.rbox(M.darkSteel, 0.2, 0.32, 0.62, 0.05, 0, -0.06, 0);
  if (detach) { for (const z of [-0.2, 0.2]) P.cyl(M.rubber, 0.08, 0.08, 0.08, 0.16, 0.1, z, 0, 0, Math.PI / 2, 10); P.box(M.darkSteel, 0.14, 0.12, 0.7, 0, 0.16, 0); }
  // hanger arm sweeping back over the chair
  P.curve(frame, [V(0, -0.2, 0), V(0, -0.8, -0.05), V(0, -1.7, -0.35), V(0, -2.1, -0.52), V(0, -2.18, -0.54)], 0.055, 18, 8);
  // top crossbar + back frame + side frames
  P.tube(frame, V(-hw, -2.18, -0.54), V(hw, -2.18, -0.54), 0.045, 8);
  for (const s of [-1, 1]) {
    const x = s * hw;
    P.curve(frame, [V(x, -2.18, -0.54), V(x, -2.5, -0.5), V(x, -2.72, -0.4), V(x, -2.76, -0.1), V(x, -2.74, 0.12)], 0.035, 10, 6);
    // armrest
    P.tube(frame, V(x, -2.45, -0.48), V(x, -2.45, 0.08), 0.025, 6);
    P.tube(frame, V(x, -2.45, 0.08), V(x, -2.74, 0.1), 0.025, 6);
  }
  P.tube(frame, V(-hw, -2.76, -0.1), V(hw, -2.76, -0.1), 0.035, 8);
  P.tube(frame, V(-hw, -2.74, 0.12), V(hw, -2.74, 0.12), 0.03, 8);
  // padded seat & back cushions per seat
  const sw = W / seats;
  for (let i = 0; i < seats; i++) {
    const x = -hw + sw * (i + 0.5);
    if (detach) {
      P.rbox(seatM, sw - 0.05, 0.12, 0.5, 0.05, x, -2.65, -0.17, -0.06, 0, 0);
      P.rbox(seatM, sw - 0.06, 0.52, 0.1, 0.05, x, -2.38, -0.47, 0.2, 0, 0);
    } else {
      for (let k = 0; k < 3; k++) P.box(seatM, sw - 0.05, 0.04, 0.13, x, -2.69, -0.36 + k * 0.16);
      for (let k = 0; k < 3; k++) P.box(seatM, sw - 0.05, 0.12, 0.03, x, -2.3 - k * 0.15, -0.5 + k * 0.025, 0.15, 0, 0);
    }
  }
  // restraint bar (lowered) with footrest
  const bz = 0.38, by = -2.2;
  for (const s of [-1, 1]) P.curve(frame, [V(s * (hw + 0.05), -2.18, -0.54), V(s * (hw + 0.06), -2.05, -0.1), V(s * (hw + 0.05), by, bz)], 0.028, 8, 6);
  P.tube(frame, V(-hw - 0.05, by, bz), V(hw + 0.05, by, bz), 0.03, 8);
  for (const x of seats === 4 ? [-hw * 0.5, hw * 0.5] : [0]) {
    P.tube(frame, V(x, by, bz), V(x, -3.0, bz + 0.12), 0.025, 6);
  }
  P.tube(frame, V(-hw * 0.85, -3.0, bz + 0.12), V(hw * 0.85, -3.0, bz + 0.12), 0.035, 8);
  P.tube(frame, V(-hw * 0.85, -3.0, bz + 0.12), V(-hw * 0.85, -3.0, bz + 0.38), 0.03, 6);
  P.tube(frame, V(hw * 0.85, -3.0, bz + 0.12), V(hw * 0.85, -3.0, bz + 0.38), 0.03, 6);
  return P.buildGeometry();
}

export function gondolaGeometry(M, { lod = 0 } = {}) {
  const P = new Parts();
  const w = 1.8, d = 1.95; // x, z
  if (lod === 1) {
    P.box(M.darkSteel, 0.1, 1.2, 0.1, 0, -0.65, 0);
    P.box(M.gondolaBody, w, 1.1, d, 0, -2.9, 0);
    P.box(M.glass, w + 0.02, 0.95, d + 0.02, 0, -1.9, 0);
    P.box(M.gondolaBody, w - 0.1, 0.22, d - 0.1, 0, -1.33, 0);
    return P.buildGeometry();
  }
  P.rbox(M.darkSteel, 0.22, 0.34, 0.7, 0.05, 0, -0.06, 0);
  for (const z of [-0.22, 0.22]) P.cyl(M.rubber, 0.08, 0.08, 0.08, 0.17, 0.1, z, 0, 0, Math.PI / 2, 10);
  P.box(M.darkSteel, 0.14, 0.12, 0.8, 0, 0.17, 0);
  P.curve(M.gondolaTrim, [V(0, -0.2, 0), V(0.0, -0.6, 0.08), V(0, -1.05, 0.02), V(0, -1.2, 0)], 0.06, 10, 8);
  P.box(M.gondolaTrim, 1.1, 0.1, 0.22, 0, -1.2, 0);
  for (const s of [-1, 1]) P.tube(M.gondolaTrim, V(s * 0.5, -1.2, 0), V(s * 0.78, -1.32, 0), 0.03, 6);
  // roof
  P.rbox(M.gondolaBody, w - 0.06, 0.26, d - 0.06, 0.12, 0, -1.4, 0, 0, 0, 0, 3);
  // glass band with corner posts
  P.rbox(M.glass, w, 1.0, d, 0.22, 0, -2.0, 0, 0, 0, 0, 3);
  const px = w / 2 - 0.08, pz = d / 2 - 0.08;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) P.box(M.gondolaBody, 0.09, 1.0, 0.09, sx * (px - 0.02), -2.0, sz * (pz - 0.02), 0, Math.PI / 4, 0);
  P.box(M.gondolaBody, 0.05, 1.0, 0.04, w / 2 + 0.005, -2.0, 0); // door seam
  P.box(M.gondolaBody, 0.05, 1.0, 0.04, -w / 2 - 0.005, -2.0, 0);
  // trim stripe and lower body
  P.rbox(M.gondolaTrim, w + 0.03, 0.08, d + 0.03, 0.04, 0, -2.52, 0, 0, 0, 0, 2);
  P.rbox(M.gondolaBody, w + 0.02, 1.0, d + 0.02, 0.24, 0, -3.02, 0, 0, 0, 0, 3);
  P.rbox(M.darkSteel, w - 0.25, 0.1, d - 0.25, 0.04, 0, -3.55, 0);
  // ski / board racks on the outside
  for (const sz of [-1, 1]) {
    P.box(M.darkSteel, 1.3, 0.06, 0.08, 0, -2.7, sz * (d / 2 + 0.06));
    P.box(M.darkSteel, 1.3, 0.06, 0.08, 0, -3.25, sz * (d / 2 + 0.06));
    for (let k = 0; k < 6; k++) P.box(M.darkSteel, 0.03, 0.6, 0.06, -0.6 + k * 0.24, -2.98, sz * (d / 2 + 0.07));
  }
  return P.buildGeometry();
}

/** Tram carriage (pitches with the track) and cabin (hangs plumb). y=0 is the track-rope line. */
export function tramCabinParts(M) {
  const C = new Parts();
  const L = 6.9, W = 3.7;
  C.rbox(M.darkSteel, 1.5, 0.9, 6.4, 0.12, 0, 0.25, 0);
  C.rbox(M.tramRed, 1.56, 0.25, 6.0, 0.08, 0, 0.75, 0);
  for (const s of [-0.45, 0.45]) for (let k = 0; k < 8; k++) C.cyl(M.sheave, 0.24, 0.24, 0.12, s, 0.05, -2.8 + k * 0.8, 0, 0, Math.PI / 2, 12);
  C.cyl(M.darkSteel, 0.35, 0.35, 0.5, 0, -0.45, 0, 0, 0, Math.PI / 2, 14);
  C.box(M.darkSteel, 0.5, 0.5, 1.2, 0, -0.2, 0);
  const carriage = C.build('tramCarriage');
  const P = new Parts();
  // hanger: suspension arm (pivot at y=-0.45)
  P.curve(M.tramRed, [V(0, -0.1, 0), V(0, -1.6, 0.1), V(0, -3.6, 0.05), V(0, -4.6, 0)], 0.22, 12, 10);
  P.rbox(M.tramRed, 3.1, 0.35, 0.6, 0.1, 0, -4.6, 0);
  for (const s of [-1, 1]) P.member(M.tramRed, V(s * 1.45, -4.65, 0), V(s * 1.55, -5.05, 0), 0.2);
  // roof with railing and hatch
  P.rbox(M.tramRed, W - 0.1, 0.38, L - 0.1, 0.2, 0, -5.23, 0, 0, 0, 0, 3);
  P.box(M.snow, W - 0.6, 0.06, L - 0.8, 0, -5.02, 0);
  P.box(M.darkSteel, 0.9, 0.12, 0.9, 0, -4.97, -2.0);
  const ry = -4.25;
  for (const sx of [-1, 1]) P.tube(M.galv, V(sx * (W / 2 - 0.2), ry, -L / 2 + 0.3), V(sx * (W / 2 - 0.2), ry, L / 2 - 0.3), 0.03, 6);
  for (const sz of [-1, 1]) P.tube(M.galv, V(-(W / 2 - 0.2), ry, sz * (L / 2 - 0.3)), V(W / 2 - 0.2, ry, sz * (L / 2 - 0.3)), 0.03, 6);
  for (let k = 0; k <= 6; k++) for (const sx of [-1, 1]) { const z = -L / 2 + 0.3 + ((L - 0.6) * k) / 6; P.tube(M.galv, V(sx * (W / 2 - 0.2), -5.05, z), V(sx * (W / 2 - 0.2), ry, z), 0.025, 5); }
  // windows all round with red mullions
  P.rbox(M.glass, W, 1.4, L, 0.32, 0, -6.1, 0, 0, 0, 0, 3);
  for (let k = 0; k <= 6; k++) { const z = -L / 2 + 0.45 + ((L - 0.9) * k) / 6; for (const sx of [-1, 1]) P.box(M.tramRed, 0.06, 1.4, 0.12, sx * (W / 2 + 0.005), -6.1, z); }
  for (let k = 0; k <= 3; k++) { const x = -W / 2 + 0.45 + ((W - 0.9) * k) / 3; for (const sz of [-1, 1]) P.box(M.tramRed, 0.12, 1.4, 0.06, x, -6.1, sz * (L / 2 + 0.005)); }
  // lower body: red with a white band
  P.rbox(M.tramWhite, W + 0.03, 0.16, L + 0.03, 0.08, 0, -6.85, 0, 0, 0, 0, 2);
  P.rbox(M.tramRed, W + 0.02, 1.3, L + 0.02, 0.34, 0, -7.5, 0, 0, 0, 0, 3);
  P.rbox(M.darkSteel, W - 0.6, 0.25, L - 0.8, 0.08, 0, -8.2, 0);
  for (const sz of [-1, 1]) for (const sx of [-1, 1]) P.cyl(M.tramWhite, 0.09, 0.09, 0.05, sx * 1.2, -7.15, sz * (L / 2 + 0.03), Math.PI / 2, 0, 0, 10);
  const cabinMesh = P.build('tramCabin');
  return { carriage, cabin: cabinMesh, pivotY: -0.45 };
}

// =====================================================================================
// Terminals and buildings (local frame: origin = line end at deck level, +z = into station)
// =====================================================================================

/** Detachable / fixed-grip chairlift terminal */
export function chairTerminal(P, M, opt) {
  const { gauge, hRope, detach, bw, isTop, footDepth, upLat, deckLen } = opt;
  const half = gauge / 2;
  const hoodW = gauge + 1.4, R = hoodW / 2;
  const z0 = detach ? -2.5 : bw - 1.5, z1 = bw; // hood straight part
  const hoodY = hRope - 0.45, hoodH = detach ? 1.5 : 0.9;
  // concrete deck / plinth
  const dz0 = -6, dz1 = Math.max(bw + R + 3, deckLen);
  P.box(M.concrete, gauge + 6, Math.min(footDepth, 3) + 0.4, dz1 - dz0, 0, 0.1 - (Math.min(footDepth, 3) + 0.4) / 2, (dz0 + dz1) / 2);
  P.box(M.deck, gauge + 3.2, 0.06, bw + 2, 0, 0.12, (bw - 6) / 2 + 2);
  // hood: stadium plan, beveled
  const hood = (inset, h, y, mat, bevel = 0.35) => {
    const sh = new THREE.Shape(); const r2 = R - inset, a = z0 + inset, b = z1;
    sh.moveTo(-r2, -a); sh.lineTo(-r2, -b); sh.absarc(0, -b, r2, Math.PI, 2 * Math.PI, false); sh.lineTo(r2, -a); sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 4, curveSegments: 28 });
    g.rotateX(-Math.PI / 2); g.translate(0, y, 0); // shape y = -z, extrusion goes up
    P.add(mat, g); g.dispose();
  };
  hood(0, hoodH, hoodY, M.shell);
  hood(-0.06, 0.22, hoodY + 0.35, M.shellStripe, 0.05);
  hood(0.5, 0.1, hoodY + hoodH + 0.33, M.snow, 0.12);
  // bullwheel just under the hood
  P.cyl(M.darkSteel, half + 0.15, half + 0.15, 0.22, 0, hRope + 0.05, bw, 0, 0, 0, 32);
  P.cyl(M.sheave, 0.6, 0.6, 0.4, 0, hRope + 0.05, bw, 0, 0, 0, 16);
  // support columns + base frame
  const cols = detach ? [bw * 0.25, bw * 0.8] : [bw];
  for (const z of cols) {
    P.box(M.towerPaint, 1.0, hoodY + 0.2, 1.0, 0, (hoodY + 0.2) / 2, z);
    P.box(M.concrete, 1.8, 0.4, 1.8, 0, 0.2, z);
  }
  if (detach) {
    // deceleration rails visible under the hood edges
    for (const s of [-1, 1]) P.box(M.darkSteel, 0.25, 0.3, bw - z0, s * (half + 0.05), hoodY - 0.1, (z0 + bw) / 2);
  }
  // entrance "comb" posts on the line side
  for (const s of [-1, 1]) P.box(M.towerPaint, 0.3, hoodY, 0.3, s * (half + 0.9), hoodY / 2, z0 + 0.6);
  // operator hut beside the loading / unloading point
  const hx = (half + 3.6) * Math.sign(upLat || 1), hz = detach ? 2.5 : 0;
  hut(P, M, hx, 0.1, hz, 2.9, 2.6, 3.0);
  // loading maze rails (bottom) / unload ramp edge markers (top)
  if (!isTop) {
    for (const s of [-1, 1]) {
      const x = s * (half + 1.4);
      for (let z = -9; z <= -1; z += 2) P.tube(M.darkSteel, V(x, 0.1, z), V(x, 1.1, z), 0.04, 6);
      P.tube(M.darkSteel, V(x, 1.05, -9), V(x, 1.05, -1), 0.03, 6);
      P.tube(M.darkSteel, V(x, 0.6, -9), V(x, 0.6, -1), 0.03, 6);
    }
    for (let k = -1; k <= 1; k++) P.box(M.yellow, gauge * 0.9, 0.02, 0.12, 0, 0.16, -1.2 + k * 0.01);
  }
  // lamp post
  P.cyl(M.darkSteel, 0.06, 0.09, 6.5, hx, 3.3, hz - 3, 0, 0, 0, 8);
  P.box(M.darkSteel, 0.9, 0.12, 0.25, hx - Math.sign(hx) * 0.4, 6.5, hz - 3);
}

function hut(P, M, x, y, z, w, h, d) {
  P.box(M.stone, w + 0.2, 0.6, d + 0.2, x, y + 0.3, z);
  P.box(M.timber, w, h, d, x, y + h / 2 + 0.3, z);
  // windows on three sides
  P.box(M.glass, w + 0.02, 1.0, d * 0.7, x, y + 1.9, z);
  P.box(M.glass, w * 0.7, 1.0, d + 0.02, x, y + 1.9, z);
  // timber corner posts
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) P.box(M.timberDark, 0.18, h, 0.18, x + sx * w / 2, y + h / 2 + 0.3, z + sz * d / 2);
  P.box(M.timberDark, w + 0.1, 0.16, d + 0.1, x, y + 2.45, z);
  // gable roof with overhang + snow
  P.gable(M.timber, w, 1.2, d - 0.02, x, y + h + 0.3, z);
  roof(P, M, w, 1.2, d, x, y + h + 0.3, z, 0.5, 0, 0.16);
  P.box(M.stone, 0.4, 1.4, 0.4, x + w * 0.25, y + h + 1.0, z - d * 0.2);
}

/** Enclosed gondola terminal (top one houses the lodge). */
export function gondolaTerminal(P, M, opt) {
  const { gauge, hRope, isTop, footDepth } = opt;
  const Wb = gauge + 10, Lb = isTop ? 34 : 30, Hb = isTop ? 9.5 : 8.5;
  const z0 = -1.5;
  lodgeShell(P, M, { Wb, Lb, Hb, z0, plinthH: 1.6, footDepth, rh: Wb * 0.4, windowsY: isTop ? 4.8 : 5.6, windowsH: isTop ? 3.0 : 1.6, lit: isTop, glazedFront: false });
  // open portal on the line side where cabins leave
  P.box(M.interior, gauge + 2.4, hRope + 0.9, 1.0, 0, (hRope + 0.9) / 2 + 0.2, z0 + 0.3);
  for (const sx of [-1, 1]) P.box(M.timberDark, 0.5, hRope + 1.4, 0.7, sx * (gauge / 2 + 1.45), (hRope + 1.4) / 2, z0 - 0.2);
  P.box(M.timberDark, gauge + 3.6, 0.6, 0.8, 0, hRope + 1.4, z0 - 0.2);
  // chimney
  P.box(M.stone, 1.4, 4.2, 1.4, Wb * 0.22, Hb + Wb * 0.25, z0 + Lb * 0.7);
  P.box(M.snow, 1.5, 0.15, 1.5, Wb * 0.22, Hb + Wb * 0.25 + 2.15, z0 + Lb * 0.7);
  // sun terrace with railing on the summit lodge
  if (isTop) {
    const tx = -(Wb / 2 + 4.4);
    P.box(M.stone, 8, footDepth + 1.6, Lb * 0.7, tx, 1.6 - (footDepth + 1.6) / 2, z0 + Lb * 0.55);
    P.box(M.timberDark, 8.2, 0.3, Lb * 0.72, tx, 1.7, z0 + Lb * 0.55);
    P.box(M.snow, 8.0, 0.1, Lb * 0.7, tx, 1.88, z0 + Lb * 0.55);
    for (let k = 0; k <= 12; k++) P.box(M.timberDark, 0.14, 1.1, 0.14, tx - 4, 2.4, z0 + Lb * 0.2 + (Lb * 0.7 * k) / 12);
    P.box(M.timberDark, 0.16, 0.16, Lb * 0.72, tx - 4, 2.95, z0 + Lb * 0.55);
    // picnic tables / umbrellas
    for (let k = 0; k < 3; k++) {
      const zz = z0 + Lb * 0.32 + k * Lb * 0.18;
      P.box(M.timber, 1.0, 0.08, 2.2, tx, 2.6, zz); P.box(M.timberDark, 0.12, 0.8, 0.12, tx, 2.2, zz);
      P.cyl(M.darkSteel, 0.04, 0.04, 2.4, tx, 3.0, zz, 0, 0, 0, 6); P.cyl(M.tramRed, 0.05, 1.5, 0.5, tx, 4.1, zz, 0, 0, 0, 8);
    }
  }
  return { Lb };
}

/** Mountain-lodge style shell shared by the tram and gondola terminals:
 * stone plinth, board-and-batten timber walls, glazed gable end, deep snow-loaded roof. */
function lodgeShell(P, M, { Wb, Lb, Hb, z0, plinthH, footDepth, rh, glazedFront = true, windowsY = 5, windowsH = 2, lit = false, cupola = false }) {
  const zc = z0 + Lb / 2;
  P.box(M.stone, Wb + 0.8, footDepth + plinthH, Lb + 0.8, 0, plinthH - (footDepth + plinthH) / 2, zc);
  P.box(M.concrete, Wb + 1.0, 0.25, Lb + 1.0, 0, plinthH, zc);
  P.box(M.timber, Wb, Hb - plinthH, Lb, 0, plinthH + (Hb - plinthH) / 2, zc);
  // vertical battens on the long sides
  const nb = Math.floor(Lb / 0.9);
  for (const sx of [-1, 1]) for (let k = 0; k <= nb; k++) P.box(M.timberDark, 0.08, Hb - plinthH, 0.12, sx * (Wb / 2 + 0.04), plinthH + (Hb - plinthH) / 2, z0 + (Lb * k) / nb);
  // posts, belt beam, eave beam
  for (const sx of [-1, 1]) for (let k = 0; k <= 5; k++) P.box(M.timberDark, 0.45, Hb - plinthH, 0.45, sx * (Wb / 2 + 0.1), plinthH + (Hb - plinthH) / 2, z0 + (Lb * k) / 5);
  P.box(M.timberDark, Wb + 0.5, 0.4, Lb + 0.5, 0, Hb - 0.2, zc);
  // side windows between posts
  for (const sx of [-1, 1]) for (let k = 0; k < 5; k++) {
    const zz = z0 + (Lb * (k + 0.5)) / 5;
    P.box(lit ? M.glassLit : M.glass, 0.1, windowsH, Lb / 5 - 1.6, sx * (Wb / 2 + 0.08), windowsY, zz);
    P.box(M.timberDark, 0.16, 0.18, Lb / 5 - 1.3, sx * (Wb / 2 + 0.12), windowsY - windowsH / 2 - 0.1, zz);
  }
  // roof: steep gable with deep overhang and a thick snow load
  const ov = 2.2;
  roof(P, M, Wb, rh, Lb, 0, Hb, zc, ov, 0, 0.45);
  for (const zz of [z0 - ov + 0.2, z0 + Lb + ov - 0.2]) P.box(M.timberDark, 0.35, 0.35, 0.5, 0, Hb + rh - 0.2, zz);
  // gable ends: timber infill, the front one glazed with mullions
  for (const [zz, glazed] of [[z0 - 0.05, glazedFront], [z0 + Lb + 0.05, false]]) {
    P.gable(M.timber, Wb, rh, 0.3, 0, Hb, zz);
    if (glazed) {
      P.gable(M.glass, Wb * 0.72, rh * 0.72, 0.36, 0, Hb + 0.25, zz);
      for (let k = -3; k <= 3; k++) { const x = (k / 3) * Wb * 0.34; const hgt = rh * 0.72 * (1 - Math.abs(x) / (Wb * 0.36)); if (hgt > 0.3) P.box(M.timberDark, 0.18, hgt, 0.45, x, Hb + 0.25 + hgt / 2, zz); }
    }
    // king-post truss
    P.box(M.timberDark, Wb + 0.4, 0.35, 0.45, 0, Hb + 0.1, zz);
    P.box(M.timberDark, 0.35, rh, 0.45, 0, Hb + rh / 2, zz);
  }
  if (cupola) {
    P.box(M.timber, 3, 2.4, 3, 0, Hb + rh + 0.6, zc);
    P.box(M.glassLit, 3.06, 1.2, 2.4, 0, Hb + rh + 0.8, zc);
    P.box(M.glassLit, 2.4, 1.2, 3.06, 0, Hb + rh + 0.8, zc);
    roof(P, M, 3, 1.4, 3, 0, Hb + rh + 1.8, zc, 0.5, 0, 0.18);
  }
}

/** Tram dock building */
export function tramTerminal(P, M, opt) {
  const { gauge, isTop, footDepth } = opt;
  const half = gauge / 2;
  const Wb = gauge + 12, Lb = isTop ? 22 : 28, Hb = isTop ? 13.5 : 15;
  const z0 = -1;
  lodgeShell(P, M, { Wb, Lb, Hb, z0, plinthH: 3.2, footDepth, rh: Wb * 0.36, windowsY: 7.4, windowsH: 2.4, lit: isTop, cupola: !isTop, glazedFront: true });
  // dark docks for both cabins, steel frames, red header beams
  for (const s of [-1, 1]) {
    P.box(M.interior, 5.2, 10.4, 1.2, s * half, 5.4, z0 + 0.2);
    for (const sx of [-1, 1]) P.box(M.darkSteel, 0.45, 11, 0.6, s * half + sx * 2.85, 5.6, z0 - 0.25);
    P.box(M.tramRed, 6.4, 0.7, 0.8, s * half, 11.1, z0 - 0.3);
  }
  // concrete wall between and above the docks on the line side
  P.box(M.timberDark, gauge - 6.2, 10.4, 0.5, 0, 5.4, z0 - 0.15);
  for (const sx of [-1, 1]) P.box(M.stone, (Wb - gauge - 6.2) / 2, 10.4, 0.5, sx * (Wb + gauge + 6.2) / 4, 5.4, z0 - 0.15);
  P.box(M.timber, Wb, Hb - 11.45, 0.4, 0, 11.45 + (Hb - 11.45) / 2, z0 - 0.15);
  for (let k = 0; k <= 12; k++) P.box(M.timberDark, 0.1, Hb - 11.45, 0.1, -Wb / 2 + (Wb * k) / 12, 11.45 + (Hb - 11.45) / 2, z0 - 0.38);
  // control-room glazing over the docks
  P.box(M.glass, Wb * 0.55, 1.5, 0.3, 0, Hb - 1.6, z0 - 0.42);
  // bollards (track rope anchors) visible through side openings
  for (const s of [-1, 1]) P.cyl(M.darkSteel, 1.4, 1.4, 1.2, s * half, 9.2, z0 + Lb - 3, Math.PI / 2, 0, 0, 20);
  // snow-covered loading apron and a covered side entrance with stairs
  P.box(M.concrete, Wb + 4, 1.0, 8, 0, 0.05, z0 - 4);
  const ex = Wb / 2 + 2.6;
  P.box(M.timberDark, 5, 0.3, 7, ex, 3.4, z0 + Lb * 0.55);
  roof(P, M, 5, 1.4, 7, ex, 5.6, z0 + Lb * 0.55, 0.5, 0, 0.2);
  for (const zz of [-3, 3]) for (const xx of [-2.2, 2.2]) P.box(M.timberDark, 0.3, 2.3, 0.3, ex + xx, 4.6, z0 + Lb * 0.55 + zz);
  for (let k = 0; k < 8; k++) P.box(M.stone, 2.4, 0.42, 0.4, ex + 1.2, 0.2 + k * 0.42, z0 + Lb * 0.55 - 3.6 - k * 0.4);
  return { Lb };
}

/**
 * Groomed snow pad: flat at deck height inside the footprint, easing out onto the terrain.
 * Built directly in world space. rect = [x0, x1, z0, z1] in the station's local frame.
 */
export function snowPad(P, M, frame, rect, deckY, getHeightAt, margin = 14, step = 1.6) {
  const [x0, x1, z0, z1] = rect;
  const nx = Math.ceil((x1 - x0 + 2 * margin) / step) + 1, nz = Math.ceil((z1 - z0 + 2 * margin) / step) + 1;
  const pos = new Float32Array(nx * nz * 3); const v = new THREE.Vector3();
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const lx = x0 - margin + ((x1 - x0 + 2 * margin) * i) / (nx - 1), lz = z0 - margin + ((z1 - z0 + 2 * margin) * j) / (nz - 1);
    v.set(lx, 0, lz).applyMatrix4(frame);
    const gy = getHeightAt(v.x, v.z);
    const dx = Math.max(x0 - lx, 0, lx - x1), dz = Math.max(z0 - lz, 0, lz - z1);
    const t = Math.min(1, Math.hypot(dx, dz) / margin), k = t * t * (3 - 2 * t);
    const edge = i === 0 || j === 0 || i === nx - 1 || j === nz - 1;
    v.y = (deckY + 0.02) * (1 - k) + gy * k - (edge ? 0.8 : k > 0.98 ? 0.15 : 0);
    pos.set([v.x, v.y, v.z], (j * nx + i) * 3);
  }
  const idx = [];
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const saved = P.base; P.base = new THREE.Matrix4(); P.add(M.padSnow, g); P.base = saved; g.dispose();
}

/** Small timber hut with a chimney (summit waffle cabin) */
export function cabin(P, M, x, y, z, ry, footDepth) {
  P.push(compose(x, y, z, 0, ry, 0));
  P.box(M.stone, 7.2, footDepth + 1, 5.2, 0, 0.6 - (footDepth + 1) / 2, 0);
  P.box(M.timber, 7, 3.2, 5, 0, 2.2, 0);
  for (let k = 0; k < 9; k++) P.box(M.timberDark, 7.05, 0.08, 5.05, 0, 0.9 + k * 0.36, 0);
  P.box(M.glassLit, 7.06, 1.0, 1.4, 0, 2.3, 0.6);
  P.box(M.glassLit, 1.4, 1.0, 5.06, -1.6, 2.3, 0);
  P.gable(M.timber, 5, 1.9, 7, 0, 3.8, 0, Math.PI / 2);
  roof(P, M, 5, 1.9, 7, 0, 3.8, 0, 0.6, Math.PI / 2, 0.22);
  P.box(M.stone, 0.7, 2.6, 0.7, 2.4, 5.0, -1.2);
  P.pop();
}
