import { plans, placement, makeBuilding, type Plan, type Site } from './settlement.js';
import { campaignMap } from './map.js';
import { FirstPersonRig } from '../game3d/firstPerson.js';
import { AudioSystem } from '../game3d/AudioSystem.js';
import * as T from 'three';
import {
  HERO_MODELS,
  RUIN_MODELS,
  instantiateModel,
  instantiateStatic,
  type RiggedInstance,
} from '../game3d/models.js';
import { ForestBuilder, treeWind, type TreeKind } from '../world3d/trees.js';
import { loadSession } from '../auth/sessionStore.js';
import { checkpoint, finishCampaign, landscape, realms, resume, type Expedition } from './world.js';
import './campaign.css';

export function expeditionMenu(host: HTMLElement, back: () => void) {
  const saved = resume();
  host.innerHTML = `<section class="expedition setup"><div class="champion-art" aria-hidden="true"></div><form><button type="button" class="back" data-back>← Menú</button><h1>Crónicas del<br>archipiélago</h1>
    <fieldset class="champions"><legend>Combatiente</legend>
      <label><input type="radio" name="hero" value="berserker" checked><span>Berserker</span></label>
      <label><input type="radio" name="hero" value="arcanist"><span>Mago arcano</span></label></fieldset>
    <p class="role-detail">Hachas gemelas · barrido cuerpo a cuerpo</p>
    <label>Modalidad<select name="mode"><option value="campaign">Campaña · tres conquistas</option><option value="arcade">Arcade · una conquista</option></select></label>
    <details><summary>Semilla del mundo</summary><label>Semilla<input name="seed" type="number" step="1" min="0" max="4294967295" required value="${crypto.getRandomValues(new Uint32Array(1))[0]}"></label></details>
    <label hidden>Reino arcade<select name="chapter">${realms.map((r, i) => `<option value="${i}">${r.name}</option>`).join('')}</select></label>
    <p class="save-hint">Punto de control en cada desembarco.</p>
    <button>Iniciar expedición</button>${saved ? '<button type="button" data-resume>Continuar · ' + realms[saved.chapter].name + '</button>' : ''}
    </form></section>`;
  const form = host.querySelector('form')!;
  const mode = form.elements.namedItem('mode') as HTMLSelectElement;
  const chapter = form.elements.namedItem('chapter') as HTMLSelectElement;
  form.onchange = () => {
    const mage = new FormData(form).get('hero') === 'arcanist';
    host.querySelector<HTMLElement>('.setup')!.dataset.hero = mage ? 'arcanist' : 'berserker';
    form.querySelector('.role-detail')!.textContent = mage
      ? 'Báculo arcano · descargas a distancia'
      : 'Hachas gemelas · barrido cuerpo a cuerpo';
    form.querySelector<HTMLElement>('.save-hint')!.hidden = mode.value === 'arcade';
  };
  mode.onchange = () => {
    chapter.parentElement!.hidden = mode.value !== 'arcade';
  };
  const play = (g: Expedition) => battle(host, g, () => expeditionMenu(host, back));
  form.onsubmit = (e) => {
    e.preventDefault();
    const arcade = mode.value === 'arcade';
    if (!arcade && saved && !confirm('¿Sustituir el punto de control de tu campaña?')) return;
    const g = {
      hero:
        new FormData(form).get('hero') === 'arcanist'
          ? ('arcanist' as const)
          : ('berserker' as const),
      seed: Number(new FormData(form).get('seed')),
      chapter: arcade ? Number(chapter.value) : 0,
      arcade,
      treasury: 24,
      veterans: 1,
    };
    checkpoint(g);
    play(g);
  };
  host.querySelector<HTMLButtonElement>('[data-back]')!.onclick = back;
  if (saved) host.querySelector<HTMLButtonElement>('[data-resume]')!.onclick = () => play(saved);
}

