/**
 * COPAS
 *  - Copa Élite (los 3 primeros de cada liga del mismo nivel): 8 grupos de 4, pasan 2,
 *    el 3º baja a la Copa Continental. Octavos, cuartos y semis de ida y vuelta,
 *    final y 3er puesto a partido único.
 *  - Copa Continental (4º a 6º): 8 grupos de 4. Los 1º van a octavos; los 2º juegan
 *    un repechaje de ida y vuelta contra los 3º de la Élite. Final a partido único.
 *  - Copa Nacional (1º a 6º): 32 equipos, eliminación directa de ida y vuelta, final única.
 *
 * Las clasificaciones se ganan en la liga y valen para la temporada siguiente.
 * Los rivales de otras ligas son clubes "livianos" (ver clubs.ts). Los partidos
 * entre clubes de la IA se resuelven con un modelo rápido según la calidad;
 * los del jugador se juegan con el motor completo.
 */
import { addNews, baseQualityForLevel, DAY, HOUR, type GameState } from './career';
import { clubInfo, clubQuality, clubSquad, type ExtClub } from './clubs';
import { initialsOf, randomIdentity } from './design';
import { changeMood, record } from './finance';
import { bump } from './achievements';
import { awardTopScorer, clubCompEntries, quickScorers } from './scorers';
import { CLUB_COLORS, randomClubName, shortName } from './names';
import { Rng } from './rng';
import { CUP_DAYS, cupHour } from './schedule';
import { defaultTactics } from './tactics';
import type { CompId, CupStage, Fixture } from './types';

export type CupId = Exclude<CompId, 'league'>;

/** Todas las copas se juegan desde esta división (en la División 1 no hay copas). */
export const CUP_UNLOCK_LEVEL = 2;

export function cupsUnlocked(level: number): boolean {
  return level >= CUP_UNLOCK_LEVEL;
}
export const CUP_IDS: CupId[] = ['elite', 'continental', 'national', 'promo', 'super'];

export interface CupGroup {
  name: string;
  clubIds: string[];
}

export interface CupTie {
  id: string;
  stage: CupStage;
  /** local en la ida */
  a: string;
  b: string;
  legs: 1 | 2;
  winner?: string;
  pens?: [number, number];
}

export interface Cup {
  id: CupId;
  season: number;
  level: number;
  groups: CupGroup[];
  ties: CupTie[];
  stage: CupStage | 'done';
  champion?: string;
  runnerUp?: string;
  /** ¿El jugador participa (o participó) en esta copa? */
  humanIn: boolean;
  /** fase en la que quedó eliminado el jugador */
  humanOut?: CupStage;
  /** Continental: ganadores de grupo que esperan en octavos */
  seeded?: string[];
}

export interface Qualification {
  elite: boolean;
  continental: boolean;
  national: boolean;
}

// ------------------------------------------------------------------ premios

/**
 * Premios (por nivel 1; se multiplican por el nivel de la división).
 * Proporciones inspiradas en las copas reales: la Élite reparte mucho más que la
 * Continental, y cada ronda superada vale más que la anterior.
 */
export const CUP_PRIZES: Record<CupId, { participation: number; win: number; draw: number; reach: Partial<Record<CupStage, number>>; champion: number }> = {
  elite: { participation: 300_000, win: 60_000, draw: 20_000, reach: { r16: 150_000, qf: 200_000, sf: 250_000, final: 300_000, third: 0 }, champion: 500_000 },
  continental: { participation: 120_000, win: 30_000, draw: 10_000, reach: { playoff: 40_000, r16: 80_000, qf: 110_000, sf: 140_000, final: 180_000 }, champion: 280_000 },
  national: { participation: 50_000, win: 0, draw: 0, reach: { r16: 35_000, qf: 60_000, sf: 100_000, final: 150_000 }, champion: 230_000 },
  promo: { participation: 30_000, win: 0, draw: 0, reach: { qf: 45_000, sf: 70_000, final: 110_000 }, champion: 180_000 },
  super: { participation: 150_000, win: 0, draw: 0, reach: {}, champion: 400_000 },
};

