import * as THREE from 'three';

/**
 * Lift line layout from the terrain: station frames, tower positions/heights (placed where the
 * rope would otherwise come too close to the snow, like a real survey), rope polylines with sag
 * and the closed carrier loop with per-vertex speed factors.
 */
export function layoutLift(def, getHeightAt) {
  const B = new THREE.Vector2(...def.bottom), T = new THREE.Vector2(...def.top);
  const L = B.distanceTo(T);
  const d = new THREE.Vector3(T.x - B.x, 0, T.y - B.y).normalize();
  const r = new THREE.Vector3(-d.z, 0, d.x); // right, looking up the line
  const g = def.gauge, half = g / 2;
  const at = (s, lat = 0) => new THREE.Vector3(B.x + d.x * s + r.x * lat, 0, B.y + d.z * s + r.z * lat);
  const ground = (s, lat = 0) => { const p = at(s, lat); return getHeightAt(p.x, p.z); };
  // ground under the rope corridor (both rope sides + centre)
  const corridor = (s) => Math.max(ground(s, 0), ground(s, -half - 0.8), ground(s, half + 0.8));

  const kind = def.kind;
  const P = {
    tram: { hStation: 9, clr: 22, sag: 0.028, minH: 16, maxH: 62, maxSpan: 1700, maxRide: 1e9, edge: 60, keepOff: 110 },
    gondola: { hStation: 4.3, clr: def.clearance ?? 9, sag: 0.02, minH: def.minTowerH ?? 8, maxH: def.maxTowerH ?? 30, maxSpan: def.maxSpan ?? 210, maxRide: 32, edge: 18 },
    chair: { hStation: def.seats === 2 ? 3.05 : 3.2, clr: def.clearance ?? 7, sag: 0.016, minH: def.minTowerH ?? 7, maxH: def.maxTowerH ?? 20, maxSpan: def.maxSpan ?? 95, maxRide: 15, edge: 14 },
  }[kind];

  // station decks: ground at the line ends (stations extend away from the line)
  const maxG = (s0, s1) => { let m = -Infinity; for (let s = s0; s <= s1; s += 2) m = Math.max(m, corridor(s)); return m; };
  const deckB = Math.max(ground(0), maxG(0, 10) - 0.6), deckT = Math.max(ground(L), maxG(L - 10, L) - 0.6);
  const yB = deckB + P.hStation, yT = deckT + P.hStation;

  // ---- tower placement: forward greedy, each span reaches as far as the rope can while
  // clearing the snow (and, for chairs, not riding too high above it) ----
  const sagAt = (span, u) => 4 * P.sag * span * u * (1 - u);
  const ropeY = (a, b, s) => { const u = (s - a.s) / (b.s - a.s); return a.y + (b.y - a.y) * u - sagAt(b.s - a.s, u); };
  const req = (s) => {
    // clearance ramps down toward stations where carriers are near the deck
    const e = Math.min(s, L - s);
    const c = e < P.edge ? THREE.MathUtils.lerp(P.hStation * 0.8, P.clr, e / P.edge) : P.clr;
    return corridor(s) + c;
  };
  const ds = kind === 'tram' ? 4 : 2;
  const NS = Math.ceil(L / ds);
  const reqA = new Float32Array(NS + 1), corA = new Float32Array(NS + 1);
  for (let i = 0; i <= NS; i++) { const s = Math.min(L, i * ds); reqA[i] = req(s); corA[i] = corridor(s); }
  // [lo, hi] range of rope heights at s that make the span a→s valid
  const spanWindow = (a, s) => {
    let lo = -Infinity, hi = Infinity; const span = s - a.s;
    for (let i = Math.ceil((a.s + 2) / ds); i * ds < s - 1; i++) {
      const sp = i * ds, u = (sp - a.s) / span, sag = sagAt(span, u);
      lo = Math.max(lo, (reqA[i] - a.y * (1 - u) + sag) / u);
      hi = Math.min(hi, (corA[i] + P.maxRide - a.y * (1 - u) + sag) / u);
    }
    return [lo, hi];
  };
  const sup = [{ s: 0, y: yB, station: true }];
  // surveyed tower positions (OpenStreetMap pylons, world x/z): keep them, solve only the heights
  // OSM sometimes tags parts of a terminal as pylons, or misses towers: drop the ones crowding a
  // station or another tower, and fill spans the lift could not make with evenly spaced towers
  const fixed = [];
  const nearStation = kind === 'chair' ? 20 : kind === 'gondola' ? 30 : 40, minGap = kind === 'tram' ? 100 : 25;
  for (const s of (def.pylons || []).map(([x, z]) => (x - B.x) * d.x + (z - B.y) * d.z).sort((a, b) => a - b)) {
    if (s < nearStation || s > L - nearStation) continue;
    if (fixed.length && s - fixed[fixed.length - 1] < minGap) continue;
    fixed.push(s);
  }
  if (fixed.length && kind !== 'tram') {
    const ends = [0, ...fixed, L], filled = [];
    for (let i = 0; i < ends.length - 1; i++) {
      const n = Math.ceil((ends[i + 1] - ends[i]) / (P.maxSpan * 1.6));
      for (let k = 1; k < n; k++) filled.push(ends[i] + ((ends[i + 1] - ends[i]) * k) / n);
    }
    fixed.push(...filled); fixed.sort((a, b) => a - b);
  }
  if (fixed.length) {
    for (const s of fixed) sup.push({ s, y: corridor(s) + P.minH });
    sup.push({ s: L, y: yT, station: true });
    // raise towers until every span clears the snow by the required margin (stations stay put)
    for (let it = 0; it < 80; it++) {
      let changed = false;
      for (let i = 0; i < sup.length - 1; i++) {
        const a = sup[i], b = sup[i + 1];
        let worst = 0, wu = 0.5;
        for (let s = a.s + ds; s < b.s; s += ds) {
          const v = req(s) - ropeY(a, b, s);
          if (v > worst) { worst = v; wu = (s - a.s) / (b.s - a.s); }
        }
        if (worst < 0.05) continue;
        const wa = a.station ? 0 : 1 - wu, wb = b.station ? 0 : wu, n2 = wa * wa + wb * wb;
        if (n2 < 1e-4) continue;
        a.y += (worst * wa) / n2 + (wa ? 0.02 : 0); b.y += (worst * wb) / n2 + (wb ? 0.02 : 0); changed = true;
      }
      if (!changed) break;
    }
    // keep towers within buildable heights (the tram's tower 1 is the real maximum, about 60 m)
    const cap = kind === 'tram' ? P.maxH : P.maxH * 1.25;
    for (const q of sup) if (!q.station) q.y = Math.min(q.y, corridor(q.s) + cap);
    sup.pop();
  }
  for (let guard = 0; guard < 200 && !fixed.length; guard++) {
    const a = sup[sup.length - 1];
    if (a.s >= L - (P.keepOff ?? P.edge * 0.6) - 4) break;
    if (L - a.s <= P.maxSpan) { const [lo, hi] = spanWindow(a, L); if (yT >= lo - 0.01 && yT <= hi + 0.01) break; }
    let best = null;
    const sMax = Math.min(L - (P.keepOff ?? P.edge * 0.6), a.s + P.maxSpan);
    // score: progress up the line, penalised by tower height (real lines prefer even, modest towers)
    const k = kind === 'tram' ? 0.5 : 3.2;
    let bestScore = -Infinity;
    for (let s = sMax; s > Math.max(a.s + 8, P.keepOff ?? 0); s -= ds * 2) {
      const gs = corridor(s);
      const [lo, hi] = spanWindow(a, s);
      const y = Math.max(lo + 0.3, gs + P.minH);
      if (y <= gs + P.maxH && y <= hi) {
        const sc = (s - a.s) - k * (y - gs - P.minH);
        if (sc > bestScore) { bestScore = sc; best = { s, y }; }
      }
    }
    if (!best) { // nothing valid: take the tallest tower one short step ahead
      const s = Math.min(a.s + Math.max(20, P.maxSpan * 0.25), L - P.edge * 0.6);
      if (s <= a.s + 4) break;
      best = { s, y: corridor(s) + P.maxH };
    }
    sup.push(best);
  }
  sup.push({ s: L, y: yT, station: true });

  const towers = [];
  for (let i = 1; i < sup.length - 1; i++) {
    const a = sup[i - 1], c = sup[i], b = sup[i + 1];
    const base = at(c.s); base.y = ground(c.s);
    const angIn = Math.atan2(c.y - a.y, c.s - a.s), angOut = Math.atan2(b.y - c.y, b.s - c.s);
    towers.push({ s: c.s, base, ropeY: c.y, height: c.y - base.y, pitch: (angIn + angOut) / 2, bend: angIn - angOut, lowGround: Math.min(ground(c.s, -half), ground(c.s, half), base.y) });
  }

  // ---- rope polyline (centreline heights; lateral offset applied per side) ----
  const step = kind === 'tram' ? 8 : 3;
  const prof = []; // {s, y}
  for (let i = 0; i < sup.length - 1; i++) {
    const a = sup[i], b = sup[i + 1]; const n = Math.max(2, Math.ceil((b.s - a.s) / step));
    for (let k = 0; k < n; k++) { const s = a.s + ((b.s - a.s) * k) / n; prof.push({ s, y: ropeY(a, b, s) }); }
  }
  prof.push({ s: L, y: yT });
  const ropeLine = (lat, dy = 0) => prof.map((p) => { const v = at(p.s, lat); v.y = p.y + dy; return v; });

  const frames = {
    bottom: { origin: (() => { const v = at(0); v.y = deckB; return v; })(), inward: d.clone().negate(), deck: deckB, ropeY: yB },
    top: { origin: (() => { const v = at(L); v.y = deckT; return v; })(), inward: d.clone(), deck: deckT, ropeY: yT },
  };

  return { def, kind, B, T, L, d, r, g, half, at, ground, P, sup, towers, prof, ropeLine, frames };
}

