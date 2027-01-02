/**
 * MOTOR DE PARTIDO
 *
 * Simulación por "ticks" de 2 segundos (2700 ticks = 90 minutos).
 * Cada jugador tiene una posición física real en la cancha que se mueve a la
 * velocidad que le permite su atributo de velocidad y su condición física.
 *
 * Las decisiones (pase, conducción, centro, pelotazo, pase al hueco, remate)
 * se resuelven usando la presión REAL de los rivales cercanos y el apoyo de
 * los compañeros. Por eso las tácticas tienen peso:
 *  - Si mandás a presionar a un defensor, físicamente sale de la línea; si el
 *    rival supera la presión, ese hueco queda expuesto (el defensor no está
 *    "del lado del arco" y llega tarde).
 *  - Una línea alta deja espacio a la espalda para pases al hueco de
 *    delanteros rápidos (y a la vez habilita el offside).
 *  - Presionar alto recupera la pelota más arriba pero cansa más.
 *  - Mentalidad ofensiva suma gente al ataque y deja menos atrás para el
 *    contraataque rival.
 *
 * Es determinista: misma semilla + mismas decisiones = mismo partido.
 */
import { FORMATIONS, type Slot } from './formations';
import { aerialRating, positionFamiliarity, positionLine, shortPlayerName } from './player';
import { Rng } from './rng';
import { autoLineup, counterTactics } from './tactics';
import type { ClubKits, CrestDesign, Lineup, MatchStats, Player, Position, Tactics } from './types';

export const TICKS_PER_MINUTE = 30;
export const MATCH_TICKS = 90 * TICKS_PER_MINUTE;
export const HALF_TICK = 45 * TICKS_PER_MINUTE;
/** Alargue: 2 tiempos de 15 minutos (sólo en el partido que define una llave, si termina empatada). */
export const EXTRA_TICKS = 30 * TICKS_PER_MINUTE;
export const EXTRA_HALF_TICK = MATCH_TICKS + 15 * TICKS_PER_MINUTE;
export const MAX_SUBS = 5;
/** En los partidos oficiales (liga, copas, selecciones) sólo 3 cambios. */
export const OFFICIAL_SUBS = 3;

/** Cambios permitidos para un equipo en este partido. */
export const subsAllowed = (input: MatchTeamInput) => input.maxSubs ?? MAX_SUBS;
/** Por debajo de esta condición el jugador está agotado: rinde mucho menos y se lesiona más. */
export const EXHAUSTED_COND = 30;

/**
 * Cuánto rinde un jugador según su condición física (1 = al 100%).
 * Hasta el 30% baja de a poco (al 30% rinde ~69%); por debajo cae fuerte (al 10%, ~48%).
 */
export function conditionFactor(cond: number): number {
  const base = 0.55 + 0.45 * (Math.max(cond, EXHAUSTED_COND) / 100);
  if (cond >= EXHAUSTED_COND) return base;
  return base * (0.55 + 0.45 * (Math.max(0, cond) / EXHAUSTED_COND));
}

/** Riesgo de lesión por minuto según la condición (agotado: de 3 a 6 veces más). */
export function injuryRiskPerMinute(cond: number): number {
  const base = 0.00028 * (1.6 - cond / 100);
  return cond >= EXHAUSTED_COND ? base : base * (1 + (EXHAUSTED_COND - cond) / 6);
}
/** Cuánto pesa la diferencia de calidad (1 = todo, 0 = nada). */
export const SKILL_COMPRESSION = 0.5;
/** Factor de definición: qué fracción de las chances esperadas termina en gol (calibrado a ~2,7 goles por partido). */
export const GOAL_FINISH = 0.72;

export type MatchEventType =
  | 'kickoff' | 'goal' | 'penaltyGoal' | 'penaltyMiss' | 'save' | 'miss' | 'blocked' | 'bigChanceMiss'
  | 'woodwork' | 'yellow' | 'secondYellow' | 'red' | 'injury' | 'sub' | 'halftime' | 'fulltime'
  | 'offside' | 'pressBroken' | 'counter' | 'tactics' | 'corner' | 'foul'
  | 'extraTime' | 'extraHalf' | 'shootout' | 'shootGoal' | 'shootMiss';

export interface MatchEvent {
  tick: number;
  minute: number;
  type: MatchEventType;
  side: 0 | 1;
  playerId?: string;
  otherId?: string;
  /** remate de cabeza (para la transmisión) */
  header?: boolean;
  xg?: number;
  score?: [number, number];
}

export interface MatchTeamInput {
  clubId: string;
  name: string;
  short: string;
  colors: { primary: string; secondary: string };
  squad: Player[];
  lineup: Lineup;
  /** Si es true, la IA toma decisiones durante el partido (cambios, mentalidad). */
  aiControlled: boolean;
  /** Probabilidad (0-1) de que el técnico de la IA ajuste su plan contra el rival. */
  adaptChance?: number;  /** Empuje de la hinchada para el local (1 = nada; por defecto 1.03). */
  homeBoost?: number;
  /** Cambios permitidos (por defecto MAX_SUBS; oficiales: OFFICIAL_SUBS). */
  maxSubs?: number;
  /** Estética (camisetas y escudo); no afecta la simulación. */
  kits?: ClubKits;
  crest?: CrestDesign;
}

export interface SimPlayer {
  p: Player;
  side: 0 | 1;
  slot: number;
  onPitch: boolean;
  /** posición actual (coordenadas absolutas, 0-1). Local ataca hacia x=1. */
  x: number;
  y: number;
  px: number;
  py: number;
  cond: number;
  yellow: number;
  sentOff: boolean;
  injured: boolean;
  rating: number;
  goals: number;
  assists: number;
  minutesIn: number;
  minutesOut: number;
  // cache de valores
  attVal: number;
  defVal: number;
}

export interface SimTeam {
  side: 0 | 1;
  input: MatchTeamInput;
  tactics: Tactics;
  /** jugador por puesto (índice de la formación); null si fue expulsado. */
  slots: (SimPlayer | null)[];
  bench: SimPlayer[];
  all: SimPlayer[];
  subsUsed: number;
  goals: number;
}

interface PendingAction {
  kind: 'pass' | 'long' | 'through' | 'cross' | 'dribble' | 'carry' | 'shot' | 'clear';
  endTick: number;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  resolve: () => void;
  /** quién le pegó a la pelota (para la transmisión) */
  by?: SimPlayer;
}

const emptyPair = (): [number, number] => [0, 0];

function newStats(): MatchStats {
  return {
    possession: emptyPair(), shots: emptyPair(), shotsOnTarget: emptyPair(), xg: emptyPair(), passes: emptyPair(),
    passAcc: emptyPair(), tackles: emptyPair(), fouls: emptyPair(), corners: emptyPair(), yellow: emptyPair(),
    red: emptyPair(), offsides: emptyPair(),
  };
}

function clamp(v: number, a: number, b: number) {
  return v < a ? a : v > b ? b : v;
}

/** Convierte coordenadas relativas de un equipo a absolutas (y viceversa: es simétrica). */
function abs(side: 0 | 1, x: number, y: number): [number, number] {
  return side === 0 ? [x, y] : [1 - x, 1 - y];
}

function attackValue(p: Player) {
  const s = p.skills;
  return s.finishing * 0.22 + s.dribbling * 0.25 + s.passing * 0.25 + s.crossing * 0.1 + s.pace * 0.18;
}
function defenceValue(p: Player) {
  const s = p.skills;
  return s.tackling * 0.3 + s.marking * 0.28 + s.positioning * 0.24 + s.heading * 0.06 + s.strength * 0.12;
}

const SHOT_EVENTS = new Set<MatchEventType>(['goal', 'save', 'miss', 'blocked', 'bigChanceMiss', 'woodwork']);

/** Decisión de un mánager durante el partido (para poder rehacerlo igual). */
export interface MatchCommand {
  tick: number;
  kind: 'sub' | 'tactics' | 'swap' | 'control' | 'auto';
  side: 0 | 1;
  a?: string;
  b?: string;
  tactics?: Tactics;
}

/** Vuelve a armar un partido hasta el tick indicado, con las mismas decisiones (es determinista). */
export function rebuildMatch(recipe: MatchSim['recipe'], commands: MatchCommand[], uptoTick: number): MatchSim {
  const sim = new MatchSim(recipe.home, recipe.away, recipe.seed, recipe.knockout);
  let i = 0;
  const apply = () => {
    while (i < commands.length && commands[i].tick <= sim.tick) {
      const c = commands[i++];
      if (c.kind === 'tactics' && c.tactics) sim.setTactics(c.side, c.tactics);
      else if (c.kind === 'sub' && c.a && c.b) sim.substitute(c.side, c.a, c.b);
      else if (c.kind === 'swap') sim.swapSlots(c.side, Number(c.a), Number(c.b));
      else if (c.kind === 'control') sim.takeControl(c.side);
      else if (c.kind === 'auto') sim.autoPilot(c.side);
    }
  };
  while (!sim.finished && sim.tick < uptoTick) {
    apply();
    sim.step();
  }
  apply();
  return sim;
}

