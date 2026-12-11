import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';

/**
 * Environment map rendered from the map's own sky (plus a snow-bright lower hemisphere), so
 * steel, paint and glass on the lifts reflect the same sky as the scene.
 */
export function createLiftEnvironment(renderer, mapSky) {
  const envScene = new THREE.Scene();
  const sky = new Sky(); sky.scale.setScalar(50);
  if (mapSky?.material?.uniforms) {
    for (const [k, u] of Object.entries(mapSky.material.uniforms)) {
      const dst = sky.material.uniforms[k]; if (!dst) continue;
      if (u.value?.copy) dst.value.copy(u.value); else dst.value = u.value;
    }
  }
  envScene.add(sky);
  // sunlit snow below the horizon
  const ground = new THREE.Mesh(new THREE.CircleGeometry(60, 32), new THREE.MeshBasicMaterial({ color: 0xc9d3de }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -1.5; envScene.add(ground);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const rt = pmrem.fromScene(envScene, 0, 0.1, 200);
  pmrem.dispose(); sky.geometry.dispose(); sky.material.dispose(); ground.geometry.dispose(); ground.material.dispose();
  return rt;
}

export function createLiftMaterials(envMap) {
  const std = (o) => new THREE.MeshStandardMaterial({ envMap, envMapIntensity: 0.9, ...o });
  const M = {
    towerPaint: std({ color: 0x4f565d, metalness: 0.55, roughness: 0.48, envMapIntensity: 0.7 }),
    galv: std({ color: 0x9aa1a6, metalness: 0.7, roughness: 0.5 }),
    darkSteel: std({ color: 0x2b3036, metalness: 0.6, roughness: 0.38 }),
    rubber: std({ color: 0x141518, metalness: 0.0, roughness: 0.75 }),
    sheave: std({ color: 0xb8bec4, metalness: 0.8, roughness: 0.3 }),
    yellow: std({ color: 0xe0a51c, metalness: 0.2, roughness: 0.45 }),
    concrete: std({ color: 0x7e7a73, metalness: 0, roughness: 0.95 }),
    shell: std({ color: 0xd3d8dc, metalness: 0.15, roughness: 0.32 }),
    shellStripe: std({ color: 0x1f3550, metalness: 0.2, roughness: 0.35 }),
    timber: std({ color: 0x6a4a30, metalness: 0, roughness: 0.82 }),
    timberDark: std({ color: 0x3e2a1c, metalness: 0, roughness: 0.85 }),
    stone: std({ color: 0x7d776f, metalness: 0, roughness: 0.95 }),
    roof: std({ color: 0x2a2f34, metalness: 0.3, roughness: 0.55, envMapIntensity: 0.5 }),
    snow: std({ color: 0xf1f5fa, metalness: 0, roughness: 0.62, envMapIntensity: 0.6 }),
    snowPadFallback: std({ color: 0xe6ecf4, metalness: 0, roughness: 0.75, envMapIntensity: 0.5 }),
    glass: std({ color: 0x1b2a3a, metalness: 0.9, roughness: 0.06, envMapIntensity: 1.25 }),
    glassLit: std({ color: 0x3a3428, metalness: 0.5, roughness: 0.15, emissive: 0x2a1f10, emissiveIntensity: 0.6 }),
    tramRed: std({ color: 0xb3161f, metalness: 0.35, roughness: 0.3 }),
    tramWhite: std({ color: 0xe9ecef, metalness: 0.25, roughness: 0.35 }),
    gondolaBody: std({ color: 0x23272d, metalness: 0.45, roughness: 0.32 }),
    gondolaTrim: std({ color: 0xc7ccd1, metalness: 0.75, roughness: 0.28 }),
    seat: (c) => std({ color: c, metalness: 0.05, roughness: 0.6 }),
    interior: new THREE.MeshStandardMaterial({ color: 0x07090c, roughness: 1, metalness: 0 }),
    deck: std({ color: 0x55504a, metalness: 0.1, roughness: 0.9 }),
  };
  return M;
}
