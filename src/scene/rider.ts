import * as THREE from 'three';
import { brandById, type Discipline } from '../data/brands';
import { LENSES } from '../data/outfits';
import type { Profile } from '../state/profile';
import { paintTopsheet } from '../art/topsheet';
import { makeCanvas } from '../art/painter';

/**
 * Stylised rider built from smooth primitives. It is posed statically for the
 * menus; the gameplay thread can swap this for a skinned model later while
 * keeping the same Profile-driven colors.
 */

type V = [number, number, number];

interface Pose {
  footL: V; footR: V;
  kneeL: V; kneeR: V;
  hipL: V; hipR: V;
  pelvis: V; chest: V;
  shoulderL: V; shoulderR: V;
  elbowL: V; elbowR: V;
  handL: V; handR: V;
  head: V;
  /** Direction the feet point (for boots). */
  footYaw: number;
}

const POSES: Record<Discipline, Pose> = {
  snowboard: {
    footL: [-0.25, 0.1, 0], footR: [0.25, 0.1, 0],
    kneeL: [-0.21, 0.5, 0.12], kneeR: [0.19, 0.49, 0.13],
    hipL: [-0.11, 0.88, -0.03], hipR: [0.11, 0.88, -0.03],
    pelvis: [0, 0.92, -0.03], chest: [0.0, 1.22, 0.02],
    shoulderL: [-0.2, 1.36, 0.0], shoulderR: [0.2, 1.36, 0.02],
    elbowL: [-0.4, 1.16, 0.03], elbowR: [0.37, 1.13, 0.1],
    handL: [-0.48, 0.95, 0.08], handR: [0.43, 0.93, 0.2],
    head: [0.02, 1.58, 0.05],
    footYaw: Math.PI / 2,
  },
  ski: {
    footL: [-0.12, 0.1, 0.02], footR: [0.12, 0.1, 0.02],
    kneeL: [-0.13, 0.5, 0.16], kneeR: [0.13, 0.5, 0.16],
    hipL: [-0.11, 0.88, -0.04], hipR: [0.11, 0.88, -0.04],
    pelvis: [0, 0.92, -0.04], chest: [0, 1.2, 0.06],
    shoulderL: [-0.2, 1.34, 0.06], shoulderR: [0.2, 1.34, 0.06],
    elbowL: [-0.31, 1.1, 0.2], elbowR: [0.31, 1.1, 0.2],
    handL: [-0.3, 0.97, 0.38], handR: [0.3, 0.97, 0.38],
    head: [0, 1.56, 0.12],
    footYaw: 0,
  },
};

const v = (p: V) => new THREE.Vector3(p[0], p[1], p[2]);
const UP = new THREE.Vector3(0, 1, 0);

function fabric(color: string, rough = 0.78) {
  return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0 });
}

function limb(a: THREE.Vector3, b: THREE.Vector3, radius: number, mat: THREE.Material, radiusB = radius) {
  const dir = b.clone().sub(a);
  const len = dir.length();
  const geo = new THREE.CapsuleGeometry(1, Math.max(0.001, len / radius - 0), 8, 20);
  // taper by scaling the capsule: build at unit radius then scale
  const mesh = new THREE.Mesh(geo, mat);
  mesh.scale.set(radius, radius, radius);
  if (radiusB !== radius) {
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const t = THREE.MathUtils.clamp(0.5 - y / (len / radius + 2), 0, 1);
      const s = THREE.MathUtils.lerp(1, radiusB / radius, 1 - t);
      pos.setX(i, pos.getX(i) * s);
      pos.setZ(i, pos.getZ(i) * s);
    }
    geo.computeVertexNormals();
  }
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(UP, dir.normalize());
  mesh.castShadow = true;
  return mesh;
}

function ball(p: THREE.Vector3, r: number, mat: THREE.Material, scale: V = [1, 1, 1]) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 20), mat);
  m.position.copy(p);
  m.scale.set(...scale);
  m.castShadow = true;
  return m;
}

export class Rider {
  readonly group = new THREE.Group();
  private textures: THREE.Texture[] = [];