/** Multiplicador de taquilla por fase (más interés, más gente y entradas más caras). */
export const STAGE_GATE: Record<CupStage, number> = { groups: 1.4, playoff: 1.4, r32: 1.2, r16: 1.6, qf: 1.9, sf: 2.3, third: 1.5, final: 3 };

// ------------------------------------------------------------------ helpers

const GROUP_NAMES = 'ABCDEFGH'.split('');

function rngOf(s: GameState) {
  return new Rng(s.rngState);
}
function saveRng(s: GameState, r: Rng) {
  s.rngState = r.getState();
}

export function fixtureDay(f: Fixture): number {
  return f.day ?? f.round;
}

function pay(s: GameState, cup: Cup, amount: number, reason: string) {
  if (amount <= 0) return;
  const money = Math.round(amount * cup.level);
  record(s, 'prize', money);
  if (reason === 'champion') changeMood(s, cup.id === 'elite' ? 20 : 12);
  addNews(s, 'cupPrize', { cup: cup.id, reason, money });
}

function makeExt(s: GameState, rng: Rng, quality: number, origin: string, used: Set<string>): ExtClub {
  const name = randomClubName(rng, used);
  const colors = rng.pick(CLUB_COLORS);
  const identity = randomIdentity(rng, colors, initialsOf(name));
  const tactics = defaultTactics(rng.pick(['4-4-2', '4-3-3', '4-2-3-1', '3-5-2', '4-1-4-1', '5-3-2', '4-4-1-1', '4-3-1-2', '3-4-2-1']));
  tactics.mentality = rng.pick([-1, 0, 0, 1]) as typeof tactics.mentality;
  tactics.pressing = rng.pick([0, 1, 1, 2]) as 0 | 1 | 2;
  tactics.passing = rng.pick(['short', 'mixed', 'long']);
  tactics.focus = rng.pick(['center', 'mixed', 'wings']);
  tactics.defWidth = rng.pick([0, 1, 1, 2]) as 0 | 1 | 2;
  tactics.counterAttack = rng.chance(0.3);
  const id = `x${s.season}_${rng.int(0, 1e9).toString(36)}`;
  const e: ExtClub = {
    id, name, short: shortName(name), colors: { primary: colors[0], secondary: colors[1] }, ...identity,
    quality: Math.round(quality * 10) / 10, seed: rng.int(1, 2 ** 31), tactics, origin,
  };
  s.ext[id] = e;
  return e;
}

function addFixture(s: GameState, cup: Cup, stage: CupStage, day: number, home: string, away: string, extra: Partial<Fixture> = {}) {
  const f: Fixture = {
    id: `s${s.season}${cup.id}${stage}${day}_${home.slice(-5)}_${away.slice(-5)}`,
    round: day,
    day,
    comp: cup.id,
    stage,
    homeId: home,
    awayId: away,
    scheduledAt: s.seasonStart + day * DAY + cupHour(cup.id, s.matchHour) * HOUR,
    ...extra,
  };
  s.fixtures.push(f);
  return f;
}

/** Fixtures de una fase de grupos (todos contra todos, una vuelta: 3 fechas). */
function scheduleGroups(s: GameState, cup: Cup, rng: Rng) {
  const days = CUP_DAYS[cup.id].groups!;
  const pairs = [[[0, 1], [2, 3]], [[0, 2], [1, 3]], [[0, 3], [1, 2]]];
  for (const g of cup.groups) {
    pairs.forEach((md, i) => {
      for (const [x, y] of md) {
        const [h, a] = rng.chance(0.5) ? [g.clubIds[x], g.clubIds[y]] : [g.clubIds[y], g.clubIds[x]];
        addFixture(s, cup, 'groups', days[i], h, a, { group: g.name });
      }
    });
  }
}

