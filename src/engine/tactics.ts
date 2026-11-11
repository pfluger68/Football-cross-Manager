import { FORMATIONS } from './formations';
import { overallAt, positionFamiliarity } from './player';
import type { Lineup, Player, Tactics } from './types';

export function defaultTactics(formation = '4-4-2'): Tactics {
  return {
    formation,
    mentality: 0,
    passing: 'mixed',
    focus: 'mixed',
    pressing: 1,
    defensiveLine: 1,
    tackling: 1,
    defWidth: 1,
    counterAttack: false,
    instructions: Array(11).fill('normal'),
  };
}

export function isAvailable(p: Player): boolean {
  return p.injuryDays <= 0 && p.suspensionMatches <= 0;
}

/**
 * Elige automáticamente la mejor alineación para una formación
 * (usado por la IA y por el botón "Auto" del jugador humano).
 */
export function autoLineup(players: Player[], tactics: Tactics, considerCondition = true): Lineup {
  const slots = FORMATIONS[tactics.formation] ?? FORMATIONS['4-4-2'];
  const pool = players.filter(isAvailable);
  const used = new Set<string>();
  const starters: string[] = Array(11).fill('');

  const score = (p: Player, i: number) => {
    const base = overallAt(p, slots[i].pos);
    const cond = considerCondition ? 0.55 + 0.45 * (p.condition / 100) : 1;
    return base * cond;
  };

  // Primero los puestos más "exigentes" (arquero y puestos donde hay menos candidatos naturales)
  const order = slots
    .map((s, i) => ({ i, naturals: pool.filter((p) => positionFamiliarity(p, s.pos) === 1).length }))
    .sort((a, b) => (slots[a.i].pos === 'GK' ? -1 : slots[b.i].pos === 'GK' ? 1 : a.naturals - b.naturals))
    .map((o) => o.i);

  for (const i of order) {
    let best: Player | undefined;
    let bestScore = -1;
    for (const p of pool) {
      if (used.has(p.id)) continue;
      const s = score(p, i);
      if (s > bestScore) {
        bestScore = s;
        best = p;
      }
    }
    if (best) {
      used.add(best.id);
      starters[i] = best.id;
    }
  }

  // Suplentes: los mejores restantes, intentando cubrir un arquero
  const rest = pool.filter((p) => !used.has(p.id));
  const subs: string[] = [];
  const gk = rest.filter((p) => p.position === 'GK').sort((a, b) => overallAt(b, 'GK') - overallAt(a, 'GK'))[0];
  if (gk) subs.push(gk.id);
  rest
    .filter((p) => p.id !== gk?.id)
    .sort((a, b) => overallAt(b, b.position) - overallAt(a, a.position))
    .slice(0, 7 - subs.length)
    .forEach((p) => subs.push(p.id));

  return { starters: starters.filter(Boolean), subs, tactics };
}

/** Fuerza aproximada de un equipo (para mostrar y para la IA). */
export function teamStrength(players: Player[], lineup: Lineup): number {
  const slots = FORMATIONS[lineup.tactics.formation];
  const byId = new Map(players.map((p) => [p.id, p]));
  let sum = 0;
  lineup.starters.forEach((id, i) => {
    const p = byId.get(id);
    if (p && slots[i]) sum += overallAt(p, slots[i].pos);
  });
  return Math.round(sum / 11);
}