export class MatchSim {
  readonly rng: Rng;
  readonly teams: [SimTeam, SimTeam];
  tick = 0;
  finished = false;
  ballX = 0.5;
  ballY = 0.5;
  prevBallX = 0.5;
  prevBallY = 0.5;
  possession: 0 | 1 = 0;
  holder: SimPlayer | null = null;
  receiver: SimPlayer | null = null;
  action: PendingAction | null = null;
  events: MatchEvent[] = [];
  stats: MatchStats = newStats();
  /** ticks restantes en que el equipo que perdió la pelota está desordenado */
  private counterTicks = 0;
  private lastPasser: SimPlayer | null = null;
  private pausedForHalf = false;
  private firstKickoff: 0 | 1 = 0;
  /** tick en que termina el partido (90' o 120' si hay alargue) */
  endTick = MATCH_TICKS;
  /** se jugó alargue */
  extra = false;
  /** tanda de penales (goles de local y visitante) */
  pens?: [number, number];
  /** llave de eliminación: goles de la ida a sumar (local, visitante de ESTE partido); si hay empate global, alargue y penales */
  private knockout?: { carry: [number, number] };

  /**
   * Cómo se armó el partido y las decisiones de los mánagers (con su tick): alcanza para volver a
   * armarlo igual (por ejemplo, si se recarga la página en medio del partido).
   */
  readonly recipe: { home: MatchTeamInput; away: MatchTeamInput; seed: number; knockout?: { carry: [number, number] } };
  readonly commands: MatchCommand[] = [];

  constructor(home: MatchTeamInput, away: MatchTeamInput, seed: number, knockout?: { carry: [number, number] }) {
    this.recipe = { home: structuredClone(home), away: structuredClone(away), seed, knockout };
    this.knockout = knockout;
    this.rng = new Rng(seed);
    this.teams = [this.buildTeam(home, 0), this.buildTeam(away, 1)];
    this.firstKickoff = this.rng.chance(0.5) ? 0 : 1;
    this.kickoff(this.firstKickoff, true);
  }

  // ------------------------------------------------------------------ setup

  private buildTeam(input: MatchTeamInput, side: 0 | 1): SimTeam {
    const byId = new Map(input.squad.map((p) => [p.id, p]));
    let lineup = input.lineup;
    // Si la alineación tiene jugadores no disponibles o incompletos, se autocompleta
    const valid = lineup.starters.length === 11 && lineup.starters.every((id) => {
      const p = byId.get(id);
      return p && p.injuryDays <= 0 && p.suspensionMatches <= 0;
    });
    if (!valid) lineup = { ...autoLineup(input.squad, lineup.tactics), tactics: lineup.tactics };

    const mk = (p: Player, slot: number, onPitch: boolean): SimPlayer => ({
      p, side, slot, onPitch, x: 0.5, y: 0.5, px: 0.5, py: 0.5, cond: p.condition, yellow: 0, sentOff: false,
      injured: false, rating: 6.0, goals: 0, assists: 0, minutesIn: onPitch ? 0 : -1, minutesOut: -1,
      attVal: attackValue(p), defVal: defenceValue(p),
    });
    const slots = lineup.starters.map((id, i) => mk(byId.get(id)!, i, true));
    const bench = lineup.subs
      .map((id) => byId.get(id))
      .filter((p): p is Player => !!p && p.injuryDays <= 0 && p.suspensionMatches <= 0 && !lineup.starters.includes(p.id))
      .slice(0, 9)
      .map((p) => mk(p, -1, false));
    return {
      side, input, tactics: { ...lineup.tactics, defWidth: lineup.tactics.defWidth ?? 1, instructions: [...lineup.tactics.instructions] }, slots, bench,
      all: [...slots, ...bench], subsUsed: 0, goals: 0,
    };
  }

  get minute(): number {
    return Math.min(this.extra ? 120 : 90, Math.floor(this.tick / TICKS_PER_MINUTE));
  }

  /** ¿La llave está empatada (sumando la ida)? */
  private tiedOnAggregate(): boolean {
    const k = this.knockout;
    if (!k) return false;
    const [h, a] = this.score;
    return h + k.carry[0] === a + k.carry[1];
  }

  get score(): [number, number] {
    return [this.teams[0].goals, this.teams[1].goals];
  }

  /** Jugadores en cancha de un equipo. */
  onPitch(side: 0 | 1): SimPlayer[] {
    return this.teams[side].slots.filter((s): s is SimPlayer => !!s && s.onPitch);
  }

  private slotOf(team: SimTeam, sp: SimPlayer): Slot {
    const f = FORMATIONS[team.tactics.formation] ?? FORMATIONS['4-4-2'];
    return f[sp.slot] ?? f[0];
  }

  private kickoff(side: 0 | 1, first = false) {
    // Todos a su posición base
    for (const team of this.teams) {
      for (const sp of this.onPitch(team.side)) {
        const s = this.slotOf(team, sp);
        const rx = Math.min(0.48, s.x * 0.85);
        const [ax, ay] = abs(team.side, rx, s.y);
        sp.x = sp.px = ax;
        sp.y = sp.py = ay;
      }
    }
    this.ballX = this.prevBallX = 0.5;
    this.ballY = this.prevBallY = 0.5;
    this.possession = side;
    // saca el delantero más adelantado
    const takers = this.onPitch(side).sort((a, b) => this.relX(b) - this.relX(a));
    this.holder = takers[0] ?? null;
    if (this.holder) {
      this.holder.x = this.holder.px = 0.5;
      this.holder.y = this.holder.py = 0.5;
    }
    this.action = null;
    this.counterTicks = 0;
    if (first) this.push('kickoff', side);
  }

  private relX(sp: SimPlayer) {
    return sp.side === 0 ? sp.x : 1 - sp.x;
  }
  private relY(sp: SimPlayer) {
    return sp.side === 0 ? sp.y : 1 - sp.y;
  }
  private ballRel(side: 0 | 1): [number, number] {
    return abs(side, this.ballX, this.ballY);
  }

  /** Línea del offside para el que ataca (en sus coordenadas): el anteúltimo rival, la pelota o la mitad. */
  private offsideLine(side: 0 | 1): number {
    const xs = this.onPitch((1 - side) as 0 | 1).map((s) => 1 - this.relX(s)).sort((a, b) => b - a);
    return Math.max(0.5, xs[1] ?? 0.5, this.ballRel(side)[0]);
  }

  /**
   * En el momento del pase el receptor está habilitado (en línea o un paso atrás: arranca la carrera
   * cuando sale la pelota) o, si el pase termina en offside, adelantado de verdad.
   * Antes el offside era un sorteo y se veían jugadores adelantados recibiendo pases válidos.
   */
  private placeForOffside(sp: SimPlayer, offside: boolean) {
    const line = this.offsideLine(sp.side);
    const rx = this.relX(sp);
    const set = (x: number) => {
      sp.x = sp.side === 0 ? x : 1 - x;
    };
    if (offside) {
      if (rx < line + 0.012) set(Math.min(0.97, line + 0.014));
    } else if (rx > line - 0.004) set(line - 0.008);
  }

  /** el remate en curso es de cabeza (sólo informativo para la transmisión) */
  private shotHeader = false;

  private push(type: MatchEventType, side: 0 | 1, playerId?: string, otherId?: string, xg?: number) {
    if (this.shotHeader && SHOT_EVENTS.has(type)) {
      this.events.push({ tick: this.tick, minute: Math.min(this.extra ? 120 : 90, Math.floor(this.tick / TICKS_PER_MINUTE) + 1), type, side, playerId, otherId, xg, score: this.score, header: true });
      return;
    }
    this.events.push({ tick: this.tick, minute: Math.min(this.extra ? 120 : 90, Math.floor(this.tick / TICKS_PER_MINUTE) + 1), type, side, playerId, otherId, xg, score: this.score });
  }

  // ------------------------------------------------------------------ factores

  /** Factor de rendimiento por condición, moral y familiaridad con el puesto. */
  eff(sp: SimPlayer): number {
    const team = this.teams[sp.side];
    const pos: Position = this.slotOf(team, sp).pos;
    const fam = positionFamiliarity(sp.p, pos);
    const cond = conditionFactor(sp.cond);
    const morale = 0.92 + 0.16 * (sp.p.morale / 100);
    const injured = sp.injured ? 0.6 : 1;
    const home = sp.side === 0 ? (this.teams[0].input.homeBoost ?? 1.03) : 1;
    return fam * cond * morale * injured * home;
  }

  /**
   * Habilidad efectiva. Se "comprime" alrededor de 60 para que la calidad
   * importe pero no anule a la táctica: un equipo algo inferior con la táctica
   * correcta puede ganarle a uno algo mejor.
   */
  private skill(sp: SimPlayer, k: keyof Player['skills']): number {
    return 60 + (sp.p.skills[k] * this.eff(sp) - 60) * SKILL_COMPRESSION;
  }

