/** Where the player chose to drop in (set on the mountain map, read by the world). */
export interface DropSpot {
  zoneId: string;
  zoneName: string;
  run: string;
  difficulty: string | null;
  /** world x/z of the drop point (metres, +x east, -z north) */
  start: [number, number];
  /** unit x/z direction down the run from the drop point */
  dir: [number, number];
}

const KEY = 'powderline.drop.v1';

function load(): DropSpot | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as DropSpot) : null;
  } catch {
    return null;
  }
}

let current = load();

export const drop = {
  get: () => current,
  set(d: DropSpot) {
    current = d;
    try {
      localStorage.setItem(KEY, JSON.stringify(d));
    } catch {
      /* storage may be blocked in a sandboxed preview */
    }
  },
};