  build(p: Profile) {
    this.dispose();
    const o = p.outfit;
    const pose = POSES[p.discipline];
    const g = this.group;

    const jacketM = fabric(o.jacket, o.jacketStyle === 'shell' ? 0.55 : 0.82);
    const accentM = fabric(o.accent, 0.7);
    const pantsM = fabric(o.pants, 0.85);
    const glovesM = fabric(o.gloves, 0.7);
    const skinM = fabric(o.skin, 0.6);
    const headM = o.headwear === 'helmet'
      ? new THREE.MeshPhysicalMaterial({ color: o.headColor, roughness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.2 })
      : fabric(o.headColor, 0.95);
    const bootM = new THREE.MeshStandardMaterial({ color: '#1d1f26', roughness: 0.5 });
    const lens = LENSES.find((l) => l.id === o.lens) ?? LENSES[0];
    const lensM = new THREE.MeshPhysicalMaterial({
      color: lens.tint,
      metalness: 0.9,
      roughness: 0.08,
      iridescence: 1,
      iridescenceIOR: 1.6,
      sheen: 1,
      sheenColor: new THREE.Color(lens.color),
      emissive: new THREE.Color(lens.color),
      emissiveIntensity: 0.12,
    });
    const frameM = new THREE.MeshStandardMaterial({ color: '#15171c', roughness: 0.4 });

    const P = Object.fromEntries(
      Object.entries(pose).filter(([, val]) => Array.isArray(val)).map(([k, val]) => [k, v(val as V)]),
    ) as Record<Exclude<keyof Pose, 'footYaw'>, THREE.Vector3>;

    // ---- legs -----------------------------------------------------------
    const legR = o.pantsStyle === 'cargo' ? 0.085 : o.pantsStyle === 'slim' ? 0.062 : 0.075;
    for (const s of ['L', 'R'] as const) {
      const hip = P[`hip${s}`];
      const knee = P[`knee${s}`];
      const foot = P[`foot${s}`];
      g.add(limb(hip, knee, legR * 1.12, pantsM, legR));
      g.add(limb(knee, foot.clone().add(new THREE.Vector3(0, 0.06, 0)), legR, pantsM, legR * 1.05));
      g.add(ball(knee, legR * 1.02, pantsM));
      if (o.pantsStyle === 'cargo') {
        const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.12, 0.1), fabric(o.pants, 0.95));
        const mid = hip.clone().lerp(knee, 0.55);
        pocket.position.copy(mid).add(new THREE.Vector3(s === 'L' ? -legR * 1.08 : legR * 1.08, 0, 0));
        pocket.quaternion.setFromUnitVectors(UP, knee.clone().sub(hip).normalize());
        pocket.castShadow = true;
        g.add(pocket);
      }
      // boot
      const boot = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.16, 6, 16), bootM);
      boot.rotation.z = Math.PI / 2;
      boot.rotation.y = pose.footYaw + Math.PI / 2;
      boot.position.copy(foot).add(new THREE.Vector3(0, -0.02, 0.02));
      boot.scale.set(1, 1, 1.15);
      boot.castShadow = true;
      g.add(boot);
      const cuff = limb(foot.clone().add(new THREE.Vector3(0, -0.01, 0)), foot.clone().add(new THREE.Vector3(0, 0.12, 0.01)), 0.07, bootM);
      g.add(cuff);
    }

    // ---- pelvis & torso ------------------------------------------------
    g.add(ball(P.pelvis, 0.16, pantsM, [1.15, 0.8, 0.9]));
    const torsoR = o.jacketStyle === 'puffer' ? 0.19 : 0.17;
    const torso = limb(P.pelvis.clone().add(new THREE.Vector3(0, 0.08, 0)), P.chest, torsoR, jacketM, torsoR * 1.06);
    torso.scale.x *= 1.18;
    torso.scale.z *= 0.86;
    g.add(torso);
    // jacket hem flares slightly over the hips
    const hem = new THREE.Mesh(new THREE.CylinderGeometry(torsoR * 1.12, torsoR * 1.2, 0.12, 28), jacketM);
    hem.position.copy(P.pelvis).add(new THREE.Vector3(0, 0.07, 0));
    hem.scale.set(1.18, 1, 0.9);
    hem.castShadow = true;
    g.add(hem);

    const chestDir = P.chest.clone().sub(P.pelvis).normalize();
    const front = new THREE.Vector3(0, 0, 1);

    if (o.pantsStyle === 'bib') {
      const bib = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.03), pantsM);
      bib.position.copy(P.pelvis).lerp(P.chest, 0.4).add(front.clone().multiplyScalar(torsoR * 0.9));
      bib.quaternion.setFromUnitVectors(UP, chestDir);
      g.add(bib);
      for (const sx of [-1, 1]) {
        const strapA = P.pelvis.clone().lerp(P.chest, 0.55).add(new THREE.Vector3(sx * 0.07, 0, torsoR * 0.88));
        const strapB = P[sx < 0 ? 'shoulderL' : 'shoulderR'].clone().add(new THREE.Vector3(-sx * 0.06, 0.02, 0.05));
        g.add(limb(strapA, strapB, 0.016, accentM));
      }
    }

    if (o.jacketStyle === 'puffer') {
      for (let i = 0; i < 4; i++) {
        const t = 0.15 + i * 0.24;
        const ring = new THREE.Mesh(new THREE.TorusGeometry(torsoR * 1.02, 0.018, 10, 36), jacketM);
        ring.position.copy(P.pelvis.clone().add(new THREE.Vector3(0, 0.08, 0))).lerp(P.chest, t);
        ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), chestDir);
        ring.scale.set(1.18, 0.86, 1);
        g.add(ring);
      }
    } else if (o.jacketStyle === 'anorak') {
      const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.09, 0.022), accentM);
      pocket.position.copy(P.pelvis).lerp(P.chest, 0.35).add(front.clone().multiplyScalar(torsoR * 0.86));
      pocket.quaternion.setFromUnitVectors(UP, chestDir);
      pocket.castShadow = true;
      g.add(pocket);
      // hood bunched up behind the neck
      const hood = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.05, 14, 28, Math.PI), jacketM);
      hood.position.copy(P.chest).add(new THREE.Vector3(0, 0.13, -0.02));
      hood.rotation.x = Math.PI / 2;
      hood.scale.set(1.15, 1, 0.8);
      hood.castShadow = true;
      g.add(hood);
    }

    // zipper / placket accent
    const zipA = P.pelvis.clone().lerp(P.chest, 0.5).add(front.clone().multiplyScalar(torsoR * 0.95));
    const zipB = P.chest.clone().add(new THREE.Vector3(0, 0.1, torsoR * 0.85));
    if (o.jacketStyle !== 'anorak') g.add(limb(zipA, zipB, 0.012, accentM));
    else g.add(limb(zipB.clone().add(new THREE.Vector3(0, -0.1, 0.01)), zipB, 0.012, accentM));

    // collar / neck gaiter
    const neck = P.chest.clone().lerp(P.head, 0.5);
    const gaiter = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.1, 0.13, 24), o.jacketStyle === 'shell' ? jacketM : accentM);
    gaiter.position.copy(neck).add(new THREE.Vector3(0, -0.02, 0));
    gaiter.castShadow = true;
    g.add(gaiter);

    // ---- arms ------------------------------------------------------------
    const armR = o.jacketStyle === 'puffer' ? 0.068 : 0.06;
    for (const s of ['L', 'R'] as const) {
      const sh = P[`shoulder${s}`];
      const el = P[`elbow${s}`];
      const ha = P[`hand${s}`];
      g.add(ball(sh, armR * 1.18, jacketM));
      g.add(limb(sh, el, armR * 1.1, jacketM, armR));
      g.add(ball(el, armR * 1.0, jacketM));
      const wrist = el.clone().lerp(ha, 0.82);
      g.add(limb(el, wrist, armR, jacketM, armR * 0.95));
      const cuff = new THREE.Mesh(new THREE.TorusGeometry(armR * 0.92, 0.014, 8, 20), accentM);
      cuff.position.copy(wrist);
      cuff.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), ha.clone().sub(el).normalize());
      g.add(cuff);
      g.add(ball(ha, 0.055, glovesM, [1, 1.15, 0.9]));
    }

    // ---- head ------------------------------------------------------------
    const head = P.head;
    g.add(ball(head, 0.105, skinM, [0.95, 1.05, 1]));
    if (o.headwear === 'helmet') {
      const shell = new THREE.Mesh(new THREE.SphereGeometry(0.128, 36, 22, 0, Math.PI * 2, 0, Math.PI * 0.56), headM);
      shell.position.copy(head).add(new THREE.Vector3(0, 0.012, -0.008));
      shell.scale.set(1, 1.02, 1.12);
      shell.castShadow = true;
      g.add(shell);
      // vents
      for (const x of [-0.03, 0.03]) {
        const vent = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.01, 0.09), frameM);
        vent.position.copy(head).add(new THREE.Vector3(x, 0.135, -0.01));
        g.add(vent);
      }
    } else {
      const beanie = new THREE.Mesh(new THREE.SphereGeometry(0.118, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.55), headM);
      beanie.position.copy(head).add(new THREE.Vector3(0, 0.02, 0));
      beanie.scale.set(1, 1.18, 1.05);
      beanie.castShadow = true;
      g.add(beanie);
      const fold = new THREE.Mesh(new THREE.TorusGeometry(0.112, 0.022, 12, 36), headM);
      fold.position.copy(head).add(new THREE.Vector3(0, 0.035, 0));
      fold.rotation.x = Math.PI / 2;
      g.add(fold);
      g.add(ball(head.clone().add(new THREE.Vector3(0, 0.17, 0)), 0.04, accentM));
    }
    // goggles: strap, frame and a curved mirrored lens
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.122, 0.016, 10, 40), accentM);
    strap.position.copy(head).add(new THREE.Vector3(0, 0.018, 0));
    strap.rotation.x = Math.PI / 2;
    strap.scale.set(1, 1.12, 1);
    g.add(strap);
    // goggles: a curved frame with a bulging mirrored lens
    const eyeY = 0.02;
    const band = (r: number, half: number, wrap: number) =>
      new THREE.SphereGeometry(r, 48, 12, Math.PI / 2 - wrap, wrap * 2, Math.PI / 2 - half - eyeY, half * 2);
    const frame = new THREE.Mesh(band(0.124, 0.36, 1.3), frameM);
    frame.position.copy(head);
    frame.scale.set(1.04, 1, 1.12);
    g.add(frame);
    const lensMesh = new THREE.Mesh(band(0.127, 0.29, 1.16), lensM);
    lensMesh.position.copy(head);
    lensMesh.scale.set(1.04, 1, 1.15);
    g.add(lensMesh);
    // face gaiter pulled up over nose and chin
    const gaiterM = fabric(o.accent, 0.95);
    const face = new THREE.Mesh(new THREE.SphereGeometry(0.112, 32, 16, Math.PI / 2 - 1.7, 3.4, Math.PI * 0.54, Math.PI * 0.4), gaiterM);
    face.position.copy(head).add(new THREE.Vector3(0, 0, 0.004));
    face.scale.set(1, 1.08, 1.06);
    g.add(face);

    // ---- equipment -------------------------------------------------------
    const gear = p.gear[p.discipline];
    const brand = brandById(gear.brand);
    const tex = this.topsheetTexture(brand, gear.colorway, p.discipline);
    const topM = new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.15 });
    const edgeM = new THREE.MeshStandardMaterial({ color: '#2a2d35', roughness: 0.3, metalness: 0.6 });

    if (p.discipline === 'snowboard') {
      const board = new THREE.Mesh(boardGeometry(1.52, 0.27), [topM, edgeM]);
      board.castShadow = true;
      board.receiveShadow = true;
      g.add(board);
      for (const s of ['L', 'R'] as const) {
        const f = P[`foot${s}`];
        const binding = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.05, 0.25), new THREE.MeshStandardMaterial({ color: brand.colorways[gear.colorway].accent, roughness: 0.5 }));
        binding.position.set(f.x, 0.05, 0);
        binding.rotation.y = s === 'L' ? 0.25 : -0.15;
        binding.castShadow = true;
        g.add(binding);
        const highback = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.16, 0.025), bootM);
        highback.position.set(f.x, 0.14, -0.1);
        highback.rotation.x = 0.25;
        g.add(highback);
      }
    } else {
      for (const s of ['L', 'R'] as const) {
        const f = P[`foot${s}`];
        const ski = new THREE.Mesh(skiGeometry(1.72, 0.095), [topM, edgeM]);
        ski.position.set(f.x, 0, 0.08);
        ski.castShadow = true;
        ski.receiveShadow = true;
        g.add(ski);
        const binding = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.32), new THREE.MeshStandardMaterial({ color: '#d9dde3', roughness: 0.35, metalness: 0.7 }));
        binding.position.set(f.x, 0.045, 0.03);
        binding.castShadow = true;
        g.add(binding);
        // pole
        const hand = P[`hand${s}`];
        const tip = new THREE.Vector3(hand.x * 1.55, 0.03, -0.22);
        const poleM = new THREE.MeshStandardMaterial({ color: '#c9ced6', metalness: 0.8, roughness: 0.25 });
        const pole = limb(hand.clone().add(new THREE.Vector3(0, 0.08, 0)), tip, 0.009, poleM);
        g.add(pole);
        const basket = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.006, 6, 20), new THREE.MeshStandardMaterial({ color: brand.colorways[gear.colorway].accent }));
        basket.position.copy(hand).lerp(tip, 0.92);
        basket.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tip.clone().sub(hand).normalize());
        g.add(basket);
      }
    }
    return this;
  }

  private topsheetTexture(brand: ReturnType<typeof brandById>, colorway: number, kind: Discipline) {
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
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach((m) => m.dispose());
      }
    });
    this.group.clear();
    this.textures.forEach((t) => t.dispose());
    this.textures = [];
  }
}

