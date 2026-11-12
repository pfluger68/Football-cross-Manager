/**
 * TRANSMISIÓN ("modo TV")
 * Un director de TV automático para ver el partido en vivo en 5 minutos como máximo:
 *  - las jugadas de peligro (cerca del arco, centros, remates) se ven más lentas;
 *  - la pelota dando vueltas en el medio pasa rápido;
 *  - cada gol tiene su repetición;
 *  - un control de tiempo asegura que los 90 minutos entren en el presupuesto.
 * La simulación es exactamente la misma: sólo cambia la velocidad con la que se muestra.
 */
import { MATCH_TICKS, type MatchSim, type SimPlayer } from '../engine/match';

/** Presupuesto de tiempo real para los 90 minutos (sin contar el entretiempo). */
export const TV_BUDGET_MS = 265_000;
/** Tope total: si nos acercamos, se saltean las repeticiones. */
const HARD_CAP_MS = 290_000;
const REPLAY_TICKS = 14;
const REPLAY_TPS = 5;
const BANNER_MS = 1400;

/** Altura de la pelota (metros) según la acción en curso: los pelotazos y centros van por arriba. */
const ARC: Record<string, number> = { long: 9, cross: 6, clear: 13, shot: 1.4, through: 0.6, pass: 0.2 };

export function ballHeight(sim: MatchSim): number {
  const a = sim.action;
  if (!a) return 0;
  const peak = ARC[a.kind] ?? 0;
  if (!peak) return 0;
  const total = Math.hypot(a.toX - a.fromX, (a.toY - a.fromY) * 0.65);
  if (total < 1e-4) return 0;
  const f = Math.min(1, Math.hypot(sim.ballX - a.fromX, (sim.ballY - a.fromY) * 0.65) / total);
  return 4 * peak * f * (1 - f);
}

export interface Frame {
  tick: number;
  pos: Map<SimPlayer, [number, number]>;
  ball: [number, number, number];
  holder: SimPlayer | null;
}

/** Lo que necesita un dibujante (2D o 3D) para mostrar un instante del partido. */
export interface PitchView {
  sim: MatchSim;
  /** posición interpolada de un jugador (coordenadas 0-1; null si no está en la cancha) */
  pos(sp: SimPlayer): [number, number] | null;
  /** posición anterior (para orientar y animar al jugador) */
  prev(sp: SimPlayer): [number, number] | null;
  ball: [number, number, number];
  holder: SimPlayer | null;
  replay: boolean;
}

