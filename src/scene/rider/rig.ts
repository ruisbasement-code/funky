import * as THREE from 'three';
import type { Discipline } from '../../data/brands';

/**
 * Rider skeleton. A real THREE.Bone hierarchy with realistic proportions
 * (about 1.78 m tall) that clothing and gear meshes are parented to.
 *
 * Upper body is posed with forward kinematics (per-bone rotations). Legs are
 * solved with two-bone IK toward foot targets, so feet stay locked to skis or
 * the board in any pose, and gameplay can later plant them on terrain.
 *
 * Conventions: the rider faces +Z, their left is +X. Limb bones point down
 * their local -Y. A positive X rotation swings a hanging limb backward and a
 * negative one swings it forward.
 */

export type BoneName =
  | 'root' | 'hips' | 'spine' | 'chest' | 'neck' | 'head'
  | 'shoulderL' | 'upperArmL' | 'forearmL' | 'handL'
  | 'shoulderR' | 'upperArmR' | 'forearmR' | 'handR'
  | 'thighL' | 'shinL' | 'footL'
  | 'thighR' | 'shinR' | 'footR'
  | 'board';

export const DIMS = {
  hipHeight: 0.93,
  thigh: 0.43,
  shin: 0.41,
  ankle: 0.085,
  hipWidth: 0.095,
  spine: 0.1,
  chest: 0.22,
  neck: 0.22,
  head: 0.09,
  shoulderX: 0.175,
  shoulderY: 0.17,
  upperArm: 0.29,
  forearm: 0.26,
};

type Euler3 = [number, number, number];

/** A pose is a set of targets; anything missing falls back to neutral. */
export interface Pose {
  /** Hips position relative to root (metres). */
  hips: [number, number, number];
  /** Extra lift / rotation of the whole rider (airs). Degrees. */
  rootLift?: number;
  rootRot?: Euler3;
  /** FK rotations in degrees (XYZ). */
  rot: Partial<Record<BoneName, Euler3>>;
  /** Foot targets (ankle position in root space) and foot orientation (deg). */
  feet: { L: [number, number, number]; R: [number, number, number]; rotL: Euler3; rotR: Euler3 };
  /** Snowboard transform in root space; feet are then taken from the bindings. */
  board?: { pos: [number, number, number]; rot: Euler3 };
  /** Knee pole direction (root space), defaults to forward. */
  knees?: [number, number, number];
  /** Ski pole shaft directions in root space (tip direction). */
  poles?: { L: [number, number, number]; R: [number, number, number] };
}

export type PoseName = 'stance' | 'tuck' | 'trick';

const D = THREE.MathUtils.degToRad;

/** Binding positions along the board, in board space (ankle height above deck). */
export const BINDINGS = { L: new THREE.Vector3(0.25, 0.1, 0), R: new THREE.Vector3(-0.25, 0.1, 0) };

