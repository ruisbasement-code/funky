import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { brandById, type Brand, type Discipline } from '../../data/brands';
import { LENSES } from '../../data/outfits';
import type { Profile } from '../../state/profile';
import { paintTopsheet } from '../../art/topsheet';
import { makeCanvas } from '../../art/painter';
import { BINDINGS, DIMS, Rig, type BoneName, type PoseName } from './rig';
import { fabric, matte, metal, plastic } from './materials';

export { Rig, POSES, type PoseName, type BoneName } from './rig';

/**
 * Freeski-style rider: oversized jacket, baggy stacked pants, helmet with
 * big frameless goggles, face gaiter, chunky mitts, twin-tip skis or a board.
 * Every garment is parented to a bone of the Rig so the same model can be
 * posed in the menus now and animated in gameplay later.
 */

type Profile2D = [number, number][];

/** Revolve a radius/height profile around Y. Ends are closed. */
function lathe(profile: Profile2D, segs = 32) {
  const pts = profile.map(([r, y]) => new THREE.Vector2(Math.max(0.0005, r), y));
  const first = profile[0];
  const last = profile[profile.length - 1];
  pts.unshift(new THREE.Vector2(0.0005, first[1]));
  pts.push(new THREE.Vector2(0.0005, last[1]));
  return new THREE.LatheGeometry(pts, segs);
}

/** A garment tube from y=0 down to y=-len with soft fabric folds. */
function tube(len: number, r0: number, r1: number, folds = 0, foldAmp = 0.006, steps = 28, bunchBottom = 0) {
  const p: Profile2D = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    let r = r0 + (r1 - r0) * t;
    if (folds) r += Math.sin(t * Math.PI * folds) ** 2 * foldAmp;
    if (bunchBottom && t > 0.6) r += Math.sin((t - 0.6) * Math.PI * 10) ** 2 * bunchBottom * (t - 0.6) * 2.5;
    // round the ends so tubes overlap cleanly at joints
    const edge = Math.min(t, 1 - t);
    if (edge < 0.05) r *= 0.93 + 0.07 * (edge / 0.05);
    p.push([r, -len * t]);
  }
  return lathe(p);
}

