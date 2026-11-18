import type { Position } from './types';

export interface Slot {
  pos: Position;
  /** x: 0 = arco propio, 1 = arco rival. */
  x: number;
  /** y: 0 = banda izquierda, 1 = banda derecha (mirando al arco rival). */
  y: number;
}

const GK: Slot = { pos: 'GK', x: 0.04, y: 0.5 };

function back4(): Slot[] {
  return [
    { pos: 'DL', x: 0.24, y: 0.12 },
    { pos: 'DC', x: 0.2, y: 0.37 },
    { pos: 'DC', x: 0.2, y: 0.63 },
    { pos: 'DR', x: 0.24, y: 0.88 },
  ];
}

export const FORMATIONS: Record<string, Slot[]> = {
  '4-4-2': [
    GK, ...back4(),
    { pos: 'ML', x: 0.5, y: 0.12 }, { pos: 'MC', x: 0.46, y: 0.38 }, { pos: 'MC', x: 0.46, y: 0.62 }, { pos: 'MR', x: 0.5, y: 0.88 },
    { pos: 'ST', x: 0.76, y: 0.38 }, { pos: 'ST', x: 0.76, y: 0.62 },
  ],
  '4-3-3': [
    GK, ...back4(),
    { pos: 'MC', x: 0.44, y: 0.3 }, { pos: 'DM', x: 0.38, y: 0.5 }, { pos: 'MC', x: 0.44, y: 0.7 },
    { pos: 'AML', x: 0.74, y: 0.15 }, { pos: 'ST', x: 0.8, y: 0.5 }, { pos: 'AMR', x: 0.74, y: 0.85 },
  ],
  '4-2-3-1': [
    GK, ...back4(),
    { pos: 'DM', x: 0.38, y: 0.38 }, { pos: 'DM', x: 0.38, y: 0.62 },
    { pos: 'AML', x: 0.62, y: 0.15 }, { pos: 'AMC', x: 0.62, y: 0.5 }, { pos: 'AMR', x: 0.62, y: 0.85 },
    { pos: 'ST', x: 0.82, y: 0.5 },
  ],
  '4-1-4-1': [
    GK, ...back4(),
    { pos: 'DM', x: 0.34, y: 0.5 },
    { pos: 'ML', x: 0.54, y: 0.12 }, { pos: 'MC', x: 0.5, y: 0.38 }, { pos: 'MC', x: 0.5, y: 0.62 }, { pos: 'MR', x: 0.54, y: 0.88 },
    { pos: 'ST', x: 0.8, y: 0.5 },
  ],
  '4-4-2 ◇': [
    GK, ...back4(),
    { pos: 'DM', x: 0.36, y: 0.5 }, { pos: 'MC', x: 0.48, y: 0.28 }, { pos: 'MC', x: 0.48, y: 0.72 }, { pos: 'AMC', x: 0.62, y: 0.5 },
    { pos: 'ST', x: 0.8, y: 0.38 }, { pos: 'ST', x: 0.8, y: 0.62 },
  ],
  '4-5-1': [
    GK, ...back4(),
    { pos: 'ML', x: 0.5, y: 0.1 }, { pos: 'MC', x: 0.44, y: 0.3 }, { pos: 'MC', x: 0.42, y: 0.5 }, { pos: 'MC', x: 0.44, y: 0.7 }, { pos: 'MR', x: 0.5, y: 0.9 },
    { pos: 'ST', x: 0.78, y: 0.5 },
  ],
  '3-5-2': [
    GK,
    { pos: 'DC', x: 0.2, y: 0.27 }, { pos: 'DC', x: 0.18, y: 0.5 }, { pos: 'DC', x: 0.2, y: 0.73 },
    { pos: 'ML', x: 0.5, y: 0.08 }, { pos: 'MC', x: 0.44, y: 0.32 }, { pos: 'DM', x: 0.38, y: 0.5 }, { pos: 'MC', x: 0.44, y: 0.68 }, { pos: 'MR', x: 0.5, y: 0.92 },
    { pos: 'ST', x: 0.78, y: 0.38 }, { pos: 'ST', x: 0.78, y: 0.62 },
  ],
  '3-4-3': [
    GK,
    { pos: 'DC', x: 0.2, y: 0.27 }, { pos: 'DC', x: 0.18, y: 0.5 }, { pos: 'DC', x: 0.2, y: 0.73 },
    { pos: 'ML', x: 0.48, y: 0.1 }, { pos: 'MC', x: 0.44, y: 0.38 }, { pos: 'MC', x: 0.44, y: 0.62 }, { pos: 'MR', x: 0.48, y: 0.9 },
    { pos: 'AML', x: 0.74, y: 0.17 }, { pos: 'ST', x: 0.8, y: 0.5 }, { pos: 'AMR', x: 0.74, y: 0.83 },
  ],
  '5-3-2': [
    GK,
    { pos: 'DL', x: 0.28, y: 0.08 }, { pos: 'DC', x: 0.18, y: 0.3 }, { pos: 'DC', x: 0.16, y: 0.5 }, { pos: 'DC', x: 0.18, y: 0.7 }, { pos: 'DR', x: 0.28, y: 0.92 },
    { pos: 'MC', x: 0.44, y: 0.3 }, { pos: 'MC', x: 0.42, y: 0.5 }, { pos: 'MC', x: 0.44, y: 0.7 },
    { pos: 'ST', x: 0.76, y: 0.38 }, { pos: 'ST', x: 0.76, y: 0.62 },
  ],
  // ---- más opciones
  '4-4-1-1': [
    GK, ...back4(),
    { pos: 'ML', x: 0.5, y: 0.12 }, { pos: 'MC', x: 0.45, y: 0.38 }, { pos: 'MC', x: 0.45, y: 0.62 }, { pos: 'MR', x: 0.5, y: 0.88 },
    { pos: 'AMC', x: 0.66, y: 0.5 }, { pos: 'ST', x: 0.82, y: 0.5 },
  ],
  '4-3-1-2': [
    GK, ...back4(),
    { pos: 'MC', x: 0.44, y: 0.28 }, { pos: 'DM', x: 0.38, y: 0.5 }, { pos: 'MC', x: 0.44, y: 0.72 },
    { pos: 'AMC', x: 0.62, y: 0.5 },
    { pos: 'ST', x: 0.8, y: 0.38 }, { pos: 'ST', x: 0.8, y: 0.62 },
  ],
  '4-3-2-1': [
    GK, ...back4(),
    { pos: 'MC', x: 0.44, y: 0.28 }, { pos: 'DM', x: 0.38, y: 0.5 }, { pos: 'MC', x: 0.44, y: 0.72 },
    { pos: 'AML', x: 0.64, y: 0.36 }, { pos: 'AMR', x: 0.64, y: 0.64 },
    { pos: 'ST', x: 0.82, y: 0.5 },
  ],
  '4-2-2-2': [
    GK, ...back4(),
    { pos: 'DM', x: 0.38, y: 0.36 }, { pos: 'DM', x: 0.38, y: 0.64 },
    { pos: 'AML', x: 0.62, y: 0.24 }, { pos: 'AMR', x: 0.62, y: 0.76 },
    { pos: 'ST', x: 0.8, y: 0.4 }, { pos: 'ST', x: 0.8, y: 0.6 },
  ],
  '4-2-4': [
    GK, ...back4(),
    { pos: 'MC', x: 0.44, y: 0.38 }, { pos: 'MC', x: 0.44, y: 0.62 },
    { pos: 'AML', x: 0.74, y: 0.13 }, { pos: 'ST', x: 0.8, y: 0.4 }, { pos: 'ST', x: 0.8, y: 0.6 }, { pos: 'AMR', x: 0.74, y: 0.87 },
  ],
  '3-4-1-2': [
    GK,
    { pos: 'DC', x: 0.2, y: 0.27 }, { pos: 'DC', x: 0.18, y: 0.5 }, { pos: 'DC', x: 0.2, y: 0.73 },
    { pos: 'ML', x: 0.48, y: 0.1 }, { pos: 'MC', x: 0.44, y: 0.38 }, { pos: 'MC', x: 0.44, y: 0.62 }, { pos: 'MR', x: 0.48, y: 0.9 },
    { pos: 'AMC', x: 0.64, y: 0.5 },
    { pos: 'ST', x: 0.8, y: 0.38 }, { pos: 'ST', x: 0.8, y: 0.62 },
  ],
  '3-4-2-1': [
    GK,
    { pos: 'DC', x: 0.2, y: 0.27 }, { pos: 'DC', x: 0.18, y: 0.5 }, { pos: 'DC', x: 0.2, y: 0.73 },
    { pos: 'ML', x: 0.48, y: 0.1 }, { pos: 'MC', x: 0.44, y: 0.38 }, { pos: 'MC', x: 0.44, y: 0.62 }, { pos: 'MR', x: 0.48, y: 0.9 },
    { pos: 'AML', x: 0.66, y: 0.34 }, { pos: 'AMR', x: 0.66, y: 0.66 },
    { pos: 'ST', x: 0.82, y: 0.5 },
  ],
  '5-4-1': [
    GK,
    { pos: 'DL', x: 0.28, y: 0.08 }, { pos: 'DC', x: 0.18, y: 0.3 }, { pos: 'DC', x: 0.16, y: 0.5 }, { pos: 'DC', x: 0.18, y: 0.7 }, { pos: 'DR', x: 0.28, y: 0.92 },
    { pos: 'ML', x: 0.46, y: 0.14 }, { pos: 'MC', x: 0.42, y: 0.38 }, { pos: 'MC', x: 0.42, y: 0.62 }, { pos: 'MR', x: 0.46, y: 0.86 },
    { pos: 'ST', x: 0.78, y: 0.5 },
  ],
  '5-2-3': [
    GK,
    { pos: 'DL', x: 0.28, y: 0.08 }, { pos: 'DC', x: 0.18, y: 0.3 }, { pos: 'DC', x: 0.16, y: 0.5 }, { pos: 'DC', x: 0.18, y: 0.7 }, { pos: 'DR', x: 0.28, y: 0.92 },
    { pos: 'MC', x: 0.44, y: 0.38 }, { pos: 'MC', x: 0.44, y: 0.62 },
    { pos: 'AML', x: 0.74, y: 0.17 }, { pos: 'ST', x: 0.8, y: 0.5 }, { pos: 'AMR', x: 0.74, y: 0.83 },
  ],
};

export const FORMATION_NAMES = Object.keys(FORMATIONS);
