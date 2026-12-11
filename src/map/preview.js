import * as THREE from 'three';
import { createJacksonHoleMap } from './JacksonHoleMap.js';
import { createLifts } from '../lifts/index.js';

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
if (shot !== null) document.body.classList.add('shot');

const renderer = new THREE.WebGLRenderer({ antialias: true, logarithmicDepthBuffer: true, preserveDrawingBuffer: shot !== null });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.7;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 1, 80000);

const bar = document.querySelector('#bar i'), lstep = document.querySelector('#lstep');
const map = await createJacksonHoleMap({
  scene, renderer, quality: params.get('q') || 'high', base: './map/',
  onProgress: (f, label) => { bar.style.width = `${f * 100}%`; if (label) lstep.textContent = label; },
});
const L = Object.fromEntries(map.landmarks.map((l) => [l.name, l]));
const tram = L["Tram Top · Corbet's Cabin"];
const g = map.getHeightAt;
const lifts = createLifts({ scene, renderer, map, quality: params.get('q') || 'high', timeScale: Number(params.get('ts') || 1) });
window.__lifts = lifts;

// viewpoints: [camX, camZ, heightAboveGround, lookX, lookZ, lookHeightAboveGround]
const views = [
  ['Hero: summit & Corbet\'s from Rendezvous Bowl', tram.x + 650, tram.z + 1000, 260, tram.x, tram.z, -40],
  ['Above the tram, looking down Rendezvous Bowl', tram.x - 60, tram.z - 40, 140, tram.x + 1100, tram.z + 800, -100],
  ['Rendezvous Bowl from the south-east', tram.x + 900, tram.z + 300, 120, tram.x, tram.z, 0],
  ['Aerial: Rendezvous Mountain from the east', 1700, 1300, 650, tram.x, tram.z, -150],
  ['Tree line, lower mountain', 1200, 700, 2.5, 500, 300, 40],
  ['North face cliffs & bowls', tram.x - 200, tram.z - 1300, 350, tram.x, tram.z, 0],
];
{ // Corbet's: stand above the entrance, look down the slot
  const c = map.features.find((f) => f.name === "Corbet's Couloir").path; const a = c[0], b = c[Math.min(c.length - 1, 25)];
  const dx = b.x - a.x, dz = b.z - a.z, n = Math.hypot(dx, dz);
  views.push(["Corbet's & S&S couloirs from Tensleep Bowl", a.x + dx / n * 260 + dz / n * 40, a.z + dz / n * 260 - dx / n * 40, 45, a.x, a.z, -25]);
  views.push(['Trail map overview', 600, 1400, 1300, 200, -250, 0]);
}
{ // lift viewpoints, framed from the surveyed lift lines
  const LF = Object.fromEntries(lifts.lifts.map((l) => [l.id, l]));
  const station = (lf, which, back, side, h, lookIn = 6, lookH = 4) => {
    const f = lf.layout.frames[which], r = lf.layout.r, o = f.origin, i = f.inward;
    return [o.x - i.x * back + r.x * side, o.z - i.z * back + r.z * side, h, o.x + i.x * lookIn, o.z + i.z * lookIn, lookH];
  };
  const tower = (lf, k, back, side, h, lookH) => {
    const t = lf.layout.towers[k], d = lf.layout.d, r = lf.layout.r;
    return [t.base.x - d.x * back + r.x * side, t.base.z - d.z * back + r.z * side, h, t.base.x, t.base.z, lookH];
  };
  views.push(['Lifts: Aerial Tram tower', ...tower(LF.tram, 2, 120, 90, 25, 35)]);
  views.push(['Lifts: Sublette chairs', ...tower(LF.sublette, 5, 30, 14, 5, 8)]);
  views.push(['Lifts: Thunder base terminal', ...station(LF.thunder, 'bottom', 45, 30, 14, 8, 2)]);
  views.push(['Lifts: Bridger Gondola summit lodge', ...station(LF.bridger, 'top', 55, -30, 14, 10, 4)]);
  views.push(['Lifts: Tram dock, Teton Village', ...station(LF.tram, 'bottom', 70, 40, 14, 6, 8)]);
  views.push(['Lifts: Tram top & summit', ...station(LF.tram, 'top', 90, 50, 25, 8, 6)]);
  views.push(['Lifts: overview from the east', 2300, 900, 420, 700, -200, 50]);
}
// base area + lodges (OpenStreetMap buildings)
views.push(['Village: Teton Village base area', 3330, 820, 70, 3060, 470, 5]);
views.push(['Village: street by the tram dock', 3020, 590, 2.2, 3085, 470, 9]);
views.push(['Village: aerial over the base and lower mountain', 3700, 1500, 420, 2600, 200, 0]);
views.push(["Village: Corbet's Cabin at the tram top", -320, -500, 14, -385, -552, 3]);
views.push(['Village: Gondola summit lodge', 1050, -990, 22, 960, -1065, 4]);
views.push(['Village: Casper Restaurant', 2240, -520, 18, 2173, -582, 4]);
if (params.get('cam')) views.push(['Custom', ...params.get('cam').split(',').map(Number)]);
let vi = params.get('cam') ? views.length - 1 : Number(shot ?? 0) % views.length;
const look = new THREE.Euler(0, 0, 0, 'YXZ');
function setView(i) {
  const [, cx, cz, ch, lx, lz, lh] = views[i];
  camera.position.set(cx, g(cx, cz) + ch, cz);
  camera.lookAt(lx, g(lx, lz) + lh, lz);
  look.setFromQuaternion(camera.quaternion);
}
setView(vi);