  /** Juego aéreo efectivo (incluye altura) afectado por condición y moral. */
  aerial(sp: SimPlayer): number {
    return 60 + (aerialRating(sp.p) * this.eff(sp) - 60) * 0.85;
  }

  /** Mejor cabeceador rival cerca de un punto (el que va a disputar la pelota). */
  private aerialDefender(side: 0 | 1, x: number, y: number, radius = 0.16): SimPlayer | null {
    let best: SimPlayer | null = null;
    let bv = -Infinity;
    for (const sp of this.onPitch(side)) {
      if (this.slotOf(this.teams[side], sp).pos === 'GK' || this.isBeaten(sp)) continue;
      const d = Math.hypot(sp.x - x, (sp.y - y) * 0.65);
      if (d > radius) continue;
      const v = this.aerial(sp) - d * 120;
      if (v > bv) {
        bv = v;
        best = sp;
      }
    }
    return best;
  }

  /** Kernel de proximidad (gaussiano) entre un jugador y un punto absoluto. */
  private near(sp: SimPlayer, x: number, y: number, sx = 0.085, sy = 0.13) {
    const dx = (sp.x - x) / sx;
    const dy = (sp.y - y) / sy;
    return Math.exp(-0.5 * (dx * dx + dy * dy));
  }

  /**
   * Presión defensiva del equipo `side` sobre un punto. Los defensores que
   * quedaron "del otro lado" de la pelota (superados) cuentan mucho menos.
   */
  pressure(side: 0 | 1, x: number, y: number): number {
    let total = 0;
    const [bx] = abs(side, x, y); // x relativa del punto para el defensor
    // bloque compacto: con línea alta el mediocampo queda apretado
    let compact = this.teams[side].tactics.defensiveLine === 2 && bx > 0.35 && bx < 0.75 ? 1.15 : 1;
    // defensa cerrada: protege el centro pero deja libres las bandas
    const wd = this.teams[side].tactics.defWidth ?? 1;
    const wide = Math.abs(y - 0.5) > 0.25;
    // el hueco en las bandas lo aprovecha sobre todo quien ataca por las bandas
    const attWings = this.teams[1 - side].tactics.focus === 'wings';
    if (wd === 0) compact *= wide ? (attWings ? 0.65 : 0.88) : 1.12;
    else if (wd === 2) compact *= wide ? 1.1 : 0.92;
    for (const sp of this.onPitch(side)) {
      if (this.slotOf(this.teams[side], sp).pos === 'GK') continue;
      if (this.isBeaten(sp)) continue;
      const goalSide = this.relX(sp) <= bx + 0.03 ? 1 : 0.3;
      // el que presiona rinde según su velocidad y resistencia
      const pressQ = this.pressers.has(sp) ? 0.7 + (sp.p.skills.pace + sp.p.skills.stamina) / 400 : 1;
      total += this.near(sp, x, y) * goalSide * pressQ * compact * Math.pow((sp.defVal / 60) * this.eff(sp), 0.4);
    }
    return total;
  }

  /** Apoyo ofensivo (compañeros disponibles) cerca de un punto. */
  support(side: 0 | 1, x: number, y: number, exclude?: SimPlayer): number {
    let total = 0;
    for (const sp of this.onPitch(side)) {
      if (sp === exclude) continue;
      total += this.near(sp, x, y, 0.12, 0.17) * Math.pow((sp.attVal / 60) * this.eff(sp), 0.4);
    }
    return total;
  }

  private nearestTo(list: SimPlayer[], x: number, y: number, exclude?: SimPlayer | null): SimPlayer | null {
    let best: SimPlayer | null = null;
    let bd = Infinity;
    for (const sp of list) {
      if (sp === exclude) continue;
      const d = (sp.x - x) ** 2 + (sp.y - y) ** 2;
      if (d < bd) {
        bd = d;
        best = sp;
      }
    }
    return best;
  }

  private gk(side: 0 | 1): SimPlayer | null {
    const team = this.teams[side];
    const gk = this.onPitch(side).find((sp) => this.slotOf(team, sp).pos === 'GK');
    return gk ?? null;
  }

  // ------------------------------------------------------------------ movimiento

  private targetFor(sp: SimPlayer): [number, number] {
    const team = this.teams[sp.side];
    const t = team.tactics;
    const slot = this.slotOf(team, sp);
    const instr = t.instructions[sp.slot] ?? 'normal';
    const [brx, bry] = this.ballRel(sp.side);
    const inPossession = this.possession === sp.side;
    const line = positionLine(slot.pos);

    if (sp === this.holder) return this.action ? [this.action.toX, this.action.toY] : [this.ballX, this.ballY];
    if (sp === this.receiver && this.action) return [this.action.toX, this.action.toY];

    let rx: number;
    let ry: number;
    if (line === 'GK') {
      rx = 0.03 + Math.max(0, brx - 0.3) * 0.12 + (t.defensiveLine - 1) * 0.02;
      ry = 0.5 + (bry - 0.5) * 0.25;
      return abs(sp.side, rx, ry);
    }

    if (inPossession) {
      const ment = t.mentality * (line === 'DEF' ? 0.025 : 0.045);
      const instrX = instr === 'forward' ? 0.12 : instr === 'hold' ? -0.07 : instr === 'press' ? 0.03 : 0;
      rx = slot.x + 0.04 + ment + instrX + (brx - 0.5) * 0.5;
      // amplitud según foco de ataque
      const width = t.focus === 'wings' ? 1.18 : t.focus === 'center' ? 0.85 : 1;
      ry = 0.5 + (slot.y - 0.5) * width;
      ry += (bry - ry) * 0.12;
      if (line === 'DEF') rx = Math.min(rx, 0.62 + (instr === 'forward' ? 0.15 : 0));
    } else {
      const lineOff = (t.defensiveLine - 1) * 0.07;
      const pressOff = t.pressing * 0.03;
      const ment = t.mentality * 0.02;
      rx = slot.x * 0.9 + lineOff + pressOff + ment + (brx - 0.45) * 0.38;
      ry = 0.5 + (slot.y - 0.5) * [0.6, 0.85, 1.0][t.defWidth ?? 1];
      ry += (bry - ry) * (t.defWidth === 0 ? 0.2 : 0.3);
      // los defensores nunca más atrás del área chica, y del lado del arco
      if (line === 'DEF') rx = clamp(rx, 0.06, Math.max(0.1, brx - 0.02));
      // presión: los designados van a la pelota
      if (this.isPresser(sp)) {
        return [this.ballX + (sp.x - this.ballX) * 0.15, this.ballY + (sp.y - this.ballY) * 0.15];
      }
    }
    return abs(sp.side, clamp(rx, 0.02, 0.97), clamp(ry, 0.03, 0.97));
  }

  private pressers: Set<SimPlayer> = new Set();

  private isPresser(sp: SimPlayer) {
    return this.pressers.has(sp);
  }

  /** Decide qué jugadores del equipo sin pelota salen a presionar. */
  private updatePressers() {
    this.pressers.clear();
    const def = (1 - this.possession) as 0 | 1;
    const team = this.teams[def];
    const t = team.tactics;
    const [brx] = this.ballRel(def); // x relativa al defensor (0 = su arco)
    const players = this.onPitch(def).filter((sp) => this.slotOf(team, sp).pos !== 'GK' && !this.isBeaten(sp));
    if (!players.length) return;
    const sorted = [...players].sort(
      (a, b) => (a.x - this.ballX) ** 2 + (a.y - this.ballY) ** 2 - ((b.x - this.ballX) ** 2 + (b.y - this.ballY) ** 2),
    );
    // zona en la que el equipo presiona según intensidad
    const zone = [0.42, 0.62, 1.01][t.pressing];
    let count = brx < zone ? 1 : 0;
    if (t.pressing === 2 && brx > 0.45) count = 2;
    if (t.pressing === 2 && brx > 0.75) count = 3;
    if (t.pressing === 0 && brx >= 0.42) count = 0;
    for (let i = 0; i < count && i < sorted.length; i++) this.pressers.add(sorted[i]);
    // instrucción individual "presionar": va siempre si está razonablemente cerca
    players.forEach((sp) => {
      if (t.instructions[sp.slot] === 'press') {
        const d = Math.hypot(sp.x - this.ballX, sp.y - this.ballY);
        if (d < 0.38) this.pressers.add(sp);
      }
    });
  }

  private movePlayers() {
    this.updatePressers();
    for (const team of this.teams) {
      for (const sp of this.onPitch(team.side)) {
        sp.px = sp.x;
        sp.py = sp.y;
        const [tx, ty] = this.targetFor(sp);
        const dx = tx - sp.x;
        const dy = (ty - sp.y) * 0.65; // la cancha es más ancha que larga en coordenadas
        const dist = Math.hypot(dx, dy);
        const pace = this.skill(sp, 'pace');
        let speed = 0.028 + 0.045 * (pace / 100);
        if (sp === this.receiver || this.isPresser(sp)) speed *= 1.25;
        if (this.isBeaten(sp)) speed *= 0.6;
        if (dist > 0.0005) {
          const step = Math.min(dist, speed);
          sp.x += (dx / dist) * step;
          sp.y += ((dy / dist) * step) / 0.65;
        }
        sp.x = clamp(sp.x, 0.005, 0.995);
        sp.y = clamp(sp.y, 0.01, 0.99);
      }
    }
  }

