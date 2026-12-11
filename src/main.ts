import '@fontsource/unbounded/600.css';
import '@fontsource/unbounded/700.css';
import '@fontsource/unbounded/800.css';
import '@fontsource/unbounded/900.css';
import '@fontsource-variable/manrope';
import './styles/main.css';

import { Backdrop } from './ui/backdrop';
import { bindSfx } from './ui/sfx';
import { Router } from './ui/router';
import { showLoading } from './ui/loading';
import { menuScreen } from './ui/screens/menu';
import { disciplineScreen } from './ui/screens/discipline';
import { gearScreen } from './ui/screens/gear';
import { riderScreen } from './ui/screens/rider';
import { settingsScreen } from './ui/screens/settings';
import { worldScreen } from './game/world';
import { mountainScreen } from './ui/screens/mountain';
import { stage } from './scene/stage';

const app = document.getElementById('app')!;
const screens = document.createElement('div');
screens.className = 'screens';

async function boot() {
  await showLoading({
    kicker: 'Warming up',
    title: 'Powderline',
    subtitle: 'Grooming the corduroy and waxing your edges…',
    scene: 'alpenglow',
    seed: 11,
    minMs: 1800,
    task: async (progress) => {
      // canvas text (board graphics) needs every weight loaded up front
      await Promise.all(
        ['600', '700', '800', '900'].map((w) => document.fonts.load(`${w} 32px Unbounded`)).concat(
          ['300', '600', '700', '800'].map((w) => document.fonts.load(`${w} 32px "Manrope Variable"`)),
        ),
      ).catch(() => undefined);
      await document.fonts.ready;
      progress(0.3);
      const backdrop = new Backdrop('alpenglow', 11);
      app.append(backdrop.el, screens);
      progress(0.6);
      // build the 3D rider now so the configurator opens instantly
      stage();
      progress(0.9);
      const router = new Router(screens, (visible, dim) => {
        backdrop.el.classList.toggle('hidden', !visible);
        backdrop.el.classList.toggle('dim', dim);
      });
      router.register('menu', () => menuScreen(router));
      router.register('discipline', (p) => disciplineScreen(router, p));
      router.register('gear', (p) => gearScreen(router, p));
      router.register('rider', (p) => riderScreen(router, p));
      router.register('settings', () => settingsScreen(router));
      router.register('map', (p) => mountainScreen(router, p));
      router.register('world', () => worldScreen(router));
      bindSfx(document.body);
      const start = new URLSearchParams(location.search).get('screen');
      const valid = ['menu', 'discipline', 'gear', 'rider', 'settings', 'map', 'world'] as const;
      const target = valid.find((v) => v === start) ?? 'menu';
      router.go(target, { flow: target !== 'menu' && new URLSearchParams(location.search).has('flow') });
      progress(1);
    },
  });
}

void boot();