// labels + trail-map overlay (runs, chutes, cat tracks, lift lines)
const ICON = { green: '●', blue: '■', black: '◆', 'double-black': '◆◆', expert: '◆◆' };
const ICOL = { green: '#2fbf4a', blue: '#2f7bff', black: '#fff', 'double-black': '#fff', expert: '#ff5a4f' };
const labelItems = [map.landmarks[0], ...map.features.filter((f) => !f.minor).map((f) => ({
  name: f.name, type: f.type, difficulty: f.difficulty, conf: f.conf,
  x: f.label[0], z: f.label[1], y: g(f.label[0], f.label[1]),
}))];
const labels = labelItems.map((l) => {
  const d = document.createElement('div'); d.className = 'lbl';
  const ic = l.difficulty ? `<span style="color:${ICOL[l.difficulty]};margin-right:5px">${ICON[l.difficulty]}</span>` : '';
  const sub = l.type && !['run', 'summit'].includes(l.type) ? `<span style="opacity:.6;font-weight:500;margin-left:6px">${l.type}</span>` : '';
  d.innerHTML = ic; d.append(l.name); d.insertAdjacentHTML('beforeend', sub);
  document.body.appendChild(d); return { l, d };
});
const overlay = new THREE.Group(); scene.add(overlay);
const LCOL = { green: 0x2fbf4a, blue: 0x2f7bff, black: 0x111111, 'double-black': 0x111111, expert: 0xff3b30 };
for (const f of map.features) {
  if (f.path.length < 2) continue;
  const pts = [];
  for (let i = 0; i < f.path.length - 1; i++) {
    const a = f.path[i], b = f.path[i + 1], n = Math.max(1, Math.ceil(a.distanceTo(b) / 8));
    for (let k = 0; k < n; k++) { const x = a.x + (b.x - a.x) * k / n, z = a.z + (b.z - a.z) * k / n; pts.push(new THREE.Vector3(x, g(x, z) + 2.5, z)); }
  }
  const last = f.path[f.path.length - 1]; pts.push(new THREE.Vector3(last.x, g(last.x, last.z) + 2.5, last.z));
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const lift = f.type === 'lift line';
  const mat = lift ? new THREE.LineDashedMaterial({ color: 0xffd400, dashSize: 14, gapSize: 10, fog: false })
    : new THREE.LineBasicMaterial({ color: LCOL[f.difficulty] ?? 0xffffff, fog: false });
  const line = new THREE.Line(geo, mat); if (lift) line.computeLineDistances(); overlay.add(line);
}
let showLabels = shot === null || params.get('labels') === '1';
document.getElementById('labels').onclick = () => { showLabels = !showLabels; };
document.getElementById('views').onclick = () => { touring = false; vi = (vi + 1) % views.length; setView(vi); };