  // ------------------------------------------------------------------ fatiga

  private fatigue() {
    for (const team of this.teams) {
      const t = team.tactics;
      for (const sp of this.onPitch(team.side)) {
        const pos = this.slotOf(team, sp).pos;
        if (pos === 'GK') {
          sp.cond -= 0.0015;
          continue;
        }
        const instr = t.instructions[sp.slot];
        // correr detrás de la pelota cansa más: tener la posesión es descansar
        let load = 1 + 0.14 * t.pressing + 0.06 * Math.max(0, t.mentality) + (this.possession !== team.side ? 0.2 : 0);
        if (instr === 'press') load += 0.3;
        if (instr === 'forward') load += 0.12;
        if (this.isPresser(sp)) load += 0.35;
        const stam = sp.p.skills.stamina;
        sp.cond = Math.max(5, sp.cond - 0.0062 * load * (1.35 - stam / 100));
      }
    }
  }

  // ------------------------------------------------------------------ ciclo

  /** Avanza un tick (2 segundos de juego). */
  step(): void {
    this.stepping = true;
    try {
      this.stepInner();
    } finally {
      this.stepping = false;
    }
  }

  /** dentro de un tick: los cambios que hace el propio motor (lesiones, la IA) no son decisiones del mánager */
  private stepping = false;

  private stepInner(): void {
    if (this.finished) return;
    if (this.tick === HALF_TICK && !this.pausedForHalf) {
      this.pausedForHalf = true;
      this.push('halftime', 0);
      this.kickoff((1 - this.firstKickoff) as 0 | 1);
    }
    this.prevBallX = this.ballX;
    this.prevBallY = this.ballY;

    if (this.action) {
      // pelota en tránsito
      const a = this.action;
      const remaining = a.endTick - this.tick;
      const total = Math.max(1, remaining + 1);
      this.ballX += (a.toX - this.ballX) / total;
      this.ballY += (a.toY - this.ballY) / total;
      if (this.tick >= a.endTick) {
        this.action = null;
        this.ballX = a.toX;
        this.ballY = a.toY;
        a.resolve();
        this.receiver = null;
      }
    } else {
      this.decide();
    }

    this.movePlayers();
    if (this.holder && !this.action) {
      this.ballX = this.holder.x;
      this.ballY = this.holder.y;
    }
    this.fatigue();
    this.stats.possession[this.possession]++;
    if (this.counterTicks > 0) this.counterTicks--;

    if (this.tick % TICKS_PER_MINUTE === 0) this.minuteTasks();

    this.tick++;
    if (this.tick === MATCH_TICKS && !this.extra && this.tiedOnAggregate()) {
      // empate en la llave: alargue de 30 minutos
      this.extra = true;
      this.endTick = MATCH_TICKS + EXTRA_TICKS;
      this.push('extraTime', 0);
      this.kickoff(this.firstKickoff);
    } else if (this.extra && this.tick === EXTRA_HALF_TICK) {
      this.push('extraHalf', 0);
      this.kickoff((1 - this.firstKickoff) as 0 | 1);
    }
    if (this.tick >= this.endTick) {
      if (this.extra && this.tiedOnAggregate()) this.shootout();
      this.finish();
    }
  }

  runToEnd(): void {
    while (!this.finished) this.step();
  }

  private minuteTasks() {
    // lesiones
    for (const team of this.teams) {
      for (const sp of this.onPitch(team.side)) {
        if (sp.injured) continue;
        const risk = injuryRiskPerMinute(sp.cond) * (1 + 0.3 * this.teams[1 - team.side].tactics.tackling);
        if (this.rng.chance(risk)) {
          sp.injured = true;
          this.push('injury', team.side, sp.p.id);
          this.autoReplace(team, sp);
        }
      }
      if (team.input.aiControlled) this.aiManage(team);
    }
  }

  // ------------------------------------------------------------------ decisiones con pelota

  private decide() {
    const side = this.possession;
    const opp = (1 - side) as 0 | 1;
    let h = this.holder;
    if (!h || !h.onPitch) {
      h = this.nearestTo(this.onPitch(side), this.ballX, this.ballY);
      this.holder = h;
      if (!h) return;
    }
    const team = this.teams[side];
    const t = team.tactics;
    const [rx, ry] = this.ballRel(side);
    const press = this.pressure(opp, this.ballX, this.ballY);
    const isGK = this.slotOf(team, h).pos === 'GK';
    // ¿El rival está mal parado? (pocos jugadores entre la pelota y su arco)
    const exposed = this.exposure(opp);
    const transition = this.counterTicks > 0 ? 1 : 0.35;
    const direct = exposed * transition * (t.counterAttack ? 1.7 : 1);

    // Opciones ponderadas
    const opts: { k: PendingAction['kind']; w: number }[] = [];
    const passBias = t.passing === 'short' ? 1.4 : t.passing === 'long' ? 0.7 : 1;
    const longBias = t.passing === 'long' ? 2.2 : t.passing === 'short' ? 0.4 : 1;

    if (isGK) {
      opts.push({ k: 'pass', w: 3 * passBias }, { k: 'long', w: 2.2 * longBias });
    } else {
      opts.push({ k: 'pass', w: 5 * passBias });
      opts.push({ k: 'carry', w: (press < 0.8 ? 3 : 0.8) + direct * 2.5 });
      opts.push({ k: 'dribble', w: 0.3 + 1.0 * (h.p.skills.dribbling / 100) + (rx > 0.6 ? 0.6 : 0) });
      if (rx < 0.62) opts.push({ k: 'long', w: 0.9 * longBias + direct * 1.2 });
      if (rx > 0.3 && rx < 0.82) opts.push({ k: 'through', w: 0.3 + (h.p.skills.passing / 100) * 0.5 + direct * 3.2 + t.mentality * 0.1 });
      const wide = ry < 0.24 || ry > 0.76;
      if (wide && rx > 0.66) opts.push({ k: 'cross', w: 2.2 + (t.focus === 'wings' ? 1.8 : t.focus === 'center' ? -1 : 0) + 1.5 * Math.max(0, 1 - press) });
      if (rx > 0.6) {
        const xg = this.shotXg(h, false);
        opts.push({ k: 'shot', w: xg * 6 + (rx > 0.7 ? 0.04 : 0.01) + t.mentality * 0.025 });
      }
      if (rx < 0.25 && press > 1.0) opts.push({ k: 'clear', w: 1.2 });
    }
    const k = opts[this.rng.weighted(opts.map((o) => o.w))].k;
    this.startAction(k, h);
  }