function battle(host: HTMLElement, game: Expedition, leave: () => void) {
  const region = realms[game.chapter];
  const land = landscape(game.seed, game.chapter);
  host.innerHTML = `<section class="expedition field"><header><small>${game.chapter === 1 ? 'EDAD DE LAS' : 'EDAD DE LOS'} ${region.age.toUpperCase()}</small><h2>${region.name}</h2><output></output></header>
    <aside><canvas class="map" aria-label="Mapa del reino"></canvas><b></b></aside><div class="meters"><progress max="100" value="100" aria-label="Salud"></progress><span></span></div>
    <section class="orders" hidden><h3>Construir</h3>${Object.entries(plans)
      .map(
        ([id, plan]) =>
          `<button data-plan="${id}"><strong>${plan.name} · ${plan.cost}</strong><small>${plan.benefit}</small></button>`
      )
      .join('')}</section>
    <section class="pause" hidden><article><h2>Expedición en pausa</h2><p>WASD o flechas para moverte. Mayús para correr. Arrastra para mirar y pulsa para atacar.</p><p>V cambia de perspectiva. En mando, señala el destino de tu legión y usa la rueda para acercarte. B abre los planos y E ocupa una mina cercana.</p><button data-resume-play>Volver a la partida</button><button data-audio></button><button data-leave>Retirarse</button></article></section>
    <code class="telemetry" hidden></code>
    <footer><button data-act="view"></button><button data-act="claim">Ocupar mina</button><button data-act="train">Reclutar · 12</button><button data-act="build">Construir · B</button><button data-act="rally">Reagrupar · R</button><button data-act="pause" aria-label="Pausa y controles">Ⅱ</button></footer>
    <div class="march"><button data-step="KeyW">▲</button><button data-step="KeyA">◀</button><button data-step="KeyS">▼</button><button data-step="KeyD">▶</button></div><div class="reticle"></div><div class="debrief" hidden></div></section>`;
  const root = host.querySelector<HTMLElement>('.field')!;
  const audio = new AudioSystem();
  audio.ensure();
  const map = campaignMap(root.querySelector('.map')!, land.radius);
  let renderer: T.WebGLRenderer;
  try {
    renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  } catch {
    audio.dispose();
    root.innerHTML =
      '<section class="debrief"><article><h2>Gráficos 3D no disponibles</h2><p>Activa la aceleración gráfica del navegador y vuelve a entrar.</p><button>Volver a expediciones</button></article></section>';
    root.querySelector('button')!.onclick = leave;
    return;
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.25));
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.45;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  root.prepend(renderer.domElement);
  const scene = new T.Scene();
  scene.background = new T.Color(region.sky);
  scene.fog = new T.FogExp2(region.sky, 0.008);
  scene.add(new T.HemisphereLight(0xdfe8f0, 0x6a604c, 1.7));
  const sun = new T.DirectionalLight(0xffe2b8, 3.2);
  sun.position.set(-50, 70, 30);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  sun.shadow.bias = -0.0004;
  const shadowCam = sun.shadow.camera as T.OrthographicCamera;
  shadowCam.left = -60;
  shadowCam.right = 60;
  shadowCam.top = 60;
  shadowCam.bottom = -60;
  shadowCam.near = 1;
  shadowCam.far = 220;
  scene.add(sun, sun.target);
  // A sky gradient and distant headlands establish a horizon even on the
  // low-cost renderer. The backdrop has no lighting pass or shadow pass.
  const skyGeo = new T.SphereGeometry(440, 32, 14);
  const skyMat = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    uniforms: {
      horizon: { value: new T.Color(region.sky) },
      zenith: { value: new T.Color([0x48677f, 0x686b84, 0x394659][game.chapter]) },
    },
    vertexShader:
      'varying vec3 vDir;void main(){vDir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:
      'uniform vec3 horizon;uniform vec3 zenith;varying vec3 vDir;void main(){vec3 d=normalize(vDir);float g=smoothstep(-.05,.82,d.y);vec3 c=mix(horizon,zenith,g);float glow=pow(max(0.,dot(d,normalize(vec3(-.6,.38,.7)))),15.);gl_FragColor=vec4(c+vec3(.17,.115,.045)*glow,1.);\n#include <colorspace_fragment>\n}',
  });
  scene.add(new T.Mesh(skyGeo, skyMat));
  const camera = new T.PerspectiveCamera(60, 1, 0.08, 520);
  const resources: Array<{ dispose(): void }> = [];
  resources.push(skyGeo, skyMat);
  function mesh(geo: T.BufferGeometry, color: number, parent: T.Object3D = scene) {
    const mat = new T.MeshStandardMaterial({ color, roughness: 0.89 });
    resources.push(geo, mat);
    const obj = new T.Mesh(geo, mat);
    parent.add(obj);
    return obj;
  }
  function place(obj: T.Object3D, x: number, z: number, dy = 0) {
    obj.position.set(x, land.height(x, z) + dy, z);
  }
  const ridgePositions: number[] = [];
  for (let i = 0; i < 180; i++) {
    const edge = (k: number, top: boolean) => {
      const a = (k * Math.PI) / 90,
        r = 230 + 20 * Math.sin(a * 7);
      const h = top
        ? 4 +
          18 * Math.pow(0.5 + 0.5 * Math.sin(a * 5), 2) +
          5 * Math.sin(13 * a) +
          4 * Math.cos(21 * a)
        : -0.6;
      return [Math.cos(a) * r, h, Math.sin(a) * r];
    };
    ridgePositions.push(
      ...edge(i, false),
      ...edge(i, true),
      ...edge(i + 1, true),
      ...edge(i, false),
      ...edge(i + 1, true),
      ...edge(i + 1, false)
    );
  }
  const ridgeGeo = new T.BufferGeometry();
  ridgeGeo.setAttribute('position', new T.Float32BufferAttribute(ridgePositions, 3));
  const ridgeMat = new T.MeshBasicMaterial({ color: 0x566774, side: T.DoubleSide });
  scene.add(new T.Mesh(ridgeGeo, ridgeMat));
  resources.push(ridgeGeo, ridgeMat);
  const terrain = mesh(new T.PlaneGeometry(300, 300, 150, 150), 0xffffff);
  terrain.geometry.rotateX(-Math.PI / 2);
  const pos = terrain.geometry.attributes.position,
    colors = [];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i),
      h = land.height(x, z);
    pos.setY(i, h);
    const c = new T.Color(h < 1.6 ? 0xd4bd92 : region.soil).multiplyScalar(
      0.86 + 0.14 * Math.sin(x * 0.31) * Math.cos(z * 0.27)
    );
    colors.push(c.r, c.g, c.b);
  }
  terrain.geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  terrain.geometry.computeVertexNormals();
  terrain.material.vertexColors = true;
  const tex = new T.TextureLoader().load('/textures/sparse_grass_diff.webp');
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.repeat.set(40, 40);
  tex.colorSpace = T.SRGBColorSpace;
  terrain.material.map = tex;
  const terrainNormal = new T.TextureLoader().load('/textures/sparse_grass_nor.webp');
  terrainNormal.wrapS = terrainNormal.wrapT = T.RepeatWrapping;
  terrainNormal.repeat.set(40, 40);
  terrain.material.normalMap = terrainNormal;
  terrain.receiveShadow = true;
  resources.push(tex, terrainNormal);
  const sea = mesh(new T.CircleGeometry(420, 80), 0x2c5560);
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = 0.2;
  const ripple = new T.TextureLoader().load('/textures/mud_forest_nor.webp');
  ripple.wrapS = ripple.wrapT = T.RepeatWrapping;
  ripple.repeat.set(70, 70);
  resources.push(ripple);
  Object.assign(sea.material, { roughness: 0.14, metalness: 0.05, normalMap: ripple });
  sea.material.normalScale.set(0.35, 0.35);
  const base = land.site(0),
    fort = land.site(2);
  const mines = [land.site(1), land.site(3)].map((p) => ({ ...p, owned: false, tower: false }));
  function surface(name: string, repeat: number) {
    const map = new T.TextureLoader().load('/textures/' + name + '_diff.webp');
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.repeat.set(repeat, repeat);
    map.colorSpace = T.SRGBColorSpace;
    resources.push(map);
    return map;
  }
  const bark = surface('bark_brown_02', 1);
  const stone = surface('rock_boulder_dry', 1);
  const statics: T.Object3D[] = [];
  function prop(
    url: string,
    height: number,
    x: number,
    z: number,
    rot = Math.random() * Math.PI * 2
  ) {
    void instantiateStatic(url, height).then((g) => {
      if (!g || !live) return;
      place(g, x, z, -0.2);
      g.rotation.y = rot;
      g.traverse((o) => {
        o.castShadow = true;
        o.receiveShadow = true;
      });
      scene.add(g);
      statics.push(g);
    });
  }
  // Base camp: a sharpened-log palisade open toward the enemy keep.
  const stakeGeo = new T.CylinderGeometry(0.22, 0.26, 3.2, 7);
  stakeGeo.translate(0, 1.6, 0);
  const tipGeo = new T.ConeGeometry(0.24, 0.7, 7);
  tipGeo.translate(0, 3.55, 0);
  const woodMat = new T.MeshStandardMaterial({ map: bark, color: 0x9a8a78, roughness: 0.95 });
  resources.push(stakeGeo, tipGeo, woodMat);
  const toFort = Math.atan2(fort.z - base.z, fort.x - base.x);
  const stakes = new T.InstancedMesh(stakeGeo, woodMat, 26),
    tips = new T.InstancedMesh(tipGeo, woodMat, 26);
  const pose = new T.Object3D();
  let stakeCount = 0;
  for (let k = 0; k < 26; k++) {
    const a = (k / 26) * Math.PI * 2;
    const gap = Math.abs(Math.atan2(Math.sin(a - toFort), Math.cos(a - toFort)));
    if (gap < 0.45) continue;
    place(pose, base.x + Math.cos(a) * 7, base.z + Math.sin(a) * 7, -0.3);
    pose.rotation.set((land.random() - 0.5) * 0.12, 0, (land.random() - 0.5) * 0.12);
    pose.updateMatrix();
    stakes.setMatrixAt(stakeCount, pose.matrix);
    tips.setMatrixAt(stakeCount++, pose.matrix);
  }
  stakes.count = tips.count = stakeCount;
  stakes.castShadow = tips.castShadow = true;
  scene.add(stakes, tips);
  resources.push(stakes, tips);
  // Enemy keep: a ring of weathered columns around a fallen core.
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    prop(
      RUIN_MODELS[k % 4],
      7 + (k % 3) * 1.5,
      fort.x + Math.cos(a) * 6.5,
      fort.z + Math.sin(a) * 6.5
    );
  }
  prop(RUIN_MODELS[4], 3, fort.x, fort.z);
  // Mines: a stone outcrop under a banner that shows who holds it.
  const rockMat = new T.MeshStandardMaterial({ map: stone, color: 0xa39d92, roughness: 0.95 });
  resources.push(rockMat);
  const clothGeo = new T.PlaneGeometry(1.9, 1.25, 10, 5);
  clothGeo.translate(0.95, 0, 0);
  resources.push(clothGeo);
  const clothRest = Float32Array.from(clothGeo.attributes.position.array as Float32Array);
  const banners: T.Mesh[] = [];
  const flags = mines.map((p) => {
    for (let k = 0; k < 3; k++) {
      const r = 1.6 + Math.random() * 1.4;
      const geo = new T.DodecahedronGeometry(r, 1);
      resources.push(geo);
      const rock = new T.Mesh(geo, rockMat);
      place(rock, p.x + (k - 1) * 2.2, p.z + (Math.random() - 0.5) * 2, r * 0.2);
      rock.scale.y = 0.7;
      rock.castShadow = true;
      rock.receiveShadow = true;
      scene.add(rock);
    }
    const pole = new T.Mesh(new T.CylinderGeometry(0.07, 0.09, 6.5, 6), woodMat);
    resources.push(pole.geometry);
    place(pole, p.x, p.z + 2.6, 3.25);
    scene.add(pole);
    const clothMat = new T.MeshStandardMaterial({
      color: 0x7c2a26,
      roughness: 0.9,
      side: T.DoubleSide,
    });
    resources.push(clothMat);
    const cloth = new T.Mesh(clothGeo.clone(), clothMat);
    resources.push(cloth.geometry);
    place(cloth, p.x, p.z + 2.6, 5.7);
    cloth.castShadow = true;
    scene.add(cloth);
    banners.push(cloth);
    return cloth;
  });
  // Mark the routes between camp, mines and keep directly on the terrain.
  const trail = surface('brown_mud_leaves_01', 1);
  const trailMat = new T.MeshStandardMaterial({
    map: trail,
    color: 0xb3a38e,
    roughness: 0.98,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  resources.push(trailMat);
  const roadSamples: T.Vector2[] = [];
  for (const mine of mines)
    for (const endpoint of [base, fort]) {
      const points: number[] = [],
        uv: number[] = [],
        indices: number[] = [];
      const dx = endpoint.x - mine.x,
        dz = endpoint.z - mine.z,
        len = Math.hypot(dx, dz),
        nx = -dz / len,
        nz = dx / len;
      for (let i = 0; i <= 40; i++) {
        const f = i / 40,
          bend = Math.sin(f * Math.PI * 2) * 4;
        const x = mine.x + dx * f + nx * bend,
          z = mine.z + dz * f + nz * bend;
        roadSamples.push(new T.Vector2(x, z));
        for (const sign of [-1, 1]) {
          const spread = sign * (1.9 + 0.3 * Math.sin(i * 1.35)),
            px = x + nx * spread,
            pz = z + nz * spread;
          points.push(px, land.height(px, pz) + 0.065, pz);
          uv.push((sign + 1) / 2, i * 0.5);
        }
        if (i) indices.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1);
      }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(points, 3));
      geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      trailMat.side = T.DoubleSide;
      const road = new T.Mesh(geo, trailMat);
      road.receiveShadow = true;
      scene.add(road);
      resources.push(geo);
    }
  // Forest: real branching trees, species by realm.
  const kinds: TreeKind[] =
    game.chapter === 0
      ? ['oak', 'pine']
      : game.chapter === 1
        ? ['oak', 'willow']
        : ['dead', 'pine'];
  const forestBuilder = new ForestBuilder(kinds, 2, game.seed % 9973);
  const forestTint = new T.Color(region.foliage).lerp(new T.Color(0xdce1ac), 0.58);
  const trunks = new Map<number, Array<{ x: number; z: number; r: number }>>();
  function bucket(x: number, z: number) {
    return (Math.floor(x / 8) + 32) * 64 + Math.floor(z / 8) + 32;
  }

  for (let i = 0; i < 520; i++) {
    const x = land.random() * 220 - 110,
      z = land.random() * 220 - 110,
      h = land.height(x, z);
    if (
      h < 1.8 ||
      [base, fort, ...mines].some((p) => Math.hypot(p.x - x, p.z - z) < 11) ||
      roadSamples.some((q) => Math.abs(q.x - x) < 4 && Math.abs(q.y - z) < 4)
    )
      continue;
    const kind = kinds[land.random() < 0.65 ? 0 : 1];
    const tint = forestTint
      .clone()
      .offsetHSL((land.random() - 0.5) * 0.03, 0, (land.random() - 0.5) * 0.1);
    const height = 6 + land.random() * 7,
      cell = bucket(x, z);
    if (!trunks.has(cell)) trunks.set(cell, []);
    trunks.get(cell)!.push({ x, z, r: 0.32 + height * 0.025 });
    forestBuilder.add(kind, x, h - 0.2, z, height, land.random() * 6.28, tint, land.random());
  }
  const forestGroup = forestBuilder.build(48, { shadows: false });
  scene.add(forestGroup);
  resources.push(forestBuilder);
  let live = true,
    ended = false;
  interface Actor {
    obj: T.Group;
    hp: number;
    rig?: RiggedInstance;
    cool: number;
    punch: number;
  }
  const heroKey =
    game.hero === 'arcanist'
      ? 'raven_witch'
      : game.hero === 'berserker'
        ? 'stag_druid'
        : (loadSession()?.classKey ?? 'wolf_guardian');
  const mage = heroKey === 'raven_witch';
  const heroModel = HERO_MODELS[heroKey] ?? HERO_MODELS.wolf_guardian;
  const fp = new FirstPersonRig(heroKey);
  const hands = new T.Group();
  hands.scale.setScalar(0.038);
  hands.add(fp.root);
  camera.add(hands);
  scene.add(camera);
  const sites: Site[] = [];
  const canvasMat = new T.MeshStandardMaterial({ color: 0x684d3f, roughness: 0.96 });
  const fireMat = new T.MeshStandardMaterial({
    color: 0xffae51,
    emissive: 0xec6227,
    emissiveIntensity: 2,
  });
  resources.push(canvasMat, fireMat);
  const townSize = game.chapter + 1;
  for (let i = 0; i < townSize; i++) {
    const a = toFort + Math.PI + (i - (townSize - 1) / 2) * 0.8;
    const house = makeBuilding('camp', woodMat, rockMat, canvasMat, fireMat);
    place(house, base.x + Math.cos(a) * 10, base.z + Math.sin(a) * 10);
    house.rotation.y = -a;
    house.traverse((o) => {
      if (o instanceof T.Mesh) resources.push(o.geometry);
    });
    scene.add(house);
  }
  let shipments = 0,
    dispatch = 0;
  const wagons: Array<{ model: T.Group; mine: number; progress: number }> = [];
  function dispatchWagon() {
    // Three reusable carriages run the same switchbacks as the visible roads.
    const wagon = wagons.find((w) => w.progress < 0);
    if (!wagon && wagons.length >= 3) return;
    const run = wagon ?? { model: new T.Group(), mine: 0, progress: -1 };
    if (!wagon) {
      const shape = (geom: T.BufferGeometry, mat: T.Material, x: number, y: number, z: number) => {
        const m = new T.Mesh(geom, mat);
        resources.push(geom);
        m.position.set(x, y, z);
        m.castShadow = true;
        run.model.add(m);
        return m;
      };
      shape(new T.BoxGeometry(1.7, 0.58, 2.4), woodMat, 0, 0.96, 0);
      for (const x of [-0.94, 0.94])
        for (const z of [-0.8, 0.8])
          shape(new T.CylinderGeometry(0.55, 0.55, 0.16, 10), woodMat, x, 0.55, z).rotation.z =
            Math.PI / 2;
      for (const z of [-0.62, 0.55])
        shape(new T.BoxGeometry(1.24, 0.82, 0.92), canvasMat, 0, 1.63, z);
      wagons.push(run);
      scene.add(run.model);
    }
    run.mine = dispatch++ % 2;
    run.progress = 0;
    run.model.visible = true;
    place(run.model, mines[run.mine].x, mines[run.mine].z);
  }
  let blueprint: Plan | null = null,
    paused = false,
    combo = 0;
  const ghost = mesh(new T.RingGeometry(2.4, 2.65, 32), 0xafefd0);
  ghost.rotation.x = -Math.PI / 2;
  ghost.visible = false;
  const rally = mesh(new T.RingGeometry(1.7, 1.94, 28), 0xe2bf78);
  rally.rotation.x = -Math.PI / 2;
  rally.visible = false;
  const bolt = mesh(new T.SphereGeometry(0.22, 8, 6), 0xafdffb);
  bolt.material.emissive.setHex(0x71bbc9);
  bolt.visible = false;
  const boltFrom = new T.Vector3(),
    boltTo = new T.Vector3();
  let boltLife = 0;
  const catalogue = root.querySelector<HTMLElement>('.orders')!;
  const pauseMenu = root.querySelector<HTMLElement>('.pause')!;
  const readout = root.querySelector('output')!,
    objective = root.querySelector('aside b')!;
  const viewButton = root.querySelector<HTMLButtonElement>('[data-act=view]')!;
  const vital = root.querySelector('progress')!,
    telemetry = root.querySelector<HTMLElement>('.telemetry')!;
  const claimButton = root.querySelector<HTMLButtonElement>('[data-act=claim]')!;
  const recruitButton = root.querySelector<HTMLButtonElement>('[data-act=train]')!;

  function actor(x: number, z: number, enemy = false, hero = false): Actor {
    const obj = new T.Group();
    scene.add(obj);
    place(obj, x, z);
    const a: Actor = { obj, hp: enemy ? 38 : 60, cool: 0, punch: 0 };
    const url = enemy ? '/models/Skeleton_Warrior.glb' : hero ? heroModel : '/models/Knight.glb';
    void instantiateModel(url, 2.2).then((r) => {
      if (!r || !live || a.hp <= 0) return;
      r.group.traverse((o) => {
        o.castShadow = true;
      });
      obj.add(r.group);
      a.rig = r;
    });
    return a;
  }
  const hero = actor(base.x * 0.81, base.z * 0.81, false, true);
  hero.hp = 100;
  const allies = Array.from({ length: game.veterans }, (_, i) =>
    actor(base.x + (i % 4), base.z + 4 + Math.floor(i / 4))
  );
  const enemies = Array.from({ length: 3 + 2 * game.chapter }, (_, i) =>
    actor(fort.x + 8 * Math.cos(i), fort.z + 8 * Math.sin(i), true)
  );
  let gold = game.treasury,
    fortHp = 90 + 45 * game.chapter,
    view = 1,
    yaw = Math.atan2(fort.x - base.x, fort.z - base.z),
    pitch = 0.03;
  let order: T.Vector3 | null = null,
    income = 0,
    raid = 0,
    elapsed = 0,
    status = matchMedia('(pointer:coarse)').matches
      ? 'Arrastra para mirar · toca para atacar'
      : 'WASD mover · arrastrar para mirar · espacio atacar',
    notice = 6;
  const keys = new Set<string>(),
    abort = new AbortController(),
    options = { signal: abort.signal };
  const dist = (a: T.Vector3, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
  const modes = ['Primera persona', 'Tercera persona', 'Mando'];
  function message(s: string) {
    status = s;
    notice = 3;
  }
  function changeView() {
    blueprint = null;
    ghost.visible = false;
    catalogue.hidden = true;
    view = (view + 1) % 3;
    fp.setVisible(view === 0);
    hero.obj.visible = view !== 0;
  }
  function strike(a: Actor, damage: number) {
    a.hp = Math.max(0, a.hp - damage);
    a.punch = 1;
    if (a === hero)
      root
        .querySelector('.meters')!
        .animate([{ filter: 'brightness(2)' }, { filter: 'none' }], 250);
    if (!a.hp) {
      a.obj.visible = false;
      a.rig?.mixer.stopAllAction();
      scene.remove(a.obj);
    }
  }
  function swing(a: Actor) {
    a.rig?.actions.attack?.reset().play();
  }
  function attack() {
    if (hero.cool > 0 || ended || paused || view === 2) return;
    const p = hero.obj.position,
      reach = mage ? 28 : 4.7;
    const inArc = (target: { x: number; z: number }, extent = 0) => {
      const range = dist(p, target);
      return (
        range < reach + extent &&
        Math.sin(yaw) * (target.x - p.x) + Math.cos(yaw) * (target.z - p.z) >
          range * (mage ? 0.91 : 0.48) - extent
      );
    };
    const nearby = enemies
      .filter((e) => e.hp > 0 && inArc(e.obj.position))
      .sort((a, b) => dist(p, a.obj.position) - dist(p, b.obj.position));
    const hits = mage ? nearby.slice(0, 1) : nearby.slice(0, 3);
    for (const victim of hits) strike(victim, (mage ? 23 : 34) + game.chapter * 3);
    if (!hits.length && inArc(fort, 5)) {
      if (game.chapter === 2 && !forgeBonus)
        message('La puerta reforzada requiere una fragua activa');
      else fortHp = Math.max(0, fortHp - (mage ? 12 : 19));
    }
    if (mage) {
      boltFrom.copy(p);
      boltFrom.y += 1.55;
      boltTo.copy(boltFrom);
      if (hits[0]) {
        boltTo.copy(hits[0].obj.position);
        boltTo.y += 1.2;
      } else {
        boltTo.x += reach * Math.sin(yaw);
        boltTo.z += reach * Math.cos(yaw);
        boltTo.y += pitch * reach;
      }
      boltLife = 0.17;
    }
    combo = (combo % 3) + 1;
    fp.attack(combo);
    audio.sfx(mage ? 'ability' : 'attack');
    if (hits.length) {
      audio.sfx('hit');
      root.querySelector('.reticle')!.animate(
        [
          { outline: '2px solid #f3bb75', transform: 'scale(2)' },
          { outline: '0 solid transparent', transform: 'scale(1)' },
        ],
        180
      );
    }
    hero.cool = mage ? 0.52 : 0.47;
    swing(hero);
  }
  function walk(a: Actor, x: number, z: number, step: number) {
    const p = a.obj.position,
      dx = x - p.x,
      dz = z - p.z,
      len = Math.hypot(dx, dz);
    if (len < 0.2) return;
    const k = Math.min(step, len) / len,
      nx = p.x + dx * k,
      nz = p.z + dz * k;
    if (land.height(nx, nz) < 0.6) return;
    let tx = nx,
      tz = nz;
    for (let ix = -1; ix <= 1; ix++)
      for (let iz = -1; iz <= 1; iz++) {
        const group = trunks.get(bucket(nx + ix * 8, nz + iz * 8));
        if (!group) continue;
        for (const trunk of group) {
          const vx = tx - trunk.x,
            vz = tz - trunk.z,
            d = Math.hypot(vx, vz);
          if (d > 0 && d < trunk.r) {
            tx = trunk.x + (vx / d) * trunk.r;
            tz = trunk.z + (vz / d) * trunk.r;
          }
        }
      }
    place(a.obj, tx, tz);
    a.obj.rotation.y = Math.atan2(dx, dz);
    a.rig?.actions.walk?.play();
  }
  function clean() {
    live = false;
    abort.abort();
    renderer.setAnimationLoop(null);
    for (const a of [hero, ...allies, ...enemies]) a.rig?.mixer.stopAllAction();
    for (const r of resources) r.dispose();
    for (const g of statics) scene.remove(g);
    fp.dispose();
    audio.dispose();
    sun.shadow.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    renderer.domElement.remove();
  }
  function result(won: boolean) {
    ended = true;
    const panel = root.querySelector<HTMLElement>('.debrief')!;
    panel.hidden = false;
    setText(
      readout,
      `Oro ${gold} · Legión ${allies.filter((a) => a.hp > 0).length}/12 · ${game.chapter === 1 ? 'Convoyes ' + shipments + '/3' : 'Bastión ' + fortHp}`
    );
    const next = won && !game.arcade && game.chapter < 2;
    const survivors = allies.filter((a) => a.hp > 0).length;
    const following = {
      ...game,
      chapter: game.chapter + 1,
      treasury: Math.floor(gold) + 16,
      veterans: survivors,
    };
    if (next) checkpoint(following);
    else if (won && !game.arcade) finishCampaign();
    panel.innerHTML = `<article><small>${region.name}</small><h1>${won ? 'Reino conquistado' : 'La expedición ha caído'}</h1><p>${survivors} veteranos · ${Math.floor(gold)} de oro · ${Math.floor(elapsed)} segundos</p><button>${next ? 'Zarpar hacia ' + realms[following.chapter].name : won ? 'Volver a expediciones' : 'Reintentar desembarco'}</button><button data-menu>Menú de expediciones</button></article>`;
    panel.querySelector('button')!.onclick = () => {
      clean();
      if (next) battle(host, following, leave);
      else if (!won) battle(host, game, leave);
      else leave();
    };
    panel.querySelector<HTMLButtonElement>('[data-menu]')!.hidden = won && !next;
    panel.querySelector<HTMLButtonElement>('[data-menu]')!.onclick = () => {
      clean();
      leave();
    };
  }
  function togglePause() {
    if (ended) return;
    paused = !paused;
    pauseMenu.hidden = !paused;
    keys.clear();
    audio.setPaused(paused);
    pauseMenu.querySelector<HTMLButtonElement>('[data-audio]')!.textContent = audio.muted
      ? 'Activar sonido'
      : 'Silenciar';
  }
  pauseMenu.querySelector<HTMLButtonElement>('[data-resume-play]')!.onclick = togglePause;
  pauseMenu.querySelector<HTMLButtonElement>('[data-audio]')!.onclick = (e) => {
    (e.currentTarget as HTMLButtonElement).textContent = audio.toggleMute()
      ? 'Activar sonido'
      : 'Silenciar';
  };
  pauseMenu.querySelector<HTMLButtonElement>('[data-leave]')!.onclick = () => {
    clean();
    leave();
  };
  function actionFor(action: string | undefined) {
    if (ended || paused) return;
    const p = hero.obj.position,
      m = mines.find((m) => dist(p, m) < 10);
    if (action === 'view') changeView();
    if (action === 'pause') togglePause();
    if (action === 'rally') {
      order = null;
      rally.visible = false;
      message('La legión vuelve contigo');
    }
    if (action === 'build') {
      if (view !== 2) {
        view = 1;
        changeView();
      }
      catalogue.hidden = !catalogue.hidden;
      blueprint = null;
      ghost.visible = false;
    }
    if (action === 'claim') {
      if (!m || m.owned) message('Acércate a una mina de bandera roja.');
      else {
        m.owned = true;
        (flags[mines.indexOf(m)].material as T.MeshStandardMaterial).color.setHex(0x2e4a78);
        message('Mina ocupada. Llegarán suministros cada cinco segundos.');
      }
    }
    if (action === 'train') {
      if (dist(p, base) > 15 && !m?.owned)
        message('Recluta en el campamento o en una mina propia.');
      else if (gold < 12 || allies.filter((a) => a.hp > 0).length >= 12)
        message('Se necesitan 12 de oro y espacio en la legión (máx. 12).');
      else {
        gold -= 12;
        for (let i = allies.length - 1; i >= 0; i--) if (!allies[i].hp) allies.splice(i, 1);
        allies.push(actor(p.x + 1, p.z + 1));
      }
    }
  }
  root.querySelector('footer')!.onclick = (e) =>
    actionFor((e.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset.act);
  catalogue.onclick = (e) => {
    const key = (e.target as HTMLElement).closest<HTMLButtonElement>('button')?.dataset
      .plan as Plan;
    if (!plans[key]) return;
    if (gold < plans[key].cost) {
      message('Oro insuficiente');
      return;
    }
    blueprint = key;
    catalogue.hidden = true;
    message('Señala un solar dentro de tu territorio');
  };
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.code === 'Space' && (e.target as HTMLElement)?.closest('.pause,.debrief,.orders'))
        return;
      if (e.repeat && e.code !== 'Space') return;
      if (e.code === 'Escape') {
        if (blueprint || !catalogue.hidden) {
          blueprint = null;
          ghost.visible = false;
          catalogue.hidden = true;
        } else togglePause();
        return;
      }
      if (paused || ended) return;
      if (e.code === 'F3') {
        e.preventDefault();
        telemetry.hidden = !telemetry.hidden;
      }
      if (e.code === 'KeyB') actionFor('build');
      if (e.code === 'KeyE') actionFor('claim');
      if (e.code === 'KeyR') actionFor('rally');
      keys.add(e.code);
      if (e.code === 'KeyV' && !e.repeat && !ended) changeView();
      if (e.code === 'Space') {
        e.preventDefault();
        attack();
      }
    },
    options
  );
  for (const button of root.querySelectorAll<HTMLButtonElement>('[data-step]')) {
    button.onpointerdown = (e) => {
      button.setPointerCapture(e.pointerId);
      keys.add(button.dataset.step!);
    };
    button.onlostpointercapture = () => keys.delete(button.dataset.step!);
  }
  window.addEventListener('keyup', (e) => keys.delete(e.code), options);
  window.addEventListener(
    'blur',
    () => {
      keys.clear();
      if (!paused && !ended) togglePause();
    },
    options
  );
  const canvas = renderer.domElement;
  let drag = false,
    moved = 0;
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    drag = true;
    moved = 0;
  };
  canvas.onpointermove = (e) => {
    if (paused || ended) return;
    if (blueprint) {
      const hit = groundPoint(e);
      ghost.visible = Boolean(hit);
      if (hit) {
        place(ghost, hit.x, hit.z, 0.12);
        ghost.material.color.setHex(checkSite(blueprint, hit) ? 0xdc5d48 : 0x7ad29c);
      }
    }
    if (!drag) return;
    moved += Math.abs(e.movementX) + Math.abs(e.movementY);
    if (view < 2) {
      yaw -= e.movementX * 0.006;
      pitch = T.MathUtils.clamp(pitch - e.movementY * 0.004, -0.55, 0.65);
    }
  };
  canvas.onpointercancel = () => {
    drag = false;
  };
  canvas.onpointerup = (e) => {
    drag = false;
    if (moved > 6 || ended || paused) return;
    if (view !== 2) {
      attack();
      return;
    }
    const hit = groundPoint(e);
    if (!hit) return;
    if (blueprint) {
      const issue = checkSite(blueprint, hit);
      if (issue) {
        message(issue);
        return;
      }
      const type = blueprint,
        plan = plans[type],
        model = makeBuilding(type, woodMat, rockMat, canvasMat, fireMat);
      place(model, hit.x, hit.z);
      model.rotation.y = toFort;
      model.scale.y = 0.12;
      scene.add(model);
      model.traverse((o) => {
        if (o instanceof T.Mesh) resources.push(o.geometry);
      });
      sites.push({ type, x: hit.x, z: hit.z, remaining: plan.seconds, model });
      gold -= plan.cost;
      blueprint = null;
      ghost.visible = false;
      audio.sfx('build');
      message(plan.name + ' en construcción');
      return;
    }
    if (hit.y > 0.6) {
      order = hit;
      place(rally, hit.x, hit.z, 0.12);
      rally.visible = true;
      message('Orden de marcha');
    }
  };
  const ray = new T.Raycaster(),
    cursor = new T.Vector2();
  function checkSite(type: Plan, p: T.Vector3) {
    const reason = placement(type, p, base, mines, sites, land.height, fort, gold);
    if (reason) return reason;
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        if (
          trunks
            .get(bucket(p.x + i * 8, p.z + j * 8))
            ?.some((t) => Math.hypot(t.x - p.x, t.z - p.z) < 2.7)
        )
          return 'Elige un claro entre los árboles';
      }
    return '';
  }
  function groundPoint(e: PointerEvent) {
    const rect = canvas.getBoundingClientRect();
    cursor.set(
      (2 * (e.clientX - rect.left)) / rect.width - 1,
      1 - (2 * (e.clientY - rect.top)) / rect.height
    );
    ray.setFromCamera(cursor, camera);
    return ray.intersectObject(terrain)[0]?.point;
  }
  let commandHeight = 78;
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (view !== 2 || paused || ended) return;
      e.preventDefault();
      commandHeight = T.MathUtils.clamp(commandHeight + Math.sign(e.deltaY) * 8, 38, 116);
    },
    { passive: false, signal: abort.signal }
  );
  const resize = () => {
    renderer.setSize(root.clientWidth, root.clientHeight);
    camera.aspect = root.clientWidth / root.clientHeight;
    camera.updateProjectionMatrix();
  };
  window.addEventListener('resize', resize, options);
  resize();
  let last = performance.now(),
    hudTime = 0,
    shadowTime = 0,
    perfTime = 0,
    frames = 0;
  const baseRatio = Math.min(devicePixelRatio, 1.25);
  let renderScale = 1,
    forgeBonus = 0;
  const compass = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
  const setText = (el: Element, text: string) => {
    if (el.textContent !== text) el.textContent = text;
  };
  const hpLabel = root.querySelector('.meters span')!;

  renderer.setAnimationLoop((now) => {
    const realDt = Math.max(0, (now - last) / 1000),
      dt = Math.min(0.09, realDt);
    last = now;
    if (document.hidden || ended || paused) return;
    if (realDt < 0.5) {
      perfTime += realDt;
      frames++;
    }
    if (perfTime >= 1.5) {
      const fps = frames / perfTime;
      telemetry.textContent =
        Math.round(fps) +
        ' FPS · ' +
        renderer.info.render.calls +
        ' llamadas · ' +
        Math.round(renderScale * 100) +
        '%';
      const next =
        fps < 48
          ? Math.max(0.65, renderScale - 0.1)
          : fps > 58
            ? Math.min(1, renderScale + 0.035)
            : renderScale;
      if (next !== renderScale) {
        renderScale = next;
        renderer.setPixelRatio(baseRatio * renderScale);
      }
      frames = 0;
      perfTime = 0;
    }
    for (const site of sites) {
      if (!site.remaining) continue;
      site.remaining = Math.max(0, site.remaining - dt);
      site.model.scale.y = 0.12 + 0.88 * (1 - site.remaining / plans[site.type].seconds);
      if (!site.remaining) {
        if (site.type === 'forge') forgeBonus = 5;
        message(plans[site.type].name + ' en servicio');
      }
    }
    elapsed += dt;
    income += dt;
    raid += dt;
    notice -= dt;
    hero.cool -= dt;
    const p = hero.obj.position;
    const f =
      Number(keys.has('KeyW') || keys.has('ArrowUp')) -
      Number(keys.has('KeyS') || keys.has('ArrowDown'));
    const s =
      Number(keys.has('KeyD') || keys.has('ArrowRight')) -
      Number(keys.has('KeyA') || keys.has('ArrowLeft'));
    const heading = view === 2 ? Math.PI : yaw;
    if (f || s)
      walk(
        hero,
        p.x + 4 * (Math.sin(heading) * f - Math.cos(heading) * s),
        p.z + 4 * (Math.cos(heading) * f + Math.sin(heading) * s),
        dt * (keys.has('ShiftLeft') ? 16 : 10)
      );
    else hero.rig?.actions.walk?.stop();
    if (view < 2) hero.obj.rotation.y = yaw;
    if (income >= 5) {
      income -= 5;
      gold += 1 + mines.filter((m) => m.owned).length * (3 + game.chapter);
      const markets = sites.filter((s) => s.type === 'camp' && !s.remaining).length;
      gold += markets * 3;
      if (game.chapter === 1 && markets && mines.every((m) => m.owned)) {
        dispatchWagon();
      }
      for (const m of sites.filter((s) => s.type === 'watch' && !s.remaining)) {
        const target = enemies.find((e) => e.hp > 0 && dist(e.obj.position, m) < 28);
        if (target) strike(target, 36);
      }
    }
    for (const run of wagons) {
      if (run.progress < 0) continue;
      const mine = mines[run.mine],
        dx = base.x - mine.x,
        dz = base.z - mine.z,
        len = Math.hypot(dx, dz);
      run.progress = Math.min(1, run.progress + (dt * 9) / len);
      const bend = 4 * Math.sin(run.progress * Math.PI * 2);
      const x = mine.x + dx * run.progress - (dz / len) * bend,
        z = mine.z + dz * run.progress + (dx / len) * bend;
      place(run.model, x, z);
      run.model.rotation.y = Math.atan2(dx, dz);
      const captured = enemies.some(
        (e) => e.hp > 0 && dist(e.obj.position, run.model.position) < 3
      );
      if (run.progress === 1 || captured) {
        run.model.visible = false;
        run.progress = -1;
        if (captured) message('Convoy interceptado');
        else {
          shipments++;
          message('Convoy en el campamento · ' + shipments + '/3');
          audio.sfx('harvest');
        }
      }
    }
    if (raid > (game.chapter === 1 ? 19 : 32) && enemies.filter((e) => e.hp > 0).length < 10) {
      raid = 0;
      for (let i = enemies.length - 1; i >= 0; i--) if (!enemies[i].hp) enemies.splice(i, 1);
      const r = actor(fort.x, fort.z + 5, true);
      r.obj.userData.raider = true;
      enemies.push(r);
    }
    for (const [i, a] of allies.entries()) {
      if (a.hp <= 0) continue;
      a.cool -= dt;
      const enemy = enemies.find((e) => e.hp > 0 && dist(a.obj.position, e.obj.position) < 12);
      const dest = enemy?.obj.position ?? order ?? p;
      if (enemy && dist(a.obj.position, dest) < 2.6) {
        if (a.cool <= 0) {
          strike(enemy, 10 + game.chapter * 2 + forgeBonus);
          a.cool = 1;
          swing(a);
        }
      } else if (dist(a.obj.position, fort) < 9 && !enemy) {
        if (a.cool <= 0) {
          if (game.chapter !== 2 || forgeBonus) fortHp = Math.max(0, fortHp - 7 - forgeBonus);
          a.cool = 1;
          swing(a);
        }
      } else
        walk(
          a,
          dest.x + (enemy ? 0 : 3 * Math.cos(i * 2.4)),
          dest.z + (enemy ? 0 : 3 * Math.sin(i * 2.4)),
          dt * 8
        );
    }
    for (const e of enemies) {
      if (e.hp <= 0) continue;
      e.cool -= dt;
      let target = hero,
        range = dist(e.obj.position, hero.obj.position);
      for (const ally of allies) {
        if (ally.hp <= 0) continue;
        const d = dist(e.obj.position, ally.obj.position);
        if (d < range) {
          target = ally;
          range = d;
        }
      }
      const port = game.chapter === 1 && e.obj.userData.raider ? mines.find((m) => m.owned) : null;
      if (port && range > 12) {
        if (dist(e.obj.position, port) < 3) {
          port.owned = false;
          flags[mines.indexOf(port)].material.color.setHex(0x7c2a26);
          message('Puerto perdido · recupera su bandera');
        } else {
          walk(e, port.x, port.z, dt * 4.4);
          continue;
        }
      }
      if (range < 2.8 && e.cool <= 0) {
        strike(target, 7 + game.chapter);
        e.cool = 1.2;
        swing(e);
      } else if (range > 2 && (range < 24 || e.obj.userData.raider))
        walk(e, target.obj.position.x, target.obj.position.z, dt * 4.4);
    }
    if (dist(p, base) < 10) hero.hp = Math.min(100, hero.hp + dt * 4);
    for (const a of [hero, ...allies, ...enemies]) if (a.hp > 0) a.rig?.mixer.update(dt);
    if (hero.hp <= 0 || (game.chapter === 1 ? shipments >= 3 : fortHp <= 0)) {
      result(hero.hp > 0);
      return;
    }
    const dx = Math.sin(yaw),
      dz = Math.cos(yaw);
    (scene.fog as T.FogExp2).density = view === 2 ? 0.0025 : 0.008;
    if (view === 2) {
      camera.position.set(p.x, p.y + commandHeight, p.z + commandHeight * 0.49);
      camera.lookAt(p.x, p.y, p.z);
    } else if (view === 1) {
      camera.position.set(p.x - dx * 7, p.y + 4, p.z - dz * 7);
      camera.lookAt(p.x + dx * 5, p.y + 1.6 + pitch * 9, p.z + dz * 5);
    } else {
      camera.position.set(p.x, p.y + 1.8, p.z);
      camera.lookAt(p.x + dx, p.y + 1.8 + pitch, p.z + dz);
    }
    hudTime -= dt;
    if (hudTime <= 0) {
      hudTime = 0.15;
      const mine = mines.filter((m) => !m.owned).sort((a, b) => dist(p, a) - dist(p, b))[0];
      const activeMarket = sites.some((s) => s.type === 'camp' && !s.remaining);
      const mission =
        game.chapter === 1
          ? mine
            ? 'Ocupar ambas minas'
            : activeMarket
              ? 'Proteger el puerto'
              : 'Construir mercado'
          : game.chapter === 2 && !forgeBonus
            ? mines.some((m) => m.owned)
              ? 'Construir fragua'
              : 'Ocupar una mina'
            : mine && game.chapter === 0
              ? 'Ocupar mina'
              : 'Derribar bastión';
      const target = mission.includes('mina') ? mine : mission.includes('bastión') ? fort : null;
      setText(
        readout,
        `Oro ${gold} · Legión ${allies.filter((a) => a.hp > 0).length}/12 · ${game.chapter === 1 ? 'Convoyes ' + shipments + '/3' : 'Bastión ' + fortHp}`
      );
      setText(hpLabel, `Salud ${Math.ceil(hero.hp)}`);
      vital.value = hero.hp;
      const bearing = target
        ? ((Math.atan2(target.x - p.x, -(target.z - p.z)) * 180) / Math.PI + 360) % 360
        : 0;
      setText(
        objective,
        notice > 0
          ? status
          : blueprint
            ? 'Situar ' + plans[blueprint].name
            : mission +
              (target
                ? ` · ${Math.round(dist(p, target))} m ${compass[Math.round(bearing / 45) % 8]}`
                : '')
      );
      setText(viewButton, modes[view] + ' · V');
      root.dataset.perspective = String(view);
      claimButton.hidden = !mines.some((m) => !m.owned && dist(p, m) < 10);
      recruitButton.hidden = dist(p, base) > 15 && !mines.some((m) => m.owned && dist(p, m) < 10);
      map(
        p,
        yaw,
        base,
        fort,
        mines,
        sites,
        order,
        wagons.filter((w) => w.progress >= 0).map((w) => w.model.position)
      );
      forestBuilder.cull(camera.position.x, camera.position.z, view === 2 ? 150 : 85);
    }
    if (view === 0)
      fp.update(dt, elapsed, {
        speed: f || s ? 160 : 0,
        yawVel: 0,
        pitchVel: 0,
        blocking: false,
        sprint: keys.has('ShiftLeft'),
      });
    boltLife -= dt;
    bolt.visible = boltLife > 0;
    if (bolt.visible) bolt.position.lerpVectors(boltFrom, boltTo, 1 - boltLife / 0.17);
    // hit reaction: a short squash on whoever was struck
    for (const a of [hero, ...allies, ...enemies]) {
      if (a.punch <= 0) continue;
      a.punch = Math.max(0, a.punch - dt * 6);
      if (a.rig) a.rig.group.rotation.x = -a.punch * 0.14;
    }
    // banners ripple in the wind; the sun's shadow follows the hero
    treeWind.value = elapsed;
    for (const cloth of banners) {
      const pa = cloth.geometry.attributes.position as T.BufferAttribute;
      for (let v = 0; v < pa.count; v++) {
        const bx = clothRest[v * 3],
          by = clothRest[v * 3 + 1];
        pa.setZ(v, Math.sin(elapsed * 4 + bx * 2.4 + by) * 0.18 * (bx / 1.9));
      }
      pa.needsUpdate = true;
    }
    sun.position.set(p.x - 50, p.y + 70, p.z + 30);
    sun.target.position.set(p.x, p.y, p.z);
    sea.material.normalMap!.offset.set(elapsed * 0.004, elapsed * 0.003);
    shadowTime -= dt;
    if (shadowTime <= 0) {
      shadowTime = 0.16;
      renderer.shadowMap.needsUpdate = true;
    }
    renderer.render(scene, camera);
  });
}
