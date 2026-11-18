import { intlHour } from './schedule';
/**
 * TORNEOS DE SELECCIONES
 *  - Copa del Mundo de Naciones (temporadas pares, desde la División 4): 32 selecciones,
 *    8 grupos de 4, octavos, cuartos, semis, 3er puesto y final (partido único).
 *  - Copas continentales (temporadas impares, desde la División 6): Europa (16: 4 grupos,
 *    cuartos, semis, final) y Sudamérica, Norte, Asia y África (8: 2 grupos, semis, final).
 *
 * Se juegan a las 23:00 en la última semana de la temporada. El día 20 se anuncian las
 * convocatorias: cada selección lleva a sus 23 mejores jugadores del nivel de tu división,
 * y tus jugadores compiten por un lugar. Vos no dirigís: mirás en vivo y das aliento.
 */
import { addNews, baseQualityForLevel, DAY, HOUR, humanClub, squadOf, type GameState } from './career';
import { changeMood, finance, record } from './finance';
import { bump } from './achievements';
import { awardTopScorer, intlEntries, quickScorers } from './scorers';
import { MatchSim, type MatchResult, type MatchTeamInput, OFFICIAL_SUBS } from './match';
import { randomName } from './names';
import { NATION_BY_CODE, NATION_LIST, WORLD_QUOTAS, type Confed } from './nations';
import { generatePlayer, overall, positionLine, type PosLine } from './player';
import { Rng } from './rng';
import { autoLineup, defaultTactics } from './tactics';
import type { ClubKits, CrestDesign, CupStage, KitPattern, Player, Position, Skill } from './types';

export type IntlId = 'world' | Confed;
export const WORLD_UNLOCK_LEVEL = 4;
export const CONTINENTAL_UNLOCK_LEVEL = 6;
/** (antes: todas las selecciones a las 23; ahora ver intlHour) */
export const INTL_HOUR = 23;
export const CALLUP_DAY = 20;
/**
 * Compensación al club por sus jugadores de selección (por nivel de división), como el
 * programa real que les paga a los clubes que forman o mantienen jugadores de selección.
 */
export const CLUB_COMP = {
  world: { callUp: 30_000, match: 4_000, champion: 200_000, runnerUp: 80_000, third: 40_000 },
  continental: { callUp: 15_000, match: 2_000, champion: 100_000, runnerUp: 40_000, third: 0 },
};

function comp(s: GameState) {
  return CLUB_COMP[s.intl?.kind === 'world' ? 'world' : 'continental'];
}

export const SQUAD_QUOTAS: Record<Exclude<PosLine, never>, number> = { GK: 3, DEF: 8, MID: 7, ATT: 5 };

export interface IntlTeam {
  code: string;
  quality: number;
  seed: number;
}

export interface IntlTie {
  id: string;
  stage: CupStage;
  a: string;
  b: string;
  winner?: string;
  pens?: [number, number];
}

export interface IntlTournament {
  id: IntlId;
  teams: string[];
  groups: { name: string; codes: string[] }[];
  ties: IntlTie[];
  stage: CupStage | 'done';
  champion?: string;
  runnerUp?: string;
}

export interface IntlFixture {
  id: string;
  tid: IntlId;
  stage: CupStage;
  group?: string;
  day: number;
  scheduledAt: number;
  home: string;
  away: string;
  tieId?: string;
  result?: { homeGoals: number; awayGoals: number; pens?: [number, number]; et?: boolean; scorers?: { code: string; playerId: string; name: string; minute: number }[] };
}

export interface IntlState {
  season: number;
  kind: 'world' | 'continental';
  level: number;
  teams: Record<string, IntlTeam>;
  tournaments: IntlTournament[];
  fixtures: IntlFixture[];
  announced: boolean;
  /** jugadores tuyos convocados, por selección */
  called: Record<string, string[]>;
  /** partido que se está mirando en vivo */
  liveId?: string;
}

const SCHEDULE: Record<'world' | 'big' | 'small', Partial<Record<CupStage, number[]>>> = {
  world: { groups: [21, 22, 23], r16: [24], qf: [25], sf: [26], third: [27], final: [27] },
  big: { groups: [22, 23, 24], qf: [25], sf: [26], final: [27] },
  small: { groups: [22, 23, 24], sf: [26], final: [27] },
};