  private startAction(kind: PendingAction['kind'], h: SimPlayer) {
    const side = h.side;
    const opp = (1 - side) as 0 | 1;
    const team = this.teams[side];
    const t = team.tactics;
    const [rx, ry] = this.ballRel(side);
    const mates = this.onPitch(side).filter((s) => s !== h);
    const pressHolder = this.pressure(opp, this.ballX, this.ballY);
    const oppTeam = this.teams[opp];

    const begin = (dur: number, tx: number, ty: number, resolve: () => void, receiver: SimPlayer | null = null) => {
      const [ax, ay] = abs(side, clamp(tx, 0.01, 0.99), clamp(ty, 0.02, 0.98));
      this.action = { kind, endTick: this.tick + dur, fromX: this.ballX, fromY: this.ballY, toX: ax, toY: ay, resolve, by: h };
      this.receiver = receiver;
      this.holder = null;
    };

    const pickReceiver = (txr: number, tyr: number, preferAttack = false): SimPlayer | null => {
      let best: SimPlayer | null = null;
      let bw = -1;
      for (const m of mates) {
        if (this.slotOf(team, m).pos === 'GK') continue;
        const d = Math.hypot(this.relX(m) - txr, (this.relY(m) - tyr) * 0.7);
        let w = Math.exp(-d * 6) * (0.6 + this.rng.next() * 0.8);
        if (preferAttack) w *= 0.5 + m.attVal / 80;
        if (w > bw) {
          bw = w;
          best = m;
        }
      }
      return best;
    };

    const turnover = (x: number, y: number, by: SimPlayer | null, tackle = false) => {
      // (x,y) absolutas
      this.ballX = x;
      this.ballY = y;
      if (by) {
        if (tackle) {
          this.stats.tackles[opp]++;
          by.rating += 0.08;
        } else by.rating += 0.04;
      }
      // ¿Rompió la presión? Si el equipo que pierde estaba muy adelantado, queda expuesto
      this.possession = opp;
      this.holder = by ?? this.nearestTo(this.onPitch(opp), x, y);
      this.counterTicks = 6;
      const [orx] = abs(opp, x, y);
      if (oppTeam.tactics.counterAttack && orx < 0.55 && this.exposure(side) > 0.45) this.push('counter', opp, this.holder?.p.id);
    };

    switch (kind) {
      case 'carry': {
        // en un contraataque se conduce a toda velocidad hacia el arco
        const fwd = (0.035 + 0.03 * (this.skill(h, 'pace') / 100)) * (this.counterTicks > 0 && t.counterAttack ? 1.7 : 1);
        const ty = ry + (this.rng.next() - 0.5) * 0.08;
        begin(1, rx + fwd, ty, () => {
          this.holder = h;
          // presión fuerte: puede perderla
          const p = this.pressure(opp, this.ballX, this.ballY);
          if (p > 0.7 && this.rng.chance(0.06 * p)) {
            const tackler = this.nearestTo(this.onPitch(opp), this.ballX, this.ballY);
            this.challenge(h, tackler, turnover);
          }
        }, h);
        this.holder = h;
        this.receiver = null;
        break;
      }
      case 'pass':
      case 'long':
      case 'through': {
        let txr: number;
        let tyr: number;
        let receiver: SimPlayer | null;
        if (kind === 'pass') {
          const fwdP = 0.5 + 0.04 * t.mentality + 0.3 * Math.min(1, this.exposure(opp) * (this.counterTicks > 0 ? 1 : 0.3)) + (t.counterAttack ? 0.05 : 0);
          const fwd = this.rng.chance(fwdP) ? this.rng.range(0.06, 0.22) : this.rng.range(-0.12, 0.06);
          txr = rx + fwd;
          const lateral = t.focus === 'wings' && rx > 0.35 ? (ry < 0.5 ? -0.12 : 0.12) : t.focus === 'center' ? (0.5 - ry) * 0.3 : 0;
          tyr = ry + lateral + this.rng.range(-0.3, 0.3);
          receiver = pickReceiver(txr, clamp(tyr, 0.05, 0.95));
        } else if (kind === 'long') {
          txr = rx + this.rng.range(0.25, 0.42);
          tyr = this.rng.range(0.15, 0.85);
          receiver = pickReceiver(txr, tyr, true);
          // el pelotazo busca al mejor cabeceador cercano
          const near = mates.filter((m) => Math.abs(this.relX(m) - txr) < 0.18 && positionLine(this.slotOf(team, m).pos) !== 'GK');
          if (near.length) receiver = near.reduce((a, b) => (this.aerial(a) + this.rng.next() * 15 > this.aerial(b) + this.rng.next() * 15 ? a : b));
        } else {
          // pase al hueco: a la espalda del último defensor
          const lastLine = Math.max(...this.onPitch(opp).filter((s) => this.slotOf(oppTeam, s).pos !== 'GK').map((s) => 1 - this.relX(s)), 0.5);
          txr = Math.min(0.95, lastLine + 0.09);
          receiver = null;
          let bw = -1;
          for (const m of mates) {
            const line = positionLine(this.slotOf(team, m).pos);
            if (line === 'GK' || line === 'DEF') continue;
            const ahead = this.relX(m) > rx - 0.05 ? 1 : 0.3;
            const w = ahead * (m.p.skills.pace + this.relX(m) * 60) * (0.7 + this.rng.next() * 0.6);
            if (w > bw) {
              bw = w;
              receiver = m;
            }
          }
          tyr = receiver ? this.relY(receiver) : 0.5;
        }
        if (!receiver) {
          this.holder = h;
          return;
        }
        txr = clamp(txr, 0.02, 0.97);
        tyr = clamp(tyr, 0.04, 0.96);
        const [tax, tay] = abs(side, txr, tyr);
        const pressTarget = this.pressure(opp, tax, tay);
        const passing = this.skill(h, 'passing');
        const dist = Math.hypot(txr - rx, (tyr - ry) * 0.65);
        let p: number;
        if (kind === 'pass') {
          p = 1.0 + (passing - 60) / 450 - 0.05 * pressHolder * (1.5 - passing / 100) - 0.06 * pressTarget - dist * 0.2;
          // cada rival encima presionando de verdad complica el pase (más si el pasador es flojo)
          for (const pr of this.pressers) {
            if (pr.side !== opp || Math.hypot(pr.x - h.x, (pr.y - h.y) * 0.65) > 0.07) continue;
            p -= 0.035 * (0.7 + (pr.p.skills.pace + pr.p.skills.stamina) / 400) * (1.4 - passing / 100);
          }
          // salir jugando en corto es más seguro... salvo contra una presión alta
          if (t.passing === 'short') p += rx < 0.45 && oppTeam.tactics.pressing === 2 ? 0.03 - 0.07 * (1.3 - passing / 100) : 0.03;
          else if (t.passing === 'long') p -= 0.02;
          // jugar por el centro contra una defensa cerrada es chocar contra una pared
          if (t.focus === 'center' && rx > 0.55) p -= [0.12, 0, -0.02][oppTeam.tactics.defWidth ?? 1];
        } else if (kind === 'long') {
          // duelo aéreo contra el defensor que disputa; si no hay nadie cerca, carrera por velocidad
          const duelist = this.aerialDefender(opp, tax, tay);
          if (duelist) {
            const duel = this.aerial(receiver) - this.aerial(duelist);
            // contra una defensa ordenada el pelotazo es más fácil de defender; contra una que presiona arriba, no
            p = 0.37 + 0.06 * oppTeam.tactics.pressing + (passing - 60) / 260 - 0.1 * pressTarget + duel / 70;
            // un rival que juega corto tiene el mediocampo junto y gana las segundas pelotas
            if (oppTeam.tactics.passing === 'short') p -= 0.07;
          } else {
            const chaser = this.nearestTo(this.onPitch(opp).filter((s) => this.slotOf(oppTeam, s).pos !== 'GK'), tax, tay);
            const race = this.skill(receiver, 'pace') - (chaser ? this.skill(chaser, 'pace') : 30);
            p = 0.62 + (passing - 60) / 260 + race / 150;
          }
        } else {
          // velocidad del receptor vs. defensor más cercano + espacio a la espalda
          const nearestDef = this.nearestTo(this.onPitch(opp).filter((s) => this.slotOf(oppTeam, s).pos !== 'GK'), tax, tay);
          const paceDiff = this.skill(receiver, 'pace') - (nearestDef ? this.skill(nearestDef, 'pace') : 40);
          const space = 1 - txr + 0.1;
          const lineHigh = (oppTeam.tactics.defensiveLine - 1) * 0.03;
          p = 0.05 - (t.focus === 'center' && oppTeam.tactics.defWidth === 0 ? 0.05 : 0) + (passing - 60) / 300 + paceDiff / 200 + lineHigh + (space - 0.2) * 0.3 - 0.06 * pressTarget + (t.counterAttack ? 0.5 : 0.3) * this.exposure(opp) * (this.counterTicks > 0 ? 1 : 0.4);
        }
        p = clamp(p, 0.05, 0.97);
        const success = this.rng.chance(p);
        // offside (pases al hueco): se decide al salir el pase, con el receptor ya adelantado
        const offP = 0.1 + (oppTeam.tactics.defensiveLine === 2 ? 0.26 : 0) - (receiver.p.skills.positioning - 50) / 600;
        const offside = kind === 'through' && success && this.rng.chance(offP);
        this.placeForOffside(receiver, offside);
        this.stats.passes[side]++;
        const dur = kind === 'pass' ? (dist > 0.2 ? 3 : 2) : 3;
        begin(dur, txr, tyr, () => {
          if (success) {
            // offside en pases al hueco
            if (offside) {
              {
                this.stats.offsides[side]++;
                this.push('offside', side, receiver!.p.id);
                const gk = this.gk(opp);
                this.possession = opp;
                this.holder = this.nearestTo(this.onPitch(opp), this.ballX, this.ballY) ?? gk;
                return;
              }
            }
            this.stats.passAcc[side]++;
            h.rating += 0.01;
            this.lastPasser = h;
            this.holder = receiver;
            receiver!.x = this.ballX;
            receiver!.y = this.ballY;
            if (kind === 'through') {
              // mano a mano
              h.rating += 0.12;
              this.shoot(receiver!, { oneOnOne: true });
            } else if (this.beatPressers(h, side, rx)) {
              this.push('pressBroken', side, receiver!.p.id);
              this.counterTicks = 8;
            }
          } else {
            h.rating -= 0.03;
            const interceptor = this.nearestTo(this.onPitch(opp), this.ballX, this.ballY);
            turnover(this.ballX, this.ballY, interceptor);
          }
        }, receiver);
        break;
      }
      case 'dribble': {
        const tackler = this.nearestTo(this.onPitch(opp), this.ballX, this.ballY);
        const fwd = 0.07 + 0.05 * (this.skill(h, 'pace') / 100);
        begin(2, rx + fwd, ry + this.rng.range(-0.06, 0.06), () => {
          this.holder = h;
          this.challenge(h, tackler, turnover, true);
        }, h);
        this.holder = h;
        this.receiver = null;
        break;
      }
      case 'cross': {
        const target = this.rng.range(0.38, 0.62);
        const box = mates.filter((m) => this.relX(m) > 0.72);
        const receiver = box.length
          ? box.reduce((a, b) => (this.aerial(a) + this.rng.next() * 20 > this.aerial(b) + this.rng.next() * 20 ? a : b))
          : null;
        this.stats.passes[side]++;
        if (receiver) this.placeForOffside(receiver, false);
        begin(3, 0.91, target, () => {
          const cross = this.skill(h, 'crossing');
          // duelo aéreo en el área: altura + cabezazo + fuerza
          const marker = this.aerialDefender(opp, this.ballX, this.ballY, 0.2);
          const duel = receiver ? this.aerial(receiver) - (marker ? this.aerial(marker) : 20) : -60;
          // contra una defensa cerrada el lateral centra sin marca
          const widthBonus = [t.focus === 'wings' ? 0.24 : 0.08, 0, -0.04][oppTeam.tactics.defWidth ?? 1];
          const p = clamp(0.4 + (t.focus === 'wings' ? 0.15 : 0) + widthBonus + (cross - 60) / 180 + duel / 80, 0.04, 0.85);
          // centro atrás (cutback) para un remate de pie
          const cutback = mates.filter((m) => this.relX(m) > 0.66 && this.relX(m) < 0.86 && m !== receiver);
          if (cutback.length && this.rng.chance((oppTeam.tactics.defWidth === 0 ? (t.focus === 'wings' ? 0.58 : 0.38) : 0.3) * clamp(cross / 70, 0.5, 1.3))) {
            const r = cutback[Math.floor(this.rng.next() * cutback.length)];
            const [cx, cy] = abs(side, 0.875, 0.5 + this.rng.range(-0.1, 0.1));
            this.stats.passAcc[side]++;
            this.lastPasser = h;
            this.holder = r;
            this.ballX = r.x = cx;
            this.ballY = r.y = cy;
            this.shoot(r, { cutback: true });
          } else if (receiver && this.rng.chance(p)) {
            this.stats.passAcc[side]++;
            this.lastPasser = h;
            this.holder = receiver;
            receiver.x = this.ballX;
            receiver.y = this.ballY;
            this.shoot(receiver, { header: true, aerialEdge: duel });
          } else if (this.rng.chance(0.2)) {
            this.corner(side);
          } else {
            const clearer = this.nearestTo(this.onPitch(opp), this.ballX, this.ballY);
            turnover(this.ballX, this.ballY, clearer);
          }
        }, receiver);
        break;
      }
      case 'clear': {
        begin(3, rx + this.rng.range(0.3, 0.45), this.rng.range(0.1, 0.9), () => {
          const recv = this.nearestTo([...this.onPitch(0), ...this.onPitch(1)], this.ballX, this.ballY);
          if (recv && recv.side === side) {
            this.holder = recv;
          } else turnover(this.ballX, this.ballY, recv);
        });
        break;
      }
      case 'shot': {
        this.holder = h;
        this.shoot(h, {});
        break;
      }
    }
  }

