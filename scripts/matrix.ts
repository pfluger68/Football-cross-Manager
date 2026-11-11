/**
 * Mide el ciclo táctico ("piedra, papel o tijera") y el efecto de las cualidades.
 * Uso: npx tsx scripts/matrix.ts [partidos por cruce]
 */
import { MatchSim, type MatchTeamInput } from '../src/engine/match';
import { generatePlayer } from '../src/engine/player';
import { Rng } from '../src/engine/rng';
import { autoLineup, defaultTactics } from '../src/engine/tactics';
import type { Position, Tactics } from '../src/engine/types';

const SQUAD: Position[] = ['GK', 'GK', 'DC', 'DC', 'DC', 'DL', 'DR', 'DL', 'DR', 'DM', 'MC', 'MC', 'MC', 'ML', 'MR', 'AMC', 'AML', 'AMR', 'ST', 'ST', 'ST'];

export const STYLES: Record<string, Partial<Tactics>> = {
  normal: {},
  presion: { pressing: 2, defensiveLine: 2 },
  largo: { passing: 'long' },
  corto: { passing: 'short' },
  contra: { mentality: -1, counterAttack: true, defensiveLine: 0 },
  ofensivo: { mentality: 2, defensiveLine: 2 },
  bandas: { focus: 'wings' },
  cerrado: { defWidth: 0 },
  centro: { focus: 'center' },
  press2: { pressing: 2 },
  line2: { defensiveLine: 2 },
};

type Mod = (pos: Position) => number | undefined; // altura forzada por puesto

export function team(rng: Rng, q: number, id: string, tactics: Partial<Tactics>, height?: Mod): MatchTeamInput {
  const squad = SQUAD.map((pos) => {
    const p = generatePlayer(rng, { position: pos, quality: q + rng.gauss() * 3 });
    const h = height?.(pos);
    if (h) p.height = h + Math.round(rng.gauss() * 2);
    return p;
  });
  const t = { ...defaultTactics(tactics.formation ?? '4-4-2'), ...tactics };
  return { clubId: id, name: id, short: id, colors: { primary: '#f00', secondary: '#fff' }, squad, lineup: autoLineup(squad, t), aiControlled: false };
}

export function duel(n: number, a: Partial<Tactics>, b: Partial<Tactics>, seed = 1, qa = 60, qb = 60, ha?: Mod, hb?: Mod) {
  const rng = new Rng(seed);
  let w = 0, d = 0, l = 0, g = 0;
  for (let i = 0; i < n; i++) {
    const swap = i % 2 === 1;
    const A = team(rng, qa, 'A', a, ha);
    const B = team(rng, qb, 'B', b, hb);
    const sim = new MatchSim(swap ? B : A, swap ? A : B, rng.int(1, 1e9));
    sim.runToEnd();
    const [h, aw] = sim.score;
    const ga = swap ? aw : h, gb = swap ? h : aw;
    g += h + aw;
    if (ga > gb) w++; else if (ga === gb) d++; else l++;
  }
  // puntos por partido sobre 3 -> % de "rendimiento"
  return { w, d, l, pct: Math.round(((w * 3 + d) / (n * 3)) * 100), gpm: +(g / n).toFixed(2) };
}

if (process.argv[1]?.includes('matrix')) {
  const N = Number(process.argv[2] ?? 200);
  const fmt = (r: ReturnType<typeof duel>) => `${r.w}-${r.d}-${r.l}  (${r.pct}% pts, ${r.gpm} goles/p)`;
  console.log('--- ciclo (el primero debería ganar) ---');
  for (const [a, b] of [['presion', 'corto'], ['largo', 'presion'], ['corto', 'largo'], ['contra', 'ofensivo'], ['bandas', 'cerrado'], ['cerrado', 'centro']]) {
    console.log(`${a} vs ${b}: ${fmt(duel(N, STYLES[a], STYLES[b], a.length * 31 + b.length))}`);
  }
  if (process.argv[3] === 'cycle') process.exit(0);
  console.log('--- cada estilo vs normal (debería rondar 50%) ---');
  for (const k of Object.keys(STYLES)) if (k !== 'normal') console.log(`${k}: ${fmt(duel(N, STYLES[k], {}, k.length * 7))}`);
  console.log('--- cualidades: pelotazos/centros con delanteros bajos vs centrales altos ---');
  const short: Mod = (p) => (p === 'ST' || p === 'AML' || p === 'AMR' || p === 'AMC' ? 165 : undefined);
  const tall: Mod = (p) => (p === 'DC' || p === 'DL' || p === 'DR' ? 190 : undefined);
  const tallSt: Mod = (p) => (p === 'ST' ? 192 : undefined);
  console.log(`largo (delanteros 1,65) vs presion: ${fmt(duel(N, STYLES.largo, STYLES.presion, 5, 60, 60, short, tall))}`);
  console.log(`largo (delanteros 1,92) vs presion: ${fmt(duel(N, STYLES.largo, STYLES.presion, 5, 60, 60, tallSt))}`);
  console.log(`bandas (delanteros 1,65) vs cerrado (defensa 1,90): ${fmt(duel(N, STYLES.bandas, STYLES.cerrado, 6, 60, 60, short, tall))}`);
  console.log(`bandas (delanteros 1,92) vs cerrado: ${fmt(duel(N, STYLES.bandas, STYLES.cerrado, 6, 60, 60, tallSt))}`);
}
