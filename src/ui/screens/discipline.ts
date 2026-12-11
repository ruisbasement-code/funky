import { sceneURL } from '../../art/painter';
import type { Discipline } from '../../data/brands';
import { profile } from '../../state/profile';
import { h, icon } from '../dom';
import { configLayout } from '../kit';
import type { FlowParams, Router, Screen } from '../router';

const CHOICES: { id: Discipline; name: string; line: string; traits: string[]; scene: 'dusk' | 'bluebird'; seed: number }[] = [
  {
    id: 'snowboard',
    name: 'Snowboard',
    line: 'One plank, both feet locked in. Surf the powder and butter everything.',
    traits: ['Deep-snow float', 'Big spins', 'Surfy turns'],
    scene: 'dusk',
    seed: 8,
  },
  {
    id: 'ski',
    name: 'Ski',
    line: 'Two edges, two poles. Fast, precise, and at home in tight chutes.',
    traits: ['Edge grip', 'Top speed', 'Steep control'],
    scene: 'bluebird',
    seed: 30,
  },
];

export function disciplineScreen(router: Router, params: FlowParams): Screen {
  const list = h('div', { class: 'choice-list', role: 'radiogroup', 'aria-label': 'Discipline' });
  const render = () => {
    const cur = profile.get().discipline;
    list.replaceChildren(
      ...CHOICES.map((c) =>
        h(
          'button',
          {
            class: `choice${cur === c.id ? ' on' : ''}`,
            role: 'radio',
            'aria-checked': String(cur === c.id),
            'data-sfx': 'select',
            onclick: () => {
              profile.update((p) => (p.discipline = c.id));
              render();
            },
          },
          h('span', { class: 'choice-art', style: `background-image:url(${sceneURL(c.scene, 720, 300, c.seed, 0.6)})` }),
          h('span', { class: 'choice-shade' }),
          h('span', { class: 'choice-check' }, icon('check', 'icon xs')),
          h(
            'span',
            { class: 'choice-text' },
            h('span', { class: 'choice-icon' }, icon(c.id === 'ski' ? 'ski' : 'board')),
            h('span', { class: 'choice-name display' }, c.name),
            h('span', { class: 'choice-line' }, c.line),
            h('span', { class: 'choice-traits' }, c.traits.map((t) => h('span', { class: 'trait' }, t))),
          ),
        ),
      ),
    );
  };
  render();

  const layout = configLayout({
    router,
    params,
    step: 0,
    kicker: 'Discipline',
    title: 'Pick your ride',
    lead: 'You can switch any time from the menu. Each discipline keeps its own gear.',
    focus: 'full',
    body: list,
    prev: () => router.go('menu'),
    next: () => (params.flow ? router.go('gear', { flow: true }) : router.go('menu')),
    nextLabel: params.flow ? 'Choose gear' : 'Done',
  });
  return { el: layout.el, enter: layout.enter, back: () => router.go('menu') };
}