/**
 * Closed carrier loop for circulating lifts (chairs, gondola): up line, top terminal U-turn,
 * down line, bottom terminal U-turn. Each vertex carries a speed factor (detachable carriers
 * slow right down inside the terminals).
 */
export function buildLoop(lay, { bw = 12, slow = 0.17, ramp = 9, detach = true } = {}) {
  const { d, r, half } = lay; const up = lay.def.upSide ?? 1;
  const pts = []; const spd = [];
  const push = (v, f) => { pts.push(v); spd.push(f); };
  const fB = lay.frames.bottom, fT = lay.frames.top;
  const sideLine = lay.ropeLine(up * half);
  const downLine = lay.ropeLine(-up * half).reverse();
  const inner = detach ? slow : 1;

  // terminal: from entry (on rope side `fromLat`) inward along `inward`, U-turn round the bullwheel, back out on the other side
  const terminal = (frame, fromLat, toLat) => {
    const o = frame.origin, inw = frame.inward, y = frame.ropeY;
    const P = (along, lat) => new THREE.Vector3(o.x + inw.x * along + r.x * lat, y, o.z + inw.z * along + r.z * lat);
    const rampLen = detach ? ramp : 0;
    // straight in
    const n1 = 6;
    for (let k = 1; k <= n1; k++) { const a = (bw * k) / n1; push(P(a, fromLat), a <= rampLen ? THREE.MathUtils.lerp(1, inner, a / Math.max(rampLen, 1e-3)) : inner); }
    // U-turn around the bullwheel centre: lateral cos, inward sin
    const n2 = 18;
    for (let k = 1; k < n2; k++) {
      const ph = (Math.PI * k) / n2;
      push(P(bw + half * Math.sin(ph), fromLat * Math.cos(ph)), inner);
    }
    // straight out
    for (let k = n1; k >= 1; k--) { const a = (bw * k) / n1; push(P(a, toLat), a <= rampLen ? THREE.MathUtils.lerp(1, inner, a / Math.max(rampLen, 1e-3)) : inner); }
  };

  sideLine.forEach((v) => push(v, 1));
  terminal(fT, up * half, -up * half);
  downLine.forEach((v) => push(v, 1));
  terminal(fB, -up * half, up * half);

  // cumulative time table
  const n = pts.length; const cumT = new Float32Array(n + 1); const v = lay.def.speed;
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    const len = a.distanceTo(b); const f = Math.max(0.05, (spd[i] + spd[(i + 1) % n]) / 2);
    cumT[i + 1] = cumT[i] + len / (v * f);
  }
  return { pts, spd, cumT, period: cumT[n] };
}

/** sample loop at time t → writes position and heading tangent */
export function sampleLoop(loop, t, outPos, outDir) {
  const { pts, cumT, period } = loop; const n = pts.length;
  t = ((t % period) + period) % period;
  let lo = 0, hi = n; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cumT[m] <= t) lo = m; else hi = m; }
  const a = pts[lo], b = pts[(lo + 1) % n]; const u = (t - cumT[lo]) / Math.max(1e-6, cumT[lo + 1] - cumT[lo]);
  outPos.lerpVectors(a, b, u);
  if (outDir) outDir.subVectors(b, a);
  return lo;
}
