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

  // si faltan disponibles (muchas bajas), completa con los demás: siempre salen 11
  for (let i = 0; i < 11; i++) {
    if (starters[i]) continue;
    const extra = players
      .filter((p) => !used.has(p.id))
      .sort((a, b) => a.suspensionMatches - b.suspensionMatches || a.injuryDays - b.injuryDays || overallAt(b, slots[i].pos) - overallAt(a, slots[i].pos))[0];
    if (!extra) break;
    used.add(extra.id);
    starters[i] = extra.id;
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

/**
 * Contra-táctica: dada la táctica de un rival, devuelve una variante de `base`
 * que la contrarresta (según el ciclo de docs/TACTICAS.md), o null si no hay
 * una respuesta clara. `canAir` indica si los delanteros propios ganan de arriba.
 */
export function counterTactics(base: Tactics, vs: Tactics, pick: (n: number) => number, canAir = true): Tactics | null {
  const options: ((t: Tactics) => void)[] = [];
  if (vs.pressing === 2 && canAir) options.push((t) => { t.passing = 'long'; });
  if (vs.passing === 'short') options.push((t) => { t.pressing = 2; });
  if (vs.passing === 'long') options.push((t) => { t.passing = 'short'; });
  if (vs.mentality >= 1 || vs.defensiveLine === 2) options.push((t) => { t.counterAttack = true; t.mentality = -1; t.defensiveLine = 0; });
  if ((vs.defWidth ?? 1) === 0 && canAir) options.push((t) => { t.focus = 'wings'; });
  if (vs.focus === 'center') options.push((t) => { t.defWidth = 0; });
  if (vs.focus === 'wings') options.push((t) => { t.defWidth = 2; });
  if (!options.length) return null;
  const t: Tactics = { ...base, instructions: [...base.instructions] };
  options[pick(options.length)](t);
  return t;
}

/** Probabilidad de que un técnico de la IA se adapte al rival, según la división. */
export function adaptChance(leagueLevel: number): number {
  return Math.min(0.85, 0.3 + 0.08 * (leagueLevel - 1));
}