function mesh(geo: THREE.BufferGeometry, mat: THREE.Material | THREE.Material[], parent: THREE.Object3D, pos?: [number, number, number], scale?: [number, number, number], rot?: [number, number, number]) {
  const m = new THREE.Mesh(geo, mat);
  if (pos) m.position.set(...pos);
  if (scale) m.scale.set(...scale);
  if (rot) m.rotation.set(...rot);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

export class Rider {
  readonly group = new THREE.Group();
  rig: Rig | null = null;
  private textures: THREE.Texture[] = [];
  private poles: { L?: THREE.Object3D; R?: THREE.Object3D } = {};
  private pose: PoseName = 'stance';

  build(p: Profile) {
    this.dispose();
    const rig = new Rig(p.discipline, this.pose);
    this.rig = rig;
    this.group.add(rig.root);
    const B = rig.bones;
    const o = p.outfit;

    const jacketM = fabric(o.jacket, { rough: o.jacketStyle === 'shell' ? 0.6 : 0.82, sheen: o.jacketStyle === 'puffer' });
    const accentM = fabric(o.accent, { rough: 0.75 });
    const pantsM = fabric(o.pants, { rough: 0.85 });
    const glovesM = fabric(o.gloves, { rough: 0.7 });
    const skinM = matte(o.skin, 0.6);
    const darkM = matte('#16181f', 0.6);

    // ---- pants -----------------------------------------------------------
    const baggy = o.pantsStyle === 'cargo' ? 1.12 : o.pantsStyle === 'slim' ? 0.84 : 1;
    mesh(new THREE.SphereGeometry(0.155, 32, 20), pantsM, B.hips, [0, -0.03, -0.01], [1.2, 0.78, 0.95]);
    for (const s of ['L', 'R'] as const) {
      const sx = s === 'L' ? 1 : -1;
      mesh(tube(DIMS.thigh + 0.08, 0.098 * baggy, 0.088 * baggy, 3, 0.006), pantsM, B[`thigh${s}`], [0, 0.03, 0]);
      mesh(new THREE.SphereGeometry(0.078 * baggy, 20, 14), pantsM, B[`shin${s}`]);
      // lower leg flares over the boot and stacks up in folds
      mesh(tube(DIMS.shin, 0.086 * baggy, 0.108 * baggy, 2, 0.005, 32, 0.012 * baggy), pantsM, B[`shin${s}`], [0, 0.03, 0]);
      if (o.pantsStyle === 'cargo') {
        mesh(new RoundedBoxGeometry(0.035, 0.13, 0.11, 2, 0.012), pantsM, B[`thigh${s}`], [sx * 0.098, -0.24, 0]);
        mesh(new THREE.BoxGeometry(0.038, 0.012, 0.112), pantsM, B[`thigh${s}`], [sx * 0.1, -0.175, 0]);
      }
    }
    if (o.pantsStyle === 'bib') {
      mesh(new RoundedBoxGeometry(0.22, 0.26, 0.06, 2, 0.02), pantsM, B.spine, [0, 0.06, 0.16]);
      for (const sx of [1, -1]) {
        const strap = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.012, 6, 24, Math.PI * 0.9), accentM);
        strap.position.set(sx * 0.08, -0.02, 0);
        strap.rotation.set(0, Math.PI / 2, Math.PI * 0.05);
        strap.castShadow = true;
        B.chest.add(strap);
      }
    }

    // ---- boots -----------------------------------------------------------
    for (const s of ['L', 'R'] as const) {
      const f = B[`foot${s}`];
      if (p.discipline === 'ski') {
        const shellM = plastic(o.accent === '#1b1b1e' ? '#e9edf2' : '#1d2028', 0.3);
        mesh(new RoundedBoxGeometry(0.115, 0.075, 0.31, 3, 0.03), shellM, f, [0, -0.045, 0.045]);
        mesh(new RoundedBoxGeometry(0.125, 0.17, 0.15, 3, 0.04), shellM, f, [0, 0.035, -0.01], undefined, [-0.18, 0, 0]);
        for (const y of [-0.02, 0.04, 0.09]) mesh(new THREE.BoxGeometry(0.128, 0.01, 0.022), metal('#c9ced6'), f, [0, y, 0.058], undefined, [-0.18, 0, 0]);
      } else {
        const bootM = matte('#2a2b31', 0.7);
        mesh(new RoundedBoxGeometry(0.12, 0.085, 0.3, 3, 0.035), bootM, f, [0, -0.04, 0.04]);
        mesh(new RoundedBoxGeometry(0.13, 0.17, 0.15, 3, 0.05), bootM, f, [0, 0.03, -0.01]);
        mesh(new THREE.BoxGeometry(0.1, 0.12, 0.02), accentM, f, [0, 0.04, 0.065]);
      }
    }

    // ---- jacket ----------------------------------------------------------
    const puff = o.jacketStyle === 'puffer';
    const R = puff ? 0.2 : 0.188;
    const quilt = (y: number) => (puff ? Math.sin(y * Math.PI * 16) ** 2 * 0.01 : 0);
    // one long, loose torso piece that hangs past the hips (freeski cut)
    const TS: [number, number, number] = [1.24, 1, 0.9];
    const torsoProfile: Profile2D = [];
    for (let i = 0; i <= 28; i++) {
      const t = i / 28; // 0 = hem, 1 = top of the mid torso
      const y = -0.3 + t * 0.56;
      const flare = Math.max(0, 0.25 - t) * 0.2; // hem kicks out slightly
      const waist = Math.sin(t * Math.PI) * 0.05;
      torsoProfile.push([R * (1.02 + flare - waist) + quilt(t * 0.6), y]);
    }
    mesh(lathe(torsoProfile, 40), jacketM, B.spine, undefined, TS);
    mesh(lathe([[R * 1.075, -0.3], [R * 1.075, -0.275]], 40), accentM, B.spine, undefined, TS); // hem band
    // chest and shoulders
    const chestProfile: Profile2D = [[R * 1.02, -0.06], [R * 1.05, 0.04], [R * 1.04, 0.12], [R * 0.92, 0.18], [R * 0.62, 0.225], [0.075, 0.25]];
    mesh(lathe(chestProfile, 40), jacketM, B.chest, undefined, TS);
    // colour-blocked yoke band
    mesh(lathe([[R * 1.065, 0.07], [R * 1.065, 0.11]], 40), accentM, B.chest, undefined, TS);
    // zip, split per bone so it follows the torso
    const zipM = accentM;
    if (o.jacketStyle !== 'anorak') mesh(new THREE.BoxGeometry(0.012, 0.44, 0.006), zipM, B.spine, [0, -0.06, R * 0.9 * 0.99], undefined, [0, 0, 0]);
    mesh(new THREE.BoxGeometry(0.012, 0.2, 0.006), zipM, B.chest, [0, 0.06, R * 1.04 * 0.9], undefined, [-0.12, 0, 0]);
    if (o.jacketStyle === 'anorak') {
      mesh(new RoundedBoxGeometry(0.24, 0.12, 0.025, 2, 0.01), accentM, B.spine, [0, -0.06, R * 1.02 * 0.9 + 0.006]);
    }
    // hood bunched on the back, collar up front
    if (o.jacketStyle !== 'puffer') {
      mesh(new THREE.TorusGeometry(0.1, 0.05, 14, 28, Math.PI), o.jacketStyle === 'anorak' ? jacketM : accentM, B.chest, [0, 0.24, -0.02], [1.15, 1, 0.75], [Math.PI / 2, 0, 0]);
    }
    mesh(new THREE.CylinderGeometry(0.08, 0.095, 0.11, 28, 1, true), jacketM, B.chest, [0, 0.27, 0.01]);

    // ---- arms ------------------------------------------------------------
    for (const s of ['L', 'R'] as const) {
      mesh(new THREE.SphereGeometry(0.07, 24, 16), jacketM, B[`shoulder${s}`], [0, -0.005, 0], [1, 0.9, 0.95]);
      mesh(tube(DIMS.upperArm + 0.06, 0.082, 0.072, 2, 0.006), jacketM, B[`upperArm${s}`], [0, 0.04, 0]);
      mesh(new THREE.SphereGeometry(0.064, 18, 12), jacketM, B[`forearm${s}`]);
      mesh(tube(DIMS.forearm + 0.01, 0.072, 0.076, 2, 0.006), jacketM, B[`forearm${s}`], [0, 0.02, 0]);
      mesh(new THREE.TorusGeometry(0.066, 0.012, 8, 24), accentM, B[`forearm${s}`], [0, -DIMS.forearm + 0.03, 0], undefined, [Math.PI / 2, 0, 0]);
      // chunky mitt
      const hand = B[`hand${s}`];
      const sx = s === 'L' ? 1 : -1;
      mesh(new THREE.CylinderGeometry(0.058, 0.052, 0.07, 20), glovesM, hand, [0, 0.01, 0]);
      mesh(new THREE.SphereGeometry(0.052, 20, 16), glovesM, hand, [0, -0.07, 0.008], [0.85, 1.2, 0.62]);
      mesh(new THREE.SphereGeometry(0.022, 12, 10), glovesM, hand, [-sx * 0.035, -0.055, 0.03], [1, 1.4, 1]);
    }

    // ---- head ------------------------------------------------------------
    const head = B.head;
    mesh(new THREE.SphereGeometry(0.093, 32, 24), skinM, head, [0, 0.075, 0.005], [0.92, 1.06, 1]);
    // neck gaiter pulled up over the chin
    mesh(new THREE.CylinderGeometry(0.075, 0.07, 0.14, 24), accentM, B.neck, [0, 0.05, 0.005]);
    mesh(new THREE.SphereGeometry(0.1, 32, 16, Math.PI / 2 - 1.75, 3.5, Math.PI * 0.52, Math.PI * 0.42), accentM, head, [0, 0.07, 0.006], [0.95, 1.08, 1.06]);
    let lensR = 0.118;
    if (o.headwear === 'helmet') {
      const shellM = plastic(o.headColor, 0.45);
      mesh(new THREE.SphereGeometry(0.128, 40, 24, 0, Math.PI * 2, 0, Math.PI * 0.55), shellM, head, [0, 0.088, -0.008], [0.98, 1.0, 1.1]);
      mesh(new THREE.CylinderGeometry(0.129, 0.132, 0.02, 40), shellM, head, [0, 0.07, -0.008], [0.98, 1, 1.1]); // rim
      for (const sx of [1, -1]) mesh(new THREE.SphereGeometry(0.045, 16, 12), matte('#1b1d24'), head, [sx * 0.112, 0.04, -0.005], [0.45, 1, 1]); // ear pads
      for (const x of [-0.035, 0, 0.035]) mesh(new THREE.BoxGeometry(0.014, 0.008, 0.11), darkM, head, [x, 0.215, -0.02]);
      lensR = 0.134;
    } else {
      const knitM = fabric(o.headColor, { rough: 0.98 });
      mesh(new THREE.SphereGeometry(0.105, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.56), knitM, head, [0, 0.09, 0], [1, 1.2, 1.05]);
      mesh(new THREE.TorusGeometry(0.1, 0.022, 12, 40), knitM, head, [0, 0.1, 0], [1, 1.05, 1], [Math.PI / 2, 0, 0]);
      mesh(new THREE.SphereGeometry(0.04, 16, 12), accentM, head, [0, 0.235, -0.01]);
      lensR = 0.12;
    }
    // big frameless goggles (spherical lens) with a wide strap
    const lens = LENSES.find((l) => l.id === o.lens) ?? LENSES[0];
    const lensM = new THREE.MeshPhysicalMaterial({
      color: lens.tint, metalness: 0.95, roughness: 0.06, iridescence: 1, iridescenceIOR: 1.7,
      emissive: new THREE.Color(lens.color), emissiveIntensity: 0.18, clearcoat: 1,
    });
    const band = (r: number, half: number, wrap: number) =>
      new THREE.SphereGeometry(r, 48, 12, Math.PI / 2 - wrap, wrap * 2, Math.PI / 2 - half - 0.02, half * 2);
    mesh(band(lensR - 0.004, 0.42, 1.3), darkM, head, [0, 0.085, 0.004], [1.02, 1, 1.1]);
    mesh(band(lensR + 0.003, 0.37, 1.18), lensM, head, [0, 0.085, 0.004], [1.03, 1, 1.13]);
    mesh(new THREE.CylinderGeometry(lensR - 0.002, lensR - 0.002, 0.045, 40, 1, true), fabric(o.accent), head, [0, 0.085, 0], [1.02, 1, 1.1]);

    // ---- equipment -------------------------------------------------------
    const gear = p.gear[p.discipline];
    const brand = brandById(gear.brand);
    const cw = brand.colorways[gear.colorway] ?? brand.colorways[0];
    const tex = this.topsheet(brand, gear.colorway, p.discipline);
    const topM = new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.12 });
    const baseM = new THREE.MeshStandardMaterial({ color: '#1c1e24', roughness: 0.25, metalness: 0.5 });

    if (p.discipline === 'ski') {
      for (const s of ['L', 'R'] as const) {
        const f = B[`foot${s}`];
        mesh(skiGeometry(1.8, 0.1), [topM, baseM], f, [0, -DIMS.ankle - 0.032, 0.04]);
        mesh(new RoundedBoxGeometry(0.075, 0.035, 0.34, 2, 0.01), metal('#d9dde3', 0.35), f, [0, -DIMS.ankle - 0.012, 0.04]);
        mesh(new THREE.BoxGeometry(0.08, 0.03, 0.06), plastic(cw.accent), f, [0, -DIMS.ankle + 0.005, -0.15]);
        // pole held in the mitt
        const pole = new THREE.Group();
        const poleM = metal('#cfd4dc', 0.25);
        const shaft = mesh(new THREE.CylinderGeometry(0.0085, 0.006, 1.18, 10), poleM, pole, [0, -0.56, 0]);
        shaft.castShadow = true;
        mesh(new THREE.CylinderGeometry(0.019, 0.016, 0.16, 14), matte('#16181f'), pole, [0, 0.0, 0]);
        mesh(new THREE.TorusGeometry(0.04, 0.006, 6, 20), plastic(cw.accent), pole, [0, -1.06, 0], undefined, [Math.PI / 2, 0, 0]);
        mesh(new THREE.ConeGeometry(0.006, 0.05, 8), metal('#8a9099'), pole, [0, -1.17, 0], undefined, [Math.PI, 0, 0]);
        pole.position.set(0, -0.07, 0.01);
        B[`hand${s}`].add(pole);
        this.poles[s] = pole;
      }
    } else {
      const board = B.board;
      mesh(boardGeometry(1.54, 0.27), [topM, baseM], board);
      for (const s of ['L', 'R'] as const) {
        const at = BINDINGS[s];
        const bind = new THREE.Group();
        bind.position.set(at.x, 0.035, 0);
        bind.rotation.y = s === 'L' ? -0.35 : -0.1 + Math.PI;
        mesh(new RoundedBoxGeometry(0.13, 0.03, 0.27, 2, 0.01), plastic(cw.accent, 0.4), bind);
        mesh(new RoundedBoxGeometry(0.12, 0.17, 0.03, 2, 0.01), matte('#1d1f26', 0.5), bind, [0, 0.09, -0.12], undefined, [0.3, 0, 0]);
        mesh(new THREE.BoxGeometry(0.135, 0.02, 0.05), matte('#2b2d34'), bind, [0, 0.11, 0.04]);
        board.add(bind);
      }
    }
    this.update(0);
    return this;
  }

  setPose(name: PoseName) {
    this.pose = name;
    this.rig?.setPose(name);
  }

  update(dt: number) {
    const rig = this.rig;
    if (!rig) return;
    if (dt > 0) rig.update(dt);
    // aim the ski poles in root space, independent of wrist angle
    const rootQ = new THREE.Quaternion();
    rig.root.getWorldQuaternion(rootQ);
    for (const s of ['L', 'R'] as const) {
      const pole = this.poles[s];
      if (!pole) continue;
      const handQ = new THREE.Quaternion();
      pole.parent!.getWorldQuaternion(handQ);
      const want = rootQ.clone().multiply(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), rig.poleDir(s)));
      pole.quaternion.copy(handQ.invert().multiply(want));
    }
  }

  private topsheet(brand: Brand, colorway: number, kind: Discipline) {
    const c = kind === 'snowboard' ? makeCanvas(1024, 184) : makeCanvas(1024, 64);
    paintTopsheet(c, brand, colorway, kind);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    this.textures.push(tex);
    return tex;
  }

  dispose() {
    this.group.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose());
      }
    });
    this.group.clear();
    this.textures.forEach((t) => t.dispose());
    this.textures = [];
    this.poles = {};
    this.rig = null;
  }
}

