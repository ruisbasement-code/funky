export interface Settings {
  quality: 'low' | 'medium' | 'high' | 'ultra';
  shadows: boolean;
  snowParticles: boolean;
  fov: number;
  master: number;
  music: number;
  sfx: number;
  units: 'metric' | 'imperial';
  cameraShake: boolean;
  invertY: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  quality: 'high',
  shadows: true,
  snowParticles: true,
  fov: 70,
  master: 80,
  music: 60,
  sfx: 70,
  units: 'imperial',
  cameraShake: true,
  invertY: false,
};

const KEY = 'powderline.settings.v1';

function load(): Settings {
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

let current = load();

export const settings = {
  get: () => current,
  set<K extends keyof Settings>(key: K, value: Settings[K]) {
    current = { ...current, [key]: value };
    try {
      localStorage.setItem(KEY, JSON.stringify(current));
    } catch {
      /* ignore */
    }
  },
  reset() {
    current = { ...DEFAULT_SETTINGS };
    try {
      localStorage.removeItem(KEY);
    } catch {
      /* ignore */
    }
  },
};