function snapshot(sim: MatchSim, h: number): Frame {
  const pos = new Map<SimPlayer, [number, number]>();
  for (const tm of sim.teams) for (const sp of tm.slots) if (sp?.onPitch) pos.set(sp, [sp.x, sp.y]);
  return { tick: sim.tick, pos, ball: [sim.ballX, sim.ballY, h], holder: sim.holder };
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export class Broadcast {
  private history: Frame[] = [];
  private prevH = 0;
  private curH = 0;
  /** ms de juego mostrados (sin pausas) */
  elapsed = 0;
  private tps = 10;
  replay: { frames: Frame[]; i: number; acc: number } | null = null;
  banner: { side: 0 | 1; until: number } | null = null;
  private seenEvents = 0;

  readonly sim: MatchSim;

  constructor(sim: MatchSim) {
    this.sim = sim;
    this.seenEvents = sim.events.length;
    this.history.push(snapshot(sim, 0));
  }

  /** ¿La jugada es de peligro? (pelota cerca del arco rival o un remate/centro en camino) */
  danger(): boolean {
    const s = this.sim;
    const relX = s.possession === 0 ? s.ballX : 1 - s.ballX;
    if (relX > 0.7) return true;
    const k = s.action?.kind;
    if (k === 'shot' || k === 'cross') return true;
    if (k === 'through' && s.action) {
      const toRel = s.possession === 0 ? s.action.toX : 1 - s.action.toX;
      return toRel > 0.68;
    }
    return false;
  }

  /** Ticks por segundo para el modo TV, con control de presupuesto. */
  tvTps(dt: number): number {
    const remaining = MATCH_TICKS - this.sim.tick;
    const left = Math.max(1, (TV_BUDGET_MS - this.elapsed) / 1000);
    const required = remaining / left;
    let target: number;
    if (left < 15) target = required * 1.1;
    else if (this.danger()) target = Math.min(Math.max(required * 0.55, 4), 14);
    else target = Math.min(Math.max(required * 1.7, 10), 60);
    // suavizar el cambio de velocidad (como una cámara lenta que entra y sale)
    this.tps += (target - this.tps) * Math.min(1, dt * 4);
    return this.tps;
  }

  /** Llamar después de cada `sim.step()`. Devuelve true si empezó una repetición. */
  afterStep(now: number, replays: boolean): boolean {
    const s = this.sim;
    this.prevH = this.curH;
    this.curH = ballHeight(s);
    const fresh = s.events.slice(this.seenEvents);
    this.seenEvents = s.events.length;
    const goal = fresh.find((e) => e.type === 'goal' || e.type === 'penaltyGoal');
    if (goal) {
      // la jugada del gol: los últimos instantes antes del saque del medio + la pelota entrando al arco
      const frames = this.history.slice(-REPLAY_TICKS);
      const last = frames[frames.length - 1];
      if (last) {
        const gx = goal.side === 0 ? 1.005 : -0.005;
        const gy = 0.5 + (last.ball[1] - 0.5) * 0.15;
        frames.push({ ...last, tick: last.tick + 1, ball: [gx, gy, 1.2], holder: null });
      }
      this.history = [snapshot(s, 0)];
      this.banner = { side: goal.side, until: now + BANNER_MS };
      if (replays && this.elapsed < HARD_CAP_MS - 20_000 && frames.length > 3) {
        this.replay = { frames, i: 1, acc: 0 };
        return true;
      }
      return false;
    }
    this.history.push(snapshot(s, this.curH));
    if (this.history.length > REPLAY_TICKS + 2) this.history.shift();
    return false;
  }

  /** Avanza la repetición; devuelve false cuando terminó. */
  stepReplay(dt: number): boolean {
    const r = this.replay;
    if (!r) return false;
    r.acc += dt * REPLAY_TPS;
    while (r.acc >= 1) {
      r.acc -= 1;
      r.i++;
      if (r.i >= r.frames.length) {
        this.replay = null;
        return false;
      }
    }
    return true;
  }

  /** Vista del instante actual (en vivo o repetición). */
  view(alpha: number): PitchView {
    const s = this.sim;
    const r = this.replay;
    if (r) {
      const a = r.frames[r.i - 1];
      const b = r.frames[r.i];
      const t = r.acc;
      return {
        sim: s,
        pos: (sp) => {
          const p1 = b.pos.get(sp);
          const p0 = a.pos.get(sp) ?? p1;
          return p1 && p0 ? [lerp(p0[0], p1[0], t), lerp(p0[1], p1[1], t)] : null;
        },
        prev: (sp) => a.pos.get(sp) ?? null,
        ball: [lerp(a.ball[0], b.ball[0], t), lerp(a.ball[1], b.ball[1], t), lerp(a.ball[2], b.ball[2], t)],
        holder: b.holder,
        replay: true,
      };
    }
    return {
      sim: s,
      pos: (sp) => (sp.onPitch ? [lerp(sp.px, sp.x, alpha), lerp(sp.py, sp.y, alpha)] : null),
      prev: (sp) => (sp.onPitch ? [sp.px, sp.py] : null),
      ball: [lerp(s.prevBallX, s.ballX, alpha), lerp(s.prevBallY, s.ballY, alpha), lerp(this.prevH, this.curH, alpha)],
      holder: s.holder,
      replay: false,
    };
  }
}