export type { BoneName as RiderBone };

/** Board: rounded outline with sidecut, extruded, nose and tail lifted. */
function boardGeometry(len: number, width: number) {
  const s = new THREE.Shape();
  const r = width / 2;
  const half = len / 2 - r;
  const waist = 0.014;
  s.moveTo(-half, -r);
  s.quadraticCurveTo(0, -r + waist, half, -r);
  s.absarc(half, 0, r, -Math.PI / 2, Math.PI / 2, false);
  s.quadraticCurveTo(0, r - waist, -half, r);
  s.absarc(-half, 0, r, Math.PI / 2, (3 * Math.PI) / 2, false);
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.016, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 2, curveSegments: 24 });
  remapCapUVs(geo, len, width);
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, 0.012, 0);
  liftEnds(geo, 'x', len * 0.36, 0.07, 0.07);
  geo.computeVertexNormals();
  return geo;
}

/** Twin-tip ski: both ends rounded and turned up, sidecut waist. Tip at +Z. */
function skiGeometry(len: number, width: number) {
  const s = new THREE.Shape();
  const half = len / 2;
  const tipW = width * 1.25;
  const waist = width;
  const N = 40;
  const outline: THREE.Vector2[] = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N; // -half..half along x
    const x = -half + 0.06 + t * (len - 0.12);
    const u = (x / half) ** 2;
    outline.push(new THREE.Vector2(x, -(waist + (tipW - waist) * u) / 2));
  }
  s.moveTo(outline[0].x, outline[0].y);
  outline.forEach((p) => s.lineTo(p.x, p.y));
  s.absarc(half - 0.06, 0, tipW / 2, -Math.PI / 2, Math.PI / 2, false);
  for (let i = N; i >= 0; i--) s.lineTo(outline[i].x, -outline[i].y);
  s.absarc(-half + 0.06, 0, tipW / 2, Math.PI / 2, (3 * Math.PI) / 2, false);
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.014, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 2, curveSegments: 16 });
  remapCapUVs(geo, len, tipW);
  geo.rotateX(-Math.PI / 2);
  geo.rotateY(-Math.PI / 2);
  liftEnds(geo, 'z', len * 0.38, 0.1, 0.075);
  geo.computeVertexNormals();
  return geo;
}

function remapCapUVs(geo: THREE.ExtrudeGeometry, len: number, width: number) {
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const capEnd = geo.groups.length ? geo.groups[0].start + geo.groups[0].count : uv.count;
  for (let i = 0; i < capEnd; i++) uv.setXY(i, uv.getX(i) / len + 0.5, uv.getY(i) / width + 0.5);
  uv.needsUpdate = true;
}

function liftEnds(geo: THREE.BufferGeometry, axis: 'x' | 'z', start: number, front: number, back: number) {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const a = axis === 'x' ? pos.getX(i) : pos.getZ(i);
    const over = Math.abs(a) - start;
    if (over > 0) pos.setY(i, pos.getY(i) + over * over * ((a > 0 ? front : back) / 0.04));
  }
}
