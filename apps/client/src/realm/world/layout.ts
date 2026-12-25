import type { Trade } from './rooms.js';

/** The island in metres. +X east, +Z south, sea level at y = 0. */
export const SIZE = 3072;
export const RES = 2048;
export const CELL = SIZE / RES;
export const HALF = SIZE / 2;

export type PlaceKind = 'landing' | 'village' | 'camp' | 'mine' | 'mill' | 'port' | 'shrine' | 'circle' | 'castle';
export interface Place {
  id: string;
  name: string;
  kind: PlaceKind;
  x: number;
  z: number;
  /** Flattened radius. */
  r: number;
  /** Fixed ground level; otherwise the local average is used. */
  y?: number;
  /** Heading of the main entrance, radians (0 = +Z). */
  yaw: number;
}

export const PLACES: Place[] = [
  { id: 'landing', name: 'Playa del Desembarco', kind: 'landing', x: 40, z: 905, r: 44, y: 6, yaw: Math.PI },
  { id: 'aliso', name: 'Aliso', kind: 'village', x: -170, z: 560, r: 74, yaw: 0.3 },
  { id: 'mill', name: 'Aserradero del Norte Viejo', kind: 'mill', x: -760, z: 300, r: 46, yaw: 1.4 },
  { id: 'mine', name: 'Mina de Hierro', kind: 'mine', x: -560, z: -40, r: 46, yaw: 0.6 },
  { id: 'port', name: 'Puerto Ámbar', kind: 'port', x: 1080, z: 250, r: 66, y: 3.6, yaw: Math.PI / 2 },
  { id: 'shrine', name: 'Santuario del Ciervo', kind: 'shrine', x: 120, z: 60, r: 36, yaw: 1.2 },
  { id: 'watch', name: 'Paso del Cuervo', kind: 'camp', x: 420, z: -300, r: 44, yaw: 0.5 },
  { id: 'circle', name: 'Círculo del Coloso', kind: 'circle', x: -250, z: -420, r: 46, yaw: 2.6 },
  { id: 'castle', name: 'Corona de Ceniza', kind: 'castle', x: 190, z: -850, r: 108, y: 74, yaw: 0 },
];

/** A house in the frame of its place: where, which way the door looks, its sides, storeys, roof, trade and name. */
export type Home = [x: number, z: number, yaw: number, w: number, d: number, floors: number, roof: 'tile' | 'thatch', kind: Trade, name: string];
export const HOMES: Record<'village' | 'port', Home[]> = {
  village: [
    [-24, 20, 2.1, 9, 6.4, 2, 'tile', 'study', 'Casa del concejo'], [-31, -4, 1.5, 8, 6, 1, 'thatch', 'healer', 'Casa de curas'], [-22, -27, 0.75, 9.5, 6.6, 2, 'tile', 'store', 'Almacén de Aliso'], [8, -37, 0, 11, 7.4, 2, 'tile', 'tavern', 'Taberna La Cuba Honda'], [26, -26, -0.7, 8, 6, 1, 'thatch', 'bakery', 'Tahona'],
    [35, -11.5, -1.5, 9, 6.4, 2, 'tile', 'smith', 'Casa de Oria'], [27, 23, -2.2, 8, 6, 1, 'thatch', 'home', 'Casa de Tello'], [-46, 24, 1.9, 7.5, 5.6, 1, 'thatch', 'farm', 'Casa de la era'], [-48, -20, 1.2, 7.5, 5.6, 1, 'tile', 'chapel', 'Ermita del Ciervo'], [50, 20, -1.9, 7.5, 5.8, 1, 'thatch', 'home', 'Casa cerrada'],
  ],
  port: [
    [-25, -24.5, 1.2, 12, 7.5, 2, 'tile', 'tavern', 'Taberna El Ancla Seca'], [-30, 8, 1.6, 9, 6.4, 2, 'tile', 'home', 'Casa de la viuda Inés'], [-20, 28, 2.2, 9, 6, 1, 'tile', 'fisher', 'Casa de redes'], [20, -30, 0, 14, 7.5, 1, 'tile', 'store', 'Lonja'], [-6, -36, 0.2, 9, 6.4, 2, 'tile', 'study', 'Aduana'], [34, -14, -0.4, 8, 6, 1, 'tile', 'fisher', 'Casa de pescadores'],
  ],
};