export const POSES: Record<Discipline, Record<PoseName, Pose>> = {
  ski: {
    stance: {
      hips: [0, 0.84, -0.1],
      rot: {
        spine: [16, 0, 0], chest: [10, 0, 0], neck: [-8, 0, 0], head: [-14, 0, 0],
        upperArmL: [-28, 0, 14], forearmL: [-40, 0, 0], handL: [10, 0, 0],
        upperArmR: [-28, 0, -14], forearmR: [-40, 0, 0], handR: [10, 0, 0],
      },
      feet: { L: [0.12, 0.085, 0.02], R: [-0.12, 0.085, 0.02], rotL: [0, 0, 0], rotR: [0, 0, 0] },
      poles: { L: [0.12, -1, -0.32], R: [-0.12, -1, -0.32] },
    },
    tuck: {
      hips: [0, 0.56, -0.2],
      rot: {
        spine: [48, 0, 0], chest: [22, 0, 0], neck: [-30, 0, 0], head: [-34, 0, 0],
        upperArmL: [-62, 0, 10], forearmL: [-70, 0, 0], handL: [20, 0, 0],
        upperArmR: [-62, 0, -10], forearmR: [-70, 0, 0], handR: [20, 0, 0],
      },
      feet: { L: [0.12, 0.085, 0.04], R: [-0.12, 0.085, 0.04], rotL: [0, 0, 0], rotR: [0, 0, 0] },
      poles: { L: [0.1, 0.3, -1], R: [-0.1, 0.3, -1] },
    },
    // cross-up: knees tucked, skis crossed, arms thrown out for the photo moment
    trick: {
      hips: [0, 0.8, -0.04],
      rootLift: 0.75,
      rootRot: [-14, 25, 18],
      rot: {
        spine: [26, 0, 0], chest: [12, -10, 0], neck: [-10, 12, 0], head: [-16, 18, 0],
        upperArmL: [-60, 0, 75], forearmL: [-25, 0, 0], handL: [0, 0, 0],
        upperArmR: [-20, 0, -55], forearmR: [-50, 0, 0], handR: [0, 0, 0],
      },
      feet: { L: [0.07, 0.42, 0.24], R: [-0.07, 0.4, 0.22], rotL: [8, -38, 18], rotR: [-6, 38, -18] },
      knees: [0, 0.4, 1],
      poles: { L: [0.8, -0.5, -0.4], R: [-0.4, -1, 0.35] },
    },
  },
  snowboard: {
    stance: {
      hips: [0, 0.83, -0.03],
      board: { pos: [0, 0, 0], rot: [0, 0, 0] },
      rot: {
        hips: [0, 8, 0], spine: [12, 6, 0], chest: [6, 8, 0], neck: [-6, -12, 0], head: [-8, -18, 0],
        upperArmL: [-12, 0, 28], forearmL: [-30, 0, 0],
        upperArmR: [-8, 0, -22], forearmR: [-28, 0, 0],
      },
      feet: { L: [0, 0, 0], R: [0, 0, 0], rotL: [0, 70, 0], rotR: [0, 100, 0] },
    },
    tuck: {
      hips: [0, 0.62, -0.06],
      board: { pos: [0, 0, 0], rot: [0, 0, -8] },
      rot: {
        hips: [0, 14, 0], spine: [34, 10, 0], chest: [16, 10, 0], neck: [-22, -18, 0], head: [-24, -24, 0],
        upperArmL: [-40, 0, 40], forearmL: [-55, 0, 0],
        upperArmR: [-55, 0, -12], forearmR: [-70, 0, 0],
      },
      feet: { L: [0, 0, 0], R: [0, 0, 0], rotL: [0, 70, 0], rotR: [0, 100, 0] },
    },
    // method-ish air: board pulled up behind, body arched
    trick: {
      hips: [0, 0.82, 0],
      rootLift: 0.8,
      rootRot: [0, 20, 0],
      board: { pos: [0, 0.42, -0.2], rot: [-40, 0, 12] },
      rot: {
        hips: [0, 10, 0], spine: [-8, 8, 0], chest: [-6, 10, 0], neck: [10, -20, 0], head: [6, -26, 0],
        upperArmL: [-150, 0, 40], forearmL: [-20, 0, 0],
        upperArmR: [30, 0, -30], forearmR: [-80, 0, 0],
      },
      feet: { L: [0, 0, 0], R: [0, 0, 0], rotL: [0, 70, 0], rotR: [0, 100, 0] },
      knees: [0, 0.2, 1],
    },
  },
};

export class Rig {
  readonly root = new THREE.Bone();
  readonly bones = {} as Record<BoneName, THREE.Bone>;
  readonly skeleton: THREE.Skeleton;

  private target: Pose;
  private current: {
    hips: THREE.Vector3;
    lift: number;
    rootQ: THREE.Quaternion;
    rot: Map<BoneName, THREE.Quaternion>;
    footL: THREE.Vector3;
    footR: THREE.Vector3;
    footQL: THREE.Quaternion;
    footQR: THREE.Quaternion;
    boardPos: THREE.Vector3;
    boardQ: THREE.Quaternion;
    knees: THREE.Vector3;
    poleL: THREE.Vector3;
    poleR: THREE.Vector3;
  };

