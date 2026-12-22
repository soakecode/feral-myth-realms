import type { Gift } from '../ui/panels.js';
import type { GunId } from '../gfx/foci.js';

/** What each creature costs a wave, the first wave it shows up in and how common it is. */
const POOL: Array<[id: string, cost: number, from: number, weight: number]> = [['husk', 1, 1, 10], ['pup', 1.2, 2, 5], ['bomber', 2, 2, 3], ['caster', 2.6, 3, 3.6], ['sniper', 3.2, 4, 2], ['warden', 5, 5, 1.8]];
export const budget = (n: number) => 5 + n * 3.3;
/** Creatures of wave `n`, in the order they come out. */
export function compose(n: number, rnd: () => number = Math.random): string[] {
  const out: string[] = [], pool = POOL.filter((p) => p[2] <= n), total = pool.reduce((s, p) => s + p[3], 0); let left = budget(n);
  while (left >= 1 && out.length < 44) { let k = rnd() * total, pick = pool[0]; for (const p of pool) if ((k -= p[3]) <= 0) { pick = p; break; } if (pick[1] > left) pick = pool[0]; out.push(pick[0]); left -= pick[1]; }
  return out;
}
/** Bosses of the endless run, one every five waves. */
export const BOSSES = ['hound', 'echo', 'ena'];
export const bossOf = (n: number) => (n % 5 === 0 ? BOSSES[(n / 5 - 1) % BOSSES.length] : null);
/** Foci the endless run hands over after a wave. */
export const AWARD: Partial<Record<number, GunId>> = { 1: 'enjambre', 3: 'trueno', 5: 'aliento', 7: 'rugido', 9: 'ojo' };

export type GiftId = 'rate' | 'run' | 'dash' | 'dmg' | 'blast' | 'burn' | 'mag' | 'reload' | 'chain' | 'leech' | 'jump' | 'hook' | 'frost' | 'life';
const WOLF = '#e8a35c', BEAR = '#d9634a', CROW = '#a58bea', DEER = '#7fcf9a';
export const GIFTS: Record<GiftId, Omit<Gift, 'have'> & { max: number }> = {
  rate: { name: 'Jauría', text: 'Disparas un 15 % más rápido.', beast: 'Lobo', tone: WOLF, icon: 'M4 7h9M4 12h13M4 17h9M15 5l5 7-5 7', max: 5 },
  run: { name: 'Zancada', text: 'Corres un 10 % más.', beast: 'Lobo', tone: WOLF, icon: 'M5 19l4-6-3-4 6-4 3 5 4 1M9 13l5 2-1 5', max: 3 },
  dash: { name: 'Quiebro', text: 'Un impulso más en el aire.', beast: 'Lobo', tone: WOLF, icon: 'M3 8h8M3 12h5M3 16h8M12 6l8 6-8 6z', max: 2 },
  dmg: { name: 'Zarpa', text: 'Tus focos hacen un 18 % más de daño.', beast: 'Oso', tone: BEAR, icon: 'M7 3l-2 13M12 3l-1 14M17 3l1 13M4 20h16', max: 6 },
  blast: { name: 'Estallido', text: 'Los enemigos revientan al caer.', beast: 'Oso', tone: BEAR, icon: 'M12 2l2 6 6-2-4 5 6 3-7 1 1 7-4-5-4 5 1-7-7-1 6-3-4-5 6 2z', max: 4 },
  burn: { name: 'Rescoldo', text: 'Tus tiros prenden fuego.', beast: 'Oso', tone: BEAR, icon: 'M12 3c4 4 6 7 6 11a6 6 0 01-12 0c0-2 1-4 3-5 0 2 1 3 2 3 1-3 0-6 1-9z', max: 4 },
  mag: { name: 'Buche lleno', text: 'Un 25 % más de runas por carga.', beast: 'Cuervo', tone: CROW, icon: 'M7 3h10v18H7zM10 7h4M10 11h4M10 15h4', max: 4 },
  reload: { name: 'Mano rápida', text: 'Recargas un 18 % antes.', beast: 'Cuervo', tone: CROW, icon: 'M20 12a8 8 0 11-2.500-5.800M20 3v5h-5', max: 3 },
  chain: { name: 'Relámpago', text: 'Algunos aciertos saltan a otro enemigo.', beast: 'Cuervo', tone: CROW, icon: 'M13 2L5 13h6l-2 9 9-12h-6z', max: 4 },
  leech: { name: 'Savia', text: 'Recuperas parte del daño que haces.', beast: 'Ciervo', tone: DEER, icon: 'M12 21C5 15 4 11 6 8c2-3 5-2 6 1 1-3 4-4 6-1 2 3 1 7-6 13z', max: 4 },
  jump: { name: 'Pezuña ligera', text: 'Un salto más en el aire.', beast: 'Ciervo', tone: DEER, icon: 'M5 20h14M12 16V4M7 9l5-5 5 5', max: 2 },
  hook: { name: 'Cabrestante', text: 'La Garra descansa un tercio menos.', beast: 'Ciervo', tone: DEER, icon: 'M4 4l9 9M13 13c4 0 6 2 6 5M13 13c0 4 2 6 5 6M9 9l3-1', max: 3 },
  frost: { name: 'Escarcha', text: 'Algunos aciertos congelan.', beast: 'Ciervo', tone: DEER, icon: 'M12 2v20M3.500 7l17 10M20.500 7l-17 10M9 4l3 3 3-3M9 20l3-3 3 3', max: 4 },
  life: { name: 'Aliento del bosque', text: 'Te cura del todo y suma vida.', beast: 'Ciervo', tone: DEER, icon: 'M12 4v16M4 12h16', max: 6 },
};
/** Three different gifts that can still grow. */
export function deal(have: Partial<Record<GiftId, number>>, rnd: () => number = Math.random): GiftId[] {
  const pool = (Object.keys(GIFTS) as GiftId[]).filter((k) => (have[k] ?? 0) < GIFTS[k].max), out: GiftId[] = [];
  while (out.length < 3 && pool.length) out.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
  return out;
}
/** Multiplier after a run of kills. */
export const multiplier = (streak: number) => Math.min(5, 1 + Math.floor(streak / 4) * 0.5);