/** What feet, wheels, masons and farmers have made of the ground of a place, in its own frame. */
export interface Worn {
  /** How much of its middle is bare earth, 0 to 1. */
  bare: number;
  /** Lanes: half the width, then x, z of point after point. A single point is a round patch. */
  lanes?: number[][];
  /** Cobbles: middle and half sides, or middle and radius. */
  paved?: Array<[x: number, z: number, a: number, b?: number]>;
  /** Sown land: middle, half sides and turn. */
  fields?: Array<[x: number, z: number, a: number, b: number, turn: number]>;
  /** Trees left standing or planted: place, height and kind. */
  trees?: Array<[x: number, z: number, h: number, kind: number]>;
  /** What the roads go round: place and radius. Houses count without being named. */
  keep?: Array<[x: number, z: number, r: number]>;
  /** Where the roads end, if not in the middle. */
  door?: [number, number];
}
export const WORN: Partial<Record<PlaceKind, Worn>> = {
  village: {
    bare: 0.3, paved: [[0, 0, 9]],
    lanes: [[13, 0, 0], [1.3, -8, 0, -18, -2, -27, -1.5, -34, 4, -37, 14, -42, 21], [1.05, -27, -1.5, -35, -10, -43.5, -18.5], [1.1, -6, 7, -12, 15, -19.5, 17.7], [1.2, -4, -8, -6, -15, -13, -21, -18.6, -23.6], [1.7, 2, -8, 5, -20, 8, -31.8], [1.15, 5, -19, 14, -20.5, 22.4, -22.3], [1.3, 8, -3, 20, -5.5, 30.4, -11], [1.1, 5, 8, 9, 17, 18, 20.5, 23.4, 20.2], [1.6, 14, -9.5, 6, -6]],
    fields: [[35, -59, 17, 9.5, 0.12], [-28, 58, 15, 10, -0.1], [35, 51, 13, 8, 0.1]],
    trees: [[-15.5, 4, 15, 0], [21, 14.5, 12.5, 2], [-31, 11, 8, 0], [-55, -28, 14, 1], [-52, -11, 9, 0], [44, 9, 8.5, 0], [58, 22, 13, 0], [-34, -24, 10, 0], [19, -43, 12, 2], [-13, -45, 14, 0], [64, -15, 12, 2], [-59, 14, 9, 0], [-20, 39, 11, 2], [-52, 30, 6.5, 0], [-57, 26, 7.5, 0], [-50, 36, 6.8, 0], [12, 63, 14, 2], [61, -40, 13, 0], [-40, -47, 15, 1], [66, 36, 12, 0]],
    keep: [[-8, 28, 7.6], [14, 34, 7.6], [40, -36, 7.6], [-38, -36, 7.6], [-60, -4, 7.6], [61, 8, 7.6], [14, -13, 5.5]],
  },
  port: {
    bare: 0.45, paved: [[2, 5, 19, 13]],
    lanes: [[1.4, -14, -5, -17, -14, -20, -22.4], [1.2, -14, 5, -25.4, 8], [1.2, -10, 16, -12, 20, -16.4, 25.2], [1.2, -5, -7, -6, -20, -5, -31.4], [1.4, 6, -7, 12, -18, 20, -24.8], [1.1, 20, 0, 26, -5, 32, -9.9], [2, -10, 16, -10, 40, -10, 64], [2, 12, 16, 12, 40, 12, 64]],
    trees: [[-41, -6, 13, 1], [-15, -47, 12, 2], [32, -30, 9, 0], [46, -22, 13, 2], [-38, -40, 14, 1], [45, 0, 10, 0], [-36, 27, 11, 1], [6, -50, 11, 2]],
    keep: [[36, 14, 7.6], [-44, 16, 7.6], [-10, -54, 7.6]],
  },
  castle: {
    bare: 0.3, paved: [[0, 30, 4.4, 33], [0, -2, 20, 12], [-24, 30, 4.6]],
    lanes: [[3.2, 0, 124, 0, 92, 0, 62], [1.4, -19, 3, -30, 9, -40.6, 12], [1.4, 19, 0, 34, 3, 42, 13], [1.3, 19, -8, 32, -18, 41, -27.4], [1.3, -19, -9, -32, -20, -41.4, -28], [1.4, 3, 49, 20, 52.5, 33, 51.5], [1.4, -3, 49, -20, 52.5, -33, 51.5], [1.2, -4, 30, -20, 30], [3, 25, 31, 35, 31]],
    trees: [[-19, 43, 12, 0], [-54, 34, 11, 1], [54, 38, 12, 1], [19, 42, 10, 2], [-50, -42, 13, 1], [50, -44, 12, 1], [-30, -45, 12, 1], [53, -6, 9, 0]],
  },
  mill: { bare: 0.85, trees: [[-31, -4, 14, 1], [-27, 27, 13, 0], [32, -25, 15, 1], [6, -27, 14, 1], [34, 24, 13, 2]], keep: [[-6, -10, 9.5], [-20, -18, 7.6], [18, 14, 6], [30, -10, 6], [-28, 12, 7.6], [-10, 34, 7.6], [14, -12, 5.5], [20, -2, 5.5]] },
  mine: { bare: 1, keep: [[0, -38, 21], [18, -9, 8], [23, 3, 6], [-18, -6, 6], [-19, 6, 6], [10, 14, 5], [-24, 20, 7.6], [15, 32, 7.6]] },
  landing: { bare: 0.8, keep: [[-12, -6, 6], [-13, 4, 6], [14, -18, 6], [13, 7, 6.4], [-24, 18, 7.6], [26, 20, 7.6]] },
  camp: { bare: 0.95, door: [0, 37], lanes: [[2.4, 0, 40, 0, 27, 0, 4], [1.6, 0, 2, 6, -8, 6.5, -17, 7, -27, 4, -42]], keep: [[0, 0, 31], [-20, 38, 7.6], [22, 35, 7.6]] },
  shrine: { bare: 0.5, keep: [[20, 24, 7.6], [-26, 6, 7.6]] },
};

