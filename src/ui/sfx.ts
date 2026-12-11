import { settings } from '../state/settings';

/** Soft synthesized UI sounds: no audio files needed. */
let ctx: AudioContext | null = null;
const ac = () => (ctx ??= new AudioContext());

function blip(freq: number, dur: number, type: OscillatorType, gain: number, slide = 1) {
  const s = settings.get();
  const vol = (s.master / 100) * (s.sfx / 100) * gain;
  if (vol <= 0) return;
  try {
    const a = ac();
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, a.currentTime);
    o.frequency.exponentialRampToValueAtTime(freq * slide, a.currentTime + dur);
    g.gain.setValueAtTime(0, a.currentTime);
    g.gain.linearRampToValueAtTime(vol, a.currentTime + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + dur);
    o.connect(g).connect(a.destination);
    o.start();
    o.stop(a.currentTime + dur + 0.02);
  } catch {
    /* audio unavailable */
  }
}

export const sfx = {
  hover: () => blip(1250, 0.05, 'sine', 0.025),
  click: () => blip(620, 0.12, 'triangle', 0.09, 1.6),
  back: () => blip(520, 0.12, 'triangle', 0.08, 0.6),
  select: () => {
    blip(660, 0.1, 'sine', 0.07, 1.2);
    setTimeout(() => blip(990, 0.14, 'sine', 0.06, 1.1), 70);
  },
};

/** Wire hover/click sounds to anything with [data-sfx]. */
export function bindSfx(root: HTMLElement) {
  let last: Element | null = null;
  root.addEventListener('pointerover', (e) => {
    const t = (e.target as HTMLElement).closest('[data-sfx]');
    if (t && t !== last) sfx.hover();
    last = t;
  });
  root.addEventListener('click', (e) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>('[data-sfx]');
    if (!t) return;
    const kind = t.dataset.sfx;
    if (kind === 'back') sfx.back();
    else if (kind === 'select') sfx.select();
    else sfx.click();
  });
}
