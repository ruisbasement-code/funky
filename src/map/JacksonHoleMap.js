import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { createTerrainMaterial } from './terrainMaterial.js';
import { createVillage } from './village.js';
import {
  createSpruceGeometry, createSpruceMaterial, createRockGeometry, createRockMaterial,
} from './vegetation.js';

/**
 * Jackson Hole – upper Rendezvous Mountain section (Tram top, Corbet's, Rendezvous Bowl,
 * Cheyenne / Tensleep bowls) built from real elevation data at ~3.5 m resolution,
 * surrounded by a 44 km backdrop of the Teton Range at ~57 m.
 *
 * World units are metres. +X = east, -Z = north, Y = real elevation above sea level.
 * The section is centred on X/Z = 0.
 *
 * createJacksonHoleMap({ scene, renderer, onProgress, quality, base })
 *   -> Promise<{ group, sun, sky, meta, landmarks, getHeightAt(x,z), update(dt, camera), dispose() }>
 */
export async function createJacksonHoleMap({
  scene, renderer, onProgress = () => {}, quality = 'high', base = './map/',
} = {}) {
  const Q = {
    high: { stride: 1, farStride: 2, shadow: 4096, treeNear: 420, treeFar: 4200 },
    medium: { stride: 2, farStride: 2, shadow: 2048, treeNear: 300, treeFar: 3200 },
    low: { stride: 3, farStride: 3, shadow: 1024, treeNear: 180, treeFar: 2200 },
  }[quality] || {};

  let done = 0; const steps = 9;
  const tick = (label) => { done++; onProgress(Math.min(1, done / steps), label); };

  const url = (f) => base + f;
  // binary data ships as lossless RGB PNGs (3 bytes/pixel, 6-byte length header) - see tools/map/pack.py
  const bin = async (f, Type) => {
    const r = await fetch(url(f + '.png')); if (!r.ok) throw new Error(f);
    const bmp = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
    const cv = new OffscreenCanvas(bmp.width, bmp.height); const cx = cv.getContext('2d', { willReadFrequently: true });
    cx.drawImage(bmp, 0, 0); const px = cx.getImageData(0, 0, bmp.width, bmp.height).data; bmp.close();
    const rgb = new Uint8Array((px.length / 4) * 3);
    for (let i = 0, j = 0; i < px.length; i += 4) { rgb[j++] = px[i]; rgb[j++] = px[i + 1]; rgb[j++] = px[i + 2]; }
    const n = rgb[0] | (rgb[1] << 8) | (rgb[2] << 16) | (rgb[3] << 24);
    return new Type(rgb.slice(6, 6 + n).buffer);
  };
  const texLoader = new THREE.TextureLoader();
  const tex = (f) => new Promise((res, rej) => texLoader.load(url(f), (t) => {
    t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
    t.anisotropy = renderer.capabilities.getMaxAnisotropy(); res(t);
  }, undefined, rej));

  const meta = await (await fetch(url('meta.json'))).json();
  const featureData = await (await fetch(url('features.json'))).json();
  const villageData = await fetch(url('village.json')).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  tick('Reading survey data');
  const [h16, f16, normalTex, maskTex, runsTex, groundTex, farNormalTex, farMaskTex, treesF, rocksF] = await Promise.all([
    bin('height.bin', Uint16Array).then((v) => { tick('Elevation model'); return v; }),
    bin('far.bin', Uint16Array).then((v) => { tick('Teton Range backdrop'); return v; }),
    tex('normal.png'), tex('masks.png'), tex('runs.png'), tex('ground.png'), tex('far_normal.png'), tex('far_masks.png'),
    bin('trees.bin', Float32Array).then((v) => { tick('Forest survey'); return v; }),
    bin('rocks.bin', Float32Array),
  ]);
  tick('Snow & rock textures');

  const group = new THREE.Group(); group.name = 'JacksonHoleMap';

  // ---------- height fields ----------
  const W = meta.width, H = meta.height, SX = meta.sizeX, SZ = meta.sizeZ;
  // grid corner in world metres (the grid grew east to Teton Village; world (0,0) stays put)
  const x0 = meta.x0 ?? -SX / 2, z0 = meta.z0 ?? -SZ / 2, x1 = x0 + SX, z1 = z0 + SZ;
  const heights = new Float32Array(W * H);
  const hs = (meta.hmax - meta.hmin) / 65535;
  for (let i = 0; i < heights.length; i++) heights[i] = meta.hmin + h16[i] * hs;
  const FR = meta.far.res, FS = meta.far.size;
  const farH = new Float32Array(FR * FR);
  const fhs = (meta.far.hmax - meta.far.hmin) / 65535;
  for (let i = 0; i < farH.length; i++) farH[i] = meta.far.hmin + f16[i] * fhs;

  const bilinear = (arr, w, h, u, v) => {
    u = Math.min(Math.max(u, 0), w - 1.001); v = Math.min(Math.max(v, 0), h - 1.001);
    const i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j, k = j * w + i;
    return (arr[k] * (1 - fu) + arr[k + 1] * fu) * (1 - fv) + (arr[k + w] * (1 - fu) + arr[k + w + 1] * fu) * fv;
  };
  const inSection = (x, z) => x >= x0 && x <= x1 && z >= z0 && z <= z1;
  const getHeightAt = (x, z) => (inSection(x, z)
    ? bilinear(heights, W, H, ((x - x0) / SX) * (W - 1), ((z - z0) / SZ) * (H - 1))
    : bilinear(farH, FR, FR, ((x + FS / 2) / FS) * (FR - 1), ((z + FS / 2) / FS) * (FR - 1)));

  // ---------- grid builder ----------
  function grid(nx, nz, sx, sz, ox, oz, hfn) {
    const pos = new Float32Array(nx * nz * 3); const uv = new Float32Array(nx * nz * 2);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i, x = ox + (i / (nx - 1)) * sx, z = oz + (j / (nz - 1)) * sz;
      pos[k * 3] = x; pos[k * 3 + 1] = hfn(x, z, i, j); pos[k * 3 + 2] = z;
      uv[k * 2] = i / (nx - 1); uv[k * 2 + 1] = j / (nz - 1);
    }
    const idx = new Uint32Array((nx - 1) * (nz - 1) * 6); let p = 0;
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
      idx[p++] = a; idx[p++] = c; idx[p++] = b; idx[p++] = b; idx[p++] = c; idx[p++] = d;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeVertexNormals();
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }

  // detailed section (edges dropped to form a skirt hiding seams with the backdrop)
  const nx = Math.floor((W - 1) / Q.stride) + 1, nz = Math.floor((H - 1) / Q.stride) + 1;
  const terrainGeo = grid(nx, nz, SX, SZ, x0, z0, (x, z, i, j) => {
    const edge = i === 0 || j === 0 || i === nx - 1 || j === nz - 1;
    return heights[Math.min(j * Q.stride, H - 1) * W + Math.min(i * Q.stride, W - 1)] - (edge ? 60 : 0);
  });
  const terrainMat = createTerrainMaterial({ normalTex, maskTex, runsTex, groundTex, x0, z0, sizeX: SX, sizeZ: SZ, far: false });
  const terrain = new THREE.Mesh(terrainGeo, terrainMat);
  terrain.name = 'terrain'; terrain.receiveShadow = true; terrain.castShadow = true;
  group.add(terrain);
  tick('Building mountain');

  // backdrop: hole under the detailed section
  const fn = Math.floor((FR - 1) / Q.farStride) + 1;
  const farGeo = grid(fn, fn, FS, FS, -FS / 2, -FS / 2, (x, z) => {
    const h = bilinear(farH, FR, FR, ((x + FS / 2) / FS) * (FR - 1), ((z + FS / 2) / FS) * (FR - 1));
    const m = 25; const inside = x > x0 + m && x < x1 - m && z > z0 + m && z < z1 - m;
    return inside ? h - 80 : h;
  });
  const farMat = createTerrainMaterial({ normalTex: farNormalTex, maskTex: farMaskTex, x0: -FS / 2, z0: -FS / 2, sizeX: FS, sizeZ: FS, far: true });
  const farMesh = new THREE.Mesh(farGeo, farMat);
  farMesh.name = 'tetonBackdrop'; farMesh.receiveShadow = true;
  group.add(farMesh);

  // ---------- trees (chunked, 2 LODs, density falls off with distance) ----------
  const spruce0 = createSpruceGeometry({ lod: 0 }), spruce1 = createSpruceGeometry({ lod: 1 });
  const spruceMat = createSpruceMaterial();
  const CH = 256, cxN = Math.ceil(SX / CH), czN = Math.ceil(SZ / CH);
  const buckets = Array.from({ length: cxN * czN }, () => []);
  const nT = treesF.length / 4;
  for (let t = 0; t < nT; t++) {
    const x = treesF[t * 4], z = treesF[t * 4 + 1];
    const ci = Math.min(cxN - 1, Math.floor((x - x0) / CH)), cj = Math.min(czN - 1, Math.floor((z - z0) / CH));
    buckets[cj * cxN + ci].push(t);
  }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const tint = new THREE.Color();
  const chunks = [];
  const treeGroup = new THREE.Group(); treeGroup.name = 'trees'; group.add(treeGroup);
  for (let c = 0; c < buckets.length; c++) {
    const ids = buckets[c]; if (!ids.length) continue;
    // shuffle so that a prefix of instances is a uniform subset (used for distance thinning)
    for (let i = ids.length - 1; i > 0; i--) { const r = (Math.sin(i * 12.9898 + c) * 43758.5453) % 1; const j = Math.floor(Math.abs(r) * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
    const near = new THREE.InstancedMesh(spruce0, spruceMat, ids.length);
    const far = new THREE.InstancedMesh(spruce1, spruceMat, ids.length);
    ids.forEach((t, k) => {
      const x = treesF[t * 4], z = treesF[t * 4 + 1], hgt = treesF[t * 4 + 2], rot = treesF[t * 4 + 3];
      p.set(x, getHeightAt(x, z) - 0.4, z); q.setFromAxisAngle(up, rot);
      const wscale = 0.85 + ((k * 7919) % 100) / 330;
      s.set(hgt * wscale, hgt, hgt * wscale); m4.compose(p, q, s);
      near.setMatrixAt(k, m4); far.setMatrixAt(k, m4);
      const v = 0.82 + ((k * 104729) % 100) / 520; tint.setRGB(v, v * (0.97 + ((k * 31) % 7) / 100), v);
      near.setColorAt(k, tint); far.setColorAt(k, tint);
    });
    near.castShadow = far.castShadow = true; near.receiveShadow = far.receiveShadow = true;
    near.computeBoundingSphere(); far.computeBoundingSphere();
    const center = near.boundingSphere.center.clone();
    treeGroup.add(near, far);
    chunks.push({ near, far, center, n: ids.length });
  }
  tick('Planting forests');

  // ---------- boulders ----------
  const rockMat = createRockMaterial();
  const rockVariants = [1, 2, 3, 4].map((seed) => createRockGeometry({ seed, detail: 4 }));
  const nR = rocksF.length / 4; const per = [[], [], [], []];
  for (let r = 0; r < nR; r++) per[r % 4].push(r);
  per.forEach((ids, v) => {
    const im = new THREE.InstancedMesh(rockVariants[v], rockMat, ids.length);
    ids.forEach((r, k) => {
      const x = rocksF[r * 4], z = rocksF[r * 4 + 1], sc = rocksF[r * 4 + 2], rot = rocksF[r * 4 + 3];
      p.set(x, getHeightAt(x, z) - sc * 0.18, z); q.setFromEuler(new THREE.Euler(((k % 7) - 3) * 0.06, rot, ((k % 5) - 2) * 0.07));
      s.set(sc, sc * (0.7 + (k % 3) * 0.2), sc * (0.8 + (k % 4) * 0.1)); m4.compose(p, q, s); im.setMatrixAt(k, m4);
    });
    im.castShadow = true; im.receiveShadow = true; im.computeBoundingSphere(); im.name = 'rocks'; group.add(im);
  });

  // ---------- sky, sun, atmosphere ----------
  const sky = new Sky(); sky.scale.setScalar(200000); sky.name = 'sky';
  const su = sky.material.uniforms;
  su.turbidity.value = 1.6; su.rayleigh.value = 0.9; su.mieCoefficient.value = 0.003; su.mieDirectionalG.value = 0.82;
  if (su.cloudCoverage) { su.cloudCoverage.value = 0.07; su.cloudDensity.value = 0.18; su.cloudScale.value = 0.0005; su.cloudElevation.value = 0.6; }
  const sunElev = THREE.MathUtils.degToRad(24), sunAz = THREE.MathUtils.degToRad(205); // winter afternoon, SSW
  const sunDir = new THREE.Vector3(Math.cos(sunElev) * Math.sin(sunAz), Math.sin(sunElev), -Math.cos(sunElev) * Math.cos(sunAz)).normalize();
  su.sunPosition.value.copy(sunDir);
  group.add(sky);

  const sun = new THREE.DirectionalLight(0xffe9d2, 4.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(Q.shadow, Q.shadow);
  const sc = sun.shadow.camera; sc.left = -1400; sc.right = 1400; sc.top = 1400; sc.bottom = -1400; sc.near = 10; sc.far = 9000;
  const texelM = 2800 / Q.shadow; sun.shadow.bias = -0.0005; sun.shadow.normalBias = texelM * 1.6; sun.shadow.radius = 2;
  group.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight(0x9cc2ff, 0xe8edf5, 1.1); group.add(hemi);

  const fogColor = new THREE.Color(0xb9cde6);
  scene.fog = new THREE.FogExp2(fogColor, 0.000028);
  scene.background = fogColor;

  [terrainMat, farMat].forEach((m) => m.userData.uniforms.uSunDir.value.copy(sunDir));

  const landmarks = meta.landmarks.map((l) => ({ ...l, y: getHeightAt(l.x, l.z) }));
  // named runs, chutes, bowls, cat tracks, lift lines and gates (paths in world x/z metres)
  const features = featureData.features.map((f) => ({
    ...f, path: f.path.map(([x, z]) => new THREE.Vector3(x, getHeightAt(x, z), z)),
  }));
  const anchors = Object.fromEntries(Object.entries(featureData.anchors).map(([k, [x, z]]) => [k, new THREE.Vector3(x, getHeightAt(x, z), z)]));
  // Teton Village + on-mountain lodges (OpenStreetMap footprints)
  const village = villageData ? createVillage({ data: villageData, getHeightAt }) : null;
  if (village) group.add(village.group);
  scene.add(group);
  tick('Ready');

  // ---------- per-frame ----------
  let time = 0; const tmp = new THREE.Vector3(), fwd = new THREE.Vector3();
  function update(dt, camera) {
    village?.update(dt, camera);
    time += dt;
    spruceMat.userData.uniforms && (spruceMat.userData.uniforms.uTime.value = time);
    const cp = camera.position;
    terrainMat.userData.uniforms.uCamPos.value.copy(cp); farMat.userData.uniforms.uCamPos.value.copy(cp);
    // shadow frustum follows the area in front of the camera, snapped to texels to avoid shimmer
    camera.getWorldDirection(fwd);
    const focus = tmp.copy(cp).addScaledVector(fwd.setY(0).normalize(), 700);
    focus.y = getHeightAt(focus.x, focus.z);
    const texel = 2800 / Q.shadow; focus.x = Math.round(focus.x / texel) * texel; focus.z = Math.round(focus.z / texel) * texel;
    sun.target.position.copy(focus); sun.position.copy(focus).addScaledVector(sunDir, 4000);
    sun.target.updateMatrixWorld();
    // tree LOD + distance thinning
    for (const c of chunks) {
      const d = Math.hypot(c.center.x - cp.x, c.center.z - cp.z, (c.center.y - cp.y) * 0.5);
      const useNear = d < Q.treeNear + 180;
      c.near.visible = useNear; c.far.visible = !useNear && d < Q.treeFar;
      if (c.far.visible) c.far.count = Math.max(1, Math.floor(c.n * THREE.MathUtils.clamp(1400 / d, 0.25, 1)));
      c.far.castShadow = d < 1600;
    }
  }

  function dispose() {
    village?.dispose();
    scene.remove(group);
    group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    [terrainMat, farMat, spruceMat, rockMat, sky.material].forEach((m) => m.dispose());
    [normalTex, maskTex, runsTex, groundTex, farNormalTex, farMaskTex].forEach((t) => t.dispose());
    scene.fog = null;
  }

  // default camera spawn: hovering over Rendezvous Bowl, looking up at the summit ridge and Corbet's
  const t0 = landmarks[0];
  const spawnPos = new THREE.Vector3(t0.x + 900, 0, t0.z + 300); spawnPos.y = getHeightAt(spawnPos.x, spawnPos.z) + 120;
  const spawnLook = new THREE.Vector3(t0.x, 0, t0.z); spawnLook.y = getHeightAt(spawnLook.x, spawnLook.z);
  const spawn = { position: spawnPos, lookAt: spawnLook };

  // lift stations and towers from OpenStreetMap (world x/z), read by src/lifts
  const liftLines = featureData.lifts || {};
  return { group, sun, sky, sunDir, meta, landmarks, features, anchors, liftLines, village: villageData, spawn, getHeightAt, update, dispose };
}