function formatOf(t: IntlTournament): 'world' | 'big' | 'small' {
  return t.id === 'world' ? 'world' : t.teams.length >= 16 ? 'big' : 'small';
}

/** ¿Qué torneo de selecciones corresponde a esta temporada y división? */
export function intlKindFor(season: number, level: number): 'world' | 'continental' | null {
  if (season % 2 === 0) return level >= WORLD_UNLOCK_LEVEL ? 'world' : null;
  return level >= CONTINENTAL_UNLOCK_LEVEL ? 'continental' : null;
}

export function nationQuality(level: number, code: string): number {
  const st = NATION_BY_CODE.get(code)?.strength ?? 0.8;
  return baseQualityForLevel(level) + 2 + 16 * (st - 0.85);
}

// ------------------------------------------------------------------ creación

export function createIntl(s: GameState) {
  const kind = intlKindFor(s.season, s.leagueLevel);
  if (!kind) {
    s.intl = undefined;
    return;
  }
  const rng = new Rng(s.rngState ^ 0x5eed1);
  const intl: IntlState = { season: s.season, kind, level: s.leagueLevel, teams: {}, tournaments: [], fixtures: [], announced: false, called: {} };
  const addTeam = (code: string) => {
    if (!intl.teams[code]) intl.teams[code] = { code, quality: nationQuality(s.leagueLevel, code) + rng.gauss() * 0.8, seed: rng.int(1, 2 ** 31) };
  };
  const byConfed = (c: Confed) => NATION_LIST.filter((n) => n.confed === c).sort((a, b) => b.strength - a.strength).map((n) => n.code);

  if (kind === 'world') {
    // cupos por confederación, con algo de azar entre los últimos lugares
    const teams: string[] = [];
    for (const [c, n] of Object.entries(WORLD_QUOTAS) as [Confed, number][]) {
      const list = byConfed(c);
      const sure = list.slice(0, Math.max(0, n - 2));
      const rest = rng.shuffle(list.slice(n - 2, n + 2)).slice(0, n - sure.length);
      teams.push(...sure, ...rest);
    }
    teams.forEach(addTeam);
    intl.tournaments.push(makeTournament(s, intl, 'world', teams, 8, rng));
  } else {
    for (const c of ['europe', 'samerica', 'north', 'asia', 'africa'] as Confed[]) {
      const list = byConfed(c);
      const teams = c === 'europe' ? list.slice(0, 16) : list.slice(0, 8);
      teams.forEach(addTeam);
      intl.tournaments.push(makeTournament(s, intl, c, teams, c === 'europe' ? 4 : 2, rng));
    }
  }
  s.intl = intl;
  addNews(s, kind === 'world' ? 'intlWorldSoon' : 'intlContSoon', {});
}

function makeTournament(s: GameState, intl: IntlState, id: IntlId, teams: string[], nGroups: number, rng: Rng): IntlTournament {
  // bombos por fuerza: cada grupo recibe una selección de cada bombo
  const sorted = [...teams].sort((a, b) => intl.teams[b].quality - intl.teams[a].quality);
  const pots: string[][] = [];
  for (let i = 0; i < 4; i++) pots.push(rng.shuffle(sorted.slice(i * nGroups, (i + 1) * nGroups)));
  const groups = Array.from({ length: nGroups }, (_, g) => ({ name: 'ABCDEFGH'[g], codes: pots.map((p) => p[g]) }));
  const t: IntlTournament = { id, teams, groups, ties: [], stage: 'groups' };
  const days = SCHEDULE[formatOf(t)].groups!;
  const pairs = [[[0, 1], [2, 3]], [[0, 2], [1, 3]], [[0, 3], [1, 2]]];
  for (const gr of groups) {
    pairs.forEach((md, i) => {
      for (const [x, y] of md) addFixture(s, intl, t, 'groups', days[i], gr.codes[x], gr.codes[y], { group: gr.name });
    });
  }
  return t;
}

function addFixture(s: GameState, intl: IntlState, t: IntlTournament, stage: CupStage, day: number, home: string, away: string, extra: Partial<IntlFixture> = {}) {
  const f: IntlFixture = {
    id: `i${s.season}${t.id}${stage}${day}${home}${away}`,
    tid: t.id,
    stage,
    day,
    scheduledAt: s.seasonStart + day * DAY + intlHour(s.matchHour) * HOUR,
    home,
    away,
    ...extra,
  };
  intl.fixtures.push(f);
  return f;
}