  /** ¿Cuán expuesto está un equipo? (0 = bien parado, 1 = muy expuesto). */
  exposure(side: 0 | 1): number {
    const [brx] = this.ballRel(side); // pelota relativa al equipo expuesto
    const behind = this.onPitch(side).filter((sp) => this.relX(sp) < brx - 0.02 && !this.isBeaten(sp) && this.slotOf(this.teams[side], sp).pos !== 'GK').length;
    return clamp(1 - behind / 5, 0, 1);
  }

  /** Jugadores que presionaron y fueron superados: quedan fuera de la jugada unos segundos. */
  private beaten = new Map<SimPlayer, number>();

  private isBeaten(sp: SimPlayer) {
    const until = this.beaten.get(sp);
    return until !== undefined && until > this.tick;
  }

  /**
   * Si el poseedor juega la pelota mientras lo presionan, los que presionaban
   * quedan superados (fuera de la jugada). Si el equipo que presionó queda
   * expuesto, el ataque gana una ventana de contraataque.
   */
  private beatPressers(h: SimPlayer, side: 0 | 1, fromRx: number) {
    const opp = (1 - side) as 0 | 1;
    let any = false;
    for (const sp of this.pressers) {
      if (sp.side !== opp) continue;
      const d = Math.hypot(sp.x - h.x, (sp.y - h.y) * 0.65);
      if (d < 0.12) {
        this.beaten.set(sp, this.tick + 6 + Math.round((100 - sp.p.skills.pace) / 20));
        any = true;
      }
    }
    if (!any || fromRx > 0.6) return false;
    if (this.exposure(opp) > 0.45) {
      this.counterTicks = 10;
      return this.rng.chance(0.5);
    }
    return false;
  }

  /** Duelo 1 vs 1: conducción contra entrada. */
  private challenge(
    h: SimPlayer,
    tackler: SimPlayer | null,
    turnover: (x: number, y: number, by: SimPlayer | null, tackle?: boolean) => void,
    dribble = false,
  ) {
    if (!tackler) return;
    const opp = tackler.side;
    const t = this.teams[opp].tactics;
    const dist = Math.hypot(tackler.x - h.x, (tackler.y - h.y) * 0.65);
    if (dist > 0.09) {
      // nadie cerca: avanza libre
      if (dribble) h.rating += 0.02;
      return;
    }
    const drib = this.skill(h, 'dribbling') * 0.7 + this.skill(h, 'pace') * 0.3;
    const tack = this.skill(tackler, 'tackling') * 0.65 + this.skill(tackler, 'positioning') * 0.35;
    const hard = (t.tackling - 1) * 0.07;
    // extremos encarando en la banda (si el equipo juega por las bandas)
    const [, hry] = this.ballRel(h.side);
    const ht = this.teams[h.side].tactics;
    const wingPlay = ht.focus === 'wings' && Math.abs(hry - 0.5) > 0.25 ? 0.07 : 0;
    const counterRun = ht.counterAttack && this.counterTicks > 0 ? 0.06 : 0;
    const pWin = clamp(0.5 + (drib - tack) / 160 - hard + wingPlay + counterRun, 0.15, 0.85);
    if (this.rng.chance(pWin)) {
      h.rating += 0.06;
      tackler.rating -= 0.03;
      return;
    }
    // ¿falta?
    const foulP = [0.1, 0.16, 0.26][t.tackling];
    if (this.rng.chance(foulP)) {
      this.foul(h, tackler);
      return;
    }
    h.rating -= 0.03;
    turnover(h.x, h.y, tackler, true);
  }

  private foul(victim: SimPlayer, offender: SimPlayer) {
    const side = victim.side;
    const opp = offender.side;
    const t = this.teams[opp].tactics;
    this.stats.fouls[opp]++;
    // (sólo para la transmisión: el silbato; no cambia nada del partido)
    this.push('foul', opp, offender.p.id, victim.p.id);
    offender.rating -= 0.08;
    const cardP = [0.1, 0.17, 0.28][t.tackling];
    if (this.rng.chance(0.012 + 0.012 * t.tackling)) this.sendOff(offender, 'red');
    else if (this.rng.chance(cardP)) {
      offender.yellow++;
      this.stats.yellow[opp]++;
      offender.rating -= 0.25;
      if (offender.yellow >= 2) this.sendOff(offender, 'secondYellow');
      else this.push('yellow', opp, offender.p.id);
    }
    const [rx, ry] = this.ballRel(side);
    this.possession = side;
    this.holder = victim;
    // penal
    if (rx > 0.84 && ry > 0.2 && ry < 0.8 && this.rng.chance(0.6)) {
      this.penalty(side);
      return;
    }
    // tiro libre directo
    if (rx > 0.7 && this.rng.chance(0.35)) {
      const taker = [...this.onPitch(side)].sort((a, b) => b.p.skills.finishing + b.p.skills.passing - (a.p.skills.finishing + a.p.skills.passing))[0];
      this.holder = taker;
      this.shoot(taker, { freeKick: true });
    }
  }

  private sendOff(sp: SimPlayer, type: 'red' | 'secondYellow') {
    sp.sentOff = true;
    sp.onPitch = false;
    sp.rating -= 1.2;
    sp.minutesOut = this.minute;
    this.stats.red[sp.side]++;
    const team = this.teams[sp.side];
    team.slots[sp.slot] = null;
    if (this.holder === sp) this.holder = null;
    if (this.receiver === sp) this.receiver = null;
    this.push(type, sp.side, sp.p.id);
    // si era el arquero, alguien tiene que atajar
    if (this.slotOf(team, sp).pos === 'GK') {
      const benchGk = team.bench.find((b) => b.p.position === 'GK' && !b.onPitch && b.minutesOut < 0);
      const victim = this.onPitch(sp.side).filter((s) => positionLine(this.slotOf(team, s).pos) === 'ATT')[0] ?? this.onPitch(sp.side)[0];
      if (benchGk && victim && team.subsUsed < subsAllowed(team.input)) {
        this.substitute(sp.side, victim.p.id, benchGk.p.id);
        // el arquero suplente va al arco
        const gkNow = team.slots.find((s) => s?.p.id === benchGk.p.id);
        if (gkNow) {
          team.slots[gkNow.slot] = null;
          gkNow.slot = sp.slot;
          team.slots[sp.slot] = gkNow;
        }
      } else if (victim) {
        team.slots[victim.slot] = null;
        victim.slot = sp.slot;
        team.slots[sp.slot] = victim;
      }
    }
  }