/** Crea una llave y sus partidos (ida y vuelta, o partido único). */
function addTie(s: GameState, cup: Cup, stage: CupStage, a: string, b: string) {
  const days = CUP_DAYS[cup.id][stage]!;
  const legs: 1 | 2 = days.length === 2 && stage !== 'third' ? 2 : 1;
  const tie: CupTie = { id: `${cup.id}-${stage}-${cup.ties.length}`, stage, a, b, legs };
  cup.ties.push(tie);
  addFixture(s, cup, stage, days[0], a, b, { tieId: tie.id, leg: 1 });
  if (legs === 2) addFixture(s, cup, stage, days[1], b, a, { tieId: tie.id, leg: 2 });
  return tie;
}

// ------------------------------------------------------------------ creación

/**
 * Arma las tres copas de la temporada. El jugador entra en las que se clasificó
 * la temporada anterior; los demás lugares los ocupan clubes de otras ligas.
 */
export function createCups(s: GameState) {
  const rng = rngOf(s);
  s.ext = {};
  s.cups = {};
  const q = s.qualified ?? { elite: false, continental: false, national: false };
  const base = baseQualityForLevel(s.leagueLevel);
  const used = new Set<string>(Object.values(s.clubs).map((c) => c.name));
  const zone = () => rng.pick('BCDEFGHJKLMN'.split(''));
  const div = s.leagueLevel;

  const field = (cupId: CupId, humanIn: boolean, qBonus: number, posFrom: number, posTo: number): string[] => {
    const ids: string[] = humanIn ? [s.humanClubId] : [];
    while (ids.length < 32) {
      const e = makeExt(s, rng, base + qBonus + rng.gauss() * 2.5, `${div}|${zone()}|${rng.int(posFrom, posTo)}`, used);
      ids.push(e.id);
    }
    const cup: Cup = { id: cupId, season: s.season, level: div, groups: [], ties: [], stage: cupId === 'national' ? 'r32' : 'groups', humanIn };
    s.cups![cupId] = cup;
    if (humanIn) pay(s, cup, CUP_PRIZES[cupId].participation, 'participation');
    return rng.shuffle(ids);
  };

  // en la División 1 se juega la Copa de Ascenso; el resto se desbloquea al ascender
  if (!cupsUnlocked(div)) {
    saveRng(s, rng);
    createPromoCup(s);
    return;
  }
  for (const id of ['elite', 'continental'] as const) {
    const ids = field(id, id === 'elite' ? q.elite : q.continental, id === 'elite' ? 3 : 1, id === 'elite' ? 1 : 4, id === 'elite' ? 3 : 6);
    const cup = s.cups![id]!;
    cup.groups = GROUP_NAMES.map((name, i) => ({ name, clubIds: ids.slice(i * 4, i * 4 + 4) }));
    scheduleGroups(s, cup, rng);
  }
  const nat = field('national', q.national, 0, 1, 6);
  const cup = s.cups!.national!;
  for (let i = 0; i < 32; i += 2) addTie(s, cup, 'r32', nat[i], nat[i + 1]);
  saveRng(s, rng);
}

/**
 * COPA DE ASCENSO (sólo División 1): 16 equipos (los 14 de tu liga y 2 de otra zona),
 * octavos, cuartos y semis de ida y vuelta, y final única. Todos la juegan.
 */
export function createPromoCup(s: GameState) {
  if (!s.cups) s.cups = {};
  if (!s.ext) s.ext = {};
  const rng = rngOf(s);
  const used = new Set<string>(Object.values(s.clubs).map((c) => c.name));
  const ids = Object.keys(s.clubs);
  const base = baseQualityForLevel(1);
  while (ids.length < 16) ids.push(makeExt(s, rng, base + rng.gauss() * 3, `1|${rng.pick('BCDEFG'.split(''))}|${rng.int(1, 8)}`, used).id);
  const cup: Cup = { id: 'promo', season: s.season, level: 1, groups: [], ties: [], stage: 'r16', humanIn: true };
  s.cups.promo = cup;
  rng.shuffle(ids);
  for (let i = 0; i < 16; i += 2) addTie(s, cup, 'r16', ids[i], ids[i + 1]);
  saveRng(s, rng);
  pay(s, cup, CUP_PRIZES.promo.participation, 'participation');
}

