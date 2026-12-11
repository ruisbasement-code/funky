import { FABRIC, HEADWEAR, JACKET_STYLES, LENSES, PANTS_STYLES, SKIN } from '../../data/outfits';
import { DEFAULT_PROFILE, profile, type Outfit } from '../../state/profile';
import { stage, type Focus } from '../../scene/stage';
import { h } from '../dom';
import { button, configLayout, field, segmented, swatches } from '../kit';
import type { FlowParams, Router, Screen } from '../router';

type Tab = 'jacket' | 'pants' | 'head' | 'extras';
const TABS: { id: Tab; name: string; focus: Focus }[] = [
  { id: 'jacket', name: 'Jacket', focus: 'upper' },
  { id: 'pants', name: 'Pants', focus: 'full' },
  { id: 'head', name: 'Head', focus: 'head' },
  { id: 'extras', name: 'Gloves & skin', focus: 'upper' },
];

const set = <K extends keyof Outfit>(k: K) => (v: Outfit[K]) => profile.update((p) => (p.outfit[k] = v));

export function riderScreen(router: Router, params: FlowParams): Screen {
  let tab: Tab = 'jacket';
  const tabBar = h('div', { class: 'tabs', role: 'tablist' });
  const pane = h('div', { class: 'tab-pane', role: 'tabpanel' });

  const name = h('input', {
    class: 'text-input',
    value: profile.get().name,
    maxLength: 16,
    'aria-label': 'Rider name',
    spellcheck: false,
    placeholder: 'Rider name',
  });
  name.addEventListener('input', () => profile.update((p) => (p.name = name.value.trim())));

  const renderPane = () => {
    const o = profile.get().outfit;
    tabBar.replaceChildren(
      ...TABS.map((t) =>
        h(
          'button',
          {
            class: `tab${t.id === tab ? ' on' : ''}`,
            role: 'tab',
            'aria-selected': String(t.id === tab),
            'data-sfx': 'click',
            onclick: () => {
              tab = t.id;
              stage().setFocus(t.focus);
              renderPane();
            },
          },
          t.name,
        ),
      ),
    );
    const content: HTMLElement[] = [];
    if (tab === 'jacket') {
      content.push(
        field('Style', segmented(JACKET_STYLES, o.jacketStyle, set('jacketStyle'), 'Jacket style')),
        field('Main color', swatches(FABRIC, o.jacket, set('jacket'), 'Jacket color')),
        field('Accent', swatches(FABRIC, o.accent, set('accent'), 'Accent color'), 'Zip, cuffs, strap'),
      );
    } else if (tab === 'pants') {
      content.push(
        field('Fit', segmented(PANTS_STYLES, o.pantsStyle, set('pantsStyle'), 'Pants fit')),
        field('Color', swatches(FABRIC, o.pants, set('pants'), 'Pants color')),
      );
    } else if (tab === 'head') {
      content.push(
        field('Headwear', segmented(HEADWEAR, o.headwear, set('headwear'), 'Headwear')),
        field('Color', swatches(FABRIC, o.headColor, set('headColor'), 'Headwear color')),
        field(
          'Goggle lens',
          segmented(
            LENSES.map((l) => ({ id: l.id, name: l.name })),
            o.lens,
            set('lens'),
            'Goggle lens',
          ),
        ),
      );
    } else {
      content.push(
        field('Gloves', swatches(FABRIC, o.gloves, set('gloves'), 'Glove color')),
        field('Skin tone', swatches(SKIN, o.skin, set('skin'), 'Skin tone')),
      );
    }
    pane.replaceChildren(...content);
  };
  renderPane();

  const randomize = () => {
    const pick = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];
    profile.update((p) => {
      const jacket = pick(FABRIC);
      p.outfit = {
        ...p.outfit,
        jacketStyle: pick(JACKET_STYLES).id,
        jacket,
        accent: pick(FABRIC.filter((c) => c !== jacket)),
        pantsStyle: pick(PANTS_STYLES).id,
        pants: pick(FABRIC.filter((c) => c !== jacket)),
        headwear: pick(HEADWEAR).id,
        headColor: pick(FABRIC),
        lens: pick(LENSES).id,
        gloves: pick(FABRIC),
      };
    });
    renderPane();
  };
  const reset = () => {
    profile.update((p) => (p.outfit = structuredClone(DEFAULT_PROFILE.outfit)));
    renderPane();
  };

  const body = h('div', { class: 'rider-edit' }, field('Rider name', name), tabBar, pane);

  const back = () => (params.flow ? router.go('gear', { flow: true }) : router.go('menu'));
  const layout = configLayout({
    router,
    params,
    step: 2,
    kicker: 'Rider',
    title: 'Look the part',
    lead: 'Mix colors and fits. Everything saves automatically.',
    focus: 'upper',
    body,
    prev: back,
    next: () => (params.flow ? dropIn(router) : router.go('menu')),
    nextLabel: params.flow ? 'Drop in' : 'Done',
    extraActions: [button('secondary', 'Shuffle', randomize, { icon: 'dice' }), button('ghost', 'Reset', reset, { icon: 'reset', sfx: 'back' })],
  });
  return { el: layout.el, enter: layout.enter, back };
}

export function dropIn(router: Router) {
  router.go('world');
}
