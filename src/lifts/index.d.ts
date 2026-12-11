import type * as THREE from 'three';

export interface LiftInfo {
  id: string;
  name: string;
  kind: 'tram' | 'gondola' | 'chair';
  /** line end at the bottom / top terminal (deck level, world metres) */
  bottom: THREE.Vector3;
  top: THREE.Vector3;
  towers: number;
  carriers?: number;
  group: THREE.Group;
}

export interface LiftsOptions {
  scene: THREE.Scene;
  renderer: THREE.WebGLRenderer;
  /** the Jackson Hole map handle (uses getHeightAt, sky, sunDir, anchors, meta, group) */
  map: unknown;
  quality?: 'high' | 'medium' | 'low';
  /** speed multiplier for lift animation (default 1 = real time) */
  timeScale?: number;
}

export interface Lifts {
  group: THREE.Group;
  lifts: LiftInfo[];
  update(dt: number, camera: THREE.Camera): void;
  setTimeScale(s: number): void;
  dispose(): void;
}

export function createLifts(opts: LiftsOptions): Lifts;
