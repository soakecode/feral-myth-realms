export const realms = [
  { name: 'Las costas de Aliso', age: 'Clanes', sky: 0xb3cdd0, soil: 0x889560, foliage: 0x416548 },
  {
    name: 'Los puertos de Ámbar',
    age: 'Ciudades',
    sky: 0xe7bd96,
    soil: 0xb39667,
    foliage: 0x76663a,
  },
  {
    name: 'La corona de Ceniza',
    age: 'Imperios',
    sky: 0x9ca6c0,
    soil: 0x818087,
    foliage: 0x374b4f,
  },
];
export interface Expedition {
  seed: number;
  chapter: number;
  treasury: number;
  veterans: number;
  arcade: boolean;
  hero?: 'berserker' | 'arcanist';
}
const slot = 'fmr.expedition.v1';
export function checkpoint(game: Expedition) {
  if (!game.arcade) localStorage.setItem(slot, JSON.stringify(game));
}
export function resume(): Expedition | null {
  try {
    const g = JSON.parse(localStorage.getItem(slot) ?? 'null');
    if (
      g &&
      g.arcade === false &&
      Number.isSafeInteger(g.seed) &&
      Number.isInteger(g.chapter) &&
      g.chapter >= 0 &&
      g.chapter < realms.length &&
      Number.isInteger(g.treasury) &&
      g.treasury >= 0 &&
      Number.isInteger(g.veterans) &&
      g.veterans >= 0 &&
      g.veterans <= 12
    )
      return g;
  } catch {
    /* unavailable or obsolete save */
  }
  return null;
}
export function finishCampaign() {
  localStorage.removeItem(slot);
}
export function landscape(seed: number, chapter: number) {
  let n = (seed ^ Math.imul(chapter + 1, 2654435761)) >>> 0;
  function random() {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
    return n / 4294967296;
  }
  const phase = random() * Math.PI * 2;
  const radius = (a: number) => 105 + 12 * Math.sin(3 * a + phase) + 8 * Math.cos(5 * a - phase);
  function height(x: number, z: number) {
    const coast = radius(Math.atan2(z, x)) - Math.hypot(x, z);
    return (
      Math.min(1, Math.max(0, coast / 16)) *
        (4 + 1.7 * Math.sin(x / 18 + phase) * Math.cos(z / 21) + 1.3 * Math.sin(z / 13)) +
      Math.min(0, coast) * 0.45
    );
  }
  function site(i: number) {
    const a = phase + (i * Math.PI) / 2;
    return { x: 60 * Math.cos(a), z: 60 * Math.sin(a) };
  }
  return { random, height, site, radius };
}
