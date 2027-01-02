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
import { HALF_TICK, MATCH_TICKS, TICKS_PER_MINUTE, type MatchEvent, type MatchEventType, type MatchSim, type SimPlayer } from '../engine/match';
import { FORMATIONS } from '../engine/formations';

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
const PRE = 4;
const POST = 2;
/**
 * jugadas: a velocidad real (cada cuadro son 2 segundos de juego). Antes iban a 1,8 veces la
 * velocidad real y se veía todo atropellado: pases, carreras y la pelota a destiempo.
 */
const HL_FPS = 0.52;
/** entre jugadas: avance rápido (sin cortes) */
const FF_FPS = 32;
/** presupuesto del modo Jugadas para los 90 minutos (las jugadas a velocidad real llevan más) */
const HL_BUDGET_MS = 340_000;
const REPLAY_FRAMES = 5;
/** repetición del gol: a velocidad real (antes 3 veces más rápida) */
const REPLAY_FPS = 0.55;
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
  // el centro llega a la altura de la cabeza
  return 4 * peak * f * (1 - f) + (a.kind === 'cross' ? 1.9 * f * f : 0);
}

/** Momento del golpe dentro del paso de un cuadro al otro (coincide con la animación). */
/** momento (0-1 del cuadro) en que la pelota sale del pie */
export const KICK_AT = 0.32;
/** la pelota, delante del pie del que patea (metros) */
const FOOT_AHEAD = 0.35;
/** velocidad máxima de la pelota al salir del pie (m/s): remate y pase */
const SHOT_SPEED = 32;
const PASS_SPEED = 26;
/** hasta dónde llega el arquero estirándose (metros, como en la animación 3D) */
export const KEEPER_REACH = 1.5;
/** avance del gesto de la patada (0-1) en el que la pelota sale del pie (igual que en el 3D) */
const KICK_HIT_P = 0.3 + 0.7 * KICK_AT;

/** Pases y remates: alguien le pega a la pelota. */
const KICKS = new Set(['pass', 'long', 'through', 'cross', 'clear']);
const SHOTS = new Set<MatchEventType>(['goal', 'penaltyGoal', 'penaltyMiss', 'save', 'miss', 'blocked', 'bigChanceMiss', 'woodwork']);

/** Hasta dónde va la pelota en un remate, según cómo terminó (sólo visual). */
function shotEnd(type: MatchEventType, side: 0 | 1, from: [number, number], seed: number): [number, number, number] {
  const r = (k: number) => ((Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453) % 1 + 1) % 1;
  const gx = side === 0 ? 1.008 : -0.008;
  const half = 3.66 / 68; // medio arco, en unidades de cancha
  const sideSign = r(1) < 0.5 ? -1 : 1;
  switch (type) {
    case 'goal':
    case 'penaltyGoal':
      return [gx, 0.5 + sideSign * half * (0.2 + r(2) * 0.7), 0.3 + r(3) * 1.8];
    case 'woodwork':
      return [side === 0 ? 0.999 : 0.001, 0.5 + sideSign * half, 1.2 + r(3)];
    case 'blocked': {
      const tx = side === 0 ? 1 : 0;
      return [from[0] + (tx - from[0]) * 0.18, from[1] + (0.5 - from[1]) * 0.18, 0.6];
    }
    case 'save':
    case 'penaltyMiss':
      return [side === 0 ? 0.985 : 0.015, 0.5 + sideSign * half * (0.2 + r(2) * 0.6), 0.5 + r(3) * 1.2];
    default: // afuera o por arriba
      return r(4) < 0.4 ? [gx + (side === 0 ? 0.02 : -0.02), 0.5 + sideSign * half * (0.3 + r(2) * 0.5), 2.9 + r(3)] : [gx + (side === 0 ? 0.02 : -0.02), 0.5 + sideSign * half * (1.2 + r(2) * 0.8), 0.3 + r(3) * 1.4];
  }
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
  /** equipo con la pelota */
  poss?: 0 | 1;
  /** hubo una ocasión (remate, atajada, gol...) */
  chance: boolean;
  /** cuadro de la pelota entrando al arco */
  goal?: 0 | 1;
  /** no interpolar hacia este cuadro (saque del medio después de un gol o del entretiempo) */
  cut?: boolean;
  /** aviso en pantalla al llegar a este cuadro */
  notice?: 'extraTime';
  /** en el paso a este cuadro... quién le pega a la pelota, cómo y hacia dónde */
  kickBy?: SimPlayer;
  kickKind?: 'pass' | 'shot' | 'header';
  kickTo?: [number, number];
  /** cuadro de la pelota llegando a destino en un remate (va derecho, no en curva) */
  shot?: boolean;
  /** el arquero que ataja este remate */
  saveBy?: SimPlayer;
  /** festejo del gol: el goleador (la cámara 3D se acerca) */
  celebrate?: SimPlayer;
  /** al llegar acá se muestra la repetición del gol que terminó en este cuadro */
  replayTo?: number;
  /** en el paso a este cuadro llega la pelota: quién la recibe (o la intercepta) y cómo */
  recvBy?: SimPlayer;
  recvKind?: 'control' | 'chest' | 'intercept';
  recvFrom?: [number, number];
  /** en el paso a este cuadro terminó el viaje de la pelota (llegó a destino) */
  land?: boolean;
  /** altura máxima de la pelota en el vuelo que empieza acá (metros sobre la línea recta) */
  arc?: number;
}

/** Vuelo de la pelota: sale del pie del que patea en el cuadro k (en KICK_AT) y llega en el cuadro j. */
interface Flight {
  k: number;
  j: number;
  arc: number;
  /** momento (en cuadros, absoluto) en que la pelota sale del pie: el que patea la guarda hasta ahí */
  t0: number;
}

