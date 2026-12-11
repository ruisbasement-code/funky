import { sceneURL, type SceneName } from '../art/painter';
import { h, icon } from './dom';

export interface LoadingOpts {
  kicker: string;
  title: string;
  subtitle: string;
  scene: SceneName;
  seed?: number;
  tips?: string[];
  /** Real work. Report 0..1 through progress(). */
  task: (progress: (p: number) => void) => Promise<void>;
  /** Keep the screen up at least this long so it never just flashes. */
  minMs?: number;
}

const TIPS = [
  'Lean into the fall line: commitment is what keeps your edge from washing out.',
  'Tuck to pick up speed on long traverses, but sit back before the powder hits.',
  'Stiff, cambered gear holds on ice. Rockered gear floats in deep snow.',
  'Spot your landing early. The camera follows your eyes in the air.',
  'Lens tint matters: gold for flat light, smoke for bluebird days.',
  'Scope a line from the lift before you drop into it.',
];

/** Full-screen scenic loading screen. Resolves once the task is done. */
export async function showLoading(o: LoadingOpts) {
  const bar = h('div', { class: 'load-fill' });
  const pct = h('span', { class: 'load-pct' }, '0%');
  const tipText = h('p', { class: 'load-tip-text' });
  const tips = o.tips ?? TIPS;
  let tipIdx = Math.floor(Math.random() * tips.length);
  tipText.textContent = tips[tipIdx];

  const w = Math.round(window.innerWidth * Math.min(1.5, devicePixelRatio || 1));
  const hgt = Math.round(window.innerHeight * Math.min(1.5, devicePixelRatio || 1));
  const art = h('div', { class: 'load-art', style: `background-image:url(${sceneURL(o.scene, w, hgt, o.seed ?? 5)})` });

  const el = h(
    'div',
    { class: 'loading', role: 'status', 'aria-live': 'polite' },
    art,
    h('div', { class: 'load-shade' }),
    h(
      'div',
      { class: 'load-content' },
      h(
        'div',
        { class: 'load-heading' },
        h('span', { class: 'kicker' }, icon('mountain', 'icon sm'), o.kicker),
        h('h1', { class: 'load-title display' }, o.title),
        h('p', { class: 'load-sub' }, o.subtitle),
      ),
      h('aside', { class: 'load-tip' }, h('span', { class: 'load-tip-label' }, icon('snow', 'icon sm'), 'Tip'), tipText),
    ),
    h('div', { class: 'load-bar' }, h('div', { class: 'load-track' }, bar), pct),
  );
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('in'));

  const tipTimer = window.setInterval(() => {
    tipText.classList.add('swap');
    setTimeout(() => {
      tipIdx = (tipIdx + 1) % tips.length;
      tipText.textContent = tips[tipIdx];
      tipText.classList.remove('swap');
    }, 300);
  }, 4200);

  // Displayed progress eases toward the real value, and is also paced by time
  // so short tasks still read as a deliberate load.
  const minMs = o.minMs ?? 1600;
  const start = performance.now();
  let real = 0;
  let shown = 0;
  let done = false;
  const anim = () => {
    const timeCap = Math.min(1, (performance.now() - start) / minMs);
    const goal = Math.min(real, done ? 1 : 0.98, timeCap);
    shown += (goal - shown) * 0.12;
    if (goal - shown < 0.002) shown = goal;
    bar.style.transform = `scaleX(${shown})`;
    pct.textContent = `${Math.round(shown * 100)}%`;
    if (!(done && shown >= 1)) requestAnimationFrame(anim);
  };
  requestAnimationFrame(anim);

  await o.task((p) => (real = Math.max(real, Math.min(1, p))));
  real = 1;
  done = true;
  await new Promise<void>((res) => {
    const check = () => (shown >= 1 ? res() : requestAnimationFrame(check));
    check();
  });
  await new Promise((r) => setTimeout(r, 250));
  clearInterval(tipTimer);
  el.classList.add('out');
  setTimeout(() => el.remove(), 700);
}