  private penalty(side: 0 | 1) {
    this.shotHeader = false;
    const team = this.teams[side];
    const opp = (1 - side) as 0 | 1;
    const taker =
      this.onPitch(side).find((s) => s.p.id === team.input.lineup.penaltyTakerId) ??
      [...this.onPitch(side)].sort((a, b) => b.p.skills.finishing - a.p.skills.finishing)[0];
    const gk = this.gk(opp);
    const p = clamp(0.76 + (this.skill(taker, 'finishing') - 60) / 300 - (gk ? (this.skill(gk, 'reflexes') - 60) / 350 : -0.15), 0.5, 0.92);
    this.stats.shots[side]++;
    this.stats.xg[side] += 0.76;
    if (this.rng.chance(p)) {
      this.stats.shotsOnTarget[side]++;
      this.goal(taker, null, 'penaltyGoal', 0.76);
    } else {
      if (this.rng.chance(0.6)) this.stats.shotsOnTarget[side]++;
      taker.rating -= 0.5;
      if (gk) gk.rating += 0.6;
      this.push('penaltyMiss', side, taker.p.id, gk?.p.id);
      this.goalKick(opp);
    }
  }

  private corner(side: 0 | 1) {
    this.stats.corners[side]++;
    const [ax, ay] = abs(side, 0.99, this.rng.chance(0.5) ? 0.02 : 0.98);
    this.ballX = ax;
    this.ballY = ay;
    const team = this.teams[side];
    const taker = [...this.onPitch(side)].sort((a, b) => b.p.skills.crossing - a.p.skills.crossing)[0];
    const heads = this.onPitch(side).filter((s) => this.slotOf(team, s).pos !== 'GK');
    const target = heads.reduce((a, b) => (this.aerial(a) + this.rng.next() * 25 > this.aerial(b) + this.rng.next() * 25 ? a : b));
    // aviso para el relato y la transmisión (quién patea y a quién busca)
    this.push('corner', side, taker.p.id, target.p.id);
    // los 3 mejores cabeceadores rivales defienden el área
    const defs = this.onPitch((1 - side) as 0 | 1).map((d) => this.aerial(d)).sort((a, b) => b - a).slice(0, 3);
    const oppHead = defs.reduce((a, b) => a + b, 0) / Math.max(1, defs.length);
    const duel = this.aerial(target) - oppHead;
    const p = clamp(0.3 + (this.skill(taker, 'crossing') - 60) / 250 + duel / 110, 0.08, 0.65);
    if (this.rng.chance(p)) {
      this.lastPasser = taker;
      this.holder = target;
      const [bx, by] = abs(side, 0.9, 0.5 + this.rng.range(-0.1, 0.1));
      this.ballX = target.x = bx;
      this.ballY = target.y = by;
      this.shoot(target, { header: true, aerialEdge: duel });
    } else {
      const opp = (1 - side) as 0 | 1;
      const [bx, by] = abs(side, 0.85, 0.5);
      this.ballX = bx;
      this.ballY = by;
      this.possession = opp;
      this.holder = this.nearestTo(this.onPitch(opp), bx, by);
      this.counterTicks = 4;
    }
  }

  // ------------------------------------------------------------------ remates

  shotXg(sp: SimPlayer, header: boolean): number {
    const [rx, ry] = this.ballRel(sp.side);
    const dx = (1 - rx) * 105;
    const dy = Math.abs(ry - 0.5) * 68;
    const d = Math.hypot(dx, dy);
    let xg = 0.92 * Math.exp(-d / 6.8) * clamp(1 - Math.max(0, dy - 4) / 32, 0.15, 1);
    if (header) xg *= 0.8;
    return clamp(xg, 0.005, 0.95);
  }

  private shoot(sp: SimPlayer, o: { oneOnOne?: boolean; header?: boolean; freeKick?: boolean; aerialEdge?: number; cutback?: boolean }) {
    this.shotHeader = !!o.header;
    const side = sp.side;
    const opp = (1 - side) as 0 | 1;
    const press = this.pressure(opp, this.ballX, this.ballY);
    let xg: number;
    if (o.oneOnOne) {
      // se acerca al arco
      const [bx, by] = abs(side, 0.88, 0.5 + this.rng.range(-0.08, 0.08));
      this.ballX = sp.x = bx;
      this.ballY = sp.y = by;
      xg = this.rng.range(0.22, 0.38);
    } else if (o.freeKick) {
      xg = 0.065;
    } else {
      // el pase atrás encuentra al rematador de frente y con la defensa mirando la pelota
      xg = this.shotXg(sp, !!o.header) * clamp(1 - (o.cutback ? 0.07 : 0.16) * press, 0.4, 1);
      // un cabezazo ganado con ventaja física es más peligroso
      if (o.header && o.aerialEdge !== undefined) xg *= clamp(1 + o.aerialEdge / 90, 0.55, 1.45);
    }
    const finishing = o.header ? this.skill(sp, 'heading') : this.skill(sp, 'finishing');
    const quality = clamp(0.7 + finishing / 200, 0.7, 1.2);
    xg = clamp(xg * quality, 0.003, 0.9);
    this.stats.shots[side]++;
    this.stats.xg[side] += xg;

    // bloqueos
    if (!o.oneOnOne && !o.freeKick && this.rng.chance(clamp(0.1 + 0.1 * press, 0, 0.4))) {
      this.push('blocked', side, sp.p.id);
      if (this.rng.chance(0.3)) this.corner(side);
      else this.looseBall(opp);
      return;
    }

    const gk = this.gk(opp);
    const gkQ = gk ? (this.skill(gk, 'reflexes') * 0.6 + this.skill(gk, 'handling') * 0.25 + this.skill(gk, 'positioning') * 0.15) : 20;
    const gkFactor = clamp(1.08 - gkQ / 200, 0.6, 1.05);
    // GOAL_FINISH: calibra cuántos remates terminan en gol (~2,7 goles por partido, como el fútbol real)
    const pGoal = clamp(xg * gkFactor * GOAL_FINISH, 0.002, 0.85);
    const pOnTarget = clamp(0.32 + xg * 1.1 + finishing / 400, 0.2, 0.92);

    if (this.rng.chance(pGoal)) {
      this.stats.shotsOnTarget[side]++;
      this.goal(sp, this.lastPasser && this.lastPasser !== sp && this.lastPasser.side === side ? this.lastPasser : null, 'goal', xg);
      return;
    }
    if (this.rng.chance(clamp(pOnTarget - pGoal, 0.05, 0.9) / (1 - pGoal))) {
      this.stats.shotsOnTarget[side]++;
      sp.rating += 0.08;
      if (gk) gk.rating += 0.12 + xg * 0.6;
      this.push(xg > 0.25 ? 'bigChanceMiss' : 'save', side, sp.p.id, gk?.p.id, xg);
      if (this.rng.chance(0.22)) this.corner(side);
      else {
        this.possession = opp;
        this.holder = gk ?? this.nearestTo(this.onPitch(opp), this.ballX, this.ballY);
      }
      return;
    }
    sp.rating -= 0.04 + xg * 0.4;
    if (this.rng.chance(0.04)) this.push('woodwork', side, sp.p.id, undefined, xg);
    else this.push(xg > 0.25 ? 'bigChanceMiss' : 'miss', side, sp.p.id, undefined, xg);
    this.goalKick(opp);
  }

  private looseBall(side: 0 | 1) {
    this.possession = side;
    this.holder = this.nearestTo(this.onPitch(side), this.ballX, this.ballY);
    this.counterTicks = 4;
  }

  private goalKick(side: 0 | 1) {
    const gk = this.gk(side);
    this.possession = side;
    const [bx, by] = abs(side, 0.06, 0.5);
    this.ballX = bx;
    this.ballY = by;
    this.holder = gk ?? this.nearestTo(this.onPitch(side), bx, by);
    if (this.holder) {
      this.holder.x = bx;
      this.holder.y = by;
    }
  }

  private goal(scorer: SimPlayer, assist: SimPlayer | null, type: 'goal' | 'penaltyGoal', xg: number) {
    const side = scorer.side;
    const opp = (1 - side) as 0 | 1;
    this.teams[side].goals++;
    scorer.goals++;
    scorer.rating += 1.0;
    if (assist) {
      assist.assists++;
      assist.rating += 0.6;
    }
    const gk = this.gk(opp);
    if (gk) gk.rating -= 0.25;
    for (const d of this.onPitch(opp)) if (positionLine(this.slotOf(this.teams[opp], d).pos) === 'DEF') d.rating -= 0.1;
    this.push(type, side, scorer.p.id, assist?.p.id, xg);
    this.lastPasser = null;
    this.kickoff(opp);
  }

  // ------------------------------------------------------------------ gestión