// ------------------------------------------------------------------ planteles y convocatorias

const LINE_POSITIONS: Record<PosLine, Position[]> = {
  GK: ['GK'],
  DEF: ['DC', 'DC', 'DL', 'DR'],
  MID: ['DM', 'MC', 'MC', 'ML', 'MR', 'AMC'],
  ATT: ['ST', 'ST', 'AML', 'AMR'],
};

const poolCache = new Map<string, Player[]>();

/** Plantel generado de una selección (los mejores de su país al nivel de la división). */
function generatedPool(team: IntlTeam): Player[] {
  const key = `${team.code}:${team.seed}`;
  let pool = poolCache.get(key);
  if (pool) return pool;
  const rng = new Rng(team.seed);
  pool = [];
  for (const line of ['GK', 'DEF', 'MID', 'ATT'] as PosLine[]) {
    for (let i = 0; i < SQUAD_QUOTAS[line]; i++) {
      const pos = LINE_POSITIONS[line][i % LINE_POSITIONS[line].length];
      const p = generatePlayer(rng, { position: pos, quality: team.quality - i * 0.6 + rng.gauss() * 1.5, age: rng.int(21, 33), idPrefix: `n${team.code}` });
      const nm = randomName(rng, team.code);
      p.firstName = nm.firstName;
      p.lastName = nm.lastName;
      p.nationality = team.code;
      p.shirt = 0;
      pool.push(p);
    }
  }
  poolCache.set(key, pool);
  return pool;
}

/** Elige los 23 convocados (3 ARQ, 8 DEF, 7 MED, 5 DEL) entre el plantel generado y tus jugadores. */
function selectSquad(s: GameState, team: IntlTeam): { squad: Player[]; humanIds: string[] } {
  const pool = generatedPool(team);
  const mine = squadOf(s, humanClub(s).id).filter((p) => p.nationality === team.code && p.injuryDays <= 0);
  const squad: Player[] = [];
  const humanIds: string[] = [];
  for (const line of ['GK', 'DEF', 'MID', 'ATT'] as PosLine[]) {
    const cands = [...pool.filter((p) => positionLine(p.position) === line), ...mine.filter((p) => positionLine(p.position) === line)];
    cands.sort((a, b) => overall(b) - overall(a));
    for (const p of cands.slice(0, SQUAD_QUOTAS[line])) {
      squad.push(p);
      if (mine.includes(p)) humanIds.push(p.id);
    }
  }
  // dorsales
  squad.forEach((p, i) => {
    if (!humanIds.includes(p.id)) p.shirt = i + 1;
  });
  return { squad, humanIds };
}

/** Plantel de una selección para un partido (con tus convocados reales). */
export function nationSquad(s: GameState, code: string): Player[] {
  const intl = s.intl!;
  const team = intl.teams[code];
  const pool = generatedPool(team);
  const humanIds = intl.called[code] ?? [];
  if (!humanIds.length) return pool;
  const humans = humanIds.map((id) => s.players[id]).filter(Boolean);
  // los convocados reemplazan a los peores generados de su misma línea
  const squad = [...pool];
  for (const h of humans) {
    const line = positionLine(h.position);
    const worst = squad.filter((p) => positionLine(p.position) === line && !humans.includes(p)).sort((a, b) => overall(a) - overall(b))[0];
    if (worst) squad.splice(squad.indexOf(worst), 1, h);
  }
  return squad;
}

/** El día 20 se anuncian las convocatorias. */
export function announceCallUps(s: GameState) {
  const intl = s.intl;
  if (!intl || intl.announced) return;
  intl.announced = true;
  for (const code of Object.keys(intl.teams)) {
    const { humanIds } = selectSquad(s, intl.teams[code]);
    if (!humanIds.length) continue;
    intl.called[code] = humanIds;
    for (const id of humanIds) {
      const p = s.players[id];
      p.morale = Math.min(100, p.morale + 10);
      addNews(s, 'calledUp', { player: `${p.firstName} ${p.lastName}`, nation: code });
    }
    bump(s, 'calledUp', humanIds.length);
    const pay = comp(s).callUp * humanIds.length * s.leagueLevel;
    record(s, 'intl', pay);
    addNews(s, 'intlComp', { nation: code, n: humanIds.length, money: pay });
  }
  if (!Object.keys(intl.called).length) addNews(s, 'noneCalled', {});
}

