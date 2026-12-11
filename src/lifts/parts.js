import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/**
 * Collects primitive geometries per material and merges them, so a whole lift (every tower,
 * terminal and building) costs one draw call per material.
 */
export class Parts {
  constructor() { this.lists = new Map(); this.base = new THREE.Matrix4(); this.stack = []; }
  push(m) { this.stack.push(this.base.clone()); this.base.multiply(m); return this; }
  pop() { this.base = this.stack.pop(); return this; }
  add(mat, geo, local) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    const m = this.base.clone(); if (local) m.multiply(local);
    g.applyMatrix4(m);
    if (!this.lists.has(mat)) this.lists.set(mat, []);
    this.lists.get(mat).push(g);
    return this;
  }
  // ---- primitives (local placement helpers) ----
  box(mat, w, h, d, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    return this.add(mat, getBox(w, h, d), compose(x, y, z, rx, ry, rz));
  }
  rbox(mat, w, h, d, rad, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, seg = 2) {
    return this.add(mat, getRBox(w, h, d, rad, seg), compose(x, y, z, rx, ry, rz));
  }
  cyl(mat, rt, rb, h, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, seg = 12) {
    return this.add(mat, getCyl(rt, rb, h, seg), compose(x, y, z, rx, ry, rz));
  }
  /** square-section member between two points */
  member(mat, a, b, w, h = w) {
    const dir = new THREE.Vector3().subVectors(b, a); const len = dir.length(); if (len < 1e-4) return this;
    const q = new THREE.Quaternion().setFromUnitVectors(Z, dir.normalize());
    const m = new THREE.Matrix4().compose(new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5), q, new THREE.Vector3(w, h, len));
    return this.add(mat, getBox(1, 1, 1), m);
  }
  /** round tube between two points */
  tube(mat, a, b, r, seg = 8) {
    const dir = new THREE.Vector3().subVectors(b, a); const len = dir.length(); if (len < 1e-4) return this;
    const q = new THREE.Quaternion().setFromUnitVectors(Y, dir.normalize());
    const m = new THREE.Matrix4().compose(new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5), q, new THREE.Vector3(r, len, r));
    return this.add(mat, getCyl(1, 1, 1, seg, true), m);
  }
  /** smooth bent tube through points */
  curve(mat, points, r, segs = 16, radial = 8) {
    const c = new THREE.CatmullRomCurve3(points, false, 'centripetal');
    return this.add(mat, new THREE.TubeGeometry(c, segs, r, radial, false));
  }
  /** gable prism: width w (x), ridge height h above y, length l (z) */
  gable(mat, w, h, l, x = 0, y = 0, z = 0, ry = 0) {
    return this.add(mat, getGable(w, h, l), compose(x, y, z, 0, ry, 0));
  }
  /** build meshes (one per material) */
  build(name = 'lift', { castShadow = true, receiveShadow = true } = {}) {
    const group = new THREE.Group(); group.name = name;
    for (const [mat, geos] of this.lists) {
      const g = mergeGeometries(geos, false); geos.forEach((x) => x.dispose());
      g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, mat); mesh.castShadow = castShadow; mesh.receiveShadow = receiveShadow;
      group.add(mesh);
    }
    this.lists.clear();
    return group;
  }
  /** one geometry with a group per material (for instanced carriers) */
  buildGeometry() {
    const mats = [], geos = [];
    for (const [mat, list] of this.lists) { mats.push(mat); geos.push(mergeGeometries(list, false)); list.forEach((x) => x.dispose()); }
    const g = mergeGeometries(geos, true); geos.forEach((x) => x.dispose());
    g.computeBoundingSphere(); this.lists.clear();
    return { geometry: g, materials: mats };
  }
}

const Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const cache = new Map();
const memo = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };
const getBox = (w, h, d) => memo(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));
const getRBox = (w, h, d, r, s) => memo(`rb${w},${h},${d},${r},${s}`, () => new RoundedBoxGeometry(w, h, d, s, Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3)));
const getCyl = (rt, rb, h, s, open = false) => memo(`c${rt},${rb},${h},${s},${open}`, () => new THREE.CylinderGeometry(rt, rb, h, s, 1, open));
const getGable = (w, h, l) => memo(`g${w},${h},${l}`, () => {
  const sh = new THREE.Shape(); sh.moveTo(-w / 2, 0); sh.lineTo(w / 2, 0); sh.lineTo(0, h); sh.closePath();
  const g = new THREE.ExtrudeGeometry(sh, { depth: l, bevelEnabled: false }); g.translate(0, 0, -l / 2); return g;
});
export function compose(x, y, z, rx = 0, ry = 0, rz = 0, s = 1) {
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(s, s, s));
}
export function clearPartsCache() { cache.forEach((g) => g.dispose()); cache.clear(); }
