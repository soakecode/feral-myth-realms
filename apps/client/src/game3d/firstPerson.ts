import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/**
 * First-person viewmodel in the FPS tradition: forearms entering from the
 * lower corners, a textured class weapon in the right hand, inertial sway when
 * turning, walk bob, a guard stance and three distinct combo swings.
 * Lives in camera space (a child of the camera): -Z is forward, +Y is up.
 */

const WEAPONS: Record<string, { url: string; length: number; shield?: boolean }> = {
  stag_druid: { url: '/models/weapons/axe_1handed.gltf', length: 15 },
  raven_witch: { url: '/models/weapons/staff.gltf', length: 24 },
  wolf_guardian: { url: '/models/weapons/sword_1handed.gltf', length: 17, shield: true },
  fox_trickster: { url: '/models/weapons/dagger.gltf', length: 10 },
};
const SHIELD_URL = '/models/weapons/shield_round.gltf';

const SLEEVE: Record<string, number> = {
  stag_druid: 0x4a5a2e, raven_witch: 0x3a2a5a, wolf_guardian: 0x4a5560, fox_trickster: 0x6a3a1e,
};

const loader = new GLTFLoader();
const cache = new Map<string, Promise<THREE.Object3D | null>>();
function loadProp(url: string): Promise<THREE.Object3D | null> {
  let p = cache.get(url);
  if (!p) {
    p = loader.loadAsync(url).then((g) => g.scene as THREE.Object3D).catch(() => null);
    cache.set(url, p);
  }
  return p;
}

/** Normalise a prop: scale so its longest axis = length. KayKit props keep the
 *  grip at the model origin, so the origin stays at the hand. */
function fitProp(src: THREE.Object3D, length: number): THREE.Group {
  const obj = src.clone(true);
  obj.traverse(o=>{o.userData.sharedProp=true;});
  const box = new THREE.Box3().setFromObject(obj);
  const size = box.getSize(new THREE.Vector3());
  const s = length / Math.max(size.x, size.y, size.z, 0.0001);
  obj.scale.setScalar(s);
  obj.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) { m.frustumCulled = false; m.renderOrder = 10; }
  });
  const g = new THREE.Group();
  g.add(obj);
  return g;
}

function makeForearm(sleeveColor: number): { arm: THREE.Group; hand: THREE.Group } {
  const arm = new THREE.Group();
  const leather = new THREE.MeshStandardMaterial({ color: sleeveColor, roughness: 0.85 });
  const bracerMat = new THREE.MeshStandardMaterial({ color: 0x3b2a1c, roughness: 0.6, metalness: 0.15 });
  const glove = new THREE.MeshStandardMaterial({ color: 0x2c2118, roughness: 0.7 });
  const studMat = new THREE.MeshStandardMaterial({ color: 0xb9a27a, roughness: 0.35, metalness: 0.7 });

  // forearm runs from behind the camera toward the hand (local +Y is toward the hand)
  const fore = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.95, 11, 14), leather);
  fore.position.y = -5.5;
  const bracer = new THREE.Mesh(new THREE.CylinderGeometry(1.62, 1.78, 4.6, 14), bracerMat);
  bracer.position.y = -2.4;
  for (let i = 0; i < 3; i++) {
    const stud = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), studMat);
    const a = (i / 3) * Math.PI - Math.PI / 2;
    stud.position.set(Math.cos(a) * 1.72, -2.4 + (i - 1) * 1.2, Math.sin(a) * 1.72);
    arm.add(stud);
  }
  arm.add(fore, bracer);

  const hand = new THREE.Group();
  const palm = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.4, 1.9), glove);
  palm.position.y = 0.8;
  const knuckles = new THREE.Mesh(new THREE.CapsuleGeometry(0.62, 1.7, 4, 10), glove);
  knuckles.rotation.z = Math.PI / 2;
  knuckles.position.set(0, 1.9, 0.55);
  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.45, 1.1, 4, 8), glove);
  thumb.position.set(-1.3, 1.2, 0.6);
  thumb.rotation.z = 0.7;
  hand.add(palm, knuckles, thumb);
  arm.add(hand);
  arm.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.frustumCulled = false; m.renderOrder = 10; } });
  return { arm, hand };
}

type SwingKind = 'slash' | 'backhand' | 'overhead';

export class FirstPersonRig {
  readonly root = new THREE.Group();
  private right: THREE.Group;
  private left: THREE.Group;
  private rightHand: THREE.Group;
  private leftHand: THREE.Group;
  private flame: THREE.Mesh | null = null;
  private hasShield: boolean;
  private shield: THREE.Group | null = null;

