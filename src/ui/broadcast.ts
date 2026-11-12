/**
 * TRANSMISIÓN DEL PARTIDO
 * El partido se simula igual que siempre; esto sólo decide CÓMO se muestra.
 *
 * Cada instante de la simulación (1 tick = 2 s de juego) se guarda como un "cuadro".
 * Se muestra con un pequeño margen de anticipación, y eso permite:
 *  - movimiento suave (curvas entre cuadros, no líneas quebradas);
 *  - modo ⭐ JUGADAS: mostrar sólo las jugadas de peligro (con los segundos previos)
 *    y saltar lo que no tiene peligro;
 *  - modo 📺 TV: el partido entero en 5 minutos como máximo, lento en el peligro;
 *  - repetición de cada gol.
 * El marcador, el minuto y el relato siguen lo que se está MOSTRANDO (no adelantan nada).
 */
import { HALF_TICK, MATCH_TICKS, TICKS_PER_MINUTE, type MatchEventType, type MatchSim, type SimPlayer } from '../engine/match';

/** el alargue suma tiempo de transmisión (se entiende: es un partido especial) */
const EXTRA_BUDGET_MS = 45_000;
const KICK_MS = 2300;
const NOTICE_MS = 1900;

export type Pace = 'hl' | 'tv' | 2 | 4 | 8;

/** Cuadros por segundo de cada velocidad fija. */
const FIXED: Record<2 | 4 | 8, number> = { 2: 5, 4: 10, 8: 22 };
/** Presupuesto del modo TV para los 90 minutos (sin entretiempo). */
export const TV_BUDGET_MS = 265_000;
const HARD_CAP_MS = 290_000;
/** Modo Jugadas: segundos previos (en cuadros) y velocidad. */
const PRE = 5;
const POST = 2;
/** jugadas: ~1,8 veces la velocidad real (se entiende la jugada) */
const HL_FPS = 0.9;
/** entre jugadas: avance rápido (sin cortes) */
const FF_FPS = 32;
/** presupuesto del modo Jugadas para los 90 minutos */
const HL_BUDGET_MS = 250_000;
const REPLAY_FRAMES = 6;
const REPLAY_FPS = 1.6;
const BANNER_MS = 1500;

const CHANCE: MatchEventType[] = ['goal', 'penaltyGoal', 'penaltyMiss', 'save', 'miss', 'blocked', 'bigChanceMiss', 'woodwork'];

/** Altura de la pelota (metros) según la acción en curso: pelotazos y centros van por arriba. */
const ARC: Record<string, number> = { long: 9, cross: 6, clear: 13, shot: 1.4, through: 0.6, pass: 0.2 };

function ballHeight(sim: MatchSim): number {
  const a = sim.action;
  if (!a) return 0;
  const peak = ARC[a.kind] ?? 0;
  if (!peak) return 0;
  const total = Math.hypot(a.toX - a.fromX, (a.toY - a.fromY) * 0.65);
  if (total < 1e-4) return 0;
  const f = Math.min(1, Math.hypot(sim.ballX - a.fromX, (sim.ballY - a.fromY) * 0.65) / total);
  return 4 * peak * f * (1 - f);
}

function isDanger(sim: MatchSim): boolean {
  const relX = sim.possession === 0 ? sim.ballX : 1 - sim.ballX;
  if (relX > 0.7) return true;
  const a = sim.action;
  if (a?.kind === 'shot' || a?.kind === 'cross') return true;
  if (a?.kind === 'through') return (sim.possession === 0 ? a.toX : 1 - a.toX) > 0.68;
  return false;
}

interface Frame {
  tick: number;
  pos: Map<SimPlayer, [number, number]>;
  ball: [number, number, number];
  holder: SimPlayer | null;
  /** cantidad de eventos del relato hasta este cuadro */
  ev: number;
  danger: boolean;
  /** hubo una ocasión (remate, atajada, gol...) */
  chance: boolean;
  /** cuadro de la pelota entrando al arco */
  goal?: 0 | 1;
  /** no interpolar hacia este cuadro (saque del medio después de un gol o del entretiempo) */
  cut?: boolean;
  /** aviso en pantalla al llegar a este cuadro */
  notice?: 'extraTime';
}

/** Lo que necesita un dibujante (2D o 3D) para mostrar un instante. */
export interface PitchView {
  sim: MatchSim;
  pos(sp: SimPlayer): [number, number] | null;
  /** posición un tick antes (para orientar y animar al jugador) */
  prev(sp: SimPlayer): [number, number] | null;
  ball: [number, number, number];
  holder: SimPlayer | null;
  replay: boolean;
  /** cambia cuando hay un corte de cámara (salto a otra jugada) */
  cut: number;
  /** avance rápido (0 = jugada, 1 = a fondo): la cámara 3D se aleja */
  ff: number;
}