  constructor(private discipline: Discipline, pose: PoseName = 'stance') {
    const b = this.bones;
    b.root = this.root;
    b.root.name = 'root';
    const add = (name: BoneName, parent: THREE.Bone, x: number, y: number, z: number) => {
      const bone = new THREE.Bone();
      bone.name = name;
      bone.position.set(x, y, z);
      parent.add(bone);
      b[name] = bone;
      return bone;
    };
    add('hips', b.root, 0, DIMS.hipHeight, 0);
    add('spine', b.hips, 0, DIMS.spine, 0);
    add('chest', b.spine, 0, DIMS.chest, 0);
    add('neck', b.chest, 0, DIMS.neck, 0);
    add('head', b.neck, 0, DIMS.head, 0);
    for (const [s, sx] of [['L', 1], ['R', -1]] as const) {
      add(`shoulder${s}`, b.chest, sx * DIMS.shoulderX, DIMS.shoulderY, 0);
      add(`upperArm${s}`, b[`shoulder${s}`], sx * 0.02, 0, 0);
      add(`forearm${s}`, b[`upperArm${s}`], 0, -DIMS.upperArm, 0);
      add(`hand${s}`, b[`forearm${s}`], 0, -DIMS.forearm, 0);
      add(`thigh${s}`, b.hips, sx * DIMS.hipWidth, -0.05, 0);
      add(`shin${s}`, b[`thigh${s}`], 0, -DIMS.thigh, 0);
      add(`foot${s}`, b[`shin${s}`], 0, -DIMS.shin, 0);
    }
    add('board', b.root, 0, 0, 0);
    this.skeleton = new THREE.Skeleton(Object.values(b));

    this.target = POSES[discipline][pose];
    this.current = {
      hips: new THREE.Vector3(),
      lift: 0,
      rootQ: new THREE.Quaternion(),
      rot: new Map(),
      footL: new THREE.Vector3(),
      footR: new THREE.Vector3(),
      footQL: new THREE.Quaternion(),
      footQR: new THREE.Quaternion(),
      boardPos: new THREE.Vector3(),
      boardQ: new THREE.Quaternion(),
      knees: new THREE.Vector3(0, 0, 1),
      poleL: new THREE.Vector3(0, -1, 0),
      poleR: new THREE.Vector3(0, -1, 0),
    };
    this.snap();
  }

  /** Current ski pole directions in root space. */
  poleDir(s: 'L' | 'R') {
    return s === 'L' ? this.current.poleL : this.current.poleR;
  }

  setPose(name: PoseName) {
    this.target = POSES[this.discipline][name];
  }

  /** Jump straight to the target pose with no blending. */
  snap() {
    this.blend(1);
    this.solve();
  }

  /** Ease toward the target pose; call once per frame. */
  update(dt: number) {
    this.blend(1 - Math.pow(0.0015, dt));
    this.solve();
  }

