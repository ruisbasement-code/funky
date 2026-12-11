import type { Discipline } from '../data/brands';
import type { Headwear, JacketStyle, Lens, PantsStyle } from '../data/outfits';

export interface Outfit {
  jacketStyle: JacketStyle;
  jacket: string;
  accent: string;
  pantsStyle: PantsStyle;
  pants: string;
  headwear: Headwear;
  headColor: string;
  lens: Lens;
  gloves: string;
  skin: string;
}

export interface Profile {
  name: string;
  discipline: Discipline;
  gear: Record<Discipline, { brand: string; colorway: number }>;
  outfit: Outfit;
}

export const DEFAULT_PROFILE: Profile = {
  name: 'Rider',
  discipline: 'snowboard',
  gear: {
    snowboard: { brand: 'northvane', colorway: 0 },
    ski: { brand: 'kestrel', colorway: 0 },
  },
  outfit: {
    jacketStyle: 'anorak',
    jacket: '#1b1b1e',
    accent: '#ff5a36',
    pantsStyle: 'cargo',
    pants: '#3d405b',
    headwear: 'helmet',
    headColor: '#f4f1ea',
    lens: 'gold',
    gloves: '#1b1b1e',
    skin: '#e8b48f',
  },
};

const KEY = 'powderline.profile.v1';
type Listener = (p: Profile) => void;
const listeners = new Set<Listener>();

function load(): Profile {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return structuredClone(DEFAULT_PROFILE);
    const p = JSON.parse(raw) as Partial<Profile>;
    return {
      ...structuredClone(DEFAULT_PROFILE),
      ...p,
      gear: { ...DEFAULT_PROFILE.gear, ...p.gear },
      outfit: { ...DEFAULT_PROFILE.outfit, ...p.outfit },
    };
  } catch {
    return structuredClone(DEFAULT_PROFILE);
  }
}

let current = load();

export const profile = {
  get: () => current,
  update(fn: (p: Profile) => void) {
    fn(current);
    try {
      localStorage.setItem(KEY, JSON.stringify(current));
    } catch {
      /* storage may be blocked in a sandboxed preview */
    }
    listeners.forEach((l) => l(current));
  },
  subscribe(l: Listener) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
};