export function humanCalledFor(s: GameState, code: string): string[] {
  return s.intl?.called[code] ?? [];
}

// ------------------------------------------------------------------ identidad de las selecciones

const NATION_COLORS: Record<string, [string, string, KitPattern?]> = {
  AR: ['#75aadb', '#ffffff', 'vstripes'], BR: ['#fde047', '#16a34a'], UY: ['#5ba3dd', '#111827'], CO: ['#facc15', '#1d4ed8'],
  EC: ['#facc15', '#1e3a8a'], CL: ['#dc2626', '#1e3a8a'], PY: ['#dc2626', '#ffffff', 'vstripes'], PE: ['#ffffff', '#dc2626', 'sash'],
  VE: ['#7f1d1d', '#facc15'], BO: ['#16a34a', '#ffffff'], FR: ['#1e3a8a', '#ffffff'], ES: ['#b91c1c', '#facc15'], GB: ['#ffffff', '#1e3a8a'],
  DE: ['#ffffff', '#111827'], PT: ['#991b1b', '#16a34a'], IT: ['#1d4ed8', '#ffffff'], NL: ['#f97316', '#ffffff'], BE: ['#b91c1c', '#111827'],
  HR: ['#ffffff', '#dc2626', 'halves'], DK: ['#dc2626', '#ffffff'], CH: ['#dc2626', '#ffffff'], RS: ['#b91c1c', '#ffffff'], PL: ['#ffffff', '#dc2626'],
  AT: ['#dc2626', '#ffffff'], SE: ['#fde047', '#1d4ed8'], UA: ['#fde047', '#1d4ed8'], US: ['#ffffff', '#1e3a8a'], MX: ['#15803d', '#ffffff'],
  CA: ['#dc2626', '#ffffff'], CR: ['#dc2626', '#1e3a8a'], PA: ['#dc2626', '#ffffff'], JM: ['#fde047', '#16a34a'], HN: ['#ffffff', '#1d4ed8'],
  SV: ['#1d4ed8', '#ffffff'], JP: ['#1e3a8a', '#ffffff'], KR: ['#dc2626', '#111827'], IR: ['#ffffff', '#16a34a'], AU: ['#facc15', '#15803d'],
  SA: ['#ffffff', '#15803d'], QA: ['#7f1d1d', '#ffffff'], UZ: ['#ffffff', '#0ea5e9'], CN: ['#dc2626', '#facc15'], MA: ['#b91c1c', '#15803d'],
  SN: ['#ffffff', '#16a34a'], NG: ['#16a34a', '#ffffff'], EG: ['#dc2626', '#ffffff'], CI: ['#f97316', '#16a34a'], CM: ['#15803d', '#dc2626'],
  DZ: ['#ffffff', '#15803d'], GH: ['#ffffff', '#111827'], TN: ['#dc2626', '#ffffff'], ML: ['#facc15', '#16a34a'], ZA: ['#facc15', '#15803d'],
};

export function nationIdentity(code: string): { kits: ClubKits; crest: CrestDesign; colors: { primary: string; secondary: string } } {
  const [p, sec, pattern] = NATION_COLORS[code] ?? ['#475569', '#ffffff'];
  const light = (c: string) => ['#ffffff', '#fde047', '#facc15', '#75aadb', '#5ba3dd'].includes(c);
  const kits: ClubKits = {
    home: { pattern: pattern ?? 'plain', primary: p, secondary: sec, number: light(p) ? '#111827' : '#ffffff' },
    away: { pattern: 'plain', primary: sec, secondary: p, number: light(sec) ? '#111827' : '#ffffff' },
    gkHome: { pattern: 'plain', primary: '#111827', secondary: p, number: '#ffffff' },
    gkAway: { pattern: 'plain', primary: '#a3e635', secondary: '#111827', number: '#111827' },
  };
  return { kits, colors: { primary: p, secondary: sec }, crest: { shape: 'round', pattern: pattern === 'vstripes' ? 'stripes' : 'plain', symbol: 'star', primary: p, secondary: sec, initials: code } };
}

export function intlMatchInput(s: GameState, code: string, name: string): MatchTeamInput {
  const squad = nationSquad(s, code);
  const id = nationIdentity(code);
  return {
    clubId: `n:${code}`, name, short: code, colors: id.colors, squad, lineup: autoLineup(squad, defaultTactics('4-3-3')),
    aiControlled: true, kits: id.kits, crest: id.crest,
  };
}

