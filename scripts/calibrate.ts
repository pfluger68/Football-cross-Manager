import { MatchSim, type MatchTeamInput } from '../src/engine/match';
import { generatePlayer } from '../src/engine/player';
import { Rng } from '../src/engine/rng';
import { autoLineup, defaultTactics } from '../src/engine/tactics';
import type { Position, Tactics } from '../src/engine/types';

const SQUAD: Position[] = ['GK','GK','DC','DC','DC','DL','DR','DL','DR','DM','MC','MC','MC','ML','MR','AMC','AML','AMR','ST','ST','ST'];
export function team(rng: Rng, q: number, name: string, tactics: Partial<Tactics> = {}): MatchTeamInput {
  const squad = SQUAD.map((pos) => generatePlayer(rng, { position: pos, quality: q + rng.gauss() * 3 }));
  const t = { ...defaultTactics(tactics.formation ?? '4-4-2'), ...tactics };
  return { clubId: name, name, short: name, colors: { primary: '#f00', secondary: '#fff' }, squad, lineup: autoLineup(squad, t), aiControlled: true };
}

export function series(n: number, qa: number, qb: number, ta: Partial<Tactics> = {}, tb: Partial<Tactics> = {}, seed = 1) {
  const rng = new Rng(seed);
  const agg = { goals: [0, 0], shots: [0, 0], sot: [0, 0], xg: [0, 0], pass: [0, 0], acc: [0, 0], poss: [0, 0], w: 0, d: 0, l: 0, fouls: 0, yel: 0, red: 0, corners: 0, offs: 0, inj: 0 };
  for (let i = 0; i < n; i++) {
    const swap = i % 2 === 1;
    const A = team(rng, qa, 'A', ta);
    const B = team(rng, qb, 'B', tb);
    const sim = new MatchSim(swap ? B : A, swap ? A : B, rng.int(1, 1e9));
    sim.runToEnd();
    const r = sim.result();
    const ia = swap ? 1 : 0, ib = 1 - ia;
    const s = r.stats;
    agg.goals[0] += r.score[ia]; agg.goals[1] += r.score[ib];
    agg.shots[0] += s.shots[ia]; agg.shots[1] += s.shots[ib];
    agg.sot[0] += s.shotsOnTarget[ia]; agg.sot[1] += s.shotsOnTarget[ib];
    agg.xg[0] += s.xg[ia]; agg.xg[1] += s.xg[ib];
    agg.pass[0] += s.passes[ia]; agg.pass[1] += s.passes[ib];
    agg.acc[0] += s.passAcc[ia]; agg.acc[1] += s.passAcc[ib];
    agg.poss[0] += s.possession[ia]; agg.poss[1] += s.possession[ib];
    agg.fouls += s.fouls[0] + s.fouls[1]; agg.yel += s.yellow[0] + s.yellow[1]; agg.red += s.red[0] + s.red[1];
    agg.corners += s.corners[0] + s.corners[1]; agg.offs += s.offsides[0] + s.offsides[1];
    agg.inj += r.events.filter(e => e.type === 'injury').length;
    if (r.score[ia] > r.score[ib]) agg.w++; else if (r.score[ia] === r.score[ib]) agg.d++; else agg.l++;
  }
  const f = (a: number[]) => `${(a[0] / n).toFixed(2)} - ${(a[1] / n).toFixed(2)}`;
  return `G ${f(agg.goals)} | Sh ${f(agg.shots)} | SoT ${f(agg.sot)} | xG ${f(agg.xg)} | Pas ${f(agg.pass)} | Acc ${(agg.acc[0]/agg.pass[0]*100).toFixed(0)}%/${(agg.acc[1]/agg.pass[1]*100).toFixed(0)}% | Pos ${f(agg.poss)} | W-D-L ${agg.w}-${agg.d}-${agg.l} | fouls ${(agg.fouls/n).toFixed(1)} Y ${(agg.yel/n).toFixed(1)} R ${(agg.red/n).toFixed(2)} C ${(agg.corners/n).toFixed(1)} Off ${(agg.offs/n).toFixed(1)} Inj ${(agg.inj/n).toFixed(2)}`;
}

if (process.argv[1]?.includes("calibrate")) main();
function main() {
const arg = process.argv[2] ?? "base";
const N = Number(process.argv[3] ?? 100);
if (arg === 'base') {
  console.log('equal 60 v 60     ', series(N, 60, 60));
  console.log('better 70 v 60    ', series(N, 70, 60));
  console.log('much better 80v60 ', series(N, 80, 60));
}
if (arg === 'tactics') {
  console.log('press high v norm ', series(N, 60, 60, { pressing: 2 }));
  console.log('press low v norm  ', series(N, 60, 60, { pressing: 0 }));
  console.log('high line v norm  ', series(N, 60, 60, { defensiveLine: 2 }));
  console.log('attacking v norm  ', series(N, 60, 60, { mentality: 2 }));
  console.log('defensive v norm  ', series(N, 60, 60, { mentality: -2 }));
  console.log('counter+def v att ', series(N, 60, 60, { mentality: -1, counterAttack: true }, { mentality: 2, defensiveLine: 2 }));
  console.log('DC press instr    ', series(N, 60, 60, { instructions: ['normal','normal','press','press','normal','normal','normal','normal','normal','normal','normal'] }));
  console.log('long v norm       ', series(N, 60, 60, { passing: 'long' }));
  console.log('short v norm      ', series(N, 60, 60, { passing: 'short' }));
  console.log('wings v norm      ', series(N, 60, 60, { focus: 'wings' }));
  console.log('4-3-3 v 4-4-2     ', series(N, 60, 60, { formation: '4-3-3' }));
  console.log('5-3-2 v 4-4-2     ', series(N, 60, 60, { formation: '5-3-2' }));
}
}
