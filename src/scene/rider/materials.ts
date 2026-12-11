import * as THREE from 'three';

/**
 * Procedural fabric detail: a fine ripstop weave baked into a tiling normal
 * map, shared by every garment so jackets and pants read as real fabric
 * instead of plastic.
 */
let weave: THREE.Texture | null = null;

function weaveNormal(): THREE.Texture {
  if (weave) return weave;
  const N = 128;
  const h = new Float32Array(N * N);
  let s = 9;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const warp = Math.sin((x / N) * Math.PI * 2 * 32) * 0.5 + 0.5;
      const weft = Math.sin((y / N) * Math.PI * 2 * 32) * 0.5 + 0.5;
      const rip = x % 16 === 0 || y % 16 === 0 ? 0.6 : 0; // ripstop grid
      h[y * N + x] = warp * 0.35 + weft * 0.35 + rip + rnd() * 0.15;
    }
  }
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(N, N);
  const at = (x: number, y: number) => h[((y + N) % N) * N + ((x + N) % N)];
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * 1.2;
      const dy = (at(x, y + 1) - at(x, y - 1)) * 1.2;
      const n = new THREE.Vector3(-dx, -dy, 1).normalize();
      const o = (y * N + x) * 4;
      img.data[o] = (n.x * 0.5 + 0.5) * 255;
      img.data[o + 1] = (n.y * 0.5 + 0.5) * 255;
      img.data[o + 2] = (n.z * 0.5 + 0.5) * 255;
      img.data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  weave = new THREE.CanvasTexture(c);
  weave.wrapS = weave.wrapT = THREE.RepeatWrapping;
  weave.repeat.set(5, 5);
  return weave;
}

export function fabric(color: string, opts: { rough?: number; sheen?: boolean } = {}) {
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness: opts.rough ?? 0.78,
    metalness: 0,
    normalMap: weaveNormal(),
    normalScale: new THREE.Vector2(0.35, 0.35),
    sheen: opts.sheen ? 0.6 : 0.25,
    sheenRoughness: 0.6,
    sheenColor: new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.4),
  });
}

export const plastic = (color: string, rough = 0.35) =>
  new THREE.MeshPhysicalMaterial({ color, roughness: rough, clearcoat: 0.6, clearcoatRoughness: 0.3 });

export const matte = (color: string, rough = 0.85) => new THREE.MeshStandardMaterial({ color, roughness: rough });

export const metal = (color: string, rough = 0.3) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.85 });