/** Intercambia dos clubes en las copas (al ubicar a quien se une a mitad de temporada). */
export function swapClubInCups(s: GameState, a: string, b: string) {
  const sw = (id: string) => (id === a ? b : id === b ? a : id);
  for (const cup of Object.values(s.cups ?? {})) {
    if (!cup) continue;
    for (const tie of cup.ties) {
      tie.a = sw(tie.a);
      tie.b = sw(tie.b);
      if (tie.winner) tie.winner = sw(tie.winner);
    }
    for (const g of cup.groups) g.clubIds = g.clubIds.map(sw);
    if (cup.seeded) cup.seeded = cup.seeded.map(sw);
    if (cup.champion) cup.champion = sw(cup.champion);
    if (cup.runnerUp) cup.runnerUp = sw(cup.runnerUp);
    // ¿quedó eliminado el jugador?
    const human = s.humanClubId;
    const lost = cup.ties.find((x) => x.winner && (x.a === human || x.b === human) && x.winner !== human && x.stage !== 'third');
    cup.humanOut = lost?.stage;
  }
}

// ------------------------------------------------------------------ resultados

export interface GroupRow {
  clubId: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  points: number;
}

export function groupTable(s: GameState, cup: Cup, group: CupGroup): GroupRow[] {
  const rows = new Map(group.clubIds.map((id) => [id, { clubId: id, played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, points: 0 }]));
  for (const f of s.fixtures) {
    if (f.comp !== cup.id || f.group !== group.name || !f.result) continue;
    const h = rows.get(f.homeId)!;
    const a = rows.get(f.awayId)!;
    const { homeGoals: hg, awayGoals: ag } = f.result;
    h.played++;
    a.played++;
    h.gf += hg;
    h.ga += ag;
    a.gf += ag;
    a.ga += hg;
    if (hg > ag) {
      h.won++;
      a.lost++;
      h.points += 3;
    } else if (hg < ag) {
      a.won++;
      h.lost++;
      a.points += 3;
    } else {
      h.drawn++;
      a.drawn++;
      h.points++;
      a.points++;
    }
  }
  return [...rows.values()].sort((x, y) => y.points - x.points || y.gf - y.ga - (x.gf - x.ga) || y.gf - x.gf || x.clubId.localeCompare(y.clubId));
}

/** Resultado rápido para partidos entre clubes de la IA (modelo de Poisson según calidad). */
export function quickResult(s: GameState, f: Fixture, rng: Rng): [number, number] {
  const qh = clubQuality(s, f.homeId) + (f.stage === 'final' ? 0 : 1.5);
  const qa = clubQuality(s, f.awayId);
  const lh = 1.35 * Math.exp((qh - qa) / 14);
  const la = 1.35 * Math.exp((qa - qh) / 14);
  return [poisson(rng, lh), poisson(rng, la)];
}

function poisson(rng: Rng, l: number): number {
  const L = Math.exp(-l);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= rng.next();
  } while (p > L && k < 12);
  return k - 1;
}

/**
 * ¿Este partido define una llave? (final o partido de vuelta). Devuelve los goles que cada
 * equipo trae de la ida: si al final el global está empatado, hay alargue y penales.
 */
export function knockoutInfo(s: GameState, f: Fixture): { carry: [number, number] } | undefined {
  if (!f.tieId || !f.comp || f.comp === 'league') return undefined;
  const tie = s.cups?.[f.comp]?.ties.find((t) => t.id === f.tieId);
  if (!tie) return undefined;
  if (tie.legs === 2 && f.leg !== 2) return undefined;
  const carry: [number, number] = [0, 0];
  for (const x of s.fixtures) {
    if (x.tieId !== f.tieId || x === f || !x.result) continue;
    carry[0] += x.homeId === f.homeId ? x.result.homeGoals : x.result.awayGoals;
    carry[1] += x.homeId === f.awayId ? x.result.homeGoals : x.result.awayGoals;
  }
  return { carry };
}

