import { ZONES, type ZoneDef } from './zones';

export type Difficulty = 'green' | 'blue' | 'black' | 'double-black' | 'expert' | null;

export interface Run {
  name: string;
  type: string;
  difficulty: Difficulty;
  offPiste: boolean;
  /** world x/z points, ordered downhill */
  path: [number, number][];
  /** metres */
  drop: number;
  length: number;
  topElev: number;
}

export interface Zone extends ZoneDef {
  list: Run[];
  /** where the pin sits (world x/z) */
  anchor: [number, number];
  /** bounding box of every run in the zone: [minX, minZ, maxX, maxZ] */
  bounds: [number, number, number, number];
  hardest: Difficulty;
}

export interface Lift {
  name: string;
  /** the part of the (straight) lift line that lies inside the map section */
  line: [number, number][];
}

export interface MountainData {
  /** x0/z0: the grid's NW corner in world metres (older bakes are centred on 0,0 and leave them out) */
  meta: { width: number; height: number; sizeX: number; sizeZ: number; hmin: number; hmax: number; x0: number; z0: number };
  heights: Float32Array;
  heightAt(x: number, z: number): number;
  zones: Zone[];
  lifts: Lift[];
  /** extra run segments that belong to no zone (drawn faintly for context) */
  extras: { path: [number, number][]; catTrack: boolean }[];
}

const RANK: Record<string, number> = { green: 0, blue: 1, black: 2, 'double-black': 3, expert: 4 };

/** Binary data ships as lossless RGB PNGs with a 6-byte length header (see tools/map/pack.py). */
async function bin<T>(url: string, Type: new (b: ArrayBuffer) => T): Promise<T> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(url);
  const bmp = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const cv = new OffscreenCanvas(bmp.width, bmp.height);
  const cx = cv.getContext('2d', { willReadFrequently: true })!;
  cx.drawImage(bmp, 0, 0);
  const px = cx.getImageData(0, 0, bmp.width, bmp.height).data;
  bmp.close();
  const rgb = new Uint8Array((px.length / 4) * 3);
  for (let i = 0, j = 0; i < px.length; i += 4) {
    rgb[j++] = px[i];
    rgb[j++] = px[i + 1];
    rgb[j++] = px[i + 2];
  }
  const n = rgb[0] | (rgb[1] << 8) | (rgb[2] << 16) | (rgb[3] << 24);
  return new Type(rgb.slice(6, 6 + n).buffer);
}

let cache: Promise<MountainData> | null = null;

export function loadMountain(base = './map/', onProgress?: (p: number) => void): Promise<MountainData> {
  return (cache ??= build(base, onProgress).catch((e) => {
    cache = null;
    throw e;
  }));
}

