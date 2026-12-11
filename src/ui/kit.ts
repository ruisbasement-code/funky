import { h, icon, ICON } from './dom';
import { stage, type Focus } from '../scene/stage';
import type { Router, FlowParams } from './router';

type IconName = keyof typeof ICON;

export function button(
  kind: 'primary' | 'secondary' | 'ghost',
  label: string,
  onclick: () => void,
  opts: { icon?: IconName; iconAfter?: IconName; sfx?: string; autofocus?: boolean } = {},
) {
  return h(
    'button',
    { class: `btn btn-${kind}`, onclick, 'data-sfx': opts.sfx ?? 'click', autofocus: opts.autofocus },
    opts.icon && icon(opts.icon),
    h('span', {}, label),
    opts.iconAfter && icon(opts.iconAfter),
  );
}

const STEPS = ['Discipline', 'Gear', 'Rider'] as const;

export function steps(active: number) {
  return h(
    'ol',
    { class: 'steps', 'aria-label': 'Setup progress' },
    STEPS.map((s, i) =>
      h(
        'li',
        { class: i < active ? 'done' : i === active ? 'active' : '' },
        h('span', { class: 'step-dot' }, i < active ? icon('check', 'icon xs') : String(i + 1)),
        h('span', { class: 'step-label' }, s),
      ),
    ),
  );
}

/** Shared layout for the 3D configurator screens (discipline, gear, rider). */
export function configLayout(o: {
  router: Router;
  params: FlowParams;
  step: number;
  kicker: string;
  title: string;
  lead: string;
  focus: Focus;
  body: HTMLElement;
  prev: () => void;
  next: () => void;
  nextLabel: string;
  extraActions?: HTMLElement[];
}) {
  const poseBar = h('div', { class: 'pose-bar', role: 'radiogroup', 'aria-label': 'Preview pose' });
  const poses = [
    { id: 'stance', name: 'Stance' },
    { id: 'tuck', name: 'Tuck' },
    { id: 'trick', name: 'Trick' },
  ] as const;
  let pose: (typeof poses)[number]['id'] = 'stance';
  const renderPoses = () =>
    poseBar.replaceChildren(
      ...poses.map((p) =>
        h(
          'button',
          {
            class: `pose${p.id === pose ? ' on' : ''}`,
            role: 'radio',
            'aria-checked': String(p.id === pose),
            'data-sfx': 'click',
            onclick: () => {
              pose = p.id;
              stage().setPose(p.id);
              if (p.id !== 'stance') stage().setFocus('full');
              renderPoses();
            },
          },
          p.name,
        ),
      ),
    );
  renderPoses();
  const stageHost = h('div', { class: 'config-stage' }, poseBar, h('span', { class: 'stage-hint' }, 'Drag to rotate'));
  const flow = !!o.params.flow;
  const el = h(
    'div',
    { class: 'config' },
    h(
      'header',
      { class: 'config-top' },
      button('ghost', flow ? 'Back' : 'Menu', o.prev, { icon: 'back', sfx: 'back' }),
      flow ? steps(o.step) : h('span', { class: 'config-crumb' }, o.kicker),
      h('span', { class: 'top-spacer' }),
    ),
    stageHost,
    h(
      'section',
      { class: 'config-panel glass' },
      h(
        'div',
        { class: 'panel-head' },
        h('span', { class: 'kicker' }, flow ? `Step ${o.step + 1} of 3` : o.kicker),
        h('h2', { class: 'display panel-title' }, o.title),
        h('p', { class: 'lead' }, o.lead),
      ),
      h('div', { class: 'panel-body' }, o.body),
      h(
        'footer',
        { class: 'panel-foot' },
        ...(o.extraActions ?? []),
        h('span', { class: 'top-spacer' }),
        button('primary', o.nextLabel, o.next, { iconAfter: flow && o.step === 2 ? 'play' : flow ? 'arrow' : 'check', sfx: 'select' }),
      ),
    ),
  );
  return {
    el,
    enter() {
      stage().mount(stageHost);
      stage().setFocus(o.focus);
      stage().setPose('stance');
    },
    leave() {
      // the next screen re-mounts the stage if it needs it
    },
  };
}

export function swatches(colors: readonly string[], value: string, onPick: (c: string) => void, label: string) {
  const wrap = h('div', { class: 'swatches', role: 'radiogroup', 'aria-label': label });
  const render = (v: string) => {
    wrap.replaceChildren(
      ...colors.map((c) =>
        h(
          'button',
          {
            class: `swatch${c === v ? ' on' : ''}`,
            style: `--c:${c}`,
            role: 'radio',
            'aria-checked': String(c === v),
            'aria-label': c,
            'data-sfx': 'click',
            onclick: () => {
              onPick(c);
              render(c);
            },
          },
          c === v ? icon('check', 'icon xs') : null,
        ),
      ),
    );
  };
  render(value);
  return wrap;
}

export function segmented<T extends string>(
  options: readonly { id: T; name: string; desc?: string }[],
  value: T,
  onPick: (v: T) => void,
  label: string,
) {
  const wrap = h('div', { class: 'segmented', role: 'radiogroup', 'aria-label': label });
  const render = (v: T) =>
    wrap.replaceChildren(
      ...options.map((o) =>
        h(
          'button',
          {
            class: `seg${o.id === v ? ' on' : ''}`,
            role: 'radio',
            'aria-checked': String(o.id === v),
            'data-sfx': 'click',
            onclick: () => {
              onPick(o.id);
              render(o.id);
            },
          },
          h('span', { class: 'seg-name' }, o.name),
          o.desc && h('span', { class: 'seg-desc' }, o.desc),
        ),
      ),
    );
  render(value);
  return wrap;
}

export function field(label: string, control: HTMLElement, aside?: string) {
  return h(
    'div',
    { class: 'field' },
    h('div', { class: 'field-label' }, h('span', {}, label), aside && h('span', { class: 'field-aside' }, aside)),
    control,
  );
}

export function statBars(stats: Record<string, number>) {
  return h(
    'dl',
    { class: 'stats' },
    Object.entries(stats).map(([k, v]) =>
      h(
        'div',
        { class: 'stat' },
        h('dt', {}, k),
        h('dd', {}, h('span', { class: 'stat-track' }, h('span', { class: 'stat-fill', style: `--v:${v / 10}` })), h('b', {}, String(v))),
      ),
    ),
  );
}

export function toggle(value: boolean, onChange: (v: boolean) => void, label: string) {
  const b = h('button', {
    class: `toggle${value ? ' on' : ''}`,
    role: 'switch',
    'aria-checked': String(value),
    'aria-label': label,
    'data-sfx': 'click',
    onclick: () => {
      value = !value;
      b.classList.toggle('on', value);
      b.setAttribute('aria-checked', String(value));
      onChange(value);
    },
  }, h('span', { class: 'toggle-knob' }));
  return b;
}

export function slider(value: number, min: number, max: number, onChange: (v: number) => void, label: string, unit = '') {
  const out = h('output', { class: 'slider-out' }, `${value}${unit}`);
  const input = h('input', {
    type: 'range',
    min: String(min),
    max: String(max),
    value: String(value),
    'aria-label': label,
    class: 'slider',
    style: `--p:${(value - min) / (max - min)}`,
  });
  input.addEventListener('input', () => {
    const v = Number(input.value);
    input.style.setProperty('--p', String((v - min) / (max - min)));
    out.textContent = `${v}${unit}`;
    onChange(v);
  });
  return h('div', { class: 'slider-row' }, input, out);
}