  private blend(k: number) {
    const t = this.target;
    const c = this.current;
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const toQ = (r?: Euler3) => q.setFromEuler(e.set(D(r?.[0] ?? 0), D(r?.[1] ?? 0), D(r?.[2] ?? 0)));

    c.hips.lerp(new THREE.Vector3(...t.hips), k);
    c.lift += ((t.rootLift ?? 0) - c.lift) * k;
    c.rootQ.slerp(toQ(t.rootRot), k);
    const names = Object.keys(this.bones) as BoneName[];
    for (const n of names) {
      if (n === 'root' || n === 'board' || n.startsWith('thigh') || n.startsWith('shin') || n.startsWith('foot')) continue;
      let cur = c.rot.get(n);
      if (!cur) c.rot.set(n, (cur = new THREE.Quaternion()));
      cur.slerp(toQ(t.rot[n]), k);
    }
    c.knees.lerp(new THREE.Vector3(...(t.knees ?? [0, 0, 1])), k).normalize();
    c.poleL.lerp(new THREE.Vector3(...(t.poles?.L ?? [0.1, -1, -0.3])).normalize(), k).normalize();
    c.poleR.lerp(new THREE.Vector3(...(t.poles?.R ?? [-0.1, -1, -0.3])).normalize(), k).normalize();

    if (t.board) {
      c.boardPos.lerp(new THREE.Vector3(...t.board.pos), k);
      c.boardQ.slerp(toQ(t.board.rot), k);
      // feet follow the bindings
      const bq = c.boardQ;
      const yawL = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, D(t.feet.rotL[1]), 0));
      const yawR = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, D(t.feet.rotR[1]), 0));
      c.footL.copy(BINDINGS.L).applyQuaternion(bq).add(c.boardPos);
      c.footR.copy(BINDINGS.R).applyQuaternion(bq).add(c.boardPos);
      c.footQL.slerp(bq.clone().multiply(yawL), k);
      c.footQR.slerp(bq.clone().multiply(yawR), k);
    } else {
      c.footL.lerp(new THREE.Vector3(...t.feet.L), k);
      c.footR.lerp(new THREE.Vector3(...t.feet.R), k);
      c.footQL.slerp(toQ(t.feet.rotL), k);
      c.footQR.slerp(toQ(t.feet.rotR).clone(), k);
    }
  }

  private solve() {
    const b = this.bones;
    const c = this.current;
    b.root.position.set(0, c.lift, 0);
    b.root.quaternion.copy(c.rootQ);
    b.hips.position.copy(c.hips);
    for (const [n, q] of c.rot) b[n].quaternion.copy(q);
    b.board.position.copy(c.boardPos);
    b.board.quaternion.copy(c.boardQ);
    b.root.updateMatrixWorld(true);
    this.solveLeg('L', c.footL, c.footQL);
    this.solveLeg('R', c.footR, c.footQR);
  }

  /** Analytic two-bone IK in root space, then foot orientation. */
  private solveLeg(s: 'L' | 'R', footTarget: THREE.Vector3, footQ: THREE.Quaternion) {
    const b = this.bones;
    const thigh = b[`thigh${s}`];
    const shin = b[`shin${s}`];
    const foot = b[`foot${s}`];
    const root = b.root;
    const rootInv = root.matrixWorld.clone().invert();

    const hip = new THREE.Vector3().setFromMatrixPosition(thigh.matrixWorld).applyMatrix4(rootInv);
    const a = DIMS.thigh;
    const c = DIMS.shin;
    const toT = footTarget.clone().sub(hip);
    const d = THREE.MathUtils.clamp(toT.length(), 0.05, a + c - 0.002);
    const dir = toT.normalize();
    const cosA = THREE.MathUtils.clamp((a * a + d * d - c * c) / (2 * a * d), -1, 1);
    const sinA = Math.sqrt(1 - cosA * cosA);
    const pole = this.current.knees.clone();
    const perp = pole.sub(dir.clone().multiplyScalar(pole.dot(dir))).normalize();
    const knee = hip.clone().add(dir.clone().multiplyScalar(a * cosA)).add(perp.clone().multiplyScalar(a * sinA));
    const ankle = hip.clone().add(dir.multiplyScalar(d));

    const rootQ = new THREE.Quaternion();
    root.getWorldQuaternion(rootQ);
    const orient = (bone: THREE.Bone, from: THREE.Vector3, to: THREE.Vector3, fwd: THREE.Vector3) => {
      const y = from.clone().sub(to).normalize(); // bone's +Y points back up the limb
      const z = fwd.clone().sub(y.clone().multiplyScalar(fwd.dot(y))).normalize();
      const x = new THREE.Vector3().crossVectors(y, z);
      const m = new THREE.Matrix4().makeBasis(x, y, z);
      const qRoot = new THREE.Quaternion().setFromRotationMatrix(m);
      const qWorld = rootQ.clone().multiply(qRoot);
      const parentQ = new THREE.Quaternion();
      bone.parent!.getWorldQuaternion(parentQ);
      bone.quaternion.copy(parentQ.invert().multiply(qWorld));
      bone.updateMatrixWorld(true);
    };
    orient(thigh, hip, knee, perp);
    // shin keeps the knee's forward direction
    const shinFwd = knee.clone().sub(hip).normalize().add(ankle.clone().sub(knee).normalize()).normalize();
    orient(shin, knee, ankle, perp.clone().add(shinFwd.multiplyScalar(0.0001)));

    const parentQ = new THREE.Quaternion();
    foot.parent!.getWorldQuaternion(parentQ);
    foot.quaternion.copy(parentQ.invert().multiply(rootQ.clone().multiply(footQ)));
  }
}