  private disposed=false;
  private swayX = 0;
  private swayY = 0;
  private bob = 0;
  private swing = 0;
  private swingKind: SwingKind = 'slash';
  private guard = 0;
  private run = 0;
  private dodgeDip = 0;

  constructor(classKey: string) {
    const sleeve = SLEEVE[classKey] ?? 0x4a4a4a;
    const r = makeForearm(sleeve);
    const l = makeForearm(sleeve);
    this.right = r.arm; this.rightHand = r.hand;
    this.left = l.arm; this.leftHand = l.hand;
    this.root.add(this.right, this.left);
    this.root.visible = false;

    const spec = WEAPONS[classKey] ?? WEAPONS.wolf_guardian;
    this.hasShield = !!spec.shield;

    // weapon: tilted forward-up out of the right fist
    void loadProp(spec.url).then((src) => {
      if (!src || this.disposed) return;
      const w = fitProp(src, spec.length);
      w.rotation.set(0.55, 0, 0.25);
      w.position.set(0, 1.3, 0.2);
      this.rightHand.add(w);
    });

    if (spec.shield) {
      void loadProp(SHIELD_URL).then((src) => {
        if (!src || this.disposed) return;
        const s = fitProp(src, 13);
        this.shield = s;
        this.root.add(s);
      });
    } else if(classKey==='stag_druid'){
      void loadProp(spec.url).then(src=>{
        if(!src || this.disposed)return;
        const axe=fitProp(src,spec.length);axe.rotation.set(.55,0,-.25);axe.position.y=1.3;this.leftHand.add(axe);
      });
    } else if(classKey==='raven_witch'){
      const leather=new THREE.MeshStandardMaterial({color:0x443028,roughness:.88});
      const paper=new THREE.MeshStandardMaterial({color:0xc2ac7a,roughness:1});
      const book=new THREE.Group();
      for(const side of [-1,1]){
        const half=new THREE.Group();half.rotation.z=side*.16;
        const cover=new THREE.Mesh(new THREE.BoxGeometry(3.2,.35,4.4),leather);
        const pages=new THREE.Mesh(new THREE.BoxGeometry(3,.58,4.15),paper);
        cover.position.set(side*1.6,0,0);pages.position.set(side*1.6,.38,0);half.add(cover,pages);book.add(half);
      }
      book.rotation.x=.72;book.position.set(0,2.4,0);this.leftHand.add(book);
    } else {
      // torch in the off hand
      const wood = new THREE.MeshStandardMaterial({ color: 0x5a3c22, roughness: 0.9 });
      const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.65, 9, 8), wood);
      stick.position.set(0, 3.6, 0.2);
      const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.75, 1.8, 10), new THREE.MeshStandardMaterial({ color: 0x2e2620, roughness: 1 }));
      wrap.position.set(0, 7.9, 0.2);
      const flame = new THREE.Mesh(
        new THREE.ConeGeometry(1.2, 4.6, 10),
        new THREE.MeshBasicMaterial({ color: 0xffa04a, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      flame.position.set(0, 10.6, 0.2);
      const core = new THREE.Mesh(
        new THREE.ConeGeometry(0.6, 2.6, 8),
        new THREE.MeshBasicMaterial({ color: 0xfff0b0, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      core.position.set(0, 10.1, 0.2);
      for (const m of [stick, wrap, flame, core]) { m.frustumCulled = false; m.renderOrder = 11; }
      this.leftHand.add(stick, wrap, flame, core);
      this.flame = flame;
    }
  }

  setVisible(v: boolean) { this.root.visible = v; }

  /** Trigger a swing for combo step 1/2/3. */
  attack(combo: number) {
    this.swing = 1;
    this.swingKind = combo === 3 ? 'overhead' : combo === 2 ? 'backhand' : 'slash';
  }

  dodge() { this.dodgeDip = 1; }

  update(dt: number, time: number, o: { speed: number; yawVel: number; pitchVel: number; blocking: boolean; sprint?: boolean }) {
    this.run += ((o.sprint && this.swing <= 0 ? 1 : 0) - this.run) * Math.min(1, dt * 8);
    // inertial sway: the weapon lags behind fast turns
    const tx = clamp(-o.yawVel * 0.9, -2.6, 2.6);
    const ty = clamp(o.pitchVel * 0.7, -1.8, 1.8);
    this.swayX += (tx - this.swayX) * Math.min(1, dt * 9);
    this.swayY += (ty - this.swayY) * Math.min(1, dt * 9);

    // walk bob (figure-eight)
    const moving = Math.min(1, o.speed / 150);
    this.bob += dt * (6 + moving * 5 + this.run * 3);
    const amp = 1 + this.run * 1.3;
    const bx = Math.sin(this.bob) * 0.55 * moving * amp;
    const by = Math.abs(Math.cos(this.bob)) * 0.45 * moving * amp + Math.sin(time * 1.6) * 0.12;

    this.guard += ((o.blocking ? 1 : 0) - this.guard) * Math.min(1, dt * 14);
    this.dodgeDip = Math.max(0, this.dodgeDip - dt * 3);
    const dip = Math.sin(this.dodgeDip * Math.PI) * 2.2;

    this.root.position.set(this.swayX + bx, -this.swayY + by - dip, 0);
    this.root.rotation.set(this.swayY * 0.03, this.swayX * 0.04, -this.swayX * 0.02);

    // ---- right arm: rest → swing → guard ----
    const restPos = new THREE.Vector3(7.2, -8.6, -13.5);
    const restRot = new THREE.Euler(-1.15, 0.12, 0.1);
    let px = restPos.x, py = restPos.y, pz = restPos.z;
    let rx = restRot.x, ry = restRot.y, rz = restRot.z;

    if (this.swing > 0) {
      this.swing = Math.max(0, this.swing - dt * 3.4);
      const t = 1 - this.swing; // 0 → 1
      // anticipation (first 22%) then a fast strike with ease-out
      const wind = t < 0.22 ? t / 0.22 : 1;
      const strike = t < 0.22 ? 0 : easeOut((t - 0.22) / 0.78);
      if (this.swingKind === 'slash') {
        // right-to-left diagonal cut
        px += wind * 3 - strike * 12; py += wind * 3.5 - strike * 4; pz += -strike * 3;
        rz += -wind * 0.8 + strike * 2.0; rx += wind * 0.35 - strike * 0.25;
      } else if (this.swingKind === 'backhand') {
        // left-to-right return cut
        px += -wind * 9 + strike * 12; py += wind * 2 - strike * 2.5; pz += -strike * 2.5;
        rz += wind * 1.4 - strike * 2.2;
      } else {
        // overhead finisher: raise high, chop down through the centre
        px += -wind * 4 - strike * 2; py += wind * 8 - strike * 12; pz += -strike * 4;
        rx += wind * 0.9 - strike * 1.7;
      }
    }

    if (this.guard > 0.01 && this.swing <= 0) {
      // weapon raised across the view
      const g = this.guard;
      px = lerp(px, this.hasShield ? 6.5 : 2.5, g);
      py = lerp(py, this.hasShield ? -7.5 : -3.5, g);
      pz = lerp(pz, -12.5, g);
      rx = lerp(rx, this.hasShield ? -1.05 : -0.9, g);
      rz = lerp(rz, this.hasShield ? 0.1 : 1.35, g);
    }
    if (this.run > 0.01) {
      // sprint carry: weapon dropped and canted across the body
      const r = this.run;
      px += r * 1.5; py -= r * 3.2; pz += r * 1.2;
      rx += r * 0.55; ry += r * 0.35; rz -= r * 0.7;
    }
    this.right.position.set(px, py, pz);
    this.right.rotation.set(rx, ry, rz);

    // ---- left arm: torch/shield; shield comes to centre on guard ----
    const lg = this.hasShield ? this.guard : this.guard * 0.4;
    this.left.position.set(lerp(-7.6, -3.5, lg), lerp(-9.2, -7.5, lg), lerp(-14, -12, lg));
    this.left.rotation.set(lerp(-1.05, -0.8, lg), -0.15, lerp(-0.3, -0.1, lg));
    if (this.shield) {
      // edge-on at the left at rest; swung to the centre, face forward, on guard
      const g = this.guard;
      this.shield.position.set(lerp(-9.5, -2.2, g), lerp(-8.5, -4.2, g), lerp(-13.5, -11, g));
      this.shield.rotation.set(lerp(0.25, 0.04, g), Math.PI + lerp(0.95, 0, g), lerp(0.25, 0, g));
    }

    if (this.flame) {
      const k = 0.85 + Math.sin(time * 12.7) * 0.18 + Math.sin(time * 23) * 0.08;
      this.flame.scale.set(k, 1 + (k - 0.85) * 1.6, k);
    }
  }

  dispose() {
    this.disposed=true;
    this.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if(m.userData.sharedProp)return;
      if (m.geometry) m.geometry.dispose();
      if (m.material) (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => x.dispose());
    });
  }
}

function clamp(v: number, a: number, b: number) { return Math.max(a, Math.min(b, v)); }
function lerp(a: number, b: number, t: number) { return a + (b - a) * t; }
function easeOut(t: number) { return 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3); }
