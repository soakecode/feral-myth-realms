import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as skeletonClone } from 'three/addons/utils/SkeletonUtils.js';

/**
 * Professional CC0 character models (KayKit — Kay Lousberg) with full skeletal
 * animation, replacing the procedural "doll" meshes. Loaded on demand and
 * cached; every consumer must keep a procedural fallback for load failures.
 */

export const HERO_MODELS: Record<string, string> = {
  stag_druid: '/models/Barbarian.glb',
  raven_witch: '/models/Mage.glb',
  wolf_guardian: '/models/Knight.glb',
  fox_trickster: '/models/Rogue.glb',
};

export const ENEMY_MODELS: Record<string, string> = {
  bramble_beast: '/models/Skeleton_Warrior.glb',
  rune_imp: '/models/Skeleton_Mage.glb',
  // wisp stays procedural — it's a glowing spirit, not a body
};

export const ENEMY_MODEL_HEIGHTS: Record<string, number> = {
  bramble_beast: 54,
  rune_imp: 48,
};

/** Friendly soldiers trained at barracks reuse the Knight model. */
export const UNIT_MODEL = '/models/Knight.glb';

/** Static (non-animated) ruin props — textured GLB columns/rubble. */
export const RUIN_MODELS = [
  '/models/ruin_pillar.glb',
  '/models/ruin_pillar_decorated.glb',
  '/models/ruin_column.glb',
  '/models/ruin_barrier_column.glb',
  '/models/ruin_rubble_half.glb',
];

interface LoadedModel {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
  height: number;
}

const loader = new GLTFLoader();

/**
 * Adult, heroic proportions for the stylized rigs: smaller head and hands,
 * longer legs and torso. Bone scales are static, so any scale keys on these
 * bones are stripped from the clips at load time.
 */
const PROPORTIONS_RAW: Record<string, [number, number, number]> = {
  head: [0.46, 0.46, 0.46],
  'hand.l': [0.86, 0.86, 0.86],
  'hand.r': [0.86, 0.86, 0.86],
  'upperleg.l': [0.94, 1.55, 0.94],
  'upperleg.r': [0.94, 1.55, 0.94],
  spine: [0.92, 1.19, 0.92],
  'lowerleg.l': [1,1.14,1],
  'lowerleg.r': [1,1.14,1],
  'upperarm.l': [0.95, 1.1, 0.95],
  'upperarm.r': [0.95, 1.1, 0.95],
};

/**
 * Grittier surface response for the flat-painted atlas: desaturate, deepen
 * contrast and add a little sheen variation so it reads as worn cloth, leather
 * and steel instead of plastic toys.
 */
// GLTFLoader sanitizes node names ('upperleg.l' → 'upperlegl'); match that.
const san = (n: string) => THREE.PropertyBinding.sanitizeNodeName(n);
const PROPORTIONS: Record<string, [number, number, number]> = Object.fromEntries(
  Object.entries(PROPORTIONS_RAW).map(([k, v]) => [san(k), v]),
);

function gradeMaterial(mat: THREE.Material) {
  const m = mat as THREE.MeshStandardMaterial;
  if (!m.isMeshStandardMaterial || !m.map || m.userData.graded) return;
  m.userData.graded = true;
  m.roughness = 0.68;
  m.metalness = 0.12;
  m.envMapIntensity = 0.9;
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `#include <map_fragment>
      {
        float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
        diffuseColor.rgb = mix(vec3(lum), diffuseColor.rgb, 0.62);
        diffuseColor.rgb = pow(diffuseColor.rgb, vec3(1.18)) * 0.92;
      }`
    );
  };
  m.needsUpdate = true;
}

const clothMaps = new Map<string, THREE.MeshStandardMaterial>();
// These garments have palette-atlas UVs. Reproject only the garment mesh,
// retaining skin indices and weights so the fabric follows the original rig.
function dressGarment(mesh: THREE.Mesh) {
  const fabric: Record<string,string> = {Barbarian_Cape:'mantle',Barbarian_Hat:'mantle',Mage_Cape:'cape',Mage_Hat:'wool'};
  const key=fabric[mesh.name];
  if(!key)return false;
  let material=clothMaps.get(key);
  if(!material){
    const map=new THREE.TextureLoader().load('/heroes/'+key+'.webp');
    map.wrapS=map.wrapT=THREE.RepeatWrapping;map.colorSpace=THREE.SRGBColorSpace;
    material=new THREE.MeshStandardMaterial({map,roughness:.96,side:THREE.DoubleSide});
    clothMaps.set(key,material);
  }
  const geo=mesh.geometry.clone(),pos=geo.attributes.position,uv=[];
  for(let i=0;i<pos.count;i++)uv.push((pos.getX(i)+.32*pos.getZ(i))*2.5,pos.getY(i)*2.5);
  if(mesh.name==='Barbarian_Cape'){
    for(let i=0;i<pos.count;i++)pos.setY(i,pos.getY(i)*.67);
    geo.computeVertexNormals();geo.computeBoundingSphere();
  }
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));mesh.geometry=geo;mesh.material=material;return true;
}

