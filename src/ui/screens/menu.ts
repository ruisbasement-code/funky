import { sceneURL, topoURL, type SceneName } from '../../art/painter';
import { brandById } from '../../data/brands';
import { profile } from '../../state/profile';
import { h, icon, ICON } from '../dom';
import type { Router, Screen } from '../router';

interface Tile {
  id: string;
  label: string;
  caption: string;
  icon: keyof typeof ICON;
  scene: SceneName | 'topo';
  seed: number;
  size: [number, number];
  locked?: boolean;
  action?: () => void;
}

export function menuScreen(router: Router): Screen {
  const tiles: Tile[] = [
    { id: 'play', label: 'Drop In', caption: 'Pick your discipline and ride', icon: 'play', scene: 'goldenHour', seed: 21, size: [960, 720], action: () => router.go('discipline', { flow: true }) },
    { id: 'rider', label: 'Rider', caption: 'Outfit, colors & style', icon: 'rider', scene: 'aurora', seed: 4, size: [640, 360], action: () => router.go('rider') },
    { id: 'gear', label: 'Gear', caption: 'Boards, skis & brands', icon: 'board', scene: 'bluebird', seed: 9, size: [640, 360], action: () => router.go('gear') },
    { id: 'settings', label: 'Settings', caption: 'Graphics, audio, controls', icon: 'gear', scene: 'blueHour', seed: 15, size: [640, 360], action: () => router.go('settings') },
    { id: 'map', label: 'Mountain', caption: 'Jackson Hole · choose where to drop in', icon: 'map', scene: 'topo', seed: 3, size: [960, 360], action: () => router.go('map') },
  ];

  const tileEls = tiles.map((t, i) => {
    const bg = t.scene === 'topo' ? topoURL(t.size[0], t.size[1], t.seed) : sceneURL(t.scene, t.size[0], t.size[1], t.seed, t.id === 'play' ? 1 : 0.7);
    return h(
      'button',
      {
        class: `tile tile-${t.id}${t.locked ? ' locked' : ''}`,
        style: `--i:${i}`,
        'data-sfx': t.locked ? undefined : t.id === 'play' ? 'select' : 'click',
        'aria-disabled': t.locked ? 'true' : undefined,
        onclick: () => (t.locked ? tile.shake(t.id) : t.action?.()),
      },
      h('span', { class: 'tile-art', style: `background-image:url(${bg})` }),
      h('span', { class: 'tile-shade' }),
      h('span', { class: 'tile-shine' }),
      h('span', { class: 'tile-icon' }, icon(t.icon)),
      t.locked && h('span', { class: 'tile-badge' }, icon('lock', 'icon xs'), 'Soon'),
      h('span', { class: 'tile-text' }, h('span', { class: 'tile-label display' }, t.label), h('span', { class: 'tile-caption' }, t.caption)),
      t.id === 'play' && h('span', { class: 'tile-go' }, icon('arrow')),
    );
  });

  const tile = {
    shake(id: string) {
      const el = tileEls[tiles.findIndex((t) => t.id === id)];
      el.classList.remove('shake');
      void el.offsetWidth;
      el.classList.add('shake');
    },
  };

  const chip = h('button', { class: 'profile-chip', 'data-sfx': 'click', onclick: () => router.go('rider') });
  const renderChip = () => {
    const p = profile.get();
    const gear = p.gear[p.discipline];
    chip.replaceChildren(
      h('span', { class: 'chip-avatar', style: `--a:${p.outfit.jacket};--b:${p.outfit.accent}` }, icon(p.discipline === 'ski' ? 'ski' : 'board', 'icon sm')),
      h('span', { class: 'chip-text' }, h('b', {}, p.name || 'Rider'), h('small', {}, `${p.discipline === 'ski' ? 'Skier' : 'Snowboarder'} · ${brandById(gear.brand).name}`)),
    );
  };
  renderChip();
  const unsub = profile.subscribe(renderChip);

  const el = h(
    'div',
    { class: 'menu' },
    h('header', { class: 'menu-top' }, chip, h('span', { class: 'top-spacer' }), h('span', { class: 'build-tag' }, 'Alpha build 0.1')),
    h(
      'div',
      { class: 'menu-body' },
      h(
        'div',
        { class: 'brand-block' },
        logo(),
        h('p', { class: 'tagline' }, 'Big mountain. Open lines. Your rules.'),
        h('div', { class: 'location-card glass' }, icon('flag', 'icon sm'), h('span', {}, h('b', {}, 'Teton Village, Wyoming'), h('small', {}, 'Summit 10,450 ft · 10 areas to explore'))),
      ),
      h('nav', { class: 'tiles', 'aria-label': 'Main menu' }, tileEls),
    ),
    h(
      'footer',
      { class: 'menu-foot' },
      h('span', { class: 'hint' }, h('kbd', {}, 'Enter'), 'Select'),
      h('span', { class: 'hint' }, h('kbd', {}, 'Tab'), 'Move'),
      h('span', { class: 'hint' }, h('kbd', {}, 'Esc'), 'Back'),
    ),
  );

  return { el, leave: () => unsub() };
}

export function logo() {
  return h(
    'h1',
    { class: 'logo', 'aria-label': 'Powderline' },
    h(
      'span',
      { class: 'logo-mark', 'aria-hidden': 'true' },
      (() => {
        const t = document.createElement('template');
        t.innerHTML = `<svg viewBox="0 0 120 64" class="logo-peaks"><path d="M2 60 L40 8 L58 32 L72 16 L118 60 Z" fill="url(#lg)"/><path d="M40 8 L50 22 L44 20 L38 26 L33 18 Z M72 16 L79 26 L74 25 L69 29 L66 23 Z" fill="#fff"/><path d="M30 58 C 46 46, 38 38, 56 34 S 70 24, 74 18" stroke="#ff6b3d" stroke-width="4" fill="none" stroke-linecap="round"/><defs><linearGradient id="lg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bfe6ff"/><stop offset="1" stop-color="#3a6fd8"/></linearGradient></defs></svg>`;
        return t.content.firstElementChild!;
      })(),
    ),
    h('span', { class: 'logo-word display' }, h('span', { class: 'logo-a' }, 'Powder'), h('span', { class: 'logo-b' }, 'line')),
  );
}
