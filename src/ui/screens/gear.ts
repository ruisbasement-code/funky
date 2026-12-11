import { makeCanvas } from '../../art/painter';
import { paintTopsheet } from '../../art/topsheet';
import { BRANDS, brandById, type Discipline } from '../../data/brands';
import { profile } from '../../state/profile';
import { h, icon } from '../dom';
import { configLayout, statBars } from '../kit';
import type { FlowParams, Router, Screen } from '../router';

export function gearScreen(router: Router, params: FlowParams): Screen {
  const body = h('div', { class: 'gear' });

  const disciplineSwitch = h('div', { class: 'mini-switch', role: 'radiogroup', 'aria-label': 'Discipline' });
  const brandGrid = h('div', { class: 'brand-grid', role: 'radiogroup', 'aria-label': 'Brand' });
  const detail = h('div', { class: 'gear-detail' });
  body.append(disciplineSwitch, brandGrid, detail);

  const render = () => {
    const p = profile.get();
    const d = p.discipline;
    const sel = p.gear[d];

    disciplineSwitch.replaceChildren(
      ...(['snowboard', 'ski'] as Discipline[]).map((id) =>
        h(
          'button',
          {
            class: `mini${d === id ? ' on' : ''}`,
            role: 'radio',
            'aria-checked': String(d === id),
            'data-sfx': 'click',
            onclick: () => {
              profile.update((pp) => (pp.discipline = id));
              render();
            },
          },
          icon(id === 'ski' ? 'ski' : 'board', 'icon sm'),
          id === 'ski' ? 'Skis' : 'Snowboards',
        ),
      ),
    );

    brandGrid.replaceChildren(
      ...BRANDS.map((b) => {
        const cw = b.colorways[0];
        const wm = b.wordmark;
        return h(
          'button',
          {
            class: `brand${sel.brand === b.id ? ' on' : ''}`,
            role: 'radio',
            'aria-checked': String(sel.brand === b.id),
            style: `--base:${cw.base};--ink:${cw.ink};--accent:${cw.accent}`,
            'data-sfx': 'click',
            onclick: () => {
              profile.update((pp) => (pp.gear[d] = { brand: b.id, colorway: 0 }));
              render();
            },
          },
          h(
            'span',
            {
              class: 'brand-word',
              style: `font-weight:${wm.weight};letter-spacing:${wm.spacing}em;font-style:${wm.italic ? 'italic' : 'normal'};text-transform:${wm.upper ? 'uppercase' : 'none'};font-family:${wm.weight >= 700 ? 'Unbounded' : 'inherit'}`,
            },
            b.name,
          ),
          h('span', { class: 'brand-tag' }, b.tagline),
        );
      }),
    );

    const brand = brandById(sel.brand);
    const model = brand[d];
    const art = makeCanvas(1200, d === 'ski' ? 150 : 230);
    paintTopsheet(art, brand, sel.colorway, d, { outline: true });
    art.className = `topsheet ${d}`;

    detail.replaceChildren(
      h('div', { class: 'topsheet-wrap' }, art),
      h(
        'div',
        { class: 'gear-meta' },
        h('div', {}, h('span', { class: 'kicker' }, `${brand.name} · ${brand.origin}`), h('h3', { class: 'display gear-name' }, model.name), h('p', { class: 'gear-spec' }, model.spec)),
        h('p', { class: 'gear-blurb' }, model.blurb),
      ),
      statBars(model.stats),
      h(
        'div',
        { class: 'colorways' },
        h('span', { class: 'field-label' }, h('span', {}, 'Colorway'), h('span', { class: 'field-aside' }, brand.colorways[sel.colorway].name)),
        h(
          'div',
          { class: 'cw-row' },
          brand.colorways.map((cw, i) =>
            h(
              'button',
              {
                class: `cw${i === sel.colorway ? ' on' : ''}`,
                style: `--base:${cw.base};--ink:${cw.ink};--accent:${cw.accent}`,
                'aria-label': cw.name,
                'data-sfx': 'click',
                onclick: () => {
                  profile.update((pp) => (pp.gear[d].colorway = i));
                  render();
                },
              },
              h('span'),
            ),
          ),
        ),
      ),
    );
  };
  render();

  const layout = configLayout({
    router,
    params,
    step: 1,
    kicker: 'Gear',
    title: 'Gear up',
    lead: 'Every brand rides differently. Check the stats, then pick a colorway.',
    focus: 'gear',
    body,
    prev: () => (params.flow ? router.go('discipline', { flow: true }) : router.go('menu')),
    next: () => (params.flow ? router.go('rider', { flow: true }) : router.go('menu')),
    nextLabel: params.flow ? 'Style your rider' : 'Done',
  });
  return { el: layout.el, enter: layout.enter, back: () => (params.flow ? router.go('discipline', { flow: true }) : router.go('menu')) };
}
