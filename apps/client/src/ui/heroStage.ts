import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { HERO_MODELS, RUIN_MODELS, instantiateModel, instantiateStatic } from '../game3d/models.js';
import type { RiggedInstance } from '../game3d/models.js';

/**
 * Live 3D backdrop for the menus: the real in-game hero model standing in a
 * night clearing among ruins, lit by a campfire and a cold moon rim light.
 */
export interface HeroStageOptions {
  classKey: string;
  /** Horizontal framing: hero offset in world units (positive = right). */
  heroX?: number;
  /** Let the player turn the hero with a drag. */
  dragRotate?: boolean;
}

const HERO_H = 62;

export class HeroStage {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(30, 1, 1, 4000);
  private clock = new THREE.Clock();
  private raf = 0;
  private disposed = false;
  private hero: RiggedInstance | null = null;
  private heroKey = '';
  private heroYaw = 0.35;
  private fire: THREE.PointLight;
  private embers: THREE.Points;
  private ro: ResizeObserver;
  private loadToken = 0;
  private heroX: number;
  private texLoader = new THREE.TextureLoader();

  constructor(private host: HTMLElement, opts: HeroStageOptions) {
    this.heroX = opts.heroX ?? 0;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const cv = this.renderer.domElement;
    cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
    host.appendChild(cv);

    this.scene.background = new THREE.Color(0x06080b);
    this.scene.fog = new THREE.FogExp2(0x080b10, 0.0042);

    this.scene.add(new THREE.HemisphereLight(0x6f8cb0, 0x1a130d, 0.35));
    const moon = new THREE.DirectionalLight(0x9db8ff, 1.5);
    moon.position.set(-160, 260, -220);
    this.scene.add(moon);
    const key = new THREE.DirectionalLight(0xffd8b0, 0.9);
    key.position.set(120, 160, 200);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    const sc = key.shadow.camera as THREE.OrthographicCamera;
    sc.left = -120; sc.right = 120; sc.top = 120; sc.bottom = -120; sc.near = 10; sc.far = 700;
    key.shadow.bias = -0.0008;
    this.scene.add(key);
    this.fire = new THREE.PointLight(0xff8a3a, 9000, 420, 2);
    this.fire.position.set(this.heroX - 58, 14, 34);
    this.scene.add(this.fire);

    this.buildSet();
    this.embers = this.buildEmbers();
    this.scene.add(this.embers);
    this.loadEnvironment();

    if (opts.dragRotate) this.enableDrag(cv);
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();
    this.setClass(opts.classKey);
    this.loop();
  }