/** Board: rounded outline with sidecut, extruded, nose and tail lifted. */
function boardGeometry(len: number, width: number) {
  const s = new THREE.Shape();
  const r = width / 2;
  const half = len / 2 - r;
  const waist = 0.012;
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

/** Ski: pointed shovel at the front (+z), rounded twin tail. */
function skiGeometry(len: number, width: number) {
  const s = new THREE.Shape();
  const r = width / 2;
  const half = len / 2;
  s.moveTo(-half + r, -r);
  s.lineTo(half - 0.16, -r * 1.12);
  s.quadraticCurveTo(half, -r * 0.9, half, 0);
  s.quadraticCurveTo(half, r * 0.9, half - 0.16, r * 1.12);
  s.lineTo(-half + r, r);
  s.absarc(-half + r, 0, r, Math.PI / 2, (3 * Math.PI) / 2, false);
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.014, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 2, curveSegments: 16 });
  remapCapUVs(geo, len, width * 1.12);
  geo.rotateX(-Math.PI / 2);
  geo.rotateY(-Math.PI / 2);
  geo.translate(0, 0.012, 0);
  liftEnds(geo, 'z', len * 0.38, 0.11, 0.05);
  geo.computeVertexNormals();
  return geo;
}

/** Map cap UVs from shape-space metres into 0..1 over the outline bounds. */
function remapCapUVs(geo: THREE.ExtrudeGeometry, len: number, width: number) {
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const groups = geo.groups;
  const capEnd = groups.length ? groups[0].start + groups[0].count : uv.count;
  const index = geo.index;
  const touched = new Set<number>();
  for (let i = 0; i < capEnd; i++) {
    const vi = index ? index.getX(i) : i;
    if (touched.has(vi)) continue;
    touched.add(vi);
    uv.setXY(vi, uv.getX(vi) / len + 0.5, uv.getY(vi) / width + 0.5);
  }
  uv.needsUpdate = true;
}

function liftEnds(geo: THREE.BufferGeometry, axis: 'x' | 'z', start: number, front: number, back: number) {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const a = axis === 'x' ? pos.getX(i) : pos.getZ(i);
    const over = Math.abs(a) - start;
    if (over > 0) {
      const k = a > 0 ? front : back;
      pos.setY(i, pos.getY(i) + over * over * (k / 0.04));
    }
  }
}
