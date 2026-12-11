import type * as THREE from 'three';

export interface Landmark {
  name: string; x: number; y: number; z: number;
  type?: string; difficulty?: 'green' | 'blue' | 'black' | 'double-black' | 'expert' | null; conf?: 'high' | 'medium' | 'low';
}

export interface MapFeature {
  name: string;
  type: 'run' | 'chute' | 'couloir' | 'bowl' | 'cat track' | 'lift line' | 'gate';
  difficulty: Landmark['difficulty'];
  /** how sure the placement is: high = researched coordinates, low = placed from descriptions */
  conf: 'high' | 'medium' | 'low';
  label: [number, number];
  path: THREE.Vector3[];
}

export interface JacksonHoleMapOptions {
  scene: THREE.Scene;
  renderer: THREE.WebGLRenderer;
  /** progress 0..1 with a short human-readable step label */
  onProgress?: (fraction: number, label?: string) => void;
  quality?: 'high' | 'medium' | 'low';
  /** URL prefix for the baked assets in public/map/ (default './map/') */
  base?: string;
}

export interface JacksonHoleMap {
  group: THREE.Group;
  sun: THREE.DirectionalLight;
  sky: THREE.Mesh;
  sunDir: THREE.Vector3;
  meta: Record<string, unknown>;
  landmarks: Landmark[];
  features: MapFeature[];
  /** key points: tram_top, corbets, ss, sublette_top/bottom, thunder_top/bottom, tram_base_dir (direction to Teton Village base, outside the section) */
  anchors: Record<string, THREE.Vector3>;
  spawn: { position: THREE.Vector3; lookAt: THREE.Vector3 };
  /** terrain height (metres above sea level) at world x/z; +x east, -z north */
  getHeightAt(x: number, z: number): number;
  update(dt: number, camera: THREE.Camera): void;
  dispose(): void;
}

export function createJacksonHoleMap(opts: JacksonHoleMapOptions): Promise<JacksonHoleMap>;