// fly controls
const keys = {};
addEventListener('keydown', (e) => { keys[e.code] = true; });
addEventListener('keyup', (e) => { keys[e.code] = false; });
let drag = false;
renderer.domElement.addEventListener('pointerdown', () => { drag = true; touring = false; });
addEventListener('pointerup', () => { drag = false; });
addEventListener('pointermove', (e) => {
  if (!drag) return;
  look.y -= e.movementX * 0.003; look.x = THREE.MathUtils.clamp(look.x - e.movementY * 0.003, -1.5, 1.5);
  camera.quaternion.setFromEuler(look);
});

// cinematic tour (smooth spline around the summit, down the bowl, over the trees)
const T = (x, z, h) => new THREE.Vector3(x, g(x, z) + h, z);
const tourPts = [T(tram.x + 1600, tram.z + 1400, 300), T(tram.x + 700, tram.z + 500, 120), T(tram.x + 120, tram.z + 60, 40),
  T(tram.x - 200, tram.z - 350, 140), T(tram.x + 300, tram.z - 700, 90), T(tram.x + 900, tram.z - 300, 50),
  T(tram.x + 1500, tram.z + 300, 30), T(tram.x + 2300, tram.z + 1100, 40), T(tram.x + 2400, tram.z + 2000, 300)];
const tourLook = [tram, tram, L['Rendezvous Bowl'], L["Corbet's Couloir"], L["Corbet's Couloir"], L['Cheyenne Bowl'], L['Cheyenne Bowl'], tram, tram]
  .map((l) => new THREE.Vector3(l.x, l.y, l.z));
const tourCurve = new THREE.CatmullRomCurve3(tourPts, false, 'centripetal');
const lookCurve = new THREE.CatmullRomCurve3(tourLook, false, 'centripetal');
let touring = false, tt = 0;
document.getElementById('tour').onclick = () => { touring = true; tt = 0; };

const clock = new THREE.Timer();
const posEl = document.getElementById('pos');
const v = new THREE.Vector3();
function frame() {
  clock.update(); const dt = Math.min(clock.getDelta(), 0.1);
  if (touring) {
    tt += dt / 70; if (tt >= 1) { touring = false; tt = 1; }
    const e = tt < 0.5 ? 2 * tt * tt : 1 - (-2 * tt + 2) ** 2 / 2;
    camera.position.copy(tourCurve.getPoint(e)); camera.lookAt(lookCurve.getPoint(e)); look.setFromQuaternion(camera.quaternion);
  } else {
    const sp = (keys.ShiftLeft || keys.ShiftRight ? 400 : 60) * dt;
    v.set((keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0), (keys.KeyE ? 1 : 0) - (keys.KeyQ ? 1 : 0), (keys.KeyS ? 1 : 0) - (keys.KeyW ? 1 : 0));
    if (v.lengthSq()) { v.normalize().multiplyScalar(sp); v.applyQuaternion(camera.quaternion); camera.position.add(v); }
  }
  const floor = g(camera.position.x, camera.position.z) + 1.8;
  if (camera.position.y < floor) camera.position.y = floor;
  map.update(dt, camera);
  lifts.update(dt, camera);
  renderer.render(scene, camera);
  overlay.visible = showLabels;
  for (const { l, d } of labels) {
    v.set(l.x, l.y + 30, l.z).project(camera);
    let vis = showLabels && v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1;
    if (vis) { // hide labels hidden behind terrain
      for (let k = 1; k < 32 && vis; k++) {
        const f = k / 32, x = camera.position.x + (l.x - camera.position.x) * f, z = camera.position.z + (l.z - camera.position.z) * f;
        const y = camera.position.y + (l.y + 25 - camera.position.y) * f;
        if (g(x, z) > y + 2) vis = false;
      }
    }
    d.style.display = vis ? 'block' : 'none';
    if (vis) { d.style.left = `${(v.x * 0.5 + 0.5) * innerWidth}px`; d.style.top = `${(-v.y * 0.5 + 0.5) * innerHeight}px`; }
  }
  posEl.textContent = `${views[vi][0]} · elev ${Math.round(camera.position.y)} m (${Math.round(camera.position.y * 3.281)} ft)`;
  requestAnimationFrame(frame);
}
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });
const load = document.getElementById('load');
requestAnimationFrame(frame);
setTimeout(() => { load.style.opacity = 0; setTimeout(() => load.remove(), 900); window.__ready = true; }, shot !== null ? 0 : 300);