// ------------------------------------------------------------------ resultados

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

function teamQuality(s: GameState, code: string): number {
  return s.intl!.teams[code].quality;
}

function shoot(rng: Rng): [number, number] {
  let a = 0;
  let b = 0;
  for (let i = 0; i < 5; i++) {
    if (rng.chance(0.76)) a++;
    if (rng.chance(0.76)) b++;
  }
  while (a === b) {
    a += rng.chance(0.76) ? 1 : 0;
    b += rng.chance(0.76) ? 1 : 0;
  }
  return [a, b];
}

export function involvesHuman(s: GameState, f: IntlFixture): boolean {
  return humanCalledFor(s, f.home).length > 0 || humanCalledFor(s, f.away).length > 0;
}

/** Crea el partido para simular o mirar en vivo. */
export function createIntlMatch(s: GameState, f: IntlFixture, nameOf: (code: string) => string = (c) => c): MatchSim {
  let h = 2166136261;
  for (const ch of `${f.id}:${s.season}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  // eliminación directa a partido único: si termina empatado, alargue y penales
  // oficial: 3 cambios
  const home = { ...intlMatchInput(s, f.home, nameOf(f.home)), maxSubs: OFFICIAL_SUBS };
  const away = { ...intlMatchInput(s, f.away, nameOf(f.away)), maxSubs: OFFICIAL_SUBS };
  return new MatchSim(home, away, h >>> 0, f.tieId ? { carry: [0, 0] } : undefined);
}

/** Aplica el resultado de un partido de selecciones (y sus efectos sobre tus convocados). */
export function applyIntlResult(s: GameState, f: IntlFixture, r?: MatchResult, names?: Record<string, string>) {
  const intl = s.intl!;
  const rng = new Rng(s.rngState ^ 0x1717);
  if (r) {
    f.result = {
      homeGoals: r.score[0],
      awayGoals: r.score[1],
      ...(r.pens ? { pens: r.pens } : {}),
      ...(r.extraTime ? { et: true } : {}),
      scorers: r.events
        .filter((e) => e.type === 'goal' || e.type === 'penaltyGoal')
        .map((e) => ({ code: e.side === 0 ? f.home : f.away, playerId: e.playerId!, name: names?.[e.playerId!] ?? '', minute: e.minute })),
    };
    const human = new Set(humanClub(s).playerIds);
    for (const pr of r.players) {
      if (!human.has(pr.id)) continue;
      const p = s.players[pr.id];
      p.condition = pr.condition;
      const won = pr.side === 0 ? r.score[0] > r.score[1] : r.score[1] > r.score[0];
      p.morale = Math.min(100, Math.max(5, p.morale + (won ? 6 : 2)));
      p.intl = { caps: (p.intl?.caps ?? 0) + 1, goals: (p.intl?.goals ?? 0) + pr.goals, honors: p.intl?.honors ?? [] };
      if (pr.injured) {
        p.injuryDays = Math.max(p.injuryDays, rng.int(2, 10));
        addNews(s, 'intlInjury', { player: `${p.firstName} ${p.lastName}`, days: p.injuryDays });
      }
      if (pr.minutes > 0) record(s, 'intl', comp(s).match * s.leagueLevel);
      if (pr.goals > 0) addNews(s, 'intlGoal', { player: `${p.firstName} ${p.lastName}`, n: pr.goals, nation: pr.side === 0 ? f.home : f.away });
    }
  } else {
    const qh = teamQuality(s, f.home);
    const qa = teamQuality(s, f.away);
    let hg = poisson(rng, 1.3 * Math.exp((qh - qa) / 10));
    let ag = poisson(rng, 1.3 * Math.exp((qa - qh) / 10));
    const et = !!f.tieId && hg === ag;
    if (et) {
      // alargue: 30 minutos más
      hg += poisson(rng, 0.42 * Math.exp((qh - qa) / 10));
      ag += poisson(rng, 0.42 * Math.exp((qa - qh) / 10));
    }
    const scorers = [
      ...quickScorers(rng, nationSquad(s, f.home), hg).map((x) => ({ ...x, code: f.home })),
      ...quickScorers(rng, nationSquad(s, f.away), ag).map((x) => ({ ...x, code: f.away })),
    ].sort((a, b) => a.minute - b.minute);
    f.result = { homeGoals: hg, awayGoals: ag, scorers, ...(et ? { et: true } : {}) };
    // tus convocados también suman sus goles en la ficha
    for (const sc of scorers) {
      const p = s.players[sc.playerId];
      if (p && humanClub(s).playerIds.includes(p.id)) p.intl = { caps: p.intl?.caps ?? 0, goals: (p.intl?.goals ?? 0) + 1, honors: p.intl?.honors ?? [] };
    }
  }
  if (f.tieId && f.result.homeGoals === f.result.awayGoals && !f.result.pens) f.result.pens = shoot(rng);
  s.rngState = rng.getState() ^ 0x1717;
  const t = intl.tournaments.find((x) => x.id === f.tid)!;
  if (f.tieId) {
    const tie = t.ties.find((x) => x.id === f.tieId)!;
    const hw = f.result.homeGoals > f.result.awayGoals || (f.result.pens && f.result.pens[0] > f.result.pens[1]);
    tie.winner = hw ? f.home : f.away;
    tie.pens = f.result.pens;
  }
  advanceIntl(s, t);
}

export interface IntlGroupRow {
  code: string;
  played: number;
  points: number;
  gf: number;
  ga: number;
}

export function intlGroupTable(s: GameState, t: IntlTournament, group: string): IntlGroupRow[] {
  const gr = t.groups.find((g) => g.name === group)!;
  const rows = new Map(gr.codes.map((c) => [c, { code: c, played: 0, points: 0, gf: 0, ga: 0 }]));
  for (const f of s.intl!.fixtures) {
    if (f.tid !== t.id || f.group !== group || !f.result) continue;
    const h = rows.get(f.home)!;
    const a = rows.get(f.away)!;
    h.played++;
    a.played++;
    h.gf += f.result.homeGoals;
    h.ga += f.result.awayGoals;
    a.gf += f.result.awayGoals;
    a.ga += f.result.homeGoals;
    if (f.result.homeGoals > f.result.awayGoals) h.points += 3;
    else if (f.result.homeGoals < f.result.awayGoals) a.points += 3;
    else {
      h.points++;
      a.points++;
    }
  }
  return [...rows.values()].sort((x, y) => y.points - x.points || y.gf - y.ga - (x.gf - x.ga) || y.gf - x.gf || x.code.localeCompare(y.code));
}

function addTie(s: GameState, t: IntlTournament, stage: CupStage, a: string, b: string) {
  const day = SCHEDULE[formatOf(t)][stage]![0];
  const tie: IntlTie = { id: `${t.id}-${stage}-${t.ties.length}`, stage, a, b };
  t.ties.push(tie);
  addFixture(s, s.intl!, t, stage, day, a, b, { tieId: tie.id });
}

function advanceIntl(s: GameState, t: IntlTournament) {
  const intl = s.intl!;
  if (t.stage === 'groups') {
    if (intl.fixtures.some((f) => f.tid === t.id && f.stage === 'groups' && !f.result)) return;
    const tables = t.groups.map((g) => intlGroupTable(s, t, g.name));
    const first = tables.map((x) => x[0].code);
    const second = tables.map((x) => x[1].code);
    const fmt = formatOf(t);
    const next: CupStage = fmt === 'world' ? 'r16' : fmt === 'big' ? 'qf' : 'sf';
    // cruces clásicos: 1A-2B, 1B-2A, 1C-2D, 1D-2C...
    for (let i = 0; i < first.length; i += 2) {
      addTie(s, t, next, first[i], second[i + 1]);
      addTie(s, t, next, first[i + 1], second[i]);
    }
    t.stage = next;
    notifyEliminated(s, t, tables.flatMap((x) => x.slice(2).map((r) => r.code)));
    return;
  }
  const current = t.ties.filter((x) => x.stage === t.stage);
  if (current.some((x) => !x.winner)) return;
  if (t.stage === 'final') {
    if (t.ties.some((x) => x.stage === 'third' && !x.winner)) return;
    const fin = current[0];
    t.champion = fin.winner;
    t.runnerUp = fin.winner === fin.a ? fin.b : fin.a;
    t.stage = 'done';
    crown(s, t);
    return;
  }
  if (t.stage === 'third') return;
  const winners = current.map((x) => x.winner!);
  const losers = current.map((x) => (x.winner === x.a ? x.b : x.a));
  notifyEliminated(s, t, losers);
  const next: CupStage = t.stage === 'r16' ? 'qf' : t.stage === 'qf' ? 'sf' : 'final';
  for (let i = 0; i < winners.length; i += 2) addTie(s, t, next, winners[i], winners[i + 1]);
  if (next === 'final' && t.id === 'world') addTie(s, t, 'third', losers[0], losers[1]);
  t.stage = next;
}

function notifyEliminated(s: GameState, t: IntlTournament, codes: string[]) {
  for (const c of codes) if (humanCalledFor(s, c).length) addNews(s, 'intlOut', { nation: c, cup: t.id });
}

const BOOST: Skill[] = ['positioning', 'passing', 'finishing', 'tackling', 'stamina'];

function crown(s: GameState, t: IntlTournament) {
  const champ = t.champion!;
  awardTopScorer(s, t.id, intlEntries(s, t.id));
  const mine = humanCalledFor(s, champ);
  addNews(s, mine.length ? 'intlChampionMine' : 'intlChampion', { nation: champ, cup: t.id });
  const c = comp(s);
  const lvl = s.leagueLevel;
  // el club cobra por sus campeones, subcampeones y terceros
  const podium: [string | undefined, number, string][] = [
    [champ, c.champion, 'champion'],
    [t.runnerUp, c.runnerUp, 'runnerUp'],
    [t.ties.find((x) => x.stage === 'third')?.winner, c.third, 'third'],
  ];
  for (const [code, amount, place] of podium) {
    const n = code ? humanCalledFor(s, code).length : 0;
    if (!n || !amount) continue;
    record(s, 'intl', amount * n * lvl);
    addNews(s, 'intlPodium', { nation: code!, place, money: amount * n * lvl });
  }
  if (mine.length && t.id === 'world') bump(s, 'worldChampions', mine.length);
  if (mine.length) {
    // la hinchada se enorgullece y llegan hinchas nuevos; y los sponsors lo valoran
    const world = t.id === 'world';
    changeMood(s, world ? 5 : 3);
    const club = humanClub(s);
    club.fans = Math.round(club.fans * (world ? 1.03 : 1.015));
    const fin = finance(s);
    fin.prestige = Math.min(0.25, (fin.prestige ?? 0) + (world ? 0.1 : 0.05));
  }
  for (const id of mine) {
    const p = s.players[id];
    if (!p) continue;
    p.morale = 100;
    p.intl = { caps: p.intl?.caps ?? 0, goals: p.intl?.goals ?? 0, honors: [...(p.intl?.honors ?? []), `${t.id}:${s.season}`] };
    // la experiencia de ganar un torneo así se nota
    const k = BOOST[p.id.length % BOOST.length];
    p.skills[k] = Math.min(99, p.skills[k] + 1);
  }
}

/**
 * Juega los partidos de selecciones de un día. Los que tienen convocados tuyos se
 * juegan con el motor completo (salvo el que estés mirando en vivo); el resto, rápido.
 */
export function playIntlDay(s: GameState, day: number, due?: number) {
  const intl = s.intl;
  if (!intl || intl.season !== s.season) return;
  if (day >= CALLUP_DAY) announceCallUps(s);
  const list = intl.fixtures
    .filter((f) => f.day === day && !f.result && f.id !== intl.liveId && (due === undefined || f.scheduledAt + 2 * HOUR < due))
    .sort((a, b) => a.id.localeCompare(b.id));
  for (const f of list) {
    if (f.result) continue;
    if (involvesHuman(s, f)) {
      const sim = createIntlMatch(s, f);
      sim.runToEnd();
      const names: Record<string, string> = {};
      for (const tm of sim.teams) for (const sp of tm.all) names[sp.p.id] = `${sp.p.firstName[0]}. ${sp.p.lastName}`;
      applyIntlResult(s, f, sim.result(), names);
    } else applyIntlResult(s, f);
  }
}

/** Partidos de hoy en los que juegan tus convocados. */
export function humanIntlFixtures(s: GameState): IntlFixture[] {
  if (!s.intl) return [];
  return s.intl.fixtures.filter((f) => involvesHuman(s, f)).sort((a, b) => a.day - b.day || a.id.localeCompare(b.id));
}