/** Alargue rápido (partidos de la IA): 30 minutos más con un tercio de los goles esperados. */
export function quickExtraTime(s: GameState, f: Fixture, rng: Rng): [number, number] {
  const qh = clubQuality(s, f.homeId);
  const qa = clubQuality(s, f.awayId);
  return [poisson(rng, 0.42 * Math.exp((qh - qa) / 14)), poisson(rng, 0.42 * Math.exp((qa - qh) / 14))];
}

/** Tanda de penales (5 cada uno y muerte súbita). */
export function shootout(rng: Rng, qa: number, qb: number): [number, number] {
  const pa = Math.min(0.9, Math.max(0.6, 0.75 + (qa - 60) / 400));
  const pb = Math.min(0.9, Math.max(0.6, 0.75 + (qb - 60) / 400));
  let a = 0;
  let b = 0;
  for (let i = 0; i < 5; i++) {
    if (rng.chance(pa)) a++;
    if (rng.chance(pb)) b++;
    if (a > b + (4 - i) || b > a + (4 - i)) break;
  }
  while (a === b) {
    const ka = rng.chance(pa);
    const kb = rng.chance(pb);
    a += ka ? 1 : 0;
    b += kb ? 1 : 0;
  }
  return [a, b];
}

/**
 * Después de un resultado de copa: premios por partido, cierre de llaves
 * (global y penales) y avance de fase con su sorteo.
 */
export function afterCupResult(s: GameState, f: Fixture) {
  if (!f.comp || f.comp === 'league' || !s.cups) return;
  const cup = s.cups[f.comp];
  if (!cup || !f.result) return;
  const human = s.humanClubId;
  const r = f.result;

  // premio por partido ganado/empatado en la fase de grupos
  if (f.stage === 'groups' && (f.homeId === human || f.awayId === human)) {
    const mine = f.homeId === human ? r.homeGoals : r.awayGoals;
    const theirs = f.homeId === human ? r.awayGoals : r.homeGoals;
    if (mine > theirs) pay(s, cup, CUP_PRIZES[cup.id].win, 'win');
    else if (mine === theirs) pay(s, cup, CUP_PRIZES[cup.id].draw, 'draw');
  }

  if (f.tieId) closeTie(s, cup, f);
  advance(s);
}

function closeTie(s: GameState, cup: Cup, f: Fixture) {
  const tie = cup.ties.find((t) => t.id === f.tieId);
  if (!tie || tie.winner) return;
  const legs = s.fixtures.filter((x) => x.tieId === tie.id);
  if (legs.length < tie.legs || legs.some((x) => !x.result)) return;
  let ga = 0;
  let gb = 0;
  for (const x of legs) {
    ga += x.homeId === tie.a ? x.result!.homeGoals : x.result!.awayGoals;
    gb += x.homeId === tie.b ? x.result!.homeGoals : x.result!.awayGoals;
  }
  if (ga !== gb) tie.winner = ga > gb ? tie.a : tie.b;
  else {
    // global empatado: penales (en el último partido de la llave)
    // (si el partido se jugó con el motor completo, la tanda ya se pateó en vivo)
    const rng = rngOf(s);
    const last = legs[legs.length - 1];
    const [ph, pa] = last.result!.pens ?? shootout(rng, clubQuality(s, last.homeId), clubQuality(s, last.awayId));
    last.result!.pens = [ph, pa];
    tie.pens = last.homeId === tie.a ? [ph, pa] : [pa, ph];
    tie.winner = tie.pens[0] > tie.pens[1] ? tie.a : tie.b;
    saveRng(s, rng);
  }
  const human = s.humanClubId;
  if (tie.a === human || tie.b === human) {
    const won = tie.winner === human;
    const opp = clubInfo(s, tie.a === human ? tie.b : tie.a).name;
    addNews(s, won ? 'tieWon' : 'tieLost', { cup: cup.id, stage: tie.stage, opp, pens: tie.pens ? `${Math.max(...tie.pens)}-${Math.min(...tie.pens)}` : '' });
    if (!won && tie.stage !== 'third') cup.humanOut = tie.stage;
  }
}