function applyProportions(root: THREE.Object3D) {
  const toe = root.getObjectByName(san('toes.l'));
  root.updateMatrixWorld(true);
  const before = toe ? toe.getWorldPosition(new THREE.Vector3()).y : 0;
  for (const [name, sc] of Object.entries(PROPORTIONS)) {
    const bone = root.getObjectByName(name);
    if (bone) bone.scale.set(sc[0], sc[1], sc[2]);
  }
  root.updateMatrixWorld(true);
  const after = toe ? toe.getWorldPosition(new THREE.Vector3()).y : 0;
  // keep the feet planted: longer legs push the soles below the root
  root.position.y += before - after;
}
const cache = new Map<string, Promise<LoadedModel | null>>();

export function preloadModel(url: string): Promise<LoadedModel | null> {
  let p = cache.get(url);
  if (!p) {
    p = loader.loadAsync(url).then((gltf) => {
      const scene = gltf.scene as THREE.Group;
      const rigged = !!scene.getObjectByName(san('upperleg.l'));
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) {
          m.castShadow = true;
          // cull off-screen characters; a generous sphere covers animated poses
          m.frustumCulled = true;
          m.geometry.computeBoundingSphere();
          if ((m as THREE.SkinnedMesh).isSkinnedMesh) {
            (m as THREE.SkinnedMesh).computeBoundingSphere();
            const bs = (m as THREE.SkinnedMesh).boundingSphere;
            if (bs) bs.radius *= 1.8;
          }
          if (rigged && !dressGarment(m)) (Array.isArray(m.material) ? m.material : [m.material]).forEach(gradeMaterial);
        }
      });
      if (rigged) {
        for (const clip of gltf.animations) {
          clip.tracks = clip.tracks.filter((t) => !(t.name.endsWith('.scale') && t.name.slice(0, -6) in PROPORTIONS));
        }
      }
      const box = new THREE.Box3().setFromObject(scene);
      return { scene, animations: gltf.animations, height: Math.max(0.001, box.max.y - box.min.y) };
    }).catch((err) => {
      console.warn('[models] failed to load', url, err);
      return null;
    });
    cache.set(url, p);
  }
  return p;
}

/**
 * Clone a cached model as a static prop (no skeleton/mixer), scaled to a
 * target height. Cheap regular clone — props share the source geometry.
 */
export async function instantiateStatic(url: string, targetHeight: number): Promise<THREE.Group | null> {
  const model = await preloadModel(url);
  if (!model) return null;
  const inst = model.scene.clone(true);
  inst.scale.setScalar(targetHeight / model.height);
  inst.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  return inst;
}

export interface RiggedActions {
  idle?: THREE.AnimationAction;
  walk?: THREE.AnimationAction;
  attack?: THREE.AnimationAction;
}

export interface RiggedInstance {
  group: THREE.Group;
  mixer: THREE.AnimationMixer;
  actions: RiggedActions;
}

/** Clone a cached model (skeleton-aware), scaled to a world-units height. */
export async function instantiateModel(url: string, targetHeight: number): Promise<RiggedInstance | null> {
  const model = await preloadModel(url);
  if (!model) return null;
  const inst = skeletonClone(model.scene) as THREE.Group;
  inst.scale.setScalar(targetHeight / model.height);
  const wrapper = new THREE.Group();
  wrapper.add(inst);
  if (inst.getObjectByName(san('upperleg.l'))) applyProportions(inst);
  // The packs ship every weapon/shield variant parented to the hand slots;
  // keep one per hand (fewer draw calls, cleaner silhouette).
  for (const slot of ['handslot.l', 'handslot.r']) {
    const bone = inst.getObjectByName(san(slot));
    const staff=bone?.children.find(c=>url.endsWith('Mage.glb') && c.name==='2H_Staff');
    bone?.children.forEach((c, i) => { c.visible = staff ? c===staff : i===0; });
  }

  const mixer = new THREE.AnimationMixer(inst);
  const find = (re: RegExp) => model.animations.find((c) => re.test(c.name));
  const idleClip = find(/^idle$/i) ?? find(/idle/i) ?? model.animations[0];
  const walkClip = find(/walking_a/i) ?? find(/walk/i) ?? find(/run/i);
  const attackClip = find(/melee_attack_(chop|slice)/i) ?? find(/attack|slash|chop|cast|punch|stab/i);
  const actions: RiggedActions = {};
  if (idleClip) { actions.idle = mixer.clipAction(idleClip); actions.idle.play(); }
  if (walkClip) actions.walk = mixer.clipAction(walkClip);
  if (attackClip) {
    actions.attack = mixer.clipAction(attackClip);
    actions.attack.setLoop(THREE.LoopOnce, 1);
    actions.attack.clampWhenFinished = false;
  }
  return { group: wrapper, mixer, actions };
}