/** metros extra de recorrido por la altura (una pelota alta tarda más) */
const fl0Arc = (arc: number) => arc * 1.5;
/** Segundos de juego por cuadro (un tick del motor). */
const TICK_SEC = 2;
/** cuántos cuadros atrás mira `prev` (medio segundo de juego) */
export const PREV_FRAMES = 0.25;
/** Velocidad de la pelota (m/s) según el toque: así un pase corto no queda flotando 3 segundos. */
function ballSpeed(kind: Frame['kickKind'], dist: number): number {
  if (kind === 'shot') return 30;
  if (kind === 'header') return 15;
  return Math.min(22, 11 + dist * 0.22);
}

/** Una acción con la pelota que se está mostrando (para animar al jugador). */
export interface Touch {
  kind: 'pass' | 'shot' | 'header' | 'save' | 'control' | 'chest' | 'intercept' | 'celebrate';
  /** avance de la acción (0 a 1) */
  p: number;
  /** hacia dónde va la pelota */
  to: [number, number];
  /** pase o remate: segundos reales que faltan para que la pelota salga del pie (al ritmo actual) */
  hitIn?: number;
  /** pase largo (pelotazo, centro, despeje): patada completa en vez del pase corto */
  long?: boolean;
}

/** Lo que necesita un dibujante (2D o 3D) para mostrar un instante. */
export interface PitchView {
  sim: MatchSim;
  pos(sp: SimPlayer): [number, number] | null;
  /** posición medio segundo de juego antes (PREV_FRAMES), para orientar y animar al jugador */
  prev(sp: SimPlayer): [number, number] | null;
  ball: [number, number, number];
  holder: SimPlayer | null;
  replay: boolean;
  /** cambia cuando hay un corte de cámara (salto a otra jugada) */
  cut: number;
  /** avance rápido (0 = jugada, 1 = a fondo): la cámara 3D se aleja */
  ff: number;
  /** qué está haciendo con la pelota cada jugador en este instante (pase, remate, cabezazo, atajada) */
  touch(sp: SimPlayer): Touch | null;
  /** posición de la transmisión en cuadros (para medir a qué ritmo avanza) */
  head: number;
  /** el goleador que está festejando (para el primer plano) */
  celebrating: SimPlayer | null;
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
  /** ritmo actual de la transmisión (cuadros por segundo, antes del freno de las patadas) y si se frena */
  private baseFps = 4;
  private capOn = false;

  /** partido en vivo entre dos mánagers: hasta dónde se puede simular y qué decisiones aplicar antes */
  private hooks?: { gate(): number; before(tick: number): void };

  constructor(sim: MatchSim, hooks?: { gate(): number; before(tick: number): void }) {
    this.sim = sim;
    this.hooks = hooks;
    // (puede arrancar con el partido ya empezado, por ejemplo al recargar la página)
    this.halfResumed = sim.tick > HALF_TICK;
    this.frames.push(this.snapshot(sim.events.length, false, false));
  }

  private snapshot(ev: number, chance: boolean, cut: boolean): Frame {
    const s = this.sim;
    const pos = new Map<SimPlayer, [number, number]>();
    for (const tm of s.teams) for (const sp of tm.slots) if (sp?.onPitch) pos.set(sp, [sp.x, sp.y]);
    return { tick: s.tick, pos, ball: [s.ballX, s.ballY, ballHeight(s)], holder: s.holder, ev, danger: isDanger(s), chance, cut, poss: s.possession };
  }

  private canStep() {
    const s = this.sim;
    return !s.finished && !(s.tick === HALF_TICK && !this.halfResumed) && (!this.hooks || s.tick < this.hooks.gate());
  }

