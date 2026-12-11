import { DIFF_LABEL, loadMountain, type Difficulty, type MountainData, type Run, type Zone } from '../../mountain/data';
import { MountainView } from '../../mountain/view';
import { drop } from '../../state/drop';
import { settings } from '../../state/settings';
import { h, icon } from '../dom';
import { button, steps } from '../kit';
import type { FlowParams, Router, Screen } from '../router';

/**
 * Mountain map: pick where to drop in.
 * Level 1 shows a handful of zone pins on a painted 3D relief. Picking a zone flies the
 * camera in and lists its runs; picking a run marks the drop point. Names only appear in
 * the side panel and on hover, so the map itself stays calm.
 */

const TYPE_LABEL: Record<string, string> = { run: 'Run', chute: 'Chute', couloir: 'Couloir', bowl: 'Bowl', glade: 'Glades' };

export function diffIcon(d: Difficulty, cls = '') {
  const k = d ?? 'black';
  return h('span', { class: `diff diff-${k} ${cls}`, title: DIFF_LABEL[k], 'aria-label': DIFF_LABEL[k] }, h('i'), (k === 'double-black' || k === 'expert') && h('i'));
}

function fmtDrop(m: number) {
  return settings.get().units === 'metric' ? `${Math.round(m / 10) * 10} m drop` : `${(Math.round((m * 3.281) / 10) * 10).toLocaleString('en-US')} ft drop`;
}
function fmtLen(m: number) {
  if (settings.get().units === 'metric') return m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`;
  const mi = m / 1609.34;
  return mi < 0.2 ? `${Math.round((m * 3.281) / 50) * 50} ft` : `${mi.toFixed(1)} mi`;
}

export function mountainScreen(router: Router, params: FlowParams): Screen {
  const flow = !!params.flow;
  let data: MountainData | null = null;
  let view: MountainView | null = null;
  let zone: Zone | null = null;
  let selected: Run | null = null;
  let disposed = false;

  const mapHost = h('div', { class: 'mtn-map' });
  const overlay = h('div', { class: 'mtn-overlay' });
  mapHost.append(overlay);
  const tip = h('div', { class: 'mtn-tip' });
  overlay.append(tip);

  const head = h('div', { class: 'panel-head' });
  const body = h('div', { class: 'panel-body mtn-list' });
  const foot = h('footer', { class: 'panel-foot mtn-foot' });
  const panel = h('section', { class: 'config-panel glass mtn-panel' }, head, body, foot);

  const leave = () => (flow ? router.go('rider', { flow: true }) : router.go('menu'));
  const back = () => (zone ? showOverview() : leave());

  const el = h(
    'div',
    { class: 'mtn' },
    mapHost,
    h(
      'header',
      { class: 'config-top mtn-top' },
      button('ghost', flow ? 'Back' : 'Menu', () => back(), { icon: 'back', sfx: 'back' }),
      flow ? steps(3) : h('span', { class: 'config-crumb' }, 'Mountain'),
      h('span', { class: 'top-spacer' }),
    ),
    panel,
    h('div', { class: 'mtn-legend glass' }, (['green', 'blue', 'black', 'double-black'] as const).map((d) => h('span', {}, diffIcon(d), DIFF_LABEL[d]))),
    h('div', { class: 'mtn-hint' }, 'Drag to look around · Scroll to zoom'),
  );

  // ---------------------------------------------------------------- pins (zone level)
  const pins = new Map<Zone, HTMLButtonElement>();
  const dots = new Map<Run, HTMLButtonElement>();

  const buildPins = () => {
    for (const z of data!.zones) {
      const pin = h(
        'button',
        {
          class: `mtn-pin${z.tag === 'Backcountry' ? ' bc' : ''}`,
          'data-sfx': 'select',
          onclick: () => openZone(z),
          onmouseenter: () => hoverZone(z),
          onmouseleave: () => hoverZone(null),
        },
        h('span', { class: 'pin-card' }, diffIcon(z.hardest, 'sm'), h('span', { class: 'pin-name' }, z.name), h('span', { class: 'pin-count' }, String(z.list.length))),
        h('span', { class: 'pin-stem' }),
        h('span', { class: 'pin-foot' }),
      );
      pins.set(z, pin);
      overlay.append(pin);
    }
  };

  const buildDots = (z: Zone) => {
    dots.forEach((d) => d.remove());
    dots.clear();
    z.list.forEach((r, i) => {
      const d = h(
        'button',
        {
          class: `mtn-dot diffring-${r.difficulty ?? 'black'}`,
          'data-sfx': 'click',
          'aria-label': r.name,
          onclick: () => selectRun(r),
          onmouseenter: () => hoverRun(r),
          onmouseleave: () => hoverRun(null),
        },
        h('span', { class: 'dot-num' }, String(i + 1)),
        h('span', { class: 'dot-flag' }, icon('flag', 'icon xs'), h('b', {}, r.name)),
      );
      dots.set(r, d);
      overlay.append(d);
    });
  };

  // place pins / dots every frame, nudging pins apart so cards never overlap
  const layout = () => {
    if (!view || !data) return;
    if (!zone) {
      const placed: { x0: number; x1: number; y0: number; y1: number }[] = [];
      const items = [...pins].map(([z, pin]) => ({ z, pin, p: view!.project(z.anchor[0], z.anchor[1]) }));
      items.sort((a, b) => (b.p?.y ?? 0) - (a.p?.y ?? 0));
      for (const [k, { pin, p }] of items.entries()) {
        pin.style.zIndex = String(100 - k);
        if (!p) {
          pin.style.visibility = 'hidden';
          continue;
        }
        pin.style.visibility = '';
        const w = pin.offsetWidth || 160;
        const ph = pin.firstElementChild instanceof HTMLElement ? pin.firstElementChild.offsetHeight : 34;
        let stem = 18;
        for (let k = 0; k < 8; k++) {
          const box = { x0: p.x - w / 2 - 3, x1: p.x + w / 2 + 3, y0: p.y - stem - ph - 3, y1: p.y - stem + 3 };
          if (!placed.some((b) => box.x0 < b.x1 && box.x1 > b.x0 && box.y0 < b.y1 && box.y1 > b.y0)) {
            placed.push(box);
            break;
          }
          stem += ph * 0.5 + 4;
        }
        pin.style.transform = `translate(${p.x}px, ${p.y}px)`;
        pin.style.setProperty('--stem', `${stem}px`);
      }
    } else {
      const seen: { x: number; y: number }[] = [];
      for (const [r, d] of dots) {
        const p = view.project(r.path[0][0], r.path[0][1], 6);
        if (!p) {
          d.style.visibility = 'hidden';
          continue;
        }
        d.style.visibility = '';
        // runs sharing a start get fanned out so every number stays clickable
        let { x, y } = p;
        let n = 0;
        while (seen.some((s) => Math.hypot(s.x - x, s.y - y) < 24) && n < 8) {
          n++;
          x = p.x + 26 * n;
        }
        seen.push({ x, y });
        d.style.transform = `translate(${x}px, ${y}px)`;
      }
    }
  };

  // ---------------------------------------------------------------- hover / selection
  const hoverZone = (z: Zone | null) => {
    if (!view || zone) return;
    view.hoverZone = z;
    view.restyle();
    pins.forEach((p, k) => p.classList.toggle('hot', k === z));
    body.querySelectorAll<HTMLElement>('.zrow').forEach((row) => row.classList.toggle('hot', row.dataset.zone === z?.id));
  };

  const hoverRun = (r: Run | null) => {
    if (!view || !zone) return;
    view.hoverRun = r;
    view.restyle();
    dots.forEach((d, k) => d.classList.toggle('hot', k === r));
    body.querySelectorAll<HTMLElement>('.rrow').forEach((row) => row.classList.toggle('hot', row.dataset.run === r?.name));
  };

  const selectRun = (r: Run) => {
    selected = r;
    if (view) {
      view.selectedRun = r;
      view.restyle();
    }
    dots.forEach((d, k) => d.classList.toggle('on', k === r));
    body.querySelectorAll<HTMLElement>('.rrow').forEach((row) => {
      const on = row.dataset.run === r.name;
      row.classList.toggle('on', on);
      row.setAttribute('aria-checked', String(on));
      if (on) row.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
    renderFoot();
  };

  const commit = () => {
    if (!zone || !selected) return;
    const p = selected.path;
    // direction down the run, measured ~40 m in so a kink at the very top doesn't throw it off
    let i = 1;
    let dist = 0;
    while (i < p.length - 1 && dist < 40) {
      dist += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
      i++;
    }
    const dx = p[i][0] - p[0][0];
    const dz = p[i][1] - p[0][1];
    const l = Math.hypot(dx, dz) || 1;
    drop.set({ zoneId: zone.id, zoneName: zone.name, run: selected.name, difficulty: selected.difficulty, start: [p[0][0], p[0][1]], dir: [dx / l, dz / l] });
    router.go('world');
  };

  // ---------------------------------------------------------------- panel
  const renderFoot = () => {
    if (zone) {
      foot.replaceChildren(
        selected
          ? h('div', { class: 'mtn-pick' }, h('small', {}, 'Dropping into'), h('b', {}, diffIcon(selected.difficulty, 'sm'), selected.name))
          : h('div', { class: 'mtn-pick empty' }, h('small', {}, 'No line picked'), h('b', {}, 'Tap a number on the map')),
        h('span', { class: 'top-spacer' }),
        dropBtn(!selected, commit),
      );
      return;
    }
    const last = drop.get();
    foot.replaceChildren(
      last
        ? h('div', { class: 'mtn-pick' }, h('small', {}, `Last drop · ${last.zoneName}`), h('b', {}, diffIcon(last.difficulty as Difficulty, 'sm'), last.run))
        : h('div', { class: 'mtn-pick empty' }, h('small', {}, 'First time here?'), h('b', {}, 'Rendezvous Bowl is a great start')),
      h('span', { class: 'top-spacer' }),
      last
        ? dropBtn(false, () => router.go('world'))
        : h('span'),
    );
  };

  const dropBtn = (disabled: boolean, fn: () => void) => {
    const b = button('primary', 'Drop in', fn, { iconAfter: 'play', sfx: 'select' });
    if (disabled) {
      b.setAttribute('disabled', '');
      b.classList.add('disabled');
    }
    return b;
  };

  const showOverview = () => {
    zone = null;
    selected = null;
    el.classList.remove('zoomed');
    head.replaceChildren(
      h('span', { class: 'kicker' }, icon('flag', 'icon sm'), 'Jackson Hole · Teton Village'),
      h('h2', { class: 'display panel-title' }, 'Where to?'),
      h('p', { class: 'lead' }, 'Pick an area on the mountain, then choose your line.'),
    );
    body.replaceChildren(
      ...(data?.zones ?? []).map((z) =>
        h(
          'button',
          {
            class: 'zrow',
            'data-zone': z.id,
            'data-sfx': 'select',
            onclick: () => openZone(z),
            onmouseenter: () => hoverZone(z),
            onmouseleave: () => hoverZone(null),
          },
          diffIcon(z.hardest),
          h('span', { class: 'row-text' }, h('b', {}, z.name), h('small', {}, z.blurb)),
          h('span', { class: 'row-side' }, z.tag && h('span', { class: `tag tag-${z.tag.toLowerCase()}` }, z.tag), h('span', { class: 'row-count' }, String(z.list.length))),
          icon('arrow', 'icon sm row-go'),
        ),
      ),
    );
    if (!data) body.replaceChildren(h('div', { class: 'mtn-loading' }, h('span', { class: 'spinner' }), 'Unfolding the trail map…'));
    renderFoot();
    dots.forEach((d) => d.remove());
    dots.clear();
    pins.forEach((p) => p.classList.remove('gone', 'hot'));
    tip.classList.remove('show');
    if (view) {
      view.activeZone = null;
      view.hoverZone = null;
      view.hoverRun = null;
      view.selectedRun = null;
      view.restyle();
      view.frameOverview();
    }
  };

  const openZone = (z: Zone) => {
    zone = z;
    selected = null;
    el.classList.add('zoomed');
    head.replaceChildren(
      h('button', { class: 'crumb-back', 'data-sfx': 'back', onclick: () => showOverview() }, icon('back', 'icon xs'), 'All areas'),
      h('h2', { class: 'display panel-title' }, z.name),
      h('p', { class: 'lead' }, z.blurb, z.tag === 'Backcountry' ? h('span', { class: 'bc-note' }, ' Out of bounds: no patrol, no grooming.') : null),
    );
    body.replaceChildren(
      h(
        'div',
        { role: 'radiogroup', 'aria-label': `Lines in ${z.name}`, class: 'rlist' },
        z.list.map((r, i) =>
          h(
            'button',
            {
              class: 'rrow',
              role: 'radio',
              'aria-checked': 'false',
              'data-run': r.name,
              'data-sfx': 'click',
              onclick: () => selectRun(r),
              ondblclick: () => {
                selectRun(r);
                commit();
              },
              onmouseenter: () => hoverRun(r),
              onmouseleave: () => hoverRun(null),
            },
            h('span', { class: `row-num diffbg-${r.difficulty ?? 'black'}` }, String(i + 1)),
            h(
              'span',
              { class: 'row-text' },
              h('b', {}, r.name),
              h('small', {}, `${TYPE_LABEL[r.type] ?? 'Run'} · ${fmtDrop(r.drop)} · ${fmtLen(r.length)}`),
            ),
            diffIcon(r.difficulty),
          ),
        ),
      ),
    );
    pins.forEach((p) => p.classList.add('gone'));
    buildDots(z);
    if (view) {
      view.hoverZone = null;
      view.activeZone = z;
      view.selectedRun = null;
      view.hoverRun = null;
      view.restyle();
      view.frameZone(z);
    }
    // re-entering the area you last dropped into pre-selects that line
    const last = drop.get();
    const prev = last && last.zoneId === z.id ? z.list.find((r) => r.name === last.run) : undefined;
    if (prev) selectRun(prev);
    else renderFoot();
  };

  // ---------------------------------------------------------------- canvas pointer: hover + click on runs / areas
  let down: { x: number; y: number } | null = null;
  const local = (e: PointerEvent) => {
    const r = mapHost.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const onMove = (e: PointerEvent) => {
    if (!view || !data || e.buttons) return;
    const p = local(e);
    if (zone) {
      const r = view.pickRun(p.x, p.y, zone);
      if (r !== view.hoverRun) hoverRun(r);
      mapHost.classList.toggle('pointing', !!r);
      if (r) {
        tip.textContent = r.name;
        tip.style.transform = `translate(${p.x + 16}px, ${p.y + 14}px)`;
        tip.classList.add('show');
      } else tip.classList.remove('show');
    } else {
      const g = view.groundAt(p.x, p.y);
      const z = g ? view.zoneNear(g) : null;
      if (z !== view.hoverZone) hoverZone(z);
      mapHost.classList.toggle('pointing', !!z);
    }
  };
  const onDown = (e: PointerEvent) => (down = local(e));
  const onUp = (e: PointerEvent) => {
    if (!down || !view) return;
    const p = local(e);
    const moved = Math.hypot(p.x - down.x, p.y - down.y) > 5;
    down = null;
    if (moved || (e.target as HTMLElement).closest('button')) return;
    if (zone) {
      const r = view.pickRun(p.x, p.y, zone);
      if (r) selectRun(r);
    } else if (view.hoverZone) openZone(view.hoverZone);
  };

  // ---------------------------------------------------------------- lifecycle
  const enter = async () => {
    showOverview();
    try {
      data = await loadMountain();
    } catch {
      body.replaceChildren(h('div', { class: 'mtn-loading' }, 'The trail map could not be loaded.'));
      return;
    }
    if (disposed) return;
    view = new MountainView(data, mapHost);
    mapHost.prepend(view.el);
    const sync = () => {
      // the panel sits on the right on wide screens and along the bottom on narrow ones
      const r = panel.getBoundingClientRect();
      view?.setViewRight(r.left > window.innerWidth / 2 ? window.innerWidth - r.left + 20 : 0);
    };
    const ro = new ResizeObserver(sync);
    ro.observe(panel);
    await view.init('./map/normal.png', './map/masks.png');
    if (disposed) {
      ro.disconnect();
      view.dispose();
      return;
    }
    sync();
    view.onFrame = layout;
    buildPins();
    view.restyle();
    mapHost.addEventListener('pointermove', onMove);
    mapHost.addEventListener('pointerdown', onDown);
    mapHost.addEventListener('pointerup', onUp);
    mapHost.addEventListener('pointerleave', () => {
      tip.classList.remove('show');
      if (zone) hoverRun(null);
      else hoverZone(null);
    });
    el.classList.add('ready');
    const start = new URLSearchParams(location.search).get('zone');
    const z = start ? data.zones.find((q) => q.id === start) : undefined;
    if (z) openZone(z);
    else showOverview();
    cleanupRO = () => ro.disconnect();
  };
  let cleanupRO = () => {};

  return {
    el,
    hideBackdrop: false,
    enter: () => void enter(),
    leave: () => {
      disposed = true;
      cleanupRO();
      // let the screen fade out before the GL context goes away
      const v = view;
      view = null;
      setTimeout(() => v?.dispose(), 400);
    },
    back,
  };
}