/** Avanza las copas cuyas fases terminaron (sorteos de la ronda siguiente). */
export function advance(s: GameState) {
  if (!s.cups) return;
  const rng = rngOf(s);
  const elite = s.cups.elite;
  const cont = s.cups.continental;

  // fin de grupos (Élite y Continental terminan el mismo día)
  const groupsDone = (c?: Cup) => !!c && c.stage === 'groups' && !s.fixtures.some((f) => f.comp === c.id && f.stage === 'groups' && !f.result);
  if (elite && cont && groupsDone(elite) && groupsDone(cont)) {
    const eTables = elite.groups.map((g) => groupTable(s, elite, g));
    const cTables = cont.groups.map((g) => groupTable(s, cont, g));
    const human = s.humanClubId;
    // Élite: 1º vs 2º de otro grupo en octavos
    const eWinners = eTables.map((t) => t[0].clubId);
    const eRunners = eTables.map((t) => t[1].clubId);
    const eThirds = eTables.map((t) => t[2].clubId);
    drawCross(s, elite, 'r16', eWinners, eRunners, rng);
    elite.stage = 'r16';
    if (elite.humanIn) {
      const pos = eTables.findIndex((t) => t.some((r) => r.clubId === human));
      const place = eTables[pos]?.findIndex((r) => r.clubId === human) ?? -1;
      if (place >= 2) elite.humanOut = 'groups';
      if (place === 2) {
        cont.humanIn = true;
        addNews(s, 'toContinental', {});
      } else if (place <= 1) pay(s, elite, CUP_PRIZES.elite.reach.r16 ?? 0, 'r16');
    }
    // Continental: los 1º a octavos; los 2º juegan repechaje contra los 3º de la Élite
    const cWinners = cTables.map((t) => t[0].clubId);
    const cRunners = cTables.map((t) => t[1].clubId);
    cont.seeded = cWinners;
    drawCross(s, cont, 'playoff', cRunners, eThirds, rng);
    cont.stage = 'playoff';
    if (cont.humanIn && cTables.some((t) => t.slice(2).some((r) => r.clubId === human))) cont.humanOut = 'groups';
    if (cont.humanIn && cWinners.includes(human)) pay(s, cont, CUP_PRIZES.continental.reach.r16 ?? 0, 'r16');
    if (cont.humanIn && cRunners.includes(human)) pay(s, cont, CUP_PRIZES.continental.reach.playoff ?? 0, 'playoff');
  }

  for (const cup of Object.values(s.cups)) {
    if (!cup || cup.stage === 'done' || cup.stage === 'groups') continue;
    const current = cup.ties.filter((t) => t.stage === cup.stage);
    if (!current.length || current.some((t) => !t.winner)) continue;
    // ¿la final (y el 3er puesto) terminaron?
    if (cup.stage === 'final') {
      const final = current[0];
      if (cup.id === 'elite' && cup.ties.some((t) => t.stage === 'third' && !t.winner)) continue;
      cup.champion = final.winner;
      cup.runnerUp = final.winner === final.a ? final.b : final.a;
      cup.stage = 'done';
      if (cup.id !== 'super') awardTopScorer(s, cup.id, clubCompEntries(s, cup.id));
      if (cup.champion === s.humanClubId) {
        bump(s, 'cupsWon');
        bump(s, cup.id === 'elite' ? 'eliteWon' : cup.id === 'continental' ? 'continentalWon' : cup.id === 'national' ? 'nationalWon' : cup.id === 'promo' ? 'promoWon' : 'superWon');
        pay(s, cup, CUP_PRIZES[cup.id].champion, 'champion');
        addNews(s, 'cupChampion', { cup: cup.id });
      }
      continue;
    }
    const winners = current.map((t) => t.winner!);
    let next: CupStage;
    if (cup.stage === 'playoff') {
      next = 'r16';
      const seeded = cup.seeded ?? [];
      drawCross(s, cup, 'r16', seeded, winners, rng);
    } else {
      next = cup.stage === 'r32' ? 'r16' : cup.stage === 'r16' ? 'qf' : cup.stage === 'qf' ? 'sf' : 'final';
      const drawn = rng.shuffle([...winners]);
      // cuadro fijo en todas las copas (se ven como llave, con el camino hasta la final): los
      // ganadores de cada par se cruzan. En la Élite y la Continental el sorteo es sólo el de
      // octavos (al terminar los grupos o el repechaje). El sorteo de abajo se hace igual para
      // no cambiar la secuencia del azar.
      void drawn;
      const pool = winners;
      for (let i = 0; i < pool.length; i += 2) addTie(s, cup, next, pool[i], pool[i + 1]);
      if (next === 'final' && cup.id === 'elite') {
        const losers = current.map((t) => (t.winner === t.a ? t.b : t.a));
        addTie(s, cup, 'third', losers[0], losers[1]);
      }
    }
    cup.stage = next;
    if (winners.includes(s.humanClubId)) pay(s, cup, CUP_PRIZES[cup.id].reach[next] ?? 0, next);
  }
  saveRng(s, rng);
  createSuperCup(s);
}