async function build(base: string, onProgress?: (p: number) => void): Promise<MountainData> {
  const [meta, features] = await Promise.all([
    fetch(base + 'meta.json').then((r) => r.json()),
    fetch(base + 'features.json').then((r) => r.json()),
  ]);
  onProgress?.(0.2);
  const h16 = await bin(base + 'height.bin.png', Uint16Array);
  onProgress?.(0.7);
  const { width: W, height: H, sizeX: SX, sizeZ: SZ, hmin, hmax } = meta;
  const heights = new Float32Array(W * H);
  const hs = (hmax - hmin) / 65535;
  for (let i = 0; i < heights.length; i++) heights[i] = hmin + h16[i] * hs;
  const x0: number = meta.x0 ?? -SX / 2;
  const z0: number = meta.z0 ?? -SZ / 2;
  meta.x0 = x0;
  meta.z0 = z0;
  const heightAt = (x: number, z: number) => {
    let u = ((x - x0) / SX) * (W - 1);
    let v = ((z - z0) / SZ) * (H - 1);
    u = Math.min(Math.max(u, 0), W - 1.001);
    v = Math.min(Math.max(v, 0), H - 1.001);
    const i = Math.floor(u);
    const j = Math.floor(v);
    const fu = u - i;
    const fv = v - j;
    const k = j * W + i;
    return (heights[k] * (1 - fu) + heights[k + 1] * fu) * (1 - fv) + (heights[k + W] * (1 - fu) + heights[k + W + 1] * fu) * fv;
  };

  type F = { name: string; type: string; difficulty: Difficulty; offPiste?: boolean; minor?: boolean; path: [number, number][] };
  const all = features.features as F[];
  const byName = new Map<string, F>();
  for (const f of all) if (!f.minor && !byName.has(f.name)) byName.set(f.name, f);

  const toRun = (f: F): Run => {
    let path = f.path.map(([x, z]) => [x, z] as [number, number]);
    if (heightAt(...path[0]) < heightAt(...path[path.length - 1])) path = path.reverse();
    let length = 0;
    let low = Infinity;
    const top = heightAt(...path[0]);
    for (let i = 0; i < path.length; i++) {
      const y = heightAt(...path[i]);
      low = Math.min(low, y);
      if (i) {
        const dx = path[i][0] - path[i - 1][0];
        const dz = path[i][1] - path[i - 1][1];
        const dy = y - heightAt(...path[i - 1]);
        length += Math.hypot(dx, dy, dz);
      }
    }
    return { name: f.name, type: f.type, difficulty: f.difficulty, offPiste: !!f.offPiste, path, drop: top - low, length, topElev: top };
  };

  const used = new Set<string>();
  const zones: Zone[] = ZONES.map((def) => {
    const list = def.runs.map((n) => byName.get(n)).filter((f): f is F => !!f).map(toRun);
    list.forEach((r) => used.add(r.name));
    const pts = list.flatMap((r) => r.path);
    const bounds: Zone['bounds'] = [
      Math.min(...pts.map((p) => p[0])),
      Math.min(...pts.map((p) => p[1])),
      Math.max(...pts.map((p) => p[0])),
      Math.max(...pts.map((p) => p[1])),
    ];
    // pin goes over the zone's drop-in area: the average of the starts, pulled toward the highest one
    const starts = list.map((r) => r.path[0]);
    const avg = starts.reduce((a, p) => [a[0] + p[0] / starts.length, a[1] + p[1] / starts.length], [0, 0]);
    const hi = list.reduce((a, r) => (r.topElev > a.topElev ? r : a), list[0]).path[0];
    const anchor: [number, number] = [avg[0] * 0.6 + hi[0] * 0.4, avg[1] * 0.6 + hi[1] * 0.4];
    const hardest = list.reduce<Difficulty>((a, r) => (r.difficulty && (a === null || RANK[r.difficulty] > RANK[a]) ? r.difficulty : a), null);
    return { ...def, list, anchor, bounds, hardest };
  });

  const inside = (p: [number, number]) => p[0] > x0 && p[0] < x0 + SX && p[1] > z0 && p[1] < z0 + SZ;
  const clip = (a: [number, number], b: [number, number]): [number, number][] => {
    // keep the part of a straight lift line that lies inside the section
    const out: [number, number][] = [];
    const n = 64;
    for (let i = 0; i <= n; i++) {
      const p: [number, number] = [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n];
      if (inside(p)) out.push(p);
    }
    return out;
  };
  type L = { name: string; bottom: [number, number]; top: [number, number] };
  const lifts: Lift[] = Object.values(features.lifts as Record<string, L>).map((l) => ({ name: l.name, line: clip(l.bottom, l.top) }));

  const extras = all
    .filter((f) => !used.has(f.name) && f.type !== 'lift line' && f.type !== 'gate' && f.path.length > 1)
    .map((f) => ({ path: f.path, catTrack: f.type === 'cat track' }));

  onProgress?.(1);
  return { meta, heights, heightAt, zones, lifts, extras };
}

export const DIFF_LABEL: Record<string, string> = {
  green: 'Easy',
  blue: 'Intermediate',
  black: 'Advanced',
  'double-black': 'Expert',
  expert: 'Extreme',
};

export const DIFF_COLOR: Record<string, string> = {
  green: '#33c47f',
  blue: '#2f7bff',
  black: '#1b1f33',
  'double-black': '#1b1f33',
  expert: '#ff4b2e',
};