  setClass(classKey: string) {
    if (classKey === this.heroKey) return;
    this.heroKey = classKey;
    const token = ++this.loadToken;
    void instantiateModel(HERO_MODELS[classKey] ?? HERO_MODELS.stag_druid, HERO_H).then((ri) => {
      if (this.disposed || token !== this.loadToken || !ri) return;
      if (this.hero) this.scene.remove(this.hero.group);
      this.hero = ri;
      ri.group.position.set(this.heroX, 0, 0);
      ri.group.userData.shared = true;
      ri.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = true; } });
      this.scene.add(ri.group);
    });
  }

  private photo(name: string, rx: number, ry: number, params: THREE.MeshStandardMaterialParameters = {}) {
    const load = (file: string, srgb: boolean) => {
      const t = this.texLoader.load('/textures/' + file + '.webp');
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(rx, ry);
      t.anisotropy = 8;
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      return t;
    };
    return new THREE.MeshStandardMaterial({
      map: load(name + '_diff', true), normalMap: load(name + '_nor', false), roughness: 0.95, ...params,
    });
  }

  private buildSet() {
    const ground = new THREE.Mesh(new THREE.CircleGeometry(900, 64), this.photo('brown_mud_leaves_01', 14, 14, { color: 0xb8b0a4 }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    // campfire: stones ring, logs and an additive flame glow
    const fx = this.heroX - 58, fz = 34;
    const stoneMat = this.photo('rock_boulder_dry', 0.5, 0.5, { color: 0x9a948a });
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const st = new THREE.Mesh(new THREE.DodecahedronGeometry(3.4, 0), stoneMat);
      st.position.set(fx + Math.cos(a) * 11, 1.6, fz + Math.sin(a) * 11);
      st.rotation.set(Math.random() * 3, Math.random() * 3, 0);
      st.castShadow = true;
      this.scene.add(st);
    }
    const logMat = this.photo('bark_brown_02', 1, 1, { color: 0x6a5a4a });
    for (let i = 0; i < 3; i++) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.9, 18, 8), logMat);
      log.rotation.set(Math.PI / 2 - 0.35, (i / 3) * Math.PI * 2, 0);
      log.position.set(fx, 3.5, fz);
      this.scene.add(log);
    }
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d')!;
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(255,240,200,1)'); grd.addColorStop(0.35, 'rgba(255,140,40,.7)'); grd.addColorStop(1, 'rgba(255,80,0,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
    const flame = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    flame.scale.set(30, 38, 1); flame.position.set(fx, 13, fz);
    flame.userData.flame = true;
    this.scene.add(flame);

    // ruins and dead trunks framing the clearing
    const ruinSpots: Array<[number, number, number, number]> = [
      [this.heroX + 95, -120, 4, 120], [this.heroX - 150, -170, 0, 150], [this.heroX + 210, -260, 2, 170], [this.heroX - 40, -330, 1, 190],
    ];
    for (const [x, z, idx, h] of ruinSpots) {
      void instantiateStatic(RUIN_MODELS[idx] ?? RUIN_MODELS[0], h).then((ruin) => {
        if (!ruin || this.disposed) return;
        ruin.position.set(x, 0, z);
        ruin.userData.shared = true;
        ruin.rotation.y = Math.random() * Math.PI * 2;
        this.scene.add(ruin);
      });
    }
    const barkMat = this.photo('bark_brown_02', 1, 4, { color: 0x6e6256 });
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = 260 + Math.random() * 520;
      const h = 260 + Math.random() * 260;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(4 + Math.random() * 3, 9 + Math.random() * 5, h, 9), barkMat);
      trunk.position.set(this.heroX + Math.cos(a) * d, h / 2, Math.sin(a) * d - 120);
      trunk.rotation.z = (Math.random() - 0.5) * 0.12;
      this.scene.add(trunk);
    }
    const rockMat = this.photo('rock_boulder_dry', 1.2, 1.2, { color: 0x8f8a82 });
    for (let i = 0; i < 7; i++) {
      const r = 8 + Math.random() * 16;
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), rockMat);
      const a = Math.random() * Math.PI * 2, d = 110 + Math.random() * 200;
      rock.position.set(this.heroX + Math.cos(a) * d, r * 0.35, Math.sin(a) * d - 60);
      rock.scale.y = 0.6;
      rock.castShadow = true; rock.receiveShadow = true;
      this.scene.add(rock);
    }
  }

  private buildEmbers(): THREE.Points {
    const n = 90;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = this.heroX - 58 + (Math.random() - 0.5) * 30;
      pos[i * 3 + 1] = Math.random() * 160;
      pos[i * 3 + 2] = 34 + (Math.random() - 0.5) * 30;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return new THREE.Points(geo, new THREE.PointsMaterial({
      color: 0xffa050, size: 1.6, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
  }

  private loadEnvironment() {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    new HDRLoader().load('/textures/dusk_1k.hdr', (hdr) => {
      if (this.disposed) { hdr.dispose(); pmrem.dispose(); return; }
      hdr.mapping = THREE.EquirectangularReflectionMapping;
      this.scene.environment = pmrem.fromEquirectangular(hdr).texture;
      this.scene.environmentIntensity = 0.3;
      hdr.dispose(); pmrem.dispose();
    }, undefined, () => pmrem.dispose());
  }

  private dragLast: number | null = null;
  private onDragMove = (e: PointerEvent) => {
    if (this.dragLast === null) return;
    this.heroYaw += (e.clientX - this.dragLast) * 0.01;
    this.dragLast = e.clientX;
  };
  private onDragEnd = () => { this.dragLast = null; };

  private enableDrag(cv: HTMLCanvasElement) {
    cv.style.touchAction = 'pan-y';
    cv.addEventListener('pointerdown', (e) => { this.dragLast = e.clientX; });
    window.addEventListener('pointermove', this.onDragMove);
    window.addEventListener('pointerup', this.onDragEnd);
  }

  private resize() {
    const w = Math.max(1, this.host.clientWidth), h = Math.max(1, this.host.clientHeight);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // narrow screens: pull back so the full figure stays in frame
    this.camera.fov = w / h < 0.8 ? 42 : 30;
    this.camera.updateProjectionMatrix();
  }

  private loop = () => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const t = this.clock.elapsedTime;
    this.hero?.mixer.update(dt);
    if (this.hero) this.hero.group.rotation.y = this.heroYaw;
    this.fire.intensity = 9000 * (0.82 + Math.sin(t * 9.3) * 0.08 + Math.sin(t * 21.7) * 0.06 + Math.random() * 0.05);
    const p = this.embers.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      let y = p.getY(i) + dt * (18 + (i % 7) * 4);
      let x = p.getX(i) + Math.sin(t * 1.3 + i) * dt * 6;
      if (y > 170) { y = 6; x = this.heroX - 58 + (Math.random() - 0.5) * 16; }
      p.setXY(i, x, y);
    }
    p.needsUpdate = true;
    const cx = this.heroX * 0.35 + Math.sin(t * 0.07) * 14;
    this.camera.position.set(cx, 40 + Math.sin(t * 0.11) * 2, 245);
    this.camera.lookAt(this.heroX * 0.35, 31, 0);
    this.renderer.render(this.scene, this.camera);
  };

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    window.removeEventListener('pointermove', this.onDragMove);
    window.removeEventListener('pointerup', this.onDragEnd);
    // hero and ruin models share cached geometry/materials with the game: leave them
    const own: THREE.Object3D[] = [];
    const collect = (o: THREE.Object3D) => { if (o.userData.shared) return; own.push(o); o.children.forEach(collect); };
    collect(this.scene);
    own.forEach((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      const mats = m.material ? (Array.isArray(m.material) ? m.material : [m.material]) : [];
      for (const mt of mats) {
        const sm = mt as THREE.MeshStandardMaterial;
        sm.map?.dispose(); sm.normalMap?.dispose();
        mt.dispose();
      }
    });
    this.scene.environment?.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