/**
 * SUPERCOPA DE CAMPEONES: cuando ya se conocen el campeón de la Élite y el de la Continental,
 * se enfrentan en un solo partido el último día de la temporada (con alargue y penales).
 */
function createSuperCup(s: GameState) {
  const elite = s.cups?.elite;
  const cont = s.cups?.continental;
  if (!s.cups || s.cups.super || !elite?.champion || !cont?.champion) return;
  const human = s.humanClubId;
  const cup: Cup = {
    id: 'super', season: s.season, level: elite.level, groups: [], ties: [], stage: 'final',
    humanIn: elite.champion === human || cont.champion === human,
  };
  s.cups.super = cup;
  addTie(s, cup, 'final', elite.champion, cont.champion);
  if (cup.humanIn) {
    pay(s, cup, CUP_PRIZES.super.participation, 'participation');
    addNews(s, 'superCupYou', {});
  } else addNews(s, 'superCupSet', { a: clubInfo(s, elite.champion).name, b: clubInfo(s, cont.champion).name });
}

/** Sorteo cruzado: cada club de `a` contra uno de `b` (evitando el mismo grupo si se puede). */
function drawCross(s: GameState, cup: Cup, stage: CupStage, a: string[], b: string[], rng: Rng) {
  const pool = rng.shuffle([...b]);
  const groupOf = (id: string) => cup.groups.find((g) => g.clubIds.includes(id))?.name;
  for (const x of rng.shuffle([...a])) {
    let j = pool.findIndex((y) => groupOf(y) !== groupOf(x) || !groupOf(x));
    if (j < 0) j = 0;
    const [y] = pool.splice(j, 1);
    // en la ida es local el "peor" (2º o el que viene del repechaje): la vuelta, en casa del mejor
    addTie(s, cup, stage, y, x);
  }
}

/** Juega (modelo rápido) los partidos de copa entre clubes de la IA de un día. */
export function playAiCupFixtures(s: GameState, day: number, only?: (f: Fixture) => boolean) {
  const human = s.humanClubId;
  const rng = rngOf(s);
  const list = s.fixtures.filter((f) => f.comp && f.comp !== 'league' && fixtureDay(f) === day && !f.result && f.homeId !== human && f.awayId !== human && (!only || only(f)));
  for (const f of list) quickPlay(s, f, rng);
  saveRng(s, rng);
  for (const f of list) afterCupResult(s, f);
}

/**
 * Resultado rápido de un partido (sin el motor completo): goles, alargue si define una llave y
 * goleadores. Para los partidos de la IA y para ponerse al día al sumarse a mitad de temporada.
 */
export function quickPlay(s: GameState, f: Fixture, rng: Rng) {
  {
    let [hg, ag] = quickResult(s, f, rng);
    // llave empatada en el partido que la define: alargue
    const ko = knockoutInfo(s, f);
    let et = false;
    if (ko && hg + ko.carry[0] === ag + ko.carry[1]) {
      const [eh, ea] = quickExtraTime(s, f, rng);
      hg += eh;
      ag += ea;
      et = true;
    }
    const scorers = [
      ...quickScorers(rng, clubSquad(s, f.homeId), hg).map((x) => ({ ...x, clubId: f.homeId })),
      ...quickScorers(rng, clubSquad(s, f.awayId), ag).map((x) => ({ ...x, clubId: f.awayId })),
    ].map((x) => (s.players[x.playerId] ? { clubId: x.clubId, playerId: x.playerId, minute: x.minute } : x));
    f.result = { homeGoals: hg, awayGoals: ag, scorers, ...(et ? { et: true } : {}) };
  }
}