  /** Cambio de jugador. Devuelve false si no se puede. */
  substitute(side: 0 | 1, outId: string, inId: string): boolean {
    const team = this.teams[side];
    if (team.subsUsed >= subsAllowed(team.input)) return false;
    const out = team.slots.find((s) => s?.p.id === outId);
    const inn = team.bench.find((b) => b.p.id === inId);
    if (!out || !inn || inn.onPitch || inn.minutesOut >= 0) return false;
    inn.slot = out.slot;
    inn.onPitch = true;
    inn.minutesIn = this.minute;
    inn.x = inn.px = out.x;
    inn.y = inn.py = out.y;
    out.onPitch = false;
    out.minutesOut = this.minute;
    team.slots[out.slot] = inn;
    team.subsUsed++;
    if (!this.stepping) this.commands.push({ tick: this.tick, kind: 'sub', side, a: outId, b: inId });
    if (this.holder === out) this.holder = inn;
    if (this.receiver === out) this.receiver = inn;
    this.push('sub', side, inId, outId);
    return true;
  }

  setTactics(side: 0 | 1, tactics: Tactics) {
    const team = this.teams[side];
    const changed = JSON.stringify(team.tactics) !== JSON.stringify(tactics);
    team.tactics = { ...tactics, instructions: [...tactics.instructions] };
    if (changed && !this.stepping) this.commands.push({ tick: this.tick, kind: 'tactics', side, tactics: structuredClone(team.tactics) });
    if (changed && this.tick > 0) this.push('tactics', side);
  }

  /** El mánager toma el control de su equipo (hasta acá lo dirigía la computadora). */
  takeControl(side: 0 | 1) {
    this.teams[side].input.aiControlled = false;
    if (!this.stepping) this.commands.push({ tick: this.tick, kind: 'control', side });
  }

  /** El mánager deja de mirar: su equipo lo dirige la computadora (cambios, táctica). */
  autoPilot(side: 0 | 1) {
    if (this.teams[side].input.aiControlled) return;
    this.teams[side].input.aiControlled = true;
    if (!this.stepping) this.commands.push({ tick: this.tick, kind: 'auto', side });
  }

  /** Intercambia los puestos de dos jugadores en cancha. */
  swapSlots(side: 0 | 1, a: number, b: number) {
    const team = this.teams[side];
    if (!this.stepping) this.commands.push({ tick: this.tick, kind: 'swap', side, a: String(a), b: String(b) });
    const pa = team.slots[a];
    const pb = team.slots[b];
    team.slots[a] = pb;
    team.slots[b] = pa;
    if (pa) pa.slot = b;
    if (pb) pb.slot = a;
  }

  private autoReplace(team: SimTeam, sp: SimPlayer) {
    if (team.subsUsed >= subsAllowed(team.input)) return;
    const pos = this.slotOf(team, sp).pos;
    const cand = team.bench
      .filter((b) => !b.onPitch && b.minutesOut < 0)
      .sort((a, b) => positionFamiliarity(b.p, pos) * b.attVal - positionFamiliarity(a.p, pos) * a.attVal + (positionFamiliarity(b.p, pos) - positionFamiliarity(a.p, pos)) * 200)[0];
    if (cand) this.substitute(team.side, sp.p.id, cand.p.id);
  }

  /** IA del entrenador durante el partido. */
  private aiManage(team: SimTeam) {
    const m = this.minute;
    const diff = team.goals - this.teams[1 - team.side].goals;
    // entretiempo: si va perdiendo, un técnico atento busca contrarrestar al rival
    if (m === 45 && diff < 0 && this.rng.chance(team.input.adaptChance ?? 0)) {
      const ct = counterTactics(team.tactics, this.teams[1 - team.side].tactics, (n) => this.rng.int(0, n - 1));
      if (ct) this.setTactics(team.side, ct);
    }
    // un agotado sale cuanto antes (rinde poco y se puede lesionar)
    if (m % 5 === 0 && team.subsUsed < subsAllowed(team.input)) {
      const dead = this.onPitch(team.side).find((s) => s.cond < EXHAUSTED_COND && this.slotOf(team, s).pos !== 'GK');
      if (dead) this.autoReplace(team, dead);
    }
    if (m >= 58 && m % 5 === 0 && team.subsUsed < subsAllowed(team.input)) {
      const tired = this.onPitch(team.side)
        .filter((s) => this.slotOf(team, s).pos !== 'GK')
        .sort((a, b) => a.cond - b.cond)[0];
      if (tired && tired.cond < 72) this.autoReplace(team, tired);
    }
    if (m === 70 || m === 80) {
      const t = { ...team.tactics };
      if (diff < 0) t.mentality = Math.min(2, t.mentality + 1) as Tactics['mentality'];
      else if (diff > 0 && m === 80) t.mentality = Math.max(-1, t.mentality - 1) as Tactics['mentality'];
      if (t.mentality !== team.tactics.mentality) this.setTactics(team.side, t);
    }
  }

  // ------------------------------------------------------------------ fin

  /** Tanda de penales: patean los que están en cancha (los mejores definidores primero) contra el arquero rival. */
  private shootout() {
    this.push('shootout', 0);
    const takers = ([0, 1] as const).map((side) =>
      this.onPitch(side)
        .filter((sp) => !sp.sentOff)
        .sort((a, b) => b.p.skills.finishing + b.cond * 0.1 - (a.p.skills.finishing + a.cond * 0.1)),
    );
    const prob = (sp: SimPlayer) => {
      const gk = this.gk((1 - sp.side) as 0 | 1);
      const keeper = gk ? (gk.p.skills.reflexes + gk.p.skills.positioning) / 2 : 30;
      const nerve = 0.92 + 0.16 * (sp.p.morale / 100);
      return clamp((0.74 + (sp.p.skills.finishing - keeper) / 260 + (sp.cond - 60) / 700) * nerve, 0.5, 0.93);
    };
    const pens: [number, number] = [0, 0];
    const kick = (side: 0 | 1, n: number) => {
      const list = takers[side];
      const sp = list[n % Math.max(1, list.length)];
      if (!sp) return;
      const gk = this.gk((1 - side) as 0 | 1);
      const ok = this.rng.chance(prob(sp));
      if (ok) pens[side]++;
      this.events.push({ tick: this.tick, minute: 120, type: ok ? 'shootGoal' : 'shootMiss', side, playerId: sp.p.id, otherId: gk?.p.id, score: [pens[0], pens[1]] });
    };
    for (let i = 0; i < 5; i++) {
      kick(0, i);
      // después del remate local: al local le quedan 4-i y al visitante 5-i
      if (pens[0] > pens[1] + (5 - i) || pens[1] > pens[0] + (4 - i)) break;
      kick(1, i);
      const left = 4 - i;
      if (pens[0] > pens[1] + left || pens[1] > pens[0] + left) break;
    }
    for (let i = 5; pens[0] === pens[1] && i < 40; i++) {
      kick(0, i);
      kick(1, i);
    }
    this.pens = pens;
  }

  private finish() {
    this.finished = true;
    this.tick = this.endTick;
    this.push('fulltime', 0);
    const [h, a] = this.score;
    for (const team of this.teams) {
      const won = team.side === 0 ? h > a : a > h;
      const lost = team.side === 0 ? h < a : a < h;
      for (const sp of team.all) {
        if (sp.minutesIn < 0) continue;
        if (won) sp.rating += 0.3;
        if (lost) sp.rating -= 0.2;
        if (team.goals === 0) sp.rating -= 0.05;
        const conceded = this.teams[1 - team.side].goals;
        if (conceded === 0 && ['GK', 'DEF'].includes(positionLine(this.slotOf(team, sp).pos))) sp.rating += 0.4;
        sp.rating = clamp(Math.round(sp.rating * 10) / 10, 3, 10);
      }
    }
    const total = this.stats.possession[0] + this.stats.possession[1] || 1;
    this.stats.possession = [Math.round((this.stats.possession[0] / total) * 100), 0];
    this.stats.possession[1] = 100 - this.stats.possession[0];
    this.stats.xg = [Math.round(this.stats.xg[0] * 100) / 100, Math.round(this.stats.xg[1] * 100) / 100];
  }

  /** Resultado final con datos por jugador para actualizar la carrera. */
  result() {
    return {
      score: this.score,
      pens: this.pens,
      extraTime: this.extra,
      stats: this.stats,
      events: this.events,
      players: this.teams.flatMap((t) =>
        t.all
          .filter((sp) => sp.minutesIn >= 0)
          .map((sp) => ({
            id: sp.p.id,
            side: t.side,
            rating: sp.rating,
            goals: sp.goals,
            assists: sp.assists,
            condition: Math.round(sp.cond),
            yellow: sp.yellow,
            red: sp.sentOff,
            injured: sp.injured,
            minutes: (sp.minutesOut >= 0 ? sp.minutesOut : this.extra ? 120 : 90) - sp.minutesIn,
          })),
      ),
    };
  }
}

export type MatchResult = ReturnType<MatchSim['result']>;

export function playerLabel(sp: SimPlayer): string {
  return shortPlayerName(sp.p);
}
