import * as THREE from 'three';
import { LIFTS } from './data.js';
import { layoutLift, buildLoop, sampleLoop } from './layout.js';
import { Parts, clearPartsCache } from './parts.js';
import { createLiftEnvironment, createLiftMaterials } from './materials.js';
import { createCableMaterial, buildCableGeometry } from './cable.js';
import {
  frameMatrix, chairTower, tramTower, chairGeometry, gondolaGeometry, tramCabinParts,
  chairTerminal, gondolaTerminal, tramTerminal, cabin, snowPad,
} from './models.js';

/**
 * Ski lifts of Jackson Hole's Rendezvous Mountain: Aerial Tram, Bridger Gondola, Sublette,
 * Thunder and Marmot. Towers are surveyed from the terrain at load time, carriers circulate
 * with detach/slow-down in the terminals, the tram runs its jig-back cycle.
 *
 * createLifts({ scene, renderer, map, quality, timeScale }) -> { group, lifts, update(dt, camera), dispose() }
 */
export function createLifts({ scene, renderer, map, quality = 'high', timeScale = 1 } = {}) {
  const getHeightAt = map.getHeightAt;
  const group = new THREE.Group(); group.name = 'lifts';
  const envRT = createLiftEnvironment(renderer, map.sky);
  const M = createLiftMaterials(envRT.texture);
  // snow pads reuse the terrain's own material so they blend into the mountain seamlessly
  const terrainMat = map.group?.getObjectByName('terrain')?.material, farMat = map.group?.getObjectByName('tetonBackdrop')?.material;
  const meta = map.meta || {};
  const gx0 = meta.x0 ?? -(meta.sizeX || 0) / 2, gz0 = meta.z0 ?? -(meta.sizeZ || 0) / 2; // grid corner (the grid is not centred on world 0,0)
  const inSection = (x, z) => !meta.sizeX || (x > gx0 + 30 && x < gx0 + meta.sizeX - 30 && z > gz0 + 30 && z < gz0 + meta.sizeZ - 30);
  const seatMats = new Map();
  const seatOf = (c) => { if (!seatMats.has(c)) seatMats.set(c, createLiftMaterials(envRT.texture).seat(c)); return seatMats.get(c); };
  M.seat = seatOf;
  const cableMat = createCableMaterial();
  if (map.sunDir) cableMat.uniforms.uSunDir.value.copy(map.sunDir);
  const nearDist = quality === 'low' ? 140 : quality === 'medium' ? 200 : 260;
  const farDist = quality === 'low' ? 2200 : 3800;

  const anchors = map.anchors || {};
  const anchor = (name) => { const a = anchors[name]; if (!a) return null; return Array.isArray(a) ? [a[0], a[a.length - 1]] : [a.x, a.z]; };

  const lifts = []; const animated = [];
  const tmp = new THREE.Vector3(), dir = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ');
  const m4 = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1);

  for (const src of LIFTS) {
    const def = { ...src };
    if (def.anchors) {
      const a = anchor(def.anchors[0]), b = anchor(def.anchors[1]);
      if (a) def.bottom = a; if (b) def.top = b;
    }
    // OpenStreetMap stations and towers baked with the map win over the fallbacks above
    const osm = map.liftLines?.[def.id];
    if (osm) { def.bottom = osm.bottom; def.top = osm.top; def.pylons = osm.pylons; delete def.offsetBottom; delete def.offsetTop; }
    if (def.offsetBottom) def.bottom = [def.bottom[0] + def.offsetBottom[0], def.bottom[1] + def.offsetBottom[1]];
    if (def.offsetTop) def.top = [def.top[0] + def.offsetTop[0], def.top[1] + def.offsetTop[1]];
    const lay = layoutLift(def, getHeightAt);
    const P = new Parts();
    const cables = [];

    // ---------- towers ----------
    lay.towers.forEach((t, i) => {
      P.push(frameMatrix(t.base, lay.d));
      if (def.kind === 'tram') tramTower(P, M, t, { gauge: def.gauge });
      else chairTower(P, M, t, { gauge: def.gauge, big: def.kind === 'gondola', number: i + 1 });
      P.pop();
    });

    // ---------- terminals ----------
    const up = def.upSide ?? 1;
    const footMin = (frame, xs, zs) => {
      const fm = frameMatrix(frame.origin, frame.inward); let mn = Infinity;
      for (const x of xs) for (const z of zs) { tmp.set(x, 0, z).applyMatrix4(fm); mn = Math.min(mn, getHeightAt(tmp.x, tmp.z)); }
      return mn;
    };
    const localUpLat = (frame) => { // sign of the up-rope side in the terminal's local x
      const lx = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), frame.inward);
      return Math.sign(lx.dot(lay.r) * up) || 1;
    };
    for (const which of ['bottom', 'top']) {
      const f = lay.frames[which]; const isTop = which === 'top';
      const span = def.gauge / 2 + 6;
      P.push(frameMatrix(f.origin, f.inward));
      if (def.kind === 'tram') {
        const Lb = isTop ? 20 : 26;
        const fd = f.deck - footMin(f, [-span - 6, 0, span + 6], [-8, 0, Lb / 2, Lb]) + 1;
        tramTerminal(P, M, { gauge: def.gauge, isTop, footDepth: fd });
        if (isTop) {
          const cx = -(def.gauge / 2 + 17), cz = 10; tmp.set(cx, 0, cz).applyMatrix4(frameMatrix(f.origin, f.inward));
          const gy = getHeightAt(tmp.x, tmp.z);
          cabin(P, M, cx, gy - f.deck, cz, 0.3, Math.max(1, gy - footMin(f, [cx - 4, cx + 4], [cz - 3, cz + 3]) + 0.5));
        }
      } else if (def.kind === 'gondola') {
        const Lb = isTop ? 34 : 30;
        const fd = f.deck - footMin(f, [-span - 2, 0, span + 2], [-2, Lb / 2, Lb]) + 1;
        gondolaTerminal(P, M, { gauge: def.gauge, hRope: lay.P.hStation, isTop, footDepth: fd });
      } else {
        const bw = def.detach ? 12 : 2.5;
        const deckLen = def.detach ? 22 : 9;
        const fd = f.deck - footMin(f, [-span, 0, span], [-6, deckLen / 2, deckLen]) + 0.8;
        chairTerminal(P, M, { gauge: def.gauge, hRope: lay.P.hStation, detach: def.detach, bw, isTop, footDepth: fd, upLat: localUpLat(f), deckLen });
      }
      P.pop();
      // groomed snow pad around the terminal
      const fm = frameMatrix(f.origin, f.inward); const hw = def.gauge / 2;
      const rect = def.kind === 'tram' ? [-hw - 7, hw + 7, -9, isTop ? 20 : 26]
        : def.kind === 'gondola' ? [-hw - 6, hw + 6, -6, isTop ? 34 : 30]
        : def.detach ? [-hw - 4, hw + 4, -10, 24] : [-hw - 3.5, hw + 3.5, -9, 9];
      M.padSnow = (inSection(f.origin.x, f.origin.z) ? terrainMat : farMat) || M.snowPadFallback;
      snowPad(P, M, fm, rect, f.deck + (def.kind === 'chair' ? 0.1 : def.kind === 'tram' ? 0.55 : 0.0), getHeightAt, def.kind === 'chair' ? 12 : 18);
    }
    const staticGroup = P.build(def.id);
    group.add(staticGroup);

    const L = { id: def.id, name: def.name, kind: def.kind, layout: lay, group: staticGroup, bottom: lay.frames.bottom.origin.clone(), top: lay.frames.top.origin.clone(), towers: lay.towers.length };
    lifts.push(L);

    // ---------- carriers, ropes ----------
    if (def.kind === 'tram') {
      const half = lay.half;
      const tracks = [];
      for (const s of [up, -up]) {
        const fB = lay.frames.bottom, fT = lay.frames.top;
        const line = lay.ropeLine(s * half);
        const pin = (f, along) => new THREE.Vector3(f.origin.x + f.inward.x * along + lay.r.x * s * half, f.ropeY, f.origin.z + f.inward.z * along + lay.r.z * s * half);
        const path = [pin(fB, 10), ...line, pin(fT, 9)];
        tracks.push(path);
        for (const o of [-0.45, 0.45]) {
          const off = lay.r.clone().multiplyScalar(o);
          const ext = [pin(fB, 22), ...line, pin(fT, 17)];
          cables.push({ points: ext.map((p) => p.clone().add(off)), radius: 0.03 });
        }
        cables.push({ points: [pin(fB, 20), ...line, pin(fT, 15)].map((p) => p.clone().add(new THREE.Vector3(0, -0.95, 0))), radius: 0.022 });
      }
      const cabs = tracks.map((path) => {
        const { carriage, cabin: cab, pivotY } = tramCabinParts(M);
        const cum = [0]; for (let i = 1; i < path.length; i++) cum.push(cum[i - 1] + path[i].distanceTo(path[i - 1]));
        group.add(carriage, cab);
        return { path, cum, len: cum[cum.length - 1], carriage, cab, pivotY, swing: 0, swingV: 0, lastV: 0 };
      });
      const S = cabs[0].len, v = def.speed, acc = 0.55;
      const tAcc = v / acc, dAcc = 0.5 * acc * tAcc * tAcc;
      const travel = S > 2 * dAcc ? 2 * tAcc + (S - 2 * dAcc) / v : 2 * Math.sqrt(S / acc);
      const posAt = (tt) => { // distance along track for time into a run
        if (S <= 2 * dAcc) { const th = travel / 2; return tt < th ? 0.5 * acc * tt * tt : S - 0.5 * acc * (travel - tt) ** 2; }
        if (tt < tAcc) return 0.5 * acc * tt * tt;
        if (tt > travel - tAcc) return S - 0.5 * acc * (travel - tt) ** 2;
        return dAcc + (tt - tAcc) * v;
      };
      const cycle = 2 * (travel + def.dwell);
      let tTram = def.dwell * 0.6 + travel * 0.35; // start mid-run so both cabins are out on the line
      const at = (c, s) => {
        let i = 1; while (i < c.cum.length - 1 && c.cum[i] < s) i++;
        const a = c.path[i - 1], b = c.path[i]; const u = (s - c.cum[i - 1]) / Math.max(1e-6, c.cum[i] - c.cum[i - 1]);
        return { p: tmp.copy(a).lerp(b, THREE.MathUtils.clamp(u, 0, 1)), d: dir.subVectors(b, a) };
      };
      animated.push((dt) => {
        tTram = (tTram + dt) % cycle;
        let sA; const tc = tTram;
        if (tc < travel) sA = posAt(tc);
        else if (tc < travel + def.dwell) sA = S;
        else if (tc < 2 * travel + def.dwell) sA = S - posAt(tc - travel - def.dwell);
        else sA = 0;
        [sA, S - sA].forEach((s, k) => {
          const c = cabs[k]; const { p, d } = at(c, s);
          const heading = Math.atan2(lay.d.x, lay.d.z); const pitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
          c.carriage.position.copy(p); c.carriage.rotation.set(-pitch, heading, 0, 'YXZ');
          // pendulum swing driven by acceleration along the line
          const vel = dt > 0 ? (s - (c.lastS ?? s)) / dt : 0; const a = dt > 0 ? (vel - c.lastV) / dt : 0; c.lastS = s; c.lastV = vel;
          c.swingV += (-c.swing * 1.1 - c.swingV * 0.35 - a * 0.05) * dt; c.swing += c.swingV * dt;
          c.cab.position.set(p.x, p.y + c.pivotY, p.z); c.cab.rotation.set(c.swing, heading, 0, 'YXZ');
        });
      });
    } else {
      const isG = def.kind === 'gondola';
      const loop = buildLoop(lay, { bw: isG ? 16 : def.detach ? 12 : 2.5, detach: isG || def.detach, slow: isG ? 0.12 : 0.17, ramp: isG ? 10 : 9 });
      cables.push({ points: [...loop.pts, loop.pts[0]], radius: isG ? 0.027 : 0.024 });
      const interval = (def.seats * 3600) / def.capacity;
      const N = Math.max(4, Math.round(loop.period / interval));
      const g0 = isG ? gondolaGeometry(M) : chairGeometry(M, { seats: def.seats, color: def.chairColor, detach: def.detach });
      const g1 = isG ? gondolaGeometry(M, { lod: 1 }) : chairGeometry(M, { seats: def.seats, color: def.chairColor, detach: def.detach, lod: 1 });
      const near = new THREE.InstancedMesh(g0.geometry, g0.materials, N);
      const far = new THREE.InstancedMesh(g1.geometry, g1.materials, N);
      near.castShadow = true; near.receiveShadow = true; far.castShadow = false; far.receiveShadow = true;
      near.frustumCulled = far.frustumCulled = false;
      near.name = def.id + '-carriers'; far.name = def.id + '-carriers-far';
      group.add(near, far);
      let tl = Math.random() * loop.period;
      const spacing = loop.period / N;
      L.carriers = N; L.loop = loop;
      animated.push((dt, cam) => {
        tl += dt;
        let nn = 0, nf = 0; const cp = cam.position;
        for (let i = 0; i < N; i++) {
          const seg = sampleLoop(loop, tl + i * spacing, tmp, dir);
          const dx = tmp.x - cp.x, dy = tmp.y - cp.y, dz = tmp.z - cp.z; const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
          if (dist > farDist) continue;
          const heading = Math.atan2(dir.x, dir.z);
          const onLine = loop.spd[seg] > 0.99;
          const sw = onLine ? Math.sin(tl * 1.3 + i * 1.7) * 0.03 : 0;
          const roll = onLine ? Math.sin(tl * 0.7 + i * 2.3) * 0.015 : 0;
          e.set(sw, heading, roll); q.setFromEuler(e); m4.compose(tmp, q, one);
          if (dist < nearDist) near.setMatrixAt(nn++, m4); else far.setMatrixAt(nf++, m4);
        }
        near.count = nn; far.count = nf;
        near.instanceMatrix.needsUpdate = true; far.instanceMatrix.needsUpdate = true;
      });
    }
    const cg = buildCableGeometry(cables);
    const cableMesh = new THREE.Mesh(cg, cableMat); cableMesh.name = def.id + '-ropes'; cableMesh.frustumCulled = false;
    cableMesh.renderOrder = 2;
    group.add(cableMesh);
  }

  scene.add(group);
  const res = new THREE.Vector2();
  function update(dt, camera) {
    const t = Math.min(dt, 0.1) * timeScale;
    renderer.getSize(res); cableMat.uniforms.uRes.value.copy(res);
    for (const f of animated) f(t, camera);
  }
  function dispose() {
    scene.remove(group);
    group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    const mats = new Set([cableMat, ...seatMats.values()]);
    for (const v of Object.values(M)) if (v?.isMaterial && v !== terrainMat && v !== farMat) mats.add(v);
    mats.forEach((m) => m.dispose());
    envRT.dispose(); clearPartsCache();
  }
  return { group, lifts, update, dispose, setTimeScale: (s) => { timeScale = s; } };
}
