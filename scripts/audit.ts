/**
 * Auditoría de equilibrio del motor de partidos.
 * Uso: npm run audit
 *  - ventaja de local, peso de la calidad, ciclo táctico, estrategias de un toque,
 *    efecto del asistente en vivo, goles por partido y alargues.
 */
import { MatchSim, type MatchTeamInput } from '../src/engine/match';
import { generatePlayer } from '../src/engine/player';
import { Rng } from '../src/engine/rng';
import { autoLineup, defaultTactics } from '../src/engine/tactics';
import type { Position, Tactics } from '../src/engine/types';
import { PRESETS, suggest } from '../src/ui/Strategy';

const SQUAD: Position[] = ['GK', 'GK', 'DC', 'DC', 'DC', 'DL', 'DR', 'DL', 'DR', 'DM', 'MC', 'MC', 'MC', 'ML', 'MR', 'AMC', 'AML', 'AMR', 'ST', 'ST', 'ST'];
const N = Number(process.env.N ?? 300);

function team(rng: Rng, q: number, id: string, tactics: Partial<Tactics> = {}, ai = true): MatchTeamInput {
  const squad = SQUAD.map((pos) => generatePlayer(rng, { position: pos, quality: q + rng.gauss() * 3 }));
  const t = { ...defaultTactics(tactics.formation ?? '4-4-2'), ...tactics };
  return { clubId: id, name: id, short: id, colors: { primary: '#f00', secondary: '#fff' }, squad, lineup: autoLineup(squad, t), aiControlled: ai };
}

interface Res { w: number; d: number; l: number; gf: number; ga: number; n: number }
const pct = (r: Res) => `G ${((r.w / r.n) * 100).toFixed(0)}% · E ${((r.d / r.n) * 100).toFixed(0)}% · P ${((r.l / r.n) * 100).toFixed(0)}% · goles ${(r.gf / r.n).toFixed(2)}-${(r.ga / r.n).toFixed(2)}`;

/** A contra B, alternando local y visitante. `onTick` permite al lado A cambiar la táctica en vivo. */
function series(qa: number, qb: number, ta: Partial<Tactics>, tb: Partial<Tactics>, opts: { home?: boolean; aiA?: boolean; live?: (sim: MatchSim, side: 0 | 1) => void } = {}, seed = 1): Res {
  const rng = new Rng(seed);
  const r: Res = { w: 0, d: 0, l: 0, gf: 0, ga: 0, n: 0 };
  for (let i = 0; i < N; i++) {
    const swap = opts.home === undefined ? i % 2 === 1 : !opts.home;
    const A = team(rng, qa, 'A', ta, opts.aiA ?? true);
    const B = team(rng, qb, 'B', tb);
    const sim = new MatchSim(swap ? B : A, swap ? A : B, rng.int(1, 1e9));
    const side: 0 | 1 = swap ? 1 : 0;
    while (!sim.finished) {
      sim.step();
      if (opts.live && sim.tick % 450 === 0) opts.live(sim, side);
    }
    const ga = sim.score[side];
    const gb = sim.score[1 - side];
    r.gf += ga;
    r.ga += gb;
    r.n++;
    if (ga > gb) r.w++;
    else if (ga === gb) r.d++;
    else r.l++;
  }
  return r;
}

const log = (label: string, r: Res) => console.log(`${label.padEnd(46)} ${pct(r)}`);

console.log(`\n== Partidos simulados por escenario: ${N}\n`);
console.log('— Ventaja de local (equipos iguales, A siempre local)');
log('Iguales, A de local', series(60, 60, {}, {}, { home: true }, 11));

console.log('\n— Peso de la calidad (A mejor que B)');
for (const d of [0, 3, 6, 10]) log(`A +${d} de media`, series(60 + d, 60, {}, {}, {}, 20 + d));

console.log('\n— Ciclo táctico (iguales; A usa la contra del estilo de B)');
log('Pelotazos vs Presión alta', series(60, 60, { passing: 'long' }, { pressing: 2, defensiveLine: 2 }, {}, 31));
log('Presión alta vs Toque corto', series(60, 60, { pressing: 2 }, { passing: 'short' }, {}, 32));
log('Contragolpe vs Ataque total', series(60, 60, { counterAttack: true, mentality: -1, defensiveLine: 0 }, { mentality: 2, defensiveLine: 2, pressing: 2 }, {}, 33));
log('Por las bandas vs Defensa cerrada', series(60, 60, { focus: 'wings' }, { defWidth: 0 }, {}, 34));

console.log('\n— Estrategias de un toque contra un rival equilibrado (que se adapta)');
for (const p of PRESETS) log(`${p.icon} ${p.id}`, series(60, 60, p.patch, {}, {}, 40 + p.id.length));

console.log('\n— Asistente en vivo (A aplica las sugerencias cada 15 min; el rival también se adapta)');
log('Sin asistente', series(60, 60, {}, { pressing: 2 }, { aiA: false }, 50));
log('Con asistente', series(60, 60, {}, { pressing: 2 }, {
  aiA: false,
  live: (sim, side) => {
    const minute = Math.floor(sim.tick / 30);
    const tip = suggest(sim, side, minute, sim.score).find((x) => x.patch);
    if (tip?.patch) sim.setTactics(side, { ...sim.teams[side].tactics, ...tip.patch, instructions: [...sim.teams[side].tactics.instructions] });
  },
}, 50));

console.log('\n— Eliminación directa (iguales): cuántos van a alargue y penales');
{
  const rng = new Rng(77);
  let et = 0;
  let pens = 0;
  for (let i = 0; i < N; i++) {
    const sim = new MatchSim(team(rng, 60, 'A'), team(rng, 60, 'B'), rng.int(1, 1e9), { carry: [0, 0] });
    sim.runToEnd();
    if (sim.extra) et++;
    if (sim.pens) pens++;
  }
  console.log(`Alargue ${((et / N) * 100).toFixed(0)}% · penales ${((pens / N) * 100).toFixed(0)}%`);
}
