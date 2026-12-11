import { settings, type Settings } from '../../state/settings';
import { h, icon, ICON } from '../dom';
import { button, field, segmented, slider, toggle } from '../kit';
import type { Router, Screen } from '../router';

type Tab = 'graphics' | 'audio' | 'gameplay' | 'controls';
const TABS: { id: Tab; name: string; icon: keyof typeof ICON }[] = [
  { id: 'graphics', name: 'Graphics', icon: 'monitor' },
  { id: 'audio', name: 'Audio', icon: 'sound' },
  { id: 'gameplay', name: 'Gameplay', icon: 'flag' },
  { id: 'controls', name: 'Controls', icon: 'pad' },
];

const BINDINGS: [string, string[]][] = [
  ['Steer / carve', ['A', 'D']],
  ['Lean forward / back', ['W', 'S']],
  ['Tuck', ['Shift']],
  ['Jump (hold to charge)', ['Space']],
  ['Grab', ['Q', 'E']],
  ['Spin / flip in air', ['←', '→', '↑', '↓']],
  ['Respawn on trail', ['R']],
  ['Mountain map', ['Tab']],
];

export function settingsScreen(router: Router): Screen {
  let tab: Tab = 'graphics';
  const nav = h('nav', { class: 'settings-nav', role: 'tablist' });
  const pane = h('div', { class: 'settings-pane' });
  const s = <K extends keyof Settings>(k: K) => (v: Settings[K]) => settings.set(k, v);

  const row = (label: string, desc: string, control: HTMLElement) =>
    h('div', { class: 'set-row' }, h('div', { class: 'set-text' }, h('b', {}, label), h('small', {}, desc)), control);

  const render = () => {
    const c = settings.get();
    nav.replaceChildren(
      ...TABS.map((t) =>
        h(
          'button',
          {
            class: `settings-tab${t.id === tab ? ' on' : ''}`,
            role: 'tab',
            'aria-selected': String(t.id === tab),
            'data-sfx': 'click',
            onclick: () => {
              tab = t.id;
              render();
            },
          },
          icon(t.icon),
          t.name,
        ),
      ),
    );
    let content: HTMLElement[] = [];
    if (tab === 'graphics') {
      content = [
        field(
          'Quality preset',
          segmented(
            [
              { id: 'low', name: 'Low', desc: 'Laptops' },
              { id: 'medium', name: 'Medium', desc: 'Balanced' },
              { id: 'high', name: 'High', desc: 'Recommended' },
              { id: 'ultra', name: 'Ultra', desc: 'Big GPUs' },
            ] as const,
            c.quality,
            s('quality'),
            'Quality preset',
          ),
        ),
        row('Soft shadows', 'Shadows from trees, rocks and riders', toggle(c.shadows, s('shadows'), 'Soft shadows')),
        row('Falling snow', 'Snowfall and powder spray particles', toggle(c.snowParticles, s('snowParticles'), 'Falling snow')),
        field('Field of view', slider(c.fov, 55, 100, s('fov'), 'Field of view', '°')),
      ];
    } else if (tab === 'audio') {
      content = [
        field('Master volume', slider(c.master, 0, 100, s('master'), 'Master volume', '%')),
        field('Music', slider(c.music, 0, 100, s('music'), 'Music volume', '%')),
        field('Effects', slider(c.sfx, 0, 100, s('sfx'), 'Effects volume', '%')),
      ];
    } else if (tab === 'gameplay') {
      content = [
        field(
          'Units',
          segmented(
            [
              { id: 'imperial', name: 'Imperial', desc: 'ft · mph' },
              { id: 'metric', name: 'Metric', desc: 'm · km/h' },
            ] as const,
            c.units,
            s('units'),
            'Units',
          ),
        ),
        row('Camera shake', 'Rumble on landings and at high speed', toggle(c.cameraShake, s('cameraShake'), 'Camera shake')),
        row('Invert camera Y', 'Flip vertical camera look', toggle(c.invertY, s('invertY'), 'Invert camera Y')),
      ];
    } else {
      content = [
        h(
          'ul',
          { class: 'bindings' },
          BINDINGS.map(([action, keys]) => h('li', {}, h('span', {}, action), h('span', { class: 'keys' }, keys.map((k) => h('kbd', {}, k))))),
        ),
        h('p', { class: 'muted' }, 'Gamepad support arrives with gameplay. Rebinding comes later too.'),
      ];
    }
    pane.replaceChildren(...content);
  };
  render();

  const el = h(
    'div',
    { class: 'settings' },
    h('header', { class: 'config-top' }, button('ghost', 'Menu', () => router.go('menu'), { icon: 'back', sfx: 'back' }), h('span', { class: 'top-spacer' })),
    h(
      'section',
      { class: 'settings-card glass' },
      h(
        'aside',
        { class: 'settings-side' },
        h('span', { class: 'kicker' }, 'Options'),
        h('h2', { class: 'display panel-title' }, 'Settings'),
        nav,
        h('span', { class: 'top-spacer' }),
        button(
          'ghost',
          'Restore defaults',
          () => {
            settings.reset();
            render();
          },
          { icon: 'reset', sfx: 'back' },
        ),
      ),
      pane,
    ),
  );
  return { el, back: () => router.go('menu') };
}
