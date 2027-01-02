// Mide la fluidez de la transmisión en modo Jugadas: recorre el partido a 60 cuadros por segundo
// y cuenta tirones de la pelota, pelota separada del que la lleva y jugadores demasiado rápidos.
import { MatchSim, type MatchTeamInput } from '../../src/engine/match';
import { generatePlayer } from '../../src/engine/player';
import { Rng } from '../../src/engine/rng';
import { autoLineup, defaultTactics } from '../../src/engine/tactics';
import type { Position } from '../../src/engine/types';
import { Broadcast } from '../../src/ui/broadcast';

const SQUAD: Position[] = ['GK', 'GK', 'DC', 'DC', 'DC', 'DL', 'DR', 'DL', 'DR', 'DM', 'MC', 'MC', 'MC', 'ML', 'MR', 'AMC', 'AML', 'AMR', 'ST', 'ST', 'ST'];
function team(rng: Rng, q: number, id: string): MatchTeamInput {
  const squad = SQUAD.map((pos) => generatePlayer(rng, { position: pos, quality: q + rng.gauss() * 3 }));
  const t = defaultTactics('4-4-2');
  return { clubId: id, name: id, short: id, colors: { primary: '#f00', secondary: '#fff' }, squad, lineup: autoLineup(squad, t), aiControlled: true };
}
const seed = Number(process.argv[2] || 4242);
const rng = new Rng(77);
const sim = new MatchSim(team(rng, 60, 'A'), team(rng, 60, 'B'), seed);
const b = new Broadcast(sim);
const dt = 1 / 60;
const m = (p: number[], q: number[]) => Math.hypot((p[0] - q[0]) * 105, (p[1] - q[1]) * 68);
let prevBall: number[] | null = null, prevVel: number[] | null = null, prevCut = -1;
let prevPos = new Map<unknown, [number, number]>();
const recv: number[] = [], keep: number[] = [], keepAlong: number[] = [];
let prevHead = 0;
const fastEx = new Map<string, number>();
let headBefore = 0;
let lastTouch = new Map<unknown, { kind: string; p: number; to: [number, number] }>();
const st = { playSec: 0, jerks: 0, stalls: 0, holderGap: 0, holderSamples: 0, fastPl: 0, plSamples: 0, ballSpeeds: [] as number[], plSpeeds: [] as number[], gaps: [] as number[], jerkEx: [] as string[] };
for (let i = 0; i < 60 * 900 && !b.shown().done; i++) {
  if (b.update(dt, 'hl', i * dt * 1000) === 'half') b.resumeHalf();
  const v = b.view();
  const rateNow = (v.head - headBefore) / dt;
  headBefore = v.head;
  const playing = rateNow > 0 && rateNow < 1.0 && !v.replay;
  if (v.cut !== prevCut) { prevBall = null; prevVel = null; prevPos = new Map(); prevCut = v.cut; }
  if (!playing) { prevBall = null; prevVel = null; prevPos = new Map(); continue; }
  st.playSec += dt;
  // llegada de la pelota (cruce de un cuadro entero): dónde quedó el que la recibe / el arquero del cuadro anterior
  if (Math.floor(v.head) > Math.floor(prevHead) && v.head - prevHead < 0.5) {
    const ball0 = v.ball;
    for (const [sp, tc] of lastTouch) {
      const p = v.pos(sp as never); if (!p) continue;
      if (tc.kind === 'control' || tc.kind === 'chest' || tc.kind === 'intercept') recv.push(m(p, ball0));
      if (tc.kind === 'save' && tc.p > 0.8) {
        const pv = v.prev(sp as never) ?? p;
        const dx = (p[0] - pv[0]) * 105, dz = (p[1] - pv[1]) * 68;
        const head = Math.hypot(dx, dz) > 0.4 ? Math.atan2(dx, dz) : Math.atan2((ball0[0] - p[0]) * 105, (ball0[1] - p[1]) * 68);
        const vx = (tc.to[0] - p[0]) * 105, vz = (tc.to[1] - p[1]) * 68;
        const side = vx * Math.cos(head) - vz * Math.sin(head) >= 0 ? 1 : -1;
        const hx = p[0] * 105 + side * Math.cos(head) * 1.5, hz = p[1] * 68 - side * Math.sin(head) * 1.5;
        keep.push(Math.max(0, m(p, ball0) - 1.5));
        keepAlong.push(m(p, ball0));
      }
    }
  }
  lastTouch = new Map();
  for (const tm of v.sim.teams) for (const sp of tm.slots) { if (!sp) continue; const tc = v.touch(sp); if (tc) lastTouch.set(sp, tc); }
  prevHead = v.head;
  const ball = v.ball;
  if (prevBall) {
    const vel = [(ball[0] - prevBall[0]) * 105 / dt, (ball[1] - prevBall[1]) * 68 / dt];
    const sp = Math.hypot(vel[0], vel[1]);
    st.ballSpeeds.push(sp);
    if (prevVel) {
      const dv = Math.hypot(vel[0] - prevVel[0], vel[1] - prevVel[1]);
      // cambio brusco de velocidad en un solo cuadro de pantalla (> 6 m/s en 1/60 s) sin que nadie le pegue
      const kicking = [...v.sim.teams[0].slots, ...v.sim.teams[1].slots].some((x) => x && v.touch(x) && ['pass', 'shot', 'header', 'save', 'control', 'chest', 'intercept'].includes(v.touch(x)!.kind));
      if (dv > 6 && !kicking) { st.jerks++; if (st.jerkEx.length < 14) { const B = b as any; const i = Math.floor(v.head); const f1 = B.frames[i], f2 = B.frames[i + 1]; st.jerkEx.push(`h=${v.head.toFixed(2)} ${Math.hypot(prevVel[0], prevVel[1]).toFixed(0)}→${sp.toFixed(0)} fl=${!!B.flightAt(i)} h1=${!!f1.holder} h2=${!!f2?.holder} same=${f1.holder===f2?.holder} k1=${!!f1.kickBy} land2=${!!f2?.land} cut2=${!!f2?.cut} shot2=${!!f2?.shot}`); } }
      if (dv > 6 && kicking) st.stalls++;
    }
    prevVel = vel;
  }
  prevBall = [ball[0], ball[1]];
  // jugadores
  const cur = new Map<unknown, [number, number]>();
  for (const tm of v.sim.teams) for (const sp of tm.slots) {
    if (!sp) continue;
    const p = v.pos(sp); if (!p) continue;
    cur.set(sp, p);
    const q = prevPos.get(sp);
    if (q) { const s = m(p, q) / dt; st.plSamples++; st.plSpeeds.push(s); if (s > 9.5) { st.fastPl++; const B = b as any; const i = Math.floor(v.head); const key = `#${i} t${B.frames[i].tick}→${B.frames[i + 1]?.tick} cut2=${!!B.frames[i + 1]?.cut} shot=${!!B.frames[i + 1]?.shot} celeb=${!!(B.frames[i].celebrate || B.frames[i + 1]?.celebrate)} ev=${B.sim.events[B.frames[i + 1]?.ev - 1]?.type}`; fastEx.set(key, (fastEx.get(key) ?? 0) + 1); } }
  }
  prevPos = cur;
  // pelota respecto del que la tiene
  if (v.holder && ball[2] < 0.5) {
    const hp = v.pos(v.holder);
    const kick = v.touch(v.holder);
    if (hp && !kick) { const g = m(hp, ball); st.holderSamples++; st.gaps.push(g); if (g > 1.5) st.holderGap++; }
  }
}
const pct = (a: number[], p: number) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length * p)]?.toFixed(2); };
console.log(`segundos de jugada mostrados: ${st.playSec.toFixed(0)}`);
console.log(`tirones de pelota sin patada: ${st.jerks} (${(st.jerks / st.playSec * 60).toFixed(1)}/min)   en patadas/recepciones: ${st.stalls}`);
console.log(`pelota velocidad m/s p50 ${pct(st.ballSpeeds, 0.5)} p90 ${pct(st.ballSpeeds, 0.9)} p99 ${pct(st.ballSpeeds, 0.99)}`);
console.log(`jugadores m/s p50 ${pct(st.plSpeeds, 0.5)} p95 ${pct(st.plSpeeds, 0.95)} p99 ${pct(st.plSpeeds, 0.99)}  >9.5 m/s: ${(st.fastPl / st.plSamples * 100).toFixed(2)}%`);
console.log(`pelota lejos (>1.5 m) del que la lleva: ${(st.holderGap / st.holderSamples * 100).toFixed(1)}%  distancia p50 ${pct(st.gaps, 0.5)} p90 ${pct(st.gaps, 0.9)} p99 ${pct(st.gaps, 0.99)}`);
console.log(`recepción: distancia receptor-pelota al llegar p50 ${pct(recv, 0.5)} p90 ${pct(recv, 0.9)} (n=${recv.length})`);
console.log(`atajada: manos del arquero a la pelota p50 ${pct(keep, 0.5)} p90 ${pct(keep, 0.9)}  cuerpo a pelota p50 ${pct(keepAlong, 0.5)} (n=${keep.length})`);
console.log('rápidos:\n' + [...fastEx].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, n]) => `${n} ${k}`).join('\n'));
console.log('ejemplos de tirones:\n' + st.jerkEx.join('\n'));
// offside a la vista: en el momento en que sale cada pase, ¿el receptor está adelantado?
{
  const B = b as any;
  let passes = 0, off = 0, offCalled = 0, offVisible = 0;
  const ex: string[] = [];
  for (let k = 0; k < B.frames.length - 1; k++) {
    const fk = B.frames[k];
    if (!fk.kickBy || fk.kickKind !== 'pass') continue;
    const fl = B.flight(k);
    if (!fl) continue;
    const fj = B.frames[fl.j];
    const side = fk.kickBy.side;
    const called = B.sim.events.slice(fk.ev, fj.ev + 1).some((e: any) => e.type === 'offside');
    const recv = called ? B.sim.teams[side].all.find((x: any) => x.p.id === B.sim.events.slice(fk.ev, fj.ev + 1).find((e: any) => e.type === 'offside').playerId) : fj.holder;
    if (!recv || recv.side !== side) continue;
    passes++;
    const ax = (p: number[]) => (side === 0 ? p[0] : 1 - p[0]);
    const rp = B.posAt(fl.t0, recv); if (!rp) continue;
    const opp = [...B.frames[k].pos.keys()].filter((sp: any) => sp.side !== side).map((sp: any) => ax(B.posAt(fl.t0, sp))).sort((a: number, c: number) => c - a);
    const ballX = ax(B.posAt(fl.t0, fk.kickBy));
    const line = Math.max(0.5, opp[1], ballX);
    const ahead = (ax(rp) - line) * 105;
    if (called) { offCalled++; if (ahead > 0.3) offVisible++; }
    else if (ahead > 0.5) { off++; if (ex.length < 6) ex.push(`#${k} +${ahead.toFixed(1)}m`); }
  }
  console.log(`offside: pases ${passes}, válidos con receptor adelantado ${off} ${ex.join(' ')} | cobrados ${offCalled}, se ven adelantados ${offVisible}`);
}
// marcas: distancia al rival más cercano (del que la lleva y de los atacantes cerca del área)
{
  const B = b as any;
  const hold: number[] = [], mark: number[] = [];
  for (const f of B.frames) {
    const att = f.holder?.side; if (att === undefined) continue;
    const goal = att === 0 ? [1, 0.5] : [0, 0.5];
    const defs = [...f.pos.entries()].filter(([sp]: any) => sp.side !== att).map(([, p]: any) => p);
    const near = (p: number[]) => Math.min(...defs.map((q: number[]) => m(p, q)));
    for (const [sp, p] of f.pos as Map<any, [number, number]>) {
      if (sp.side !== att) continue;
      if (sp === f.holder) hold.push(near(p));
      else if (m(p, goal) < 35) mark.push(near(p));
    }
  }
  console.log(`marcas: rival más cercano al que la lleva p50 ${pct(hold, 0.5)} m | a atacantes cerca del área p50 ${pct(mark, 0.5)} p90 ${pct(mark, 0.9)} m`);
}
