import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Rider, type PoseName } from './rider';
import { profile } from '../state/profile';

export type Focus = 'full' | 'upper' | 'head' | 'gear';

const FOCI: Record<Focus | 'air', { pos: THREE.Vector3; target: THREE.Vector3 }> = {
  air: { pos: new THREE.Vector3(1.0, 1.9, 5.4), target: new THREE.Vector3(0, 1.3, 0) },
  full: { pos: new THREE.Vector3(0.8, 1.7, 4.6), target: new THREE.Vector3(0, 0.8, 0) },
  upper: { pos: new THREE.Vector3(0.5, 1.5, 2.7), target: new THREE.Vector3(0, 1.12, 0) },
  head: { pos: new THREE.Vector3(0.25, 1.66, 1.3), target: new THREE.Vector3(0, 1.5, 0) },
  gear: { pos: new THREE.Vector3(1.2, 2.5, 3.9), target: new THREE.Vector3(0, 0.62, 0) },
};

/**
 * One shared WebGL renderer for the 3D rider preview. Screens "mount" it into
 * their own container, so only one GL context ever exists in the menus.
 */
class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(32, 1, 0.05, 50);
  private rider = new Rider();
  private turntable = new THREE.Group();
  private host: HTMLElement | null = null;
  private resize = new ResizeObserver(() => this.fit());
  private running = false;
  private camPos = FOCI.full.pos.clone();
  private camTarget = FOCI.full.target.clone();
  private focus: Focus = 'full';
  private yaw = -0.5;
  private yawVel = 0;
  private dragging = false;
  private lastX = 0;
  private idle = 0;
  private clock = new THREE.Timer();

  constructor() {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.domElement.className = 'stage-canvas';

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.55;

    const sun = new THREE.DirectionalLight('#fff3e2', 2.6);
    sun.position.set(-2.5, 4.5, 3);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -2;
    sun.shadow.camera.right = 2;
    sun.shadow.camera.top = 2.5;
    sun.shadow.camera.bottom = -1;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
    sun.shadow.radius = 6;
    this.scene.add(sun);
    const rim = new THREE.DirectionalLight('#8fd3ff', 2.2);
    rim.position.set(2.5, 2.5, -3);
    this.scene.add(rim);
    this.scene.add(new THREE.HemisphereLight('#cfe6ff', '#5a6b8f', 0.7));

    // invisible ground that only catches the rider's shadow
    const ground = new THREE.Mesh(new THREE.CircleGeometry(3, 48), new THREE.ShadowMaterial({ color: '#0a1638', opacity: 0.32 }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);
    const glowTex = (() => {
      const c = document.createElement('canvas');
      c.width = c.height = 128;
      const x = c.getContext('2d')!;
      const gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
      gr.addColorStop(0, 'rgba(255,255,255,0.55)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = gr;
      x.fillRect(0, 0, 128, 128);
      return new THREE.CanvasTexture(c);
    })();
    const glow = new THREE.Mesh(new THREE.CircleGeometry(1.3, 48), new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, color: '#dfeaff' }));
    glow.rotation.x = -Math.PI / 2;
    glow.position.y = -0.002;
    glow.renderOrder = -1;
    this.scene.add(glow);

    this.turntable.add(this.rider.group);
    this.scene.add(this.turntable);
    this.rider.build(profile.get());
    profile.subscribe((p) => this.rider.build(p));

    this.bindPointer();
  }

  private bindPointer() {
    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      this.lastX = e.clientX;
      el.setPointerCapture(e.pointerId);
    });
    el.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      const dx = e.clientX - this.lastX;
      this.lastX = e.clientX;
      this.yawVel = dx * 0.012;
      this.yaw += dx * 0.012;
      this.idle = 0;
    });
    const end = () => (this.dragging = false);
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  }

  mount(host: HTMLElement) {
    if (this.host === host) return;
    this.unmount();
    this.host = host;
    host.appendChild(this.renderer.domElement);
    this.resize.observe(host);
    this.fit();
    if (!this.running) {
      this.running = true;
      this.clock.reset();
      this.renderer.setAnimationLoop(() => this.tick());
    }
  }

  unmount() {
    if (!this.host) return;
    this.resize.unobserve(this.host);
    this.renderer.domElement.remove();
    this.host = null;
    this.running = false;
    this.renderer.setAnimationLoop(null);
  }

  setFocus(f: Focus) {
    this.focus = f;
  }

  private pose: PoseName = 'stance';

  setPose(p: PoseName) {
    this.pose = p;
    this.rider.setPose(p);
  }

  private fit() {
    if (!this.host) return;
    const w = this.host.clientWidth || 1;
    const h = this.host.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // keep the rider framed on narrow viewports
    this.camera.fov = w / h < 0.8 ? 44 : 32;
    this.camera.updateProjectionMatrix();
  }

  private tick() {
    this.clock.update();
    const dt = Math.min(0.05, this.clock.getDelta());
    const t = this.clock.getElapsed();
    if (!this.dragging) {
      this.idle += dt;
      this.yawVel *= Math.pow(0.04, dt);
      this.yaw += this.yawVel;
      // after a while idle, drift gently back to a flattering three-quarter view
      if (this.idle > 2.5) this.yaw += (Math.sin(t * 0.35) * 0.35 - 0.45 - this.yaw) * dt * 0.6;
    }
    this.turntable.rotation.y = this.yaw;
    this.rider.update(dt);
    this.rider.group.position.y = Math.sin(t * 1.6) * 0.004;

    const goal = this.pose === 'trick' ? FOCI.air : FOCI[this.focus];
    const k = 1 - Math.pow(0.002, dt);
    this.camPos.lerp(goal.pos, k);
    this.camTarget.lerp(goal.target, k);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camTarget);
    this.renderer.render(this.scene, this.camera);
  }
}

let instance: Stage | null = null;
export const stage = () => (instance ??= new Stage());
