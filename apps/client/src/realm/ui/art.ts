// Written by tools/forja/hojas.py: the photographs of things and where each one lies in its sheet.
import type { GunId } from '../game/guns.js';
import type { HeroId } from '../game/defs.js';

const PIECES = ['sword', 'axe', 'staff', 'bow', 'spear', 'pick', 'shieldi', 'helm', 'amulet', 'ring', 'flask', 'coins', 'logs', 'ingots', 'boots', 'flag', 'house', 'wall', 'gate', 'barricade', 'spikes', 'brazier', 'ballista', 'platform', 'ramp', 'guardian0', 'guardian1', 'guardian2', 'berserker0', 'berserker1', 'berserker2', 'arcanist0', 'arcanist1', 'arcanist2'], FOCI = ['colmillo', 'enjambre', 'trueno', 'rugido', 'ojo', 'aliento'];
export const WEAPON: Record<HeroId, string> = { guardian: 'sword', berserker: 'axe', arcanist: 'staff' };
/** Photograph of a thing, as big as the letters around it unless told otherwise. */
export const art = (n: string, cls = '') => { const i = PIECES.indexOf(n); return `<i class="art ${cls}" style="--x:${i % 8};--y:${Math.floor(i / 8)}" aria-hidden="true"></i>`; };
/** Photograph of a focus from its left side. */
export const gun = (id: GunId | string, cls = '') => `<i class="shot ${cls}" style="--y:${FOCI.indexOf(id)}" aria-hidden="true"></i>`;
/** Place of its cartridge in the sheet. */
export const shell = (id: GunId | string) => FOCI.indexOf(id);