export interface Kick {
  side: 0 | 1;
  ok: boolean;
  playerId?: string;
}

export interface Shown {
  tick: number;
  minute: number;
  score: [number, number];
  events: number;
  danger: boolean;
  done: boolean;
  /** se está jugando (o se jugó) el alargue */
  extra: boolean;
  /** duración total del partido en ticks (90' o 120') */
  endTick: number;
  /** tanda de penales: remates mostrados hasta ahora */
  kicks?: Kick[];
  pens?: [number, number];
}

/** Interpolación Catmull-Rom: curva suave que pasa por los puntos. */
function cr(p0: number, p1: number, p2: number, p3: number, t: number) {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

export class Broadcast {
  readonly sim: MatchSim;
  private frames: Frame[] = [];
  /** cuadro que se está mostrando (con decimales) */
  private head = 0;
  /** ms de transmisión (sin pausas) */
  elapsed = 0;
  private rate = 8;
  replay: { from: number; to: number; pos: number } | null = null;
  banner: { side: 0 | 1; until: number } | null = null;
  private replayed = new Set<number>();
  private halfResumed = false;
  private cutId = 0;
  /** hasta qué cuadro se muestra a velocidad de jugada */
  private playUntil = -1;
  notice: { key: 'extraTime' | 'shootout'; until: number } | null = null;
  private shoot: { si: number; total: number; shown: number; nextAt: number; over: boolean } | null = null;

  constructor(sim: MatchSim) {
    this.sim = sim;
    this.frames.push(this.snapshot(0, false, false));
  }

  private snapshot(ev: number, chance: boolean, cut: boolean): Frame {
    const s = this.sim;
    const pos = new Map<SimPlayer, [number, number]>();
    for (const tm of s.teams) for (const sp of tm.slots) if (sp?.onPitch) pos.set(sp, [sp.x, sp.y]);
    return { tick: s.tick, pos, ball: [s.ballX, s.ballY, ballHeight(s)], holder: s.holder, ev, danger: isDanger(s), chance, cut };
  }

  private canStep() {
    const s = this.sim;
    return !s.finished && !(s.tick === HALF_TICK && !this.halfResumed);
  }

  /** Simula un tick y guarda su cuadro (y el de la pelota entrando al arco si hubo gol). */
  private produce() {
    const s = this.sim;
    const before = s.events.length;
    s.step();
    const fresh = s.events.slice(before);
    const goal = fresh.find((e) => e.type === 'goal' || e.type === 'penaltyGoal');
    const chance = fresh.some((e) => CHANCE.includes(e.type));
    if (goal) {
      const last = this.frames[this.frames.length - 1];
      const gx = goal.side === 0 ? 1.008 : -0.008;
      const gy = 0.5 + (last.ball[1] - 0.5) * 0.12;
      this.frames.push({ ...last, tick: last.tick + 1, ball: [gx, gy, 1.1], holder: null, ev: s.events.length, danger: true, chance: true, goal: goal.side, cut: false });
      this.frames.push(this.snapshot(s.events.length, false, true));
      return;
    }
    const cut = fresh.some((e) => e.type === 'halftime' || e.type === 'extraTime' || e.type === 'extraHalf');
    // la tanda de penales se muestra después, remate por remate
    const si = s.events.findIndex((e) => e.type === 'shootout');
    const f = this.snapshot(si >= 0 ? si : s.events.length, chance, cut);
    if (fresh.some((e) => e.type === 'extraTime')) f.notice = 'extraTime';
    this.frames.push(f);
  }

  private ensure(index: number, max = 600) {
    let n = 0;
    while (this.frames.length - 1 < index && this.canStep() && n++ < max) this.produce();
  }

  private get last() {
    return this.frames.length - 1;
  }

  private current(): Frame {
    if (!Number.isFinite(this.head) || this.head < 0) this.head = 0;
    return this.frames[Math.min(this.last, Math.floor(this.head))];
  }

  resumeHalf() {
    this.halfResumed = true;
  }

  /**
   * Avanza la transmisión. Devuelve 'half' cuando llega al entretiempo.
   * `real` = segundos reales desde el último cuadro de pantalla.
   */
  update(real: number, pace: Pace, now: number): 'half' | null {
    real = Math.max(0, real);
    this.elapsed += real * 1000;
    if (this.notice && this.notice.until > now) return null;
    this.notice = null;
    // tanda de penales: un remate cada ~2 segundos
    if (this.shoot) {
      const sh = this.shoot;
      if (now >= sh.nextAt) {
        if (sh.shown < sh.total) {
          sh.shown++;
          sh.nextAt = now + KICK_MS;
        } else sh.over = true;
      }
      return null;
    }
    // repetición de un gol
    if (this.replay) {
      this.replay.pos += real * REPLAY_FPS;
      if (this.replay.pos >= this.replay.to) {
        this.replay = null;
        this.cutId++;
      }
      return null;
    }
    const before = this.head;

    if (pace === 'hl') {
      this.updateHighlights(real);
    } else {
      let fps: number;
      if (pace === 'tv') {
        const f = this.current();
        const budget = TV_BUDGET_MS + (this.sim.extra ? EXTRA_BUDGET_MS : 0);
        const left = Math.max(1, (budget - this.elapsed) / 1000);
        const required = (this.sim.endTick - f.tick) / left;
        let target: number;
        if (left < 15) target = required * 1.1;
        else if (f.danger) target = Math.min(Math.max(required * 0.55, 2.5), 8);
        else target = Math.min(Math.max(required * 1.6, 7), 18);
        this.rate += (target - this.rate) * Math.min(1, real * 3);
        fps = this.rate;
      } else fps = FIXED[pace];
      this.head += real * fps;
      this.ensure(Math.ceil(this.head) + 2);
    }
    if (this.head > this.last) this.head = this.last;

    // ¿pasamos por un gol o por el comienzo del alargue? cartel (+ repetición del gol)
    for (let i = Math.floor(before) + 1; i <= Math.floor(this.head); i++) {
      const f = this.frames[i];
      if (f?.notice && !this.replayed.has(i)) {
        this.replayed.add(i);
        this.head = i;
        this.notice = { key: f.notice, until: now + NOTICE_MS };
        this.cutId++;
        break;
      }
      if (f?.goal === undefined || this.replayed.has(i)) continue;
      this.replayed.add(i);
      this.banner = { side: f.goal, until: now + BANNER_MS };
      const replays = pace === 'hl' || pace === 'tv';
      if (replays && this.elapsed < HARD_CAP_MS - 20_000) {
        this.head = i + 0.999; // quedarse en el gol durante la repetición
        this.replay = { from: Math.max(0, i - REPLAY_FRAMES), to: i, pos: Math.max(0, i - REPLAY_FRAMES) };
        this.cutId++;
      }
      break;
    }

    // terminó empatado: tanda de penales
    if (this.head >= this.last && this.sim.finished && this.sim.pens && !this.shoot && !this.replay) {
      const si = this.sim.events.findIndex((e) => e.type === 'shootout');
      const total = this.sim.events.filter((e) => e.type === 'shootGoal' || e.type === 'shootMiss').length;
      this.shoot = { si, total, shown: 0, nextAt: now + NOTICE_MS + 600, over: false };
      this.notice = { key: 'shootout', until: now + NOTICE_MS };
    }
    // entretiempo: la simulación espera al mánager
    if (this.head >= this.last && !this.sim.finished && this.sim.tick === HALF_TICK && !this.halfResumed) return 'half';
    return null;
  }

  /**
   * Modo Jugadas: mira unos segundos hacia adelante; si viene una ocasión, frena y la muestra
   * desde el armado; si no, avanza rápido. La velocidad cambia de a poco (sin cortes bruscos).
   * La simulación va sólo unos segundos por delante: los cambios tácticos se aplican enseguida.
   */
  private updateHighlights(real: number) {
    const h = Math.floor(this.head);
    // mirar más lejos cuanto más rápido vamos (para alcanzar a frenar antes de la jugada)
    const look = PRE + 2 + Math.ceil(this.rate * 0.6);
    this.ensure(h + look);
    let playFrom = Infinity;
    for (let i = h + 1; i <= Math.min(this.last, h + look); i++) {
      if (!this.frames[i].chance) continue;
      this.playUntil = Math.max(this.playUntil, i + POST);
      playFrom = Math.min(playFrom, i - PRE);
    }
    const brake = this.rate * 0.3; // cuadros que se recorren mientras frena
    const playing = this.head <= this.playUntil && (this.head >= playFrom - brake || playFrom === Infinity);
    // si la transmisión viene atrasada respecto del presupuesto, las jugadas van un poco más rápido
    const f = this.current();
    const expected = (f.tick / this.sim.endTick) * (HL_BUDGET_MS + (this.sim.extra ? EXTRA_BUDGET_MS : 0));
    const late = this.elapsed - expected;
    const playFps = late > 40_000 ? 2.2 : late > 15_000 ? 1.4 : HL_FPS;
    const target = playing ? playFps : FF_FPS;
    // frena rápido (llega a tiempo a la jugada) y acelera de a poco
    const k = target < this.rate ? 7 : 1.6;
    this.rate += (target - this.rate) * Math.min(1, real * k);
    this.head += real * this.rate;
  }

  /** Intensidad del avance rápido (0 = jugada, 1 = avance rápido a fondo), para el efecto visual. */
  get fastForward(): number {
    return Math.max(0, Math.min(1, (this.rate - 4) / 20));
  }

  /** Ir al final del partido. */
  skipToEnd() {
    this.halfResumed = true;
    this.replay = null;
    this.playUntil = -1;
    while (this.canStep()) this.produce();
    this.head = this.last;
    this.cutId++;
    this.notice = null;
    if (this.sim.pens) {
      const total = this.sim.events.filter((e) => e.type === 'shootGoal' || e.type === 'shootMiss').length;
      this.shoot = { si: this.sim.events.findIndex((e) => e.type === 'shootout'), total, shown: total, nextAt: 0, over: true };
    }
  }

  /** Lo que se está mostrando (minuto, marcador y relato hasta acá). */
  shown(): Shown {
    const f = this.replay ? this.frames[this.replay.to] : this.current();
    const sh = this.shoot;
    const count = sh ? (sh.over ? this.sim.events.length : sh.si + 1 + sh.shown) : f.ev;
    const evs = this.sim.events.slice(0, count);
    const score: [number, number] = [0, 0];
    for (const e of evs) if (e.type === 'goal' || e.type === 'penaltyGoal') score[e.side]++;
    let kicks: Kick[] | undefined;
    let pens: [number, number] | undefined;
    if (sh) {
      kicks = evs.filter((e) => e.type === 'shootGoal' || e.type === 'shootMiss').map((e) => ({ side: e.side, ok: e.type === 'shootGoal', playerId: e.playerId }));
      pens = [kicks.filter((k) => k.side === 0 && k.ok).length, kicks.filter((k) => k.side === 1 && k.ok).length];
    }
    const extra = f.tick >= MATCH_TICKS && this.sim.extra;
    return {
      tick: f.tick,
      minute: Math.min(extra ? 120 : 90, Math.floor(f.tick / TICKS_PER_MINUTE)),
      score,
      events: count,
      danger: f.danger,
      done: this.sim.finished && this.head >= this.last && !this.replay && (!this.sim.pens || !!sh?.over),
      extra,
      endTick: this.sim.extra ? this.sim.endTick : MATCH_TICKS,
      kicks,
      pens,
    };
  }

  private interp(h: number) {
    const fr = this.frames;
    const i = Math.max(0, Math.min(this.last, Math.floor(h)));
    const t = Math.min(1, Math.max(0, h - i));
    const f1 = fr[i];
    const f2 = i + 1 <= this.last && !fr[i + 1].cut ? fr[i + 1] : f1;
    const f0 = i > 0 && !f1.cut ? fr[i - 1] : f1;
    const f3 = f2 !== f1 && i + 2 <= this.last && !fr[i + 2].cut ? fr[i + 2] : f2;
    return { f0, f1, f2, f3, t };
  }

  private posAt(h: number, sp: SimPlayer): [number, number] | null {
    const { f0, f1, f2, f3, t } = this.interp(h);
    const p1 = f1.pos.get(sp);
    if (!p1) return null;
    const p2 = f2.pos.get(sp) ?? p1;
    const p0 = f0.pos.get(sp) ?? p1;
    const p3 = f3.pos.get(sp) ?? p2;
    return [cr(p0[0], p1[0], p2[0], p3[0], t), cr(p0[1], p1[1], p2[1], p3[1], t)];
  }

  view(): PitchView {
    const h = this.replay ? this.replay.pos : this.head;
    const { f0, f1, f2, f3, t } = this.interp(h);
    const b = (k: 0 | 1) => cr(f0.ball[k], f1.ball[k], f2.ball[k], f3.ball[k], t);
    const bh = Math.max(0, f1.ball[2] + (f2.ball[2] - f1.ball[2]) * t);
    return {
      sim: this.sim,
      pos: (sp) => this.posAt(h, sp),
      prev: (sp) => this.posAt(Math.max(0, h - 1), sp),
      ball: [b(0), b(1), bh],
      holder: t < 0.5 ? f1.holder : f2.holder,
      replay: !!this.replay,
      cut: this.cutId,
      ff: this.replay ? 0 : this.fastForward,
    };
  }
}
