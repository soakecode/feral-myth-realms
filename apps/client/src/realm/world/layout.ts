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
  /** RGBA8 RES²: normal.x, normal.z, curvature, unused. */
  normal: Uint8Array;
  /** RGBA8 (RES/2)²: road, forest, meadow tone, yard. */
  splat: Uint8Array;
  /** x, z, height, kind + rotation, per tree. */
  trees: Float32Array;
  /** x, z, radius, rotation, per boulder. */
  rocks: Float32Array;
  roads: Array<{ from: string; to: string; pts: number[] }>;
  levels: Record<string, number>;
}
