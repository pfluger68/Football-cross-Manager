/**
 * "Por qué ganaste / perdiste": hasta 3 razones del resultado, en frases simples, sacadas de lo que
 * pasó en el partido (peligro generado, arquero, posesión, expulsiones, cansancio, goles sobre la
 * hora...). Así el resultado se entiende y no parece "arreglado".
 */
import type { MatchResult } from './match';

export interface Reason {
  icon: string;
  /** clave i18n (verdict.<key>) y sus datos */
  key: string;
  params?: Record<string, string | number>;
}

export function matchVerdict(r: MatchResult, me: 0 | 1): Reason[] {
  const op = (1 - me) as 0 | 1;
  const gm = r.score[me];
  const go = r.score[op];
  const res = gm > go ? 'W' : gm < go ? 'L' : 'D';
  const st = r.stats;
  const xg = (s: 0 | 1) => st.xg[s].toFixed(1);
  const dx = st.xg[me] - st.xg[op];
  const out: Reason[] = [];
  const goals = r.events.filter((e) => e.type === 'goal' || e.type === 'penaltyGoal');
  const reds = (s: 0 | 1) => r.events.filter((e) => (e.type === 'red' || e.type === 'secondYellow') && e.side === s);

  // expulsiones
  const myRed = reds(me)[0];
  const opRed = reds(op)[0];
  if (myRed && res !== 'W') out.push({ icon: '🟥', key: 'red', params: { min: myRed.minute } });
  else if (opRed && res === 'W') out.push({ icon: '🟥', key: 'oppRed', params: { min: opRed.minute } });

  // peligro generado (gol esperado) contra el resultado
  if (res !== 'W' && dx >= 0.6) out.push({ icon: '🎯', key: 'unlucky', params: { a: xg(me), b: xg(op) } });
  else if (res === 'W' && dx <= -0.6) out.push({ icon: '🧊', key: 'clinical', params: { a: xg(me), b: xg(op) } });
  else if (res === 'W' && dx >= 0.6) out.push({ icon: '💪', key: 'dominant', params: { a: xg(me), b: xg(op) } });
  else if (res === 'L' && dx <= -0.6) out.push({ icon: '📉', key: 'outplayed', params: { a: xg(me), b: xg(op) } });
  else if (res === 'D' && dx <= -0.6) out.push({ icon: '🛡️', key: 'luckyDraw', params: { a: xg(me), b: xg(op) } });

  // su arquero
  if (res !== 'W' && st.shotsOnTarget[me] >= 6 && gm <= 1) out.push({ icon: '🧤', key: 'keeper', params: { n: st.shotsOnTarget[me], g: gm } });

  // sobre la hora
  const last = goals[goals.length - 1];
  if (last && last.minute >= 85 && Math.abs(gm - go) <= 1) {
    if (res === 'W' && last.side === me) out.push({ icon: '⏱️', key: 'lateWin', params: { min: last.minute } });
    else if (res !== 'W' && last.side === op) out.push({ icon: '⏱️', key: res === 'L' ? 'lateLoss' : 'lateDraw', params: { min: last.minute } });
  }

  // penal errado
  if (res !== 'W' && r.events.some((e) => e.type === 'penaltyMiss' && e.side === me)) out.push({ icon: '❌', key: 'penMiss' });

  // posesión
  const pm = st.possession[me];
  if (pm >= 60 && res !== 'W') out.push({ icon: '🔁', key: 'sterile', params: { p: pm } });
  else if (pm <= 40 && res === 'W') out.push({ icon: '⚡', key: 'counter', params: { p: pm } });

  // cansancio
  const tired = r.players.filter((p) => p.side === me && p.minutes >= 60 && p.condition < 35).length;
  if (tired >= 3) out.push({ icon: '😮‍💨', key: 'tired', params: { n: tired } });

  // lesiones
  const inj = r.players.filter((p) => p.side === me && p.injured).length;
  if (inj && res === 'L') out.push({ icon: '🩹', key: 'injury', params: { n: inj } });

  if (!out.length) out.push({ icon: res === 'W' ? '✅' : res === 'D' ? '🤝' : '🔍', key: res === 'W' ? 'win' : res === 'D' ? 'draw' : 'loss', params: { a: xg(me), b: xg(op) } });
  return out.slice(0, 3);
}