  /** Simula un tick y guarda su cuadro (y el de la pelota entrando al arco si hubo gol). */
  private produce() {
    const s = this.sim;
    const before = s.events.length;
    const actBefore = s.action;
    this.hooks?.before(s.tick);
    s.step();
    const fresh = s.events.slice(before);
    const chance = fresh.some((e) => CHANCE.includes(e.type));
    const last = this.frames[this.frames.length - 1];
    const cut = fresh.some((e) => e.type === 'halftime' || e.type === 'extraTime' || e.type === 'extraHalf');
    // la tanda de penales se muestra después, remate por remate
    const si = s.events.findIndex((e) => e.type === 'shootout');
    const ev = si >= 0 ? si : s.events.length;
    const shot = fresh.find((e) => SHOTS.has(e.type));
    const goal = !!shot && (shot.type === 'goal' || shot.type === 'penaltyGoal');
    const find = (side: 0 | 1, id?: string) => (id ? s.teams[side].all.find((x) => x.p.id === id) ?? null : null);

    // córner: el motor lo resuelve en el acto; la transmisión lo muestra completo
    const corner = fresh.find((e) => e.type === 'corner');
    if (corner) {
      // (el córner puede venir de un remate bloqueado: lo que importa es lo que pasa después)
      const cShot = fresh.slice(fresh.indexOf(corner) + 1).find((e) => SHOTS.has(e.type));
      const cGoal = !!cShot && (cShot.type === 'goal' || cShot.type === 'penaltyGoal');
      const after = this.snapshot(ev, false, cGoal || cut);
      this.cornerFrames(last, corner.side, find(corner.side, corner.playerId), find(corner.side, corner.otherId), cShot && cShot.header ? cShot : undefined, after, before, before + fresh.indexOf(corner) + 1, ev);
      return;
    }

    // remate: la pelota sale del pie (o de la cabeza) y va al arco, al arquero, afuera o al defensor
    if (shot) {
      const after = this.snapshot(ev, false, goal || cut);
      const shooter = find(shot.side, shot.playerId);
      const lastPos: [number, number] | undefined = shooter ? last.pos.get(shooter) : undefined;
      // desde dónde remata: donde llegó el centro (cabezazo), donde quedó en la jugada, o donde estaba
      const fromCross = actBefore?.kind === 'cross' ? ([actBefore.toX, actBefore.toY] as [number, number]) : undefined;
      const origin: [number, number] =
        (shot.header && fromCross) || (!goal && shooter ? after.pos.get(shooter) : undefined) || fromCross || lastPos || [last.ball[0], last.ball[1]];
      let from = last;
      // si la pelota no estaba ahí (llega un centro), primero llega al rematador
      if (Math.hypot((last.ball[0] - origin[0]) * 105, (last.ball[1] - origin[1]) * 68) > 2.5) {
        // el rematador va corriendo hacia donde cae la pelota mientras viaja (no aparece de golpe)
        if (shooter) this.glide(shooter, origin, 3);
        const pos = new Map(last.pos);
        if (shooter) pos.set(shooter, origin);
        from = { ...last, pos, ball: [origin[0], origin[1], shot.header ? 1.9 : 0.2], holder: shooter, kickBy: undefined, kickKind: undefined, kickTo: undefined, notice: undefined, chance: false, cut: false };
        this.frames.push(from);
      }
      this.pushShot(from, shot, shooter, origin, after, ev);
      return;
    }
    const f = this.snapshot(ev, chance, cut);
    if (fresh.some((e) => e.type === 'extraTime')) f.notice = 'extraTime';
    // llegó un pase: el compañero la controla (con el pie o el pecho) o un rival la intercepta
    if (actBefore && !s.action && s.holder && actBefore.by && actBefore.by !== s.holder && KICKS.has(actBefore.kind)) {
      const own = s.holder.side === actBefore.by.side;
      last.recvBy = s.holder;
      last.recvKind = !own ? 'intercept' : last.ball[2] > 1.1 ? 'chest' : 'control';
      last.recvFrom = [actBefore.fromX, actBefore.fromY];
    }
    if (actBefore && !s.action) f.land = true;
    // quite: el defensor se mete donde está el que la lleva y se la saca estirando la pierna
    // (antes la pelota "saltaba" de un jugador al otro, a varios metros)
    const prevH = last.holder;
    if (prevH && s.holder && prevH.side !== s.holder.side && !last.kickBy && !(actBefore && KICKS.has(actBefore.kind))) {
      const tk = s.holder;
      const op = last.pos.get(prevH);
      const tp = f.pos.get(tk);
      if (op && tp) {
        const dx = (tp[0] - op[0]) * 105;
        const dy = (tp[1] - op[1]) * 68;
        const d = Math.hypot(dx, dy);
        if (d > 0.9) {
          f.pos = new Map(f.pos);
          f.pos.set(tk, [op[0] + ((dx / d) * 0.9) / 105, op[1] + ((dy / d) * 0.9) / 68]);
        }
        last.recvBy = tk;
        last.recvKind = 'intercept';
        last.recvFrom = op;
      }
    }
    // empezó un pase, centro o despeje: en este cuadro la pelota todavía está en su pie y le
    // pega en el paso al siguiente (antes se marcaba un cuadro antes: el jugador pateaba y la
    // pelota se quedaba quieta más de un segundo antes de salir)
    const a = s.action;
    if (a && a !== actBefore && KICKS.has(a.kind) && a.by) {
      f.kickBy = a.by;
      f.kickKind = 'pass';
      f.kickTo = [a.toX, a.toY];
      f.holder = a.by;
      f.arc = ARC[a.kind] ?? 0;
    }
    this.defend(f);
    this.frames.push(f);
  }

  /** Remate desde `from`: patada/cabezazo y la pelota hasta su destino; después, el cuadro real. */
  private pushShot(from: Frame, shot: MatchEvent, shooter: SimPlayer | null, origin: [number, number], after: Frame, ev: number) {
    const s = this.sim;
    const goal = shot.type === 'goal' || shot.type === 'penaltyGoal';
    const end = shotEnd(shot.type, shot.side, origin, shot.tick + this.frames.length);
    const keeper = shot.type === 'save' || shot.type === 'penaltyMiss' ? s.teams[1 - shot.side].all.find((x) => x.p.id === shot.otherId) ?? null : null;
    if (shooter) {
      from.kickBy = shooter;
      from.kickKind = shot.header ? 'header' : 'shot';
      from.kickTo = [end[0], end[1]];
    }
    const sf: Frame = {
      ...from, kickBy: undefined, kickKind: undefined, kickTo: undefined, notice: undefined,
      ball: end, holder: null, ev, danger: true, chance: true, shot: true, cut: false,
      goal: goal ? shot.side : undefined, saveBy: keeper ?? undefined,
    };
    // atajada: el arquero va hacia la pelota mientras viaja y queda a una estirada de ella
    // (antes se quedaba donde estaba y se tiraba lejos de la pelota: parecía gol)
    const kp = keeper ? from.pos.get(keeper) : undefined;
    if (keeper && kp) {
      const dx = (end[0] - kp[0]) * 105;
      const dy = (end[1] - kp[1]) * 68;
      const d = Math.hypot(dx, dy);
      if (d > KEEPER_REACH) {
        const k = (d - KEEPER_REACH) / d;
        sf.pos = new Map(from.pos);
        sf.pos.set(keeper, [kp[0] + (dx * k) / 105, kp[1] + (dy * k) / 68]);
      }
    }
    // remate bloqueado: el defensor más cercano se cruza y la pelota le pega a él
    if (shot.type === 'blocked') {
      let best: SimPlayer | null = null;
      let bd = Infinity;
      for (const [sp, p] of from.pos) {
        if (sp.side === shot.side || sp === keeper) continue;
        const d = Math.hypot((p[0] - end[0]) * 105, (p[1] - end[1]) * 68);
        if (d < bd) {
          bd = d;
          best = sp;
        }
      }
      if (best) {
        sf.pos = new Map(sf.pos);
        sf.pos.set(best, [end[0], end[1]]);
        from.recvBy = best;
        from.recvKind = 'intercept';
        from.recvFrom = origin;
      }
    }
    this.frames.push(sf);
    // gol: festejo (el goleador corre al banderín y lo van a abrazar) y después la repetición
    if (goal && shooter) this.celebration(sf, shooter, shot.side);
    // después de un gol, saque del medio; si no, los jugadores vuelven de a poco a su lugar
    if (!goal && !after.cut) this.settle(sf, after);
    else this.frames.push(after);
  }

