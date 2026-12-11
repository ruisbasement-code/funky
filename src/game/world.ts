import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { brandById } from '../data/brands';
import { Rider } from '../scene/rider';
import { drop, type DropSpot } from '../state/drop';
import { profile } from '../state/profile';
import { settings } from '../state/settings';
import { h, icon } from '../ui/dom';
import { button } from '../ui/kit';
import { showLoading } from '../ui/loading';
import type { Router, Screen } from '../ui/router';

/**
 * Hand-off point for the map. The terrain module lives in src/map/index.ts and
 * exports createJacksonHoleMap({ scene, renderer, onProgress }). It is picked
 * up automatically once that file exists; until then this screen shows a
 * placeholder after the loading screen.
 */
interface MapHandle {
  group: THREE.Object3D;
  sun?: THREE.DirectionalLight;
  getHeightAt(x: number, z: number): number;
  update?(dt: number, camera: THREE.Camera): void;
  dispose(): void;
  spawn?: { position: THREE.Vector3; lookAt?: THREE.Vector3 };
}
type MapModule = {
  createJacksonHoleMap(o: { scene: THREE.Scene; renderer: THREE.WebGLRenderer; onProgress?: (p: number) => void; quality?: 'high' | 'medium' | 'low' }): Promise<MapHandle>;
};

const mapModules = import.meta.glob<MapModule>('../map/index.ts');

/** Lifts (src/lifts): tram, gondola and chairlifts placed on the map. Optional, like the map. */
interface LiftsHandle {
  update(dt: number, camera: THREE.Camera): void;
  dispose(): void;
}
type LiftsModule = {
  createLifts(o: { scene: THREE.Scene; renderer: THREE.WebGLRenderer; map: MapHandle; quality?: 'high' | 'medium' | 'low' }): LiftsHandle;
};
const liftModules = import.meta.glob<LiftsModule>('../lifts/index.js');

/** Loading-screen art per difficulty, so the hand-off matches the line you picked. */
const LOAD_ART = {
  green: { scene: 'bluebird', seed: 12 },
  blue: { scene: 'bluebird', seed: 31 },
  black: { scene: 'goldenHour', seed: 44 },
  'double-black': { scene: 'dusk', seed: 19 },
  expert: { scene: 'alpenglow', seed: 7 },
} as const;

