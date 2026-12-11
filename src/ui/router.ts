export type ScreenName = 'menu' | 'discipline' | 'gear' | 'rider' | 'settings' | 'map' | 'world';

export interface Screen {
  el: HTMLElement;
  /** Called after the element is attached. */
  enter?(): void;
  leave?(): void;
  /** Escape key / back button. Return false to ignore. */
  back?(): void;
  /** Hide the painted backdrop (e.g. the 3D world takes over). */
  hideBackdrop?: boolean;
}

export interface FlowParams {
  /** true when the screen is a step in the Drop In flow, false when opened from the menu. */
  flow?: boolean;
}

type Factory = (params: FlowParams) => Screen;

export class Router {
  private factories = new Map<ScreenName, Factory>();
  private current: Screen | null = null;
  private busy = false;

  constructor(private root: HTMLElement, private onBackdrop: (visible: boolean, dim: boolean) => void) {
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !document.querySelector('.loading')) this.current?.back?.();
    });
  }

  register(name: ScreenName, f: Factory) {
    this.factories.set(name, f);
  }

  go(name: ScreenName, params: FlowParams = {}) {
    if (this.busy) return;
    const f = this.factories.get(name);
    if (!f) throw new Error(`No screen ${name}`);
    const next = f(params);
    const prev = this.current;
    this.current = next;
    this.busy = true;
    this.onBackdrop(!next.hideBackdrop, name !== 'menu');
    next.el.classList.add('screen', 'entering');
    this.root.appendChild(next.el);
    next.enter?.();
    requestAnimationFrame(() => requestAnimationFrame(() => next.el.classList.remove('entering')));
    if (prev) {
      prev.leave?.();
      prev.el.classList.add('leaving');
      setTimeout(() => prev.el.remove(), 380);
    }
    setTimeout(() => (this.busy = false), 260);
  }
}