  private celebration(sf: Frame, scorer: SimPlayer, side: 0 | 1) {
    const goalIdx = this.frames.length - 1;
    const start = sf.pos.get(scorer) ?? [sf.ball[0], sf.ball[1]];
    const relY = side === 0 ? start[1] : 1 - start[1];
    const flag: [number, number] = side === 0 ? [0.965, relY < 0.5 ? 0.06 : 0.94] : [0.035, relY < 0.5 ? 0.94 : 0.06];
    const mates = this.sim.teams[side].slots
      .filter((x): x is SimPlayer => !!x && x.onPitch && x !== scorer)
      .map((x) => ({ x, d: Math.hypot(((sf.pos.get(x)?.[0] ?? 0.5) - start[0]) * 105, ((sf.pos.get(x)?.[1] ?? 0.5) - start[1]) * 68) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, 3)
      .map((m) => m.x);
    const frame = (k: number, hug: number): Frame => {
      const pos = new Map(sf.pos);
      const sp: [number, number] = [start[0] + (flag[0] - start[0]) * k, start[1] + (flag[1] - start[1]) * k];
      pos.set(scorer, sp);
      mates.forEach((m, i) => {
        const p0 = sf.pos.get(m) ?? sp;
        const tx = sp[0] + (i - 1) * 0.008;
        const ty = sp[1] + (i % 2 ? 0.015 : -0.015);
        pos.set(m, [p0[0] + (tx - p0[0]) * hug, p0[1] + (ty - p0[1]) * hug]);
      });
      return { ...sf, pos, shot: false, goal: undefined, saveBy: undefined, chance: false, celebrate: scorer, holder: null };
    };
    this.frames.push(frame(0.45, 0.35));
    const last = frame(0.85, 0.8);
    last.replayTo = goalIdx;
    this.frames.push(last);
  }

  /** Un cuadro intermedio entre dos posiciones (los jugadores vuelven caminando, no se teletransportan). */
  private blend(a: Frame, b: Frame, k = 0.5): Frame {
    const pos = new Map<SimPlayer, [number, number]>();
    for (const [sp, pb] of b.pos) {
      const pa = a.pos.get(sp) ?? pb;
      pos.set(sp, [pa[0] + (pb[0] - pa[0]) * k, pa[1] + (pb[1] - pa[1]) * k]);
    }
    return {
      ...b, pos, ball: [a.ball[0] + (b.ball[0] - a.ball[0]) * k, a.ball[1] + (b.ball[1] - a.ball[1]) * k, a.ball[2] * (1 - k)],
      holder: null, chance: false, cut: false, notice: undefined, kickBy: undefined, kickKind: undefined, kickTo: undefined, shot: false, saveBy: undefined, goal: undefined, ev: a.ev,
    };
  }

  /**
   * Marca y presión a la vista (no cambia el partido: el motor ya decidió todo): el defensor más
   * cercano sale a presionar al que tiene la pelota parándose entre él y su arco, y cerca del área
   * cada atacante tiene a un defensor pegado, del lado del arco. Antes los defensores iban a su
   * lugar en la formación y se veía a los delanteros solos.
   */
  private defend(f: Frame) {
    const att = f.holder?.side ?? f.poss;
    if (att === undefined) return;
    const def = (1 - att) as 0 | 1;
    const team = this.sim.teams[def];
    const isGK = (sp: SimPlayer) => FORMATIONS[team.tactics.formation]?.[sp.slot]?.pos === 'GK';
    const goal: [number, number] = def === 0 ? [0, 0.5] : [1, 0.5];
    const m = (a: [number, number], b: [number, number]) => Math.hypot((a[0] - b[0]) * 105, (a[1] - b[1]) * 68);
    const busy = new Set<SimPlayer | undefined | null>([f.holder, f.kickBy, f.saveBy]);
    const defenders = [...f.pos.keys()].filter((sp) => sp.side === def && !isGK(sp) && !busy.has(sp));
    if (!defenders.length) return;
    const moved = new Map<SimPlayer, [number, number]>();
    // punto a `d` metros de `p`, del lado del arco (un poco corrido hacia la pelota)
    const goalSide = (p: [number, number], d: number, towardBall = 0): [number, number] => {
      let dx = (goal[0] - p[0]) * 105;
      let dy = (goal[1] - p[1]) * 68;
      const l = Math.hypot(dx, dy) || 1;
      dx /= l;
      dy /= l;
      if (towardBall) {
        const bx = (f.ball[0] - p[0]) * 105;
        const by = (f.ball[1] - p[1]) * 68;
        const bl = Math.hypot(bx, by) || 1;
        dx = dx * (1 - towardBall) + (bx / bl) * towardBall;
        dy = dy * (1 - towardBall) + (by / bl) * towardBall;
        const l2 = Math.hypot(dx, dy) || 1;
        dx /= l2;
        dy /= l2;
      }
      return [p[0] + (dx * d) / 105, p[1] + (dy * d) / 68];
    };
    const take = (target: [number, number], within: number) => {
      let best: SimPlayer | null = null;
      let bd = within;
      for (const sp of defenders) {
        if (moved.has(sp)) continue;
        const d = m(f.pos.get(sp)!, target);
        if (d < bd) {
          bd = d;
          best = sp;
        }
      }
      if (best) moved.set(best, target);
    };
    // 1) presión al que la lleva
    const ball: [number, number] = f.holder ? f.pos.get(f.holder) ?? [f.ball[0], f.ball[1]] : [f.ball[0], f.ball[1]];
    if (f.holder) take(goalSide(ball, 1.8), 13);
    // 2) marcas cerca del área: primero los más peligrosos
    const attackers = [...f.pos.keys()]
      .filter((sp) => sp.side === att && sp !== f.holder && m(f.pos.get(sp)!, goal) < 35)
      .sort((a, b) => m(f.pos.get(a)!, goal) - m(f.pos.get(b)!, goal));
    for (const a of attackers) take(goalSide(f.pos.get(a)!, 1.6, 0.3), 10);
    if (!moved.size) return;
    f.pos = new Map(f.pos);
    for (const [sp, t] of moved) {
      const p = f.pos.get(sp)!;
      // (se acerca bastante, sin teletransportarse: como mucho 6 m respecto de donde lo tiene el motor)
      let dx = (t[0] - p[0]) * 105 * 0.8;
      let dy = (t[1] - p[1]) * 68 * 0.8;
      const l = Math.hypot(dx, dy);
      if (l > 6) {
        dx *= 6 / l;
        dy *= 6 / l;
      }
      f.pos.set(sp, [p[0] + dx / 105, p[1] + dy / 68]);
    }
  }

  /**
   * Después de una jugada armada (remate, córner) los jugadores vuelven a donde los tiene el motor:
   * si es poco, caminando; si alguno tiene que cruzar media cancha, con un corte de cámara.
   */
  private settle(from: Frame, after: Frame) {
    let far = 0;
    for (const [sp, p] of after.pos) {
      const q = from.pos.get(sp);
      if (q) far = Math.max(far, Math.hypot((p[0] - q[0]) * 105, (p[1] - q[1]) * 68));
    }
    if (far > 22) after.cut = true;
    else this.frames.push(this.blend(from, after));
    this.frames.push(after);
  }

  /** Mueve a un jugador de a poco hacia un punto en los últimos cuadros que todavía no se mostraron. */
  private glide(sp: SimPlayer, to: [number, number], n: number) {
    const first = Math.max(Math.floor(this.head) + 2, this.frames.length - n);
    const count = this.frames.length - first;
    if (count <= 0) return;
    const start = this.frames[first - 1]?.pos.get(sp) ?? this.frames[first].pos.get(sp);
    if (!start) return;
    for (let j = 0; j < count; j++) {
      const f = this.frames[first + j];
      if (f.cut) return;
      const k = (j + 1) / (count + 1);
      f.pos = new Map(f.pos);
      f.pos.set(sp, [start[0] + (to[0] - start[0]) * k, start[1] + (to[1] - start[1]) * k]);
    }
  }

  /**
   * Córner completo: la pelota va al banderín, se acomodan los cabeceadores y los marcadores,
   * patea el especialista, la pelota viaja en comba y alguien la cabecea (a favor o despejando).
   */
  private cornerFrames(last: Frame, side: 0 | 1, taker: SimPlayer | null, target: SimPlayer | null, shot: MatchEvent | undefined, after: Frame, evBefore: number, evCorner: number, ev: number) {
    const s = this.sim;
    const A = (x: number, y: number): [number, number] => (side === 0 ? [x, y] : [1 - x, 1 - y]);
    const relBallY = side === 0 ? last.ball[1] : 1 - last.ball[1];
    const flagY = relBallY < 0.5 ? 0.012 : 0.988;
    const flag = A(0.995, flagY);
    const jitter = ((last.tick * 9301 + 49297) % 233) / 233 - 0.5;
    const L = A(0.905, 0.5 + jitter * 0.16);
    const att = s.teams[side];
    const def = s.teams[1 - side];
    const setPos = new Map(last.pos);
    // atacantes al área (los más altos), el que patea al banderín
    const isGK = (sp: SimPlayer) => FORMATIONS[sp.side === side ? att.tactics.formation : def.tactics.formation]?.[sp.slot]?.pos === 'GK';
    const attackers = att.slots.filter((x): x is SimPlayer => !!x && x.onPitch && x !== taker && x !== target && !isGK(x)).sort((a, b) => b.p.height - a.p.height).slice(0, 4);
    const spots: [number, number][] = [[0.88, 0.42], [0.915, 0.57], [0.86, 0.61], [0.84, 0.46]];
    const inBox: SimPlayer[] = [];
    if (taker) setPos.set(taker, flag);
    if (target) {
      setPos.set(target, A(0.85, 0.5 - jitter * 0.1));
      inBox.push(target);
    }
    attackers.forEach((x, i) => {
      setPos.set(x, A(spots[i][0], spots[i][1]));
      inBox.push(x);
    });
    // defensores: el arquero en la línea y cada uno marcando a un atacante
    const gk = def.slots.find((x): x is SimPlayer => !!x && x.onPitch && isGK(x)) ?? null;
    if (gk) setPos.set(gk, A(0.985, 0.5));
    const markers = def.slots.filter((x): x is SimPlayer => !!x && x.onPitch && !isGK(x)).sort((a, b) => b.p.height - a.p.height).slice(0, inBox.length);
    const markOf = new Map<SimPlayer, SimPlayer>();
    markers.forEach((m, i) => {
      const t = inBox[i];
      const tp = setPos.get(t)!;
      const rel = side === 0 ? tp : [1 - tp[0], 1 - tp[1]];
      setPos.set(m, A(Math.min(0.97, rel[0] + 0.012), rel[1] + 0.012));
      markOf.set(t, m);
    });
    const base: Frame = { ...last, kickBy: undefined, kickKind: undefined, kickTo: undefined, notice: undefined, shot: false, saveBy: undefined, goal: undefined, cut: false, holder: null, danger: true, chance: false, ev: evBefore };
    // 1) corte de cámara al banderín, con todos ya acomodados (como en la tele: antes se los veía
    // cruzar media cancha corriendo a 20 m/s en dos segundos)
    const s2: Frame = { ...base, pos: setPos, ball: [flag[0], flag[1], 0], holder: taker, ev: evCorner, chance: true, cut: true };
    if (taker) {
      s2.kickBy = taker;
      s2.kickKind = 'pass';
      s2.kickTo = L;
      s2.arc = 6;
    }
    // 2) la pelota en el aire: el cabeceador y su marca van a buscarla
    const marker = target ? markOf.get(target) ?? null : null;
    const fly = new Map(setPos);
    const towards = (sp: SimPlayer | null, to: [number, number], k: number, m: Map<SimPlayer, [number, number]>) => {
      if (!sp) return;
      const p0 = setPos.get(sp)!;
      m.set(sp, [p0[0] + (to[0] - p0[0]) * k, p0[1] + (to[1] - p0[1]) * k]);
    };
    const markSpot = A(...((side === 0 ? [L[0] + 0.008, L[1] + 0.012] : [1 - L[0] + 0.008, 1 - L[1] + 0.012]) as [number, number]));
    towards(target, L, 0.5, fly);
    towards(marker, markSpot, 0.5, fly);
    const s3: Frame = { ...base, pos: fly, ball: [(flag[0] + L[0]) / 2, (flag[1] + L[1]) / 2, 7], ev: evCorner };
    const arrive = new Map(setPos);
    towards(target, L, 1, arrive);
    towards(marker, markSpot, 1, arrive);
    const s4: Frame = { ...base, pos: arrive, ball: [L[0], L[1], 1.9], ev: evCorner };
    this.frames.push(s2, s3, s4);
    if (shot && target) {
      this.pushShot(s4, shot, target, L, after, ev);
      return;
    }
    // despeje de cabeza del defensor
    const clear = A(0.78, 0.5 + jitter * 0.3);
    if (marker) {
      s4.kickBy = marker;
      s4.kickKind = 'header';
      s4.kickTo = clear;
    }
    const s5: Frame = { ...base, pos: arrive, ball: [clear[0], clear[1], 1.2], ev };
    this.frames.push(s5);
    this.settle(s5, after);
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
      this.baseFps = REPLAY_FPS;
      this.capOn = false;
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
      this.baseFps = fps;
      // (el freno de la pelota sólo cuando se ve la jugada; en el avance rápido no importa)
      this.capOn = pace === 'tv' && fps < 6;
      this.head += real * (this.capOn ? Math.min(fps, this.kickCap()) : fps);
      this.ensure(Math.ceil(this.head) + 2);
    }
    if (this.head > this.last) this.head = this.last;

    // ¿pasamos por un gol o por el comienzo del alargue? cartel (+ repetición del gol)
    for (let i = Math.floor(before) + 1; i <= Math.floor(this.head); i++) {
      const f = this.frames[i];
      if (f?.cut) this.cutId++;
      if (f?.notice && !this.replayed.has(i)) {
        this.replayed.add(i);
        this.head = i;
        this.notice = { key: f.notice, until: now + NOTICE_MS };
        this.cutId++;
        break;
      }
      if (f?.goal !== undefined && !this.replayed.has(i)) {
        // la pelota entró: cartel de gol (la repetición va después del festejo)
        this.replayed.add(i);
        this.banner = { side: f.goal, until: now + BANNER_MS };
      }
      if (f?.replayTo === undefined || this.replayed.has(-i - 1)) continue;
      this.replayed.add(-i - 1);
      const replays = pace === 'hl' || pace === 'tv';
      if (replays && this.elapsed < HARD_CAP_MS - 20_000) {
        const g = f.replayTo;
        this.head = i + 0.999; // quedarse en el festejo durante la repetición
        this.replay = { from: Math.max(0, g - REPLAY_FRAMES), to: g, pos: Math.max(0, g - REPLAY_FRAMES) };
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
    // el partido arranca a velocidad normal (saque del medio y primeros segundos)
    if (this.frames[h]?.tick < 12) this.playUntil = Math.max(this.playUntil, 6);
    const playing = this.head <= this.playUntil && (this.head >= playFrom - brake || playFrom === Infinity);
    // si la transmisión viene atrasada respecto del presupuesto, las jugadas van un poco más rápido
    const f = this.current();
    const expected = (f.tick / this.sim.endTick) * (HL_BUDGET_MS + (this.sim.extra ? EXTRA_BUDGET_MS : 0));
    const late = this.elapsed - expected;
    // (apenas: apurar las jugadas es justo lo que las hace ver a destiempo)
    const playFps = late > 45_000 ? 0.8 : late > 20_000 ? 0.66 : HL_FPS;
    const target = playing ? playFps : FF_FPS;
    // frena rápido (llega a tiempo a la jugada) y acelera de a poco
    const k = target < this.rate ? 7 : 1.6;
    this.rate += (target - this.rate) * Math.min(1, real * k);
    this.baseFps = this.rate;
    this.capOn = this.rate < 4;
    this.head += real * (this.capOn ? Math.min(this.rate, this.kickCap()) : this.rate);
  }

  /**
   * Ritmo máximo (cuadros por segundo) mientras la pelota sale de un pie: que vaya a la velocidad
   * de una pelota de verdad aunque la transmisión venga apurada (antes un remate largo podía
   * cruzar el área a más de 90 m/s y llegar antes de que el arquero reaccione).
   */
  private kickCap(i = Math.floor(this.head)): number {
    const fl = this.flightAt(i);
    if (!fl) return Infinity;
    const fk = this.frames[fl.k];
    const fj = this.frames[fl.j];
    const from = fk.kickKind === 'header' ? fk.ball : fk.pos.get(fk.kickBy!) ?? fk.ball;
    const to = this.landing(fj);
    const dist = Math.hypot((to[0] - from[0]) * 105, (to[1] - from[1]) * 68, to[2] - (fk.kickKind === 'header' ? fk.ball[2] : 0));
    const speed = fk.kickKind === 'shot' ? SHOT_SPEED : PASS_SPEED;
    return Math.max(0.35, (speed * (fl.j - fl.t0)) / Math.max(1, dist));
  }

  /** Dónde termina un vuelo: en el pie del que la recibe (si alguien se la queda) o donde cae. */
  private landing(fj: Frame): [number, number, number] {
    const p = fj.holder && !fj.kickBy ? fj.pos.get(fj.holder) : undefined;
    return p ? [p[0], p[1], 0] : fj.ball;
  }

  private flights = new Map<number, Flight>();
  /** El vuelo que empieza en el cuadro k (si ahí alguien le pega a la pelota). */
  private flight(k: number): Flight | null {
    const fk = this.frames[k];
    if (!fk?.kickBy) return null;
    const hit = this.flights.get(k);
    if (hit) return hit;
    const MAX = 10;
    if (this.frames.length <= k + MAX) this.ensure(k + MAX);
    let j = -1;
    for (let i = k + 1; i <= Math.min(this.last, k + MAX); i++) {
      const f = this.frames[i];
      if (f.cut) break;
      if (f.land || f.shot || f.kickBy || (f.holder && f.holder !== fk.kickBy)) {
        j = i;
        break;
      }
    }
    if (j < 0) {
      // todavía no se simuló la llegada: por ahora hasta el cuadro siguiente
      if (k + 1 > this.last || this.frames[k + 1].cut) return null;
      return { k, j: k + 1, arc: fk.arc ?? 0, t0: k + KICK_AT };
    }
    // altura: la que se pidió, o la que muestran los cuadros intermedios
    let arc = fk.arc ?? 0;
    if (fk.arc === undefined) {
      const h0 = fk.kickKind === 'header' ? fk.ball[2] : 0;
      for (let i = k + 1; i < j; i++) {
        const u = (i - k - KICK_AT) / (j - k - KICK_AT);
        const lin = h0 + (this.frames[j].ball[2] - h0) * u;
        arc = Math.max(arc, (this.frames[i].ball[2] - lin) / Math.max(0.25, 4 * u * (1 - u)));
      }
    }
    // sale del pie lo más tarde posible para llegar a tiempo a velocidad real (mientras, la lleva él)
    const fj = this.frames[j];
    const from = fk.kickKind === 'header' ? fk.ball : fk.pos.get(fk.kickBy!) ?? fk.ball;
    const to = this.landing(fj);
    const dist = Math.hypot((to[0] - from[0]) * 105, (to[1] - from[1]) * 68);
    const travel = (dist + fl0Arc(arc)) / (ballSpeed(fk.kickKind, dist) * TICK_SEC);
    const t0 = Math.max(k + KICK_AT, j - travel);
    const fl = { k, j, arc, t0 };
    this.flights.set(k, fl);
    // (se repite: correr al receptor cambia la curva que lo une con los cuadros vecinos)
    for (let n = 0; n < 4 && this.fixOffside(fl); n++);
    return fl;
  }

  /**
   * Offside a la vista: cuando sale la pelota, el receptor de un pase válido está en línea (o atrás)
   * y el de un offside cobrado, adelantado. El motor lo decide un instante antes y los jugadores
   * se siguen moviendo; acá se corrige en los cuadros del vuelo que todavía no se mostraron.
   */
  private fixOffside(fl: Flight): boolean {
    const fk = this.frames[fl.k];
    const fj = this.frames[fl.j];
    const kicker = fk.kickBy;
    if (!kicker || fk.kickKind !== 'pass') return false;
    const side = kicker.side;
    const evs = this.sim.events.slice(fk.ev, fj.ev + 1);
    const call = evs.find((e) => e.type === 'offside');
    const recv = call ? this.sim.teams[side].all.find((x) => x.p.id === call.playerId) ?? null : fj.holder;
    if (!recv || recv.side !== side) return false;
    const ax = (x: number) => (side === 0 ? x : 1 - x);
    const at = (sp: SimPlayer) => this.posAt(fl.t0, sp);
    const rp = at(recv);
    const bp = at(kicker);
    if (!rp || !bp) return false;
    const opp = [...fk.pos.keys()].filter((sp) => sp.side !== side).map((sp) => ax(at(sp)?.[0] ?? 0)).sort((a, b) => b - a);
    const line = Math.max(0.5, opp[1] ?? 0.5, ax(bp[0]));
    // cuánto hay que correrlo (en x de la cancha, hacia su arco si es válido, hacia adelante si no)
    const want = call ? Math.max(0, line + 0.012 - ax(rp[0])) : Math.min(0, line - 0.004 - ax(rp[0]));
    if (Math.abs(want) < 0.002) return false;
    const dx = side === 0 ? want : -want;
    // (mismo corrimiento hasta que sale la pelota; después corre y llega a tiempo a recibir)
    const end = call ? Math.min(this.last, fl.j + 1) : fl.j;
    for (let i = fl.k; i < end; i++) {
      const f = this.frames[i];
      const p = f.pos.get(recv);
      if (!p) continue;
      const w = call ? 1 : i <= fl.t0 ? 1 : (fl.j - i) / (fl.j - fl.t0);
      f.pos = new Map(f.pos);
      f.pos.set(recv, [p[0] + dx * w, p[1]]);
    }
    return true;
  }

  /** El vuelo de la pelota que abarca el cuadro i (desde que la pelota sale del pie hasta que llega). */
  private flightAt(i: number): Flight | null {
    for (let k = i; k >= Math.max(0, i - 10); k--) {
      const f = this.frames[k];
      if (!f) return null;
      if (f.kickBy) {
        const fl = this.flight(k);
        return fl && i < fl.j ? fl : null;
      }
      if (k < i && (f.land || f.cut || f.holder)) return null;
    }
    return null;
  }

  /**
   * Dominio de los últimos minutos (0 a 1 para el local): quién viene llegando con peligro
   * y quién tiene la pelota, en los últimos ~5 minutos mostrados.
   */
  momentum(): number {
    const cur = Math.floor(this.head);
    let home = 0;
    let total = 0;
    for (let i = Math.max(0, cur - 150); i <= Math.min(cur, this.last); i++) {
      const f = this.frames[i];
      if (f.poss === undefined) continue;
      const w = f.danger ? 3 : 1;
      total += w;
      if (f.poss === 0) home += w;
    }
    return total ? home / total : 0.5;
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
    const fr = this.frames;
    const i1 = Math.floor(h);
    const fl = this.flightAt(i1);
    let ball: [number, number, number];
    let holder: SimPlayer | null;
    if (fl) {
      // vuelo de la pelota: del pie del que patea (en el momento del golpe) hasta el que la recibe,
      // al arco o a donde caiga, a velocidad pareja
      const fk = fr[fl.k];
      const fj = fr[fl.j];
      const t0 = fl.t0;
      const kicker = fk.kickBy!;
      const header = fk.kickKind === 'header';
      let from: [number, number] = [fk.ball[0], fk.ball[1]];
      const foot = header ? null : this.posAt(Math.min(h, t0), kicker);
      if (foot && fk.kickTo) {
        const dx = (fk.kickTo[0] - foot[0]) * 105;
        const dy = (fk.kickTo[1] - foot[1]) * 68;
        // (se adelanta de a poco hasta el golpe: sin saltos)
        const ramp = Math.min(1, Math.max(0, (Math.min(h, t0) - fl.k) / Math.max(0.05, t0 - fl.k)));
        const d = (Math.hypot(dx, dy) || 1) / ramp;
        from = ramp > 0 ? [foot[0] + (dx / d) * (FOOT_AHEAD / 105), foot[1] + (dy / d) * (FOOT_AHEAD / 68)] : [foot[0], foot[1]];
      }
      const h0 = header ? fk.ball[2] : 0;
      if (h < t0) {
        ball = [from[0], from[1], h0];
        holder = kicker;
      } else {
        const u = Math.min(1, (h - t0) / (fl.j - t0));
        const to = this.landing(fj);
        ball = [from[0] + (to[0] - from[0]) * u, from[1] + (to[1] - from[1]) * u, Math.max(0, h0 + (to[2] - h0) * u + 4 * fl.arc * u * (1 - u))];
        holder = null;
      }
    } else if (f1.holder && (f2.holder === f1.holder || f2 === f1)) {
      // la lleva alguien: la pelota va con él
      const p = this.posAt(h, f1.holder);
      ball = p ? [p[0], p[1], 0] : [f1.ball[0], f1.ball[1], 0];
      holder = f1.holder;
    } else {
      // pelota suelta (rebote, quite): curva suave entre los cuadros...
      // (justo después de un choque, un remate o una pelota que cae: sale rápido y va frenando)
      const hit = f1.land || f1.shot || f1.saveBy;
      const eo = 1 - (1 - t) * (1 - t);
      const c = (k: 0 | 1) => (hit ? f1.ball[k] + (f2.ball[k] - f1.ball[k]) * eo : cr(f0.ball[k], f1.ball[k], f2.ball[k], f3.ball[k], t));
      ball = [c(0), c(1), Math.max(0, f1.ball[2] + (f2.ball[2] - f1.ball[2]) * t)];
      // ...que sale del pie del que la tenía y termina en el pie del que se la queda
      const w = t * t * (3 - 2 * t);
      const pa = f1.holder ? this.posAt(h, f1.holder) : null;
      const pb = f2.holder ? this.posAt(h, f2.holder) : null;
      for (const k of [0, 1] as const) {
        if (pa) ball[k] = pa[k] + (ball[k] - pa[k]) * w;
        if (pb) ball[k] = ball[k] + (pb[k] - ball[k]) * w;
      }
      holder = t < 0.5 ? f1.holder : f2.holder;
      if (holder === f2.holder && t < 0.9 && f2.holder !== f1.holder) holder = f1.holder;
    }
    // cuánto falta (en segundos reales) para que la pelota salga del pie, con el freno de las patadas
    const fpsAt = (i: number) => Math.max(0.05, this.capOn ? Math.min(this.baseFps, this.kickCap(i)) : this.baseFps);
    // vuelo en curso y el que viene (el gesto de la patada arranca antes de que salga la pelota)
    const flNext = fr[i1 + 1]?.kickBy ? this.flight(i1 + 1) : null;
    const kickTouch = (f: Flight | null, sp: SimPlayer): Touch | null => {
      if (!f) return null;
      const fk = fr[f.k];
      if (fk.kickBy !== sp || !fk.kickTo) return null;
      // gesto: arma (p 0 → 0,52), le pega en p = HIT_P justo cuando sale la pelota, y acompaña
      const p = KICK_HIT_P + (h - f.t0) * 0.7;
      if (p < 0 || p > 1) return null;
      const kp = fk.pos.get(sp) ?? fk.ball;
      const long = f.arc >= 3 || Math.hypot((fk.kickTo[0] - kp[0]) * 105, (fk.kickTo[1] - kp[1]) * 68) > 28;
      return { kind: fk.kickKind ?? 'pass', p, to: fk.kickTo, hitIn: Math.max(0, f.t0 - h) / fpsAt(i1), long };
    };
    const touch = (sp: SimPlayer): Touch | null => {
      const kt = kickTouch(fl, sp) ?? kickTouch(flNext, sp);
      if (kt) return kt;
      // el arquero se tira cuando sale el remate y llega a la pelota justo cuando ella llega
      if (fl && fr[fl.j].saveBy === sp) {
        const u = Math.max(0, Math.min(1, (h - fl.t0) / Math.max(0.05, fl.j - fl.t0)));
        return { kind: 'save', p: 0.3 + 0.62 * u, to: [fr[fl.j].ball[0], fr[fl.j].ball[1]] };
      }
      // festejo del goleador
      if (!this.replay && (f1.celebrate === sp || f2.celebrate === sp)) return { kind: 'celebrate', p: f1.celebrate === sp ? t : 0, to: [f2.ball[0], f2.ball[1]] };
      // el que recibe se perfila hacia la pelota y la para (o la corta, o la bloquea)
      if (f1.recvBy === sp && f1.recvKind && f1.recvFrom) {
        const start = fl ? Math.max(i1, fl.t0) : i1;
        return { kind: f1.recvKind, p: Math.max(0, (h - start) / Math.max(0.05, i1 + 1 - start)), to: f1.recvFrom };
      }
      if (f1.saveBy === sp && t < 0.5) return { kind: 'save', p: 1, to: [f1.ball[0], f1.ball[1]] };
      return null;
    };
    return {
      sim: this.sim,
      pos: (sp) => this.posAt(h, sp),
      // (medio segundo de juego antes: la dirección en que corre ahora, no la de hace 2 segundos)
      prev: (sp) => this.posAt(Math.max(0, h - PREV_FRAMES), sp),
      ball,
      holder,
      replay: !!this.replay,
      cut: this.cutId,
      ff: this.replay ? 0 : this.fastForward,
      touch,
      celebrating: this.replay ? null : f1.celebrate ?? (t > 0.5 ? f2.celebrate ?? null : null),
      head: h,
    };
  }
}