export function worldScreen(router: Router): Screen {
  const el = h('div', { class: 'world' });
  let raf = 0;
  let cleanup = () => {};

  const exit = () => router.go('menu');

  const enter = async () => {
    const spot = drop.get();
    const art = LOAD_ART[(spot?.difficulty as keyof typeof LOAD_ART) ?? 'black'] ?? LOAD_ART.black;
    const loader = Object.values(mapModules)[0];
    let ready: (() => void) | null = null;

    await showLoading({
      kicker: 'Dropping in',
      title: spot?.run ?? 'Rendezvous Mountain',
      subtitle: spot ? `${spot.zoneName} · Jackson Hole` : 'Jackson Hole · Summit 10,450 ft',
      scene: art.scene,
      seed: art.seed,
      minMs: 2600,
      task: async (progress) => {
        if (!loader) {
          // no map yet: just give the loading screen a proper moment
          for (let i = 1; i <= 10; i++) {
            await new Promise((r) => setTimeout(r, 180));
            progress(i / 10);
          }
          return;
        }
        const mod = await loader();
        progress(0.1);
        const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', logarithmicDepthBuffer: true });
        renderer.setPixelRatio(Math.min(2, devicePixelRatio));
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 0.7;
        renderer.shadowMap.enabled = settings.get().shadows;
        renderer.shadowMap.type = THREE.PCFShadowMap;
        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(settings.get().fov, 1, 0.5, 90000);
        const quality = settings.get().quality;
        const map = await mod.createJacksonHoleMap({
          scene,
          renderer,
          quality: quality === 'ultra' ? 'high' : quality,
          onProgress: (p) => progress(0.1 + p * 0.85),
        });
        const liftLoader = Object.values(liftModules)[0];
        let lifts: LiftsHandle | null = null;
        if (liftLoader) {
          const lm = await liftLoader();
          lifts = lm.createLifts({ scene, renderer, map, quality: quality === 'ultra' ? 'high' : quality });
        }
        progress(1);
        ready = () => mountMap(renderer, scene, camera, map, lifts, spot);
      },
    });

    if (ready) (ready as () => void)();
    else showPlaceholder();
  };

  const hud = () => {
    const p = profile.get();
    const spot = drop.get();
    const gear = p.gear[p.discipline];
    return h(
      'div',
      { class: 'world-hud' },
      button('ghost', 'Menu', exit, { icon: 'back', sfx: 'back' }),
      button('ghost', 'Map', () => router.go('map'), { icon: 'map', sfx: 'back' }),
      h('span', { class: 'hud-chip glass' }, icon(p.discipline === 'ski' ? 'ski' : 'board', 'icon sm'), `${p.name || 'Rider'} · ${brandById(gear.brand)[p.discipline].name}`),
      spot && h('span', { class: 'hud-chip glass' }, icon('flag', 'icon sm'), spot.run),
    );
  };

  const showPlaceholder = () => {
    el.classList.add('placeholder');
    el.replaceChildren(
      hud(),
      h(
        'div',
        { class: 'world-card glass' },
        h('span', { class: 'kicker' }, icon('mountain', 'icon sm'), 'Next up'),
        h('h2', { class: 'display panel-title' }, 'The mountain is being built'),
        h('p', { class: 'lead' }, 'Your rider and gear are saved. The Jackson Hole terrain plugs in right here as soon as it is ready, followed by lifts and the cabin.'),
        button('primary', 'Back to menu', exit, { iconAfter: 'arrow', sfx: 'back' }),
      ),
    );
  };

  const mountMap = (renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, map: MapHandle, lifts: LiftsHandle | null = null, spot: DropSpot | null = null) => {
    el.replaceChildren(renderer.domElement, hud());
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    let rider: { group: THREE.Group; dispose(): void } | null = null;
    if (spot) {
      // stand the rider at the top of the chosen line, facing down it, camera just behind
      rider = placeRider(scene, map, spot);
      const [dx, dz] = spot.dir;
      const at = rider.group.position;
      const cam = new THREE.Vector3(at.x - dx * 6.5, 0, at.z - dz * 6.5);
      cam.y = Math.max(at.y + 3, map.getHeightAt(cam.x, cam.z) + 1.8);
      camera.position.copy(cam);
      controls.target.set(at.x + dx * 2, at.y + 0.9, at.z + dz * 2);
      controls.minDistance = 2.5;
    } else if (map.spawn) {
      camera.position.copy(map.spawn.position);
      controls.target.copy(map.spawn.lookAt ?? map.spawn.position.clone().add(new THREE.Vector3(0, -50, -200)));
    } else {
      camera.position.set(0, map.getHeightAt(0, 0) + 600, 1500);
      controls.target.set(0, map.getHeightAt(0, 0), 0);
    }
    const fit = () => {
      renderer.setSize(window.innerWidth, window.innerHeight);
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
    };
    fit();
    window.addEventListener('resize', fit);
    const clock = new THREE.Timer();
    const loop = () => {
      clock.update();
      const dt = clock.getDelta();
      controls.update();
      map.update?.(dt, camera);
      lifts?.update(dt, camera);
      renderer.render(scene, camera);
      raf = requestAnimationFrame(loop);
    };
    loop();
    cleanup = () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', fit);
      controls.dispose();
      rider?.dispose();
      lifts?.dispose();
      map.dispose();
      renderer.dispose();
    };
  };

  return {
    el,
    hideBackdrop: false,
    enter: () => void enter(),
    leave: () => cleanup(),
    back: exit,
  };
}

/** The configured rider, standing at the drop point and leaning a little into the slope. */
function placeRider(scene: THREE.Scene, map: MapHandle, spot: DropSpot) {
  const rider = new Rider();
  rider.build(profile.get());
  const [x, z] = spot.start;
  const [dx, dz] = spot.dir;
  const y = map.getHeightAt(x, z);
  const e = 1.5;
  const n = new THREE.Vector3(map.getHeightAt(x - e, z) - map.getHeightAt(x + e, z), 2 * e, map.getHeightAt(x, z - e) - map.getHeightAt(x, z + e)).normalize();
  const up = new THREE.Vector3(0, 1, 0);
  const tilt = new THREE.Quaternion().setFromUnitVectors(up, n);
  const lean = new THREE.Quaternion().slerp(tilt, 0.5);
  const yaw = new THREE.Quaternion().setFromAxisAngle(up, Math.atan2(dx, dz));
  rider.group.quaternion.copy(lean).multiply(yaw);
  rider.group.position.set(x, y, z);
  rider.group.traverse((o) => (o.castShadow = true));
  scene.add(rider.group);
  return {
    group: rider.group,
    dispose: () => {
      scene.remove(rider.group);
      rider.dispose();
    },
  };
}