// ------------------------------------------------------------------ clasificación

/** Clasificación para la temporada siguiente según el puesto final en la liga. */
/**
 * Clasificación para la temporada siguiente según el puesto final en la liga.
 * Vale también desde la División 1: los 6 que ascienden juegan las copas en la División 2
 * (1º-3º Élite, 4º-6º Continental, y todos la Nacional). Las copas sólo se juegan
 * si la temporada siguiente estás en la División 2 o superior.
 */
export function qualificationFor(position: number): Qualification {
  return { elite: position <= 3, continental: position >= 4 && position <= 6, national: position <= 6 };
}

/** Partidas viejas: en la División 1 se quitan las copas (bloqueadas) si el jugador no estaba. */
export function enforceCupLocks(s: GameState) {
  if (!s.cups || cupsUnlocked(s.leagueLevel)) return;
  for (const id of ['elite', 'continental', 'national'] as const) {
    if (!s.cups[id] || s.cups[id]!.humanIn) continue;
    delete s.cups[id];
    s.fixtures = s.fixtures.filter((f) => f.comp !== id);
  }
}

const KO_ORDER: CupStage[] = ['playoff', 'r32', 'r16', 'qf', 'sf', 'third', 'final'];

/**
 * Anula partidos de copa (de eliminación) que se jugaron antes de hora: la llave vuelve a quedar
 * abierta y se quitan las rondas siguientes que ya se habían sorteado (sin partidos jugados).
 * Devuelve cuántos partidos se anularon.
 */
export function annulEarlyCupFixtures(s: GameState, bad: Fixture[]): number {
  let n = 0;
  const human = s.humanClubId;
  for (const f of bad) {
    const cup = f.comp && f.comp !== 'league' ? s.cups?.[f.comp] : undefined;
    // sólo eliminación directa (los grupos que ya terminaron no se desarman)
    if (!cup || !f.tieId || !f.result) continue;
    for (const sc of f.result.scorers) {
      const p = s.players[sc.playerId];
      if (p && p.stats.goals > 0) p.stats.goals--;
    }
    f.result = undefined;
    f.shownFrom = undefined;
    n++;
    const tie = cup.ties.find((t) => t.id === f.tieId);
    if (tie) {
      tie.winner = undefined;
      tie.pens = undefined;
      if (cup.humanOut === tie.stage && (tie.a === human || tie.b === human)) cup.humanOut = undefined;
    }
    if (cup.champion && f.stage === 'final') {
      cup.champion = undefined;
      cup.runnerUp = undefined;
    }
  }
  // en cada copa: la ronda vuelve a la más temprana con llaves abiertas; las siguientes (sin jugar) se quitan
  for (const cup of Object.values(s.cups ?? {})) {
    if (!cup) continue;
    const open = cup.ties.filter((t) => !t.winner).map((t) => KO_ORDER.indexOf(t.stage)).filter((i) => i >= 0);
    if (!open.length) continue;
    const first = Math.min(...open);
    const later = cup.ties.filter((t) => KO_ORDER.indexOf(t.stage) > first && t.stage !== 'third');
    const removable = later.filter((t) => !s.fixtures.some((x) => x.tieId === t.id && x.result));
    if (removable.length) {
      const ids = new Set(removable.map((t) => t.id));
      cup.ties = cup.ties.filter((t) => !ids.has(t.id));
      s.fixtures = s.fixtures.filter((x) => !x.tieId || !ids.has(x.tieId));
    }
    if (KO_ORDER.indexOf(cup.stage as CupStage) > first) cup.stage = KO_ORDER[first];
  }
  return n;
}
