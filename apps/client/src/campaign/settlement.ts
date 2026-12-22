import * as T from 'three';

export const plans = {
  camp: {
    name: 'Mercado',
    cost: 14,
    seconds: 4,
    reach: 30,
    benefit: '+3 oro cada 5 s · extiende la frontera',
  },
  watch: { name: 'Atalaya', cost: 18, seconds: 5, reach: 0, benefit: 'Defiende un radio de 28 m' },
  forge: {
    name: 'Fragua',
    cost: 26,
    seconds: 7,
    reach: 0,
    benefit: 'Requiere una mina · +5 daño a la legión',
  },
} as const;
export type Plan = keyof typeof plans;
export interface Site {
  x: number;
  z: number;
  type: Plan;
  remaining: number;
  model: T.Group;
}
export interface Point {
  x: number;
  z: number;
}
export function placement(
  type: Plan,
  p: Point,
  base: Point,
  mines: Array<Point & { owned: boolean }>,
  sites: Site[],
  height: (x: number, z: number) => number,
  fort: Point,
  gold: number
) {
  const distance = (q: Point) => Math.hypot(p.x - q.x, p.z - q.z);
  if (gold < plans[type].cost) return 'Oro insuficiente';
  if (type === 'forge' && !mines.some((m) => m.owned))
    return 'Ocupa una mina para fundir su mineral';
  if (type === 'forge' && sites.some((s) => s.type === 'forge'))
    return 'La legión ya dispone de una fragua';
  if (
    distance(fort) < 13 ||
    distance(base) < 8 ||
    mines.some((m) => distance(m) < 5) ||
    sites.some((s) => distance(s) < 6)
  )
    return 'Solar ocupado';
  if (
    distance(base) > 30 &&
    !mines.some((m) => m.owned && distance(m) < 26) &&
    !sites.some((s) => s.type === 'camp' && !s.remaining && distance(s) < plans.camp.reach)
  )
    return 'Fuera del territorio aliado';
  const levels = [
    height(p.x, p.z),
    height(p.x - 2, p.z - 2),
    height(p.x + 2, p.z + 2),
    height(p.x + 2, p.z - 2),
    height(p.x - 2, p.z + 2),
  ];
  if (Math.min(...levels) < 1.2 || Math.max(...levels) - Math.min(...levels) > 2)
    return 'Terreno inestable';
  return '';
}

// Beam, canopy, chimney and hearth use the same metre scale as the actors.
export function makeBuilding(
  type: Plan,
  timber: T.Material,
  masonry: T.Material,
  cloth: T.Material,
  ember: T.Material
) {
  const group = new T.Group();
  function part(geometry: T.BufferGeometry, material: T.Material, x: number, y: number, z: number) {
    const m = new T.Mesh(geometry, material);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
    return m;
  }
  function box(w: number, h: number, d: number, mat: T.Material, x: number, y: number, z: number) {
    return part(new T.BoxGeometry(w, h, d), mat, x, y, z);
  }
  box(4.5, 0.65, 4, masonry, 0, 0.1, 0);
  const height = type === 'watch' ? 5.4 : 2.5;
  for (const x of [-1.8, 1.8])
    for (const z of [-1.5, 1.5]) box(0.25, height, 0.25, timber, x, height / 2, z);
  if (type === 'watch') {
    box(4.5, 0.33, 3.8, timber, 0, 3.8, 0);
    for (const z of [-1.5, 1.5]) box(3.9, 0.45, 0.2, timber, 0, 4.55, z);
    for (let i = 0; i < 8; i++) box(0.9, 0.12, 0.17, timber, 0, 0.5 + i * 0.44, 1.65);
    for (const x of [-0.54, 0.54]) box(0.14, 3.7, 0.16, timber, x, 1.85, 1.65);
  } else if (type === 'camp') {
    box(3.7, 0.75, 1, timber, 0, 0.85, 1);
    for (const x of [-1.2, 0, 1.2])
      part(new T.CylinderGeometry(0.42, 0.37, 1, 10), timber, x, 0.85, -0.8);
  } else {
    box(1.25, 3, 1.1, masonry, -1.2, 2, -1);
    box(1.8, 1.1, 1.5, masonry, -0.8, 1, 0);
    box(0.9, 0.12, 0.7, ember, -0.8, 1.6, 0);
    box(0.9, 0.8, 0.8, timber, 1, 0.75, 0.9);
    box(1.45, 0.32, 0.6, masonry, 1, 1.25, 0.9);
  }
  for (const sign of [-1, 1])
    box(2.55, 0.18, 4, cloth, sign * 1.08, height + 0.34, 0).rotation.z = -sign * 0.31;
  return group;
}
