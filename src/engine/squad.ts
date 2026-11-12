import { generatePlayer } from './player';
import type { Rng } from './rng';
import type { Player, Position } from './types';

export const SQUAD_TEMPLATE: Position[] = [
  'GK', 'GK', 'DC', 'DC', 'DC', 'DL', 'DR', 'DL', 'DR', 'DM', 'MC', 'MC', 'MC', 'ML', 'MR', 'AMC', 'AML', 'AMR', 'ST', 'ST', 'ST', 'DC',
];

export function assignShirts(players: Player[]) {
  const used = new Set<number>();
  const pref: Record<Position, number[]> = {
    GK: [1, 12, 13], DL: [3, 15], DC: [2, 4, 5, 6, 14], DR: [2, 16], DM: [5, 6, 8], MC: [8, 10, 18], ML: [11, 7], MR: [7, 17],
    AMC: [10, 20], AML: [11, 19], AMR: [7, 22], ST: [9, 19, 21],
  };
  for (const p of players) {
    if (p.shirt && !used.has(p.shirt)) {
      used.add(p.shirt);
      continue;
    }
    let n = pref[p.position].find((x) => !used.has(x)) ?? 0;
    if (!n) for (n = 23; used.has(n); n++);
    p.shirt = n;
    used.add(n);
  }
}

export function generateSquad(rng: Rng, quality: number, nation?: string): Player[] {
  const players = SQUAD_TEMPLATE.map((pos, i) => {
    const starter = i < 18;
    const q = quality + rng.gauss() * 3 - (starter ? 0 : 4);
    return generatePlayer(rng, { position: pos, quality: q, nation });
  });
  assignShirts(players);
  return players;
}