/** Links the road builder has to solve on the real terrain. */
export const LINKS: Array<[string, string]> = [
  ['landing', 'aliso'],
  ['aliso', 'mill'],
  ['mill', 'mine'],
  ['aliso', 'shrine'],
  ['landing', 'bridgeE'],
  ['aliso', 'bridgeW'],
  ['bridgeE', 'port'],
  ['port', 'watch'],
  ['shrine', 'watch'],
  ['mine', 'circle'],
  ['shrine', 'circle'],
  ['watch', 'castle'],
];

export const RIVER: Array<[number, number]> = [
  [300, 150], [385, 285], [430, 470], [545, 640], [640, 860], [760, 1120], [820, 1400],
];
/** The stone bridge spans the river here, along +X. */
export const BRIDGE = { x: 436, z: 480, half: 34, width: 6.4, deck: 7.4, yaw: 0 };
export const LAKE = { x: 290, z: 105, r: 118 };

export interface WorldData {
  /** Heights in metres, RES × RES, row-major from (-HALF, -HALF). */
  height: Float32Array;
  /** RGBA8 RES²: normal.x, normal.z, curvature, and wear: 255 untouched, 127 bare earth, 0 cobbles. */
  normal: Uint8Array;
  /** RGBA8 (RES/2)²: road, forest, metres off the middle of the road (×20, from 128) or sown land (255), yard. */
  splat: Uint8Array;
  /** x, z, height, kind + rotation, per tree. */
  trees: Float32Array;
  /** x, z, radius, rotation, per boulder. */
  rocks: Float32Array;
  roads: Array<{ from: string; to: string; pts: number[] }>;
  levels: Record<string, number>;
}
