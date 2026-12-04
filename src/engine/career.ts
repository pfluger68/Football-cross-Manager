/**
 * CARRERA (modo un jugador)
 * Maneja la temporada, el calendario, la economía, el mercado y el paso del tiempo.
 * Todo vive en un único objeto `GameState` serializable (se guarda en el navegador
 * y, en la fase online, en el servidor).
 */
import { changeMood, dailySponsorIncome, homeSupport, fansAfterMatch, finance, generateOffers, marketingActive, moodAttendance, record, sponsorsSeasonEnd, sponsorWinBonus, TICKET, type FinanceState } from './finance';
import { startUpgrade, type UpgradeError } from './facilities';
import { defaultFacilities, processUpgrades, recoveryIntervalMs, recoveryPerHour, STADIUM_CAPACITY, trainingBonus } from './facilities';
import { aiReact, suggestedSellPrice, AUCTION_NEW_MIN, AUCTION_TIERS_MIN, generateAuctions, generateFreeAgents, settle, type Auction, type FreeAgent } from './market';
import { MATCH_TICKS, MatchSim, OFFICIAL_SUBS, rebuildMatch, type MatchResult, type MatchTeamInput } from './match';
import { CLUB_COLORS, randomClubName, shortName } from './names';
import { crestOf, initialsOf, kitsOf, randomIdentity } from './design';
import { pickMatchHour } from './schedule';
import { emptyStats, overall, playerValue, shortPlayerName } from './player';
import { assignShirts, generateSquad } from './squad';
import { Rng } from './rng';
import { adaptChance, autoLineup, counterTactics, defaultTactics } from './tactics';
import { scoutReport } from './scouting';
import { clubInfo, clubQuality, clubSquad, clubTactics, type ExtClub } from './clubs';
import { afterCupResult, annulEarlyCupFixtures, quickPlay, knockoutInfo, createCups, createPromoCup, swapClubInCups, CUP_UNLOCK_LEVEL, cupsUnlocked, enforceCupLocks, fixtureDay, playAiCupFixtures, qualificationFor, STAGE_GATE, type Cup, type CupId, type Qualification } from './cups';
import { cupHour, intlHour } from './schedule';
import { processYouth, type YouthAcademy } from './youth';
import { bump, progress, type Progress } from './achievements';
import type { AcademyState } from './academy';
import type { ChallengePlan, Friend } from './friends';
import { awardTopScorer, clubCompEntries, closeCabinetSeason, type CabinetSeason, type SeasonAward } from './scorers';
import { CALLUP_DAY, createIntl, intlKindFor, playIntlDay, type IntlState } from './national';
import { track, type EvState } from './eventsTrack';
import { DRILLS, matchGrowth, train, type TrainingGain, type TrainingReport } from './training';
import { activeRole, announceRetirements, farewellMatchDay, maybeTransferOffer, retirePlayer, type Legend, type TransferOffer } from './contracts';
import type { Club, ClubKits, CrestDesign, FacilityKind, Fixture, Lineup, MatchResultSummary, Player, TableRow, Tactics } from './types';

export const HOUR = 3600_000;
export const DAY = 24 * HOUR;
export const SEASON_DAYS = 28;
export const LEAGUE_SIZE = 14;
/** Ascensos: 6 desde la División 1, 4 desde la División 2 en adelante. */
export function promotionSpots(level: number): number {
  return level === 1 ? 6 : 4;
}
/** @deprecated usar promotionSpots(nivel) */
export const PROMOTION_SPOTS = 4;
/** Descienden 2 (desde la División 2 en adelante). */
export const RELEGATION_SPOTS = 2;
export const MAX_VIDEOS_PER_DAY = 5;
/** Entrenamientos por día (cualquier ejercicio, también Recuperación): el plantel no se entrena sin fin. */
export const MAX_TRAININGS_PER_DAY = 3;
/** Descansos que se pueden usar por día (aunque tengas más guardados). */
export const MAX_RESTS_PER_DAY = 5;
export const SAVE_VERSION = 1;

export type Lang = 'es' | 'en';
export type ScheduleMode = 'free' | 'fixed';
export type ItemKind = 'rest' | 'morale' | 'medic';

export interface NewsItem {
  id: string;
  time: number;
  type: string;
  params: Record<string, string | number>;
  read: boolean;
}

export interface SeasonHistory {
  season: number;
  level: number;
  position: number;
  outcome: 'promoted' | 'relegated' | 'stayed' | 'champion';
}

export interface LastMatchInfo {
  fixtureId: string;
  result: MatchResult;
  homeId: string;
  awayId: string;
  /** nombres de todos los jugadores del partido (incluye rivales de otras ligas) */
  names?: Record<string, string>;
  pens?: [number, number];
}

export interface GameState {
  version: number;
  rngState: number;
  managerName: string;
  humanClubId: string;
  lang: Lang;
  scheduleMode: ScheduleMode;
  /** Hora fija de los partidos (0-23). */
  matchHour: number;
  /** Desfase respecto de la hora real (modo libre: avanza al pasar de día). */
  timeOffset: number;
  lastSync: number;
  season: number;
  seasonStart: number;
  /** día de temporada ya procesado (0..SEASON_DAYS-1) */
  day: number;
  leagueLevel: number;
  clubs: Record<string, Club>;
  players: Record<string, Player>;
  fixtures: Fixture[];
  auctions: Auction[];
  freeAgents: FreeAgent[];
  marketDay: number;
  items: Record<ItemKind, number>;
  videosToday: number;
  videosDay: number;
  /** videos vistos hoy de cada tipo */
  videosKind?: Partial<Record<ItemKind, number>>;
  /** eventos y pase de temporada */
  ev?: EvState;
  /** premios de bienvenida (sólo partidas nuevas) */
  welcome?: { start: number; claimed: number[] };
  /** amistosos y Academia con el once alternativo (suplentes y juveniles) */
  rotatePractice?: boolean;
  /** entrenamientos hechos hoy (se reinicia cada día) */
  trainToday?: number;
  trainDay?: number;
  /** cómo arrancó tu partido a la hora en punto (para entrar tarde y que siga igual) */
  kickoff?: { fixtureId: string; recipe: MatchSim['recipe'] };
  /** aviso (con disculpas) de partidos anulados por haberse jugado antes de hora */
  annulNotice?: { n: number; at: number };
  /** temporada en la que ya se anunciaron los retiros */
  retireSeason?: number;
  farewellSeason?: number;
  /** jugadores que se retiraron en tu club */
  legends?: Legend[];
  /** despedidas por mostrar (elegir el rol de la leyenda) */
  farewells?: string[];
  /** pedidos de otros clubes para negociar con tus jugadores */
  transferOffers?: TransferOffer[];
  /** correcciones ya aplicadas a partidas guardadas */
  fixes?: string[];
  /** descansos usados hoy */
  restToday?: number;
  restDay?: number;
  news: NewsItem[];
  history: SeasonHistory[];
  lastMatch?: LastMatchInfo;
  /** Táctica que usó el humano en su último partido (la IA la estudia). */
  lastHumanTactics?: Tactics;
  /** Última vez que se guardó (para elegir la copia más nueva entre dispositivos). */
  savedAt?: number;
  /** Usuario dueño de la partida (si inició sesión). */
  ownerId?: string;
  /** Sincronización entre dispositivos: versión de la nube de la que parte esta copia. */
  cloudBase?: string;
  /** Hay jugadas tuyas en este dispositivo que todavía no se subieron. */
  dirty?: boolean;
  /** Última jugada tuya (no cuenta el reloj del juego que avanza solo). */
  lastAction?: number;
  /** Partido que se está jugando en vivo (para no simularlo dos veces). */
  liveFixtureId?: string;
  /** Clubes de otras ligas que participan en las copas. */
  ext: Record<string, ExtClub>;
  /** Copas de la temporada. */
  cups?: Partial<Record<CupId, Cup>>;
  /** Copas a las que el jugador se clasificó para esta temporada. */
  qualified?: Qualification;
  /** Cantera: candidatos juveniles y próxima camada. */
  youth?: YouthAcademy;
  /** Reloj de recuperación de condición del plantel propio. */
  recoveryAnchor?: number;
  /** Torneo de selecciones de la temporada (Copa del Mundo o continentales). */
  intl?: IntlState;
  /** Finanzas: libro, sponsors, entradas e hinchada. */
  finance?: FinanceState;
  /** Contadores de la carrera (para los logros). */
  progress?: Progress;
  /** Academia de estrategas: estrellas por rival y premios */
  academy?: AcademyState;
  /** amigos (con la última foto de su equipo e historial) */
  friends?: Friend[];
  /** desafíos programados para después de un partido oficial */
  challengePlans?: ChallengePlan[];
  /** fichajes ganados en subasta que todavía no se festejaron (se muestran apenas entrás) */
  signings?: { playerId: string; price: number; at: number }[];
  /** Logros desbloqueados (id → fecha). */
  achievements?: Record<string, number>;
  /** Goleadores premiados en la temporada en curso. */
  seasonAwards?: SeasonAward[];
  /** Vitrina: resumen de cada temporada terminada. */
  cabinet?: CabinetSeason[];
}

/** Cuánto empuja tu hinchada de local: estadio lleno y ánimo alto = más apoyo. */
export function expectedHomeSupport(s: GameState): number {
  const club = humanClub(s);
  const fin = finance(s);
  const cap = STADIUM_CAPACITY[club.facilities.stadium.level];
  const fill = (club.fans * moodAttendance(fin.mood) * TICKET[fin.ticket].attendance) / cap;
  return homeSupport(fill, fin.mood);
}

/** Mejora de instalación (registrada en finanzas). */
export function upgradeFacility(s: GameState, kind: FacilityKind): UpgradeError | null {
  const club = humanClub(s);
  const before = club.money;
  const err = startUpgrade(club, kind, now(s));
  if (!err) {
    const cost = before - club.money;
    club.money = before;
    record(s, 'facilities', -cost);
  }
  return err;
}

// ------------------------------------------------------------------ helpers

/**
 * Diferencia entre el reloj del dispositivo y la hora real (la del servidor). Si alguien adelanta
 * el reloj del celular (a propósito o sin querer), los partidos igual se juegan a la hora pactada.
 */
let clockSkew = 0;
export function setClockSkew(ms: number) {
  clockSkew = Number.isFinite(ms) ? ms : 0;
}
/** Hasta confirmar la hora real, no se juegan ni se habilitan partidos de hora fija. */
let clockReady = true;
export function setClockReady(v: boolean) {
  clockReady = v;
}
export function isClockReady() {
  return clockReady;
}
/** Hora real (corregida con la del servidor si el reloj del dispositivo está mal). */
export function realNow(): number {
  return Date.now() + clockSkew;
}

export function now(s: GameState): number {
  return (s.scheduleMode === 'fixed' ? realNow() : Date.now()) + s.timeOffset;
}

function rngOf(s: GameState): Rng {
  return new Rng(s.rngState);
}
function saveRng(s: GameState, r: Rng) {
  s.rngState = r.getState();
}

export function humanClub(s: GameState): Club {
  return s.clubs[s.humanClubId];
}

export function squadOf(s: GameState, clubId: string): Player[] {
  return s.clubs[clubId].playerIds.map((id) => s.players[id]).filter(Boolean);
}

export function addNews(s: GameState, type: string, params: Record<string, string | number> = {}) {
  s.news.unshift({ id: `${now(s)}-${Math.random().toString(36).slice(2, 7)}`, time: now(s), type, params, read: false });
  if (s.news.length > 60) s.news.length = 60;
}

function startOfDay(t: number): number {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function baseQualityForLevel(level: number): number {
  return Math.min(88, 44 + (level - 1) * 5);
}

function makeClub(rng: Rng, id: string, name: string, colors: [string, string], isHuman: boolean, quality: number, players: Player[]): Club {
  const tactics = defaultTactics(rng.pick(['4-4-2', '4-3-3', '4-2-3-1', '4-4-2', '3-5-2', '4-1-4-1', '5-3-2', '4-4-1-1', '4-3-1-2', '4-2-2-2', '3-4-2-1', '4-3-2-1']));
  if (!isHuman) {
    tactics.mentality = rng.pick([-1, 0, 0, 0, 1]) as Lineup['tactics']['mentality'];
    tactics.pressing = rng.pick([0, 1, 1, 2]) as 0 | 1 | 2;
    tactics.passing = rng.pick(['short', 'mixed', 'mixed', 'long']);
    tactics.counterAttack = rng.chance(0.3);
    tactics.focus = rng.pick(['center', 'mixed', 'mixed', 'wings']);
    tactics.defWidth = rng.pick([0, 1, 1, 2]) as 0 | 1 | 2;
    if (rng.chance(0.25)) tactics.defensiveLine = rng.pick([0, 2]) as 0 | 2;
  }
  const short = shortName(name);
  const identity = isHuman ? {} : randomIdentity(rng, colors, initialsOf(name));
  return {
    id,
    name,
    short,
    colors: { primary: colors[0], secondary: colors[1] },
    ...identity,
    isHuman,
    reputation: quality,
    playerIds: players.map((p) => p.id),
    lineup: autoLineup(players, tactics),
    money: isHuman ? 2_500_000 : 5_000_000,
    facilities: defaultFacilities(1),
    fans: 6000,
  };
}

/** Calendario todos contra todos (método del círculo), ida y vuelta. */
export function roundRobin(ids: string[], rng: Rng): [string, string][][] {
  const teams = [...ids];
  rng.shuffle(teams);
  if (teams.length % 2) teams.push('BYE');
  const n = teams.length;
  const rounds: [string, string][][] = [];
  const arr = [...teams];
  for (let r = 0; r < n - 1; r++) {
    const round: [string, string][] = [];
    for (let i = 0; i < n / 2; i++) {
      const a = arr[i];
      const b = arr[n - 1 - i];
      if (a === 'BYE' || b === 'BYE') continue;
      round.push(r % 2 === 0 ? [a, b] : [b, a]);
    }
    rounds.push(round);
    arr.splice(1, 0, arr.pop()!);
  }
  const second = rounds.map((round) => round.map(([a, b]) => [b, a] as [string, string]));
  return [...rounds, ...second];
}

export function buildFixtures(s: GameState, rng: Rng) {
  const ids = Object.keys(s.clubs);
  const rounds = roundRobin(ids, rng);
  s.fixtures = [];
  rounds.forEach((round, r) => {
    round.forEach(([h, a], i) => {
      s.fixtures.push({
        id: `s${s.season}r${r}m${i}`,
        round: r,
        day: r,
        comp: 'league',
        homeId: h,
        awayId: a,
        scheduledAt: s.seasonStart + r * DAY + s.matchHour * HOUR,
      });
    });
  });
}

export function populateLeague(s: GameState, rng: Rng, keepHuman: boolean) {
  const human = keepHuman ? humanClub(s) : null;
  const usedNames = new Set<string>(human ? [human.name] : []);
  // borrar clubes IA y sus jugadores
  for (const id of Object.keys(s.clubs)) {
    if (id === s.humanClubId) continue;
    for (const pid of s.clubs[id].playerIds) delete s.players[pid];
    delete s.clubs[id];
  }
  const base = baseQualityForLevel(s.leagueLevel);
  const colors = rng.shuffle([...CLUB_COLORS]);
  for (let i = 0; i < LEAGUE_SIZE - 1; i++) {
    const q = base + rng.gauss() * 3.2;
    const players = generateSquad(rng, q);
    players.forEach((p) => (s.players[p.id] = p));
    const id = `c${s.season}_${i}_${rng.int(0, 1e6).toString(36)}`;
    const club = makeClub(rng, id, randomClubName(rng, usedNames), colors[i % colors.length], false, q, players);
    club.fans = Math.round(4000 + (q - 40) * 400 + rng.int(0, 3000));
    s.clubs[id] = club;
  }
}

// ------------------------------------------------------------------ nueva partida

export interface NewGameOptions {
  managerName: string;
  clubName: string;
  colors: [string, string];
  lang: Lang;
  /** Sólo para el modo pruebas: por defecto los partidos son a hora fija. */
  scheduleMode?: ScheduleMode;
  seed: number;
  nation?: string;
  crest?: CrestDesign;
  kits?: ClubKits;
}

/**
 * Inicio de temporada: hoy, salvo que ya haya pasado (o esté por pasar) la hora
 * del partido; en ese caso la temporada arranca mañana, así nadie pierde la 1ª fecha.
 */
export function seasonStartFor(t: number, matchHour: number): number {
  const today = startOfDay(t);
  return t > today + matchHour * HOUR - HOUR ? today + DAY : today;
}

export function newGame(o: NewGameOptions): GameState {
  const rng = new Rng(o.seed);
  const t = realNow();
  const mode: ScheduleMode = o.scheduleMode ?? 'fixed';
  const matchHour = pickMatchHour(rng);
  const s: GameState = {
    version: SAVE_VERSION,
    rngState: 0,
    managerName: o.managerName,
    humanClubId: 'human',
    lang: o.lang,
    scheduleMode: mode,
    matchHour,
    timeOffset: 0,
    lastSync: t,
    season: 1,
    // hora fija: todos comparten el calendario mundial (la temporada en curso)
    seasonStart: mode === 'fixed' ? globalSeasonStart(t) : startOfDay(t),
    day: 0,
    leagueLevel: 1,
    clubs: {},
    players: {},
    fixtures: [],
    auctions: [],
    freeAgents: [],
    marketDay: -1,
    items: { rest: 3, morale: 3, medic: 2 },
    videosToday: 0,
    videosDay: -1,
    welcome: { start: localDay(t), claimed: [] },
    news: [],
    history: [],
    ext: {},
  };
  const q = baseQualityForLevel(1) + 1.5;
  const players = generateSquad(rng, q, o.nation);
  players.forEach((p) => (s.players[p.id] = p));
  const club = makeClub(rng, 'human', o.clubName, o.colors, true, q, players);
  club.lineup = autoLineup(players, defaultTactics('4-4-2'));
  club.crest = o.crest;
  club.kits = o.kits;
  s.clubs.human = club;
  populateLeague(s, rng, true);
  buildFixtures(s, rng);
  saveRng(s, rng);
  createCups(s);
  createIntl(s);
  finance(s).offers = generateOffers(s);
  refreshMarket(s, true);
  processYouth(s);
  addNews(s, 'welcome', { club: o.clubName, manager: o.managerName });
  // tu plantel arranca con contratos de 2 a 4 temporadas (que no se vaya medio equipo al primer año)
  for (const p of squadOf(s, s.humanClubId)) p.contractYears = 2 + (hashId(p.id) % 3);
  if (mode === 'fixed') joinMidSeason(s, t);
  return s;
}

function hashId(x: string) {
  let h = 0;
  for (let i = 0; i < x.length; i++) h = (h * 31 + x.charCodeAt(i)) | 0;
  return Math.abs(h);
}

// ------------------------------------------------------------------ calendario mundial

/**
 * Fecha de inicio del calendario mundial: todas las temporadas empiezan cada 28 días
 * desde acá, para todos los jugadores (en el modo online lo fijará el servidor).
 */
export const GLOBAL_EPOCH = new Date(2026, 10, 2).getTime();

export function globalSeasonStart(t: number): number {
  const len = SEASON_DAYS * DAY;
  return GLOBAL_EPOCH + Math.floor((t - GLOBAL_EPOCH) / len) * len;
}

/**
 * Unirse a una liga en curso: se juegan las fechas que ya pasaron y tu club queda
 * entre el 2º y el 6º puesto (nunca 1º), con chance real de salir campeón si quedan fechas.
 */
export function joinMidSeason(s: GameState, t: number) {
  const joinDay = Math.max(0, Math.floor((t - s.seasonStart) / DAY));
  if (joinDay === 0 && t < s.seasonStart + (s.matchHour - 1) * HOUR) return;
  // fechas ya jugadas (la de hoy, si su hora ya pasó o está por pasar)
  const todayDone = t > s.seasonStart + joinDay * DAY + (s.matchHour - 1) * HOUR;
  const played = Math.min(26, joinDay + (todayDone ? 1 : 0));
  // lo que pasó antes de que llegaras no es tuyo: ni noticias, ni plata, ni recursos
  const club = humanClub(s);
  const snap = { news: [...s.news], money: club.money, items: { ...s.items }, fans: club.fans, fin: JSON.stringify(finance(s)), prog: JSON.stringify(s.progress ?? null) };
  const daysDone = Math.min(SEASON_DAYS, joinDay + (todayDone ? 1 : 0));
  // lo anterior a tu llegada no se ve: se resuelve con el modelo rápido (si no, sumarse a fin de
  // mes obligaba a jugar cientos de partidos completos y la pantalla quedaba congelada)
  quickCatchUp = true;
  for (let d = 0; d < daysDone; d++) {
    simulateDay(s, d);
    // como en un día normal: los lesionados se van curando y los planteles descansan
    if (d < daysDone - 1) {
      newDayTasks(s, 1);
      recover(s, 24);
    }
  }
  quickCatchUp = false;
  s.day = Math.min(joinDay, SEASON_DAYS - 1);
  if (played > 0) placeHumanInContention(s, 26 - played);
  // arrancás fresco: el plantel no jugó esos partidos de verdad
  for (const p of squadOf(s, s.humanClubId)) {
    p.condition = 100;
    p.morale = 75;
    p.stats = emptyStats();
    p.recent = [];
    p.yellowCards = 0;
    p.suspensionMatches = 0;
    p.injuryDays = 0;
  }
  s.news = snap.news;
  club.money = snap.money;
  s.items = snap.items;
  club.fans = snap.fans;
  s.finance = JSON.parse(snap.fin);
  s.progress = JSON.parse(snap.prog) ?? undefined;
  s.lastMatch = undefined;
  s.lastSync = t;
  s.recoveryAnchor = t;
  addNews(s, 'joinedMidSeason', { day: s.day + 1 });
}

/** Ubica tu club entre el 2º y el 6º (con chance de campeonar), intercambiando lugar con otro club. */
function placeHumanInContention(s: GameState, remaining: number) {
  const tbl = table(s);
  const human = s.humanClubId;
  const leaderPts = tbl[0].points;
  const canWin = (pts: number) => remaining > 0 ? pts + 3 * remaining > leaderPts || tbl[0].clubId === human : true;
  const myPos = tbl.findIndex((r) => r.clubId === human);
  if (myPos >= 1 && myPos <= 5 && canWin(tbl[myPos].points)) return;
  const options = tbl.slice(1, 6).filter((r) => r.clubId !== human && canWin(r.points));
  const rng = rngOf(s);
  const target = (options.length ? rng.pick(options) : tbl[1].clubId === human ? tbl[2] : tbl[1]).clubId;
  saveRng(s, rng);
  swapClubInCups(s, human, target);
  for (const f of s.fixtures) {
    if (f.homeId === human) f.homeId = target;
    else if (f.homeId === target) f.homeId = human;
    if (f.awayId === human) f.awayId = target;
    else if (f.awayId === target) f.awayId = human;
    if (f.result) for (const sc of f.result.scorers) sc.clubId = sc.clubId === human ? target : sc.clubId === target ? human : sc.clubId;
  }
}

// ------------------------------------------------------------------ calendario

export function currentRound(s: GameState): number {
  return s.day;
}

export function humanFixtures(s: GameState): Fixture[] {
  return s.fixtures
    .filter((f) => f.homeId === s.humanClubId || f.awayId === s.humanClubId)
    .sort((a, b) => a.scheduledAt - b.scheduledAt);
}

export function isLeague(f: Fixture): boolean {
  return !f.comp || f.comp === 'league';
}

export function nextHumanFixture(s: GameState): Fixture | undefined {
  return humanFixtures(s).find((f) => !f.result);
}

export type MatchAvailability = 'ready' | 'waiting' | 'seasonOver' | 'dayDone';

/** ¿Se puede jugar ya el próximo partido? */
export function matchAvailability(s: GameState): MatchAvailability {
  const f = nextHumanFixture(s);
  if (!f) return 'seasonOver';
  if (fixtureDay(f) > s.day) return 'dayDone';
  if (s.scheduleMode === 'fixed' && (!clockReady || now(s) < f.scheduledAt)) return 'waiting';
  return 'ready';
}

/** Cuánto "dura" en tiempo real un partido de los demás (se muestra en vivo en la fecha). */
export const LIVE_SHOW_MS = 5 * 60_000;

/**
 * Tabla de posiciones. Con `at` (hora del juego), los partidos de los demás que todavía se
 * están "jugando" no cuentan hasta que terminan (así la tabla no adelanta resultados).
 */
export function table(s: GameState, at?: number): TableRow[] {
  const rows = new Map<string, TableRow>();
  for (const id of Object.keys(s.clubs)) rows.set(id, { clubId: id, played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, points: 0, form: [] });
  const inPlay = (f: Fixture) => at !== undefined && f.homeId !== s.humanClubId && f.awayId !== s.humanClubId && f.scheduledAt + LIVE_SHOW_MS > at;
  const done = s.fixtures.filter((f) => f.result && isLeague(f) && !inPlay(f)).sort((a, b) => a.round - b.round);
  for (const f of done) {
    const h = rows.get(f.homeId)!;
    const a = rows.get(f.awayId)!;
    const hg = f.result!.homeGoals;
    const ag = f.result!.awayGoals;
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
      h.form.push('W');
      a.form.push('L');
    } else if (hg < ag) {
      a.won++;
      h.lost++;
      a.points += 3;
      a.form.push('W');
      h.form.push('L');
    } else {
      h.drawn++;
      a.drawn++;
      h.points++;
      a.points++;
      h.form.push('D');
      a.form.push('D');
    }
  }
  return [...rows.values()]
    .map((r) => ({ ...r, form: r.form.slice(-5) }))
    .sort((x, y) => y.points - x.points || y.gf - y.ga - (x.gf - x.ga) || y.gf - x.gf || x.clubId.localeCompare(y.clubId));
}

// ------------------------------------------------------------------ partidos

export function matchInput(s: GameState, clubId: string, aiControlled: boolean, vsHuman = false): MatchTeamInput {
  const c = s.clubs[clubId];
  if (!c) {
    // club de otra liga (copas): plantel generado y su táctica habitual
    const info = clubInfo(s, clubId);
    const squad = clubSquad(s, clubId);
    let tactics = clubTactics(s, clubId);
    const adapt = vsHuman ? adaptChance(s.leagueLevel) : 0;
    if (vsHuman && s.lastHumanTactics) {
      const rng = rngOf(s);
      if (rng.chance(adapt)) tactics = counterTactics(tactics, s.lastHumanTactics, (n) => rng.int(0, n - 1), aerialEdge(s, clubId, s.humanClubId) > -5) ?? tactics;
      saveRng(s, rng);
    }
    return {
      clubId, name: info.name, short: info.short, colors: info.colors, squad, lineup: autoLineup(squad, tactics), aiControlled: true,
      adaptChance: adapt, kits: info.kits, crest: info.crest,
    };
  }
  const squad = squadOf(s, clubId);
  let lineup = c.lineup;
  let adapt = 0;
  if (!c.isHuman) {
    // la IA elige el mejor once según condición
    lineup = autoLineup(squad, c.lineup.tactics);
    c.lineup = lineup;
    if (vsHuman) {
      adapt = adaptChance(s.leagueLevel);
      // estudió tu último partido: a veces cambia el plan para contrarrestarte
      const rng = rngOf(s);
      if (s.lastHumanTactics && rng.chance(adapt)) {
        const canAir = aerialEdge(s, clubId, s.humanClubId) > -5;
        const ct = counterTactics(c.lineup.tactics, s.lastHumanTactics, (n) => rng.int(0, n - 1), canAir);
        if (ct) lineup = { ...lineup, tactics: ct };
      }
      saveRng(s, rng);
    }
  }
  return {
    clubId, name: c.name, short: c.short, colors: c.colors, squad, lineup, aiControlled, adaptChance: adapt,
    kits: kitsOf(c), crest: crestOf(c),
  };
}

/** Diferencia de altura (cm) entre los delanteros de un club y los defensores del otro. */
export function aerialEdge(s: GameState, attId: string, defId: string): number {
  const r = scoutReport(s, defId, attId);
  return r.myFwdHeight - r.oppDefHeight;
}

export function createMatch(s: GameState, f: Fixture, humanWatching: boolean): MatchSim {
  const seed = hashSeed(`${f.id}:${s.rngState}`);
  const h = s.humanClubId;
  const home = matchInput(s, f.homeId, !(humanWatching && f.homeId === h), f.awayId === h);
  const away = matchInput(s, f.awayId, !(humanWatching && f.awayId === h), f.homeId === h);
  if (f.homeId === h) home.homeBoost = expectedHomeSupport(s);
  // partido oficial: 3 cambios
  home.maxSubs = OFFICIAL_SUBS;
  away.maxSubs = OFFICIAL_SUBS;
  return new MatchSim(home, away, seed, knockoutInfo(s, f));
}

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Resumen de lo que pasó (goles, tarjetas, cambios, lesiones) y la figura, para ver el partido después. */
export function matchLog(s: GameState, r: MatchResult, names?: Record<string, string>): Pick<MatchResultSummary, 'log' | 'mvp'> {
  const nm = (id?: string) => {
    if (!id) return undefined;
    const p = s.players[id];
    return p ? shortPlayerName(p) : names?.[id] ?? '?';
  };
  const code: Partial<Record<string, 'G' | 'P' | 'Y' | 'R' | 'S' | 'I'>> = { goal: 'G', penaltyGoal: 'P', yellow: 'Y', secondYellow: 'R', red: 'R', sub: 'S', injury: 'I' };
  const log: NonNullable<MatchResultSummary['log']> = [];
  for (const e of r.events) {
    const c = code[e.type];
    if (!c || e.side === undefined) continue;
    const other = nm(e.otherId);
    log.push(other ? [e.minute, c, e.side as 0 | 1, nm(e.playerId) ?? '?', other] : [e.minute, c, e.side as 0 | 1, nm(e.playerId) ?? '?']);
  }
  const best = [...r.players].sort((a, b) => b.rating - a.rating)[0];
  return { log, ...(best ? { mvp: { name: nm(best.id) ?? '?', side: best.side as 0 | 1, rating: Math.round(best.rating * 10) / 10 } } : {}) };
}

/** Aplica el resultado de un partido a la carrera (estadísticas, condición, tarjetas, dinero...). */
export function applyResult(s: GameState, f: Fixture, r: MatchResult, names?: Record<string, string>) {
  const rng = rngOf(s);
  const [hg, ag] = r.score;
  f.result = {
    homeGoals: hg,
    awayGoals: ag,
    scorers: r.events
      .filter((e) => e.type === 'goal' || e.type === 'penaltyGoal')
      .map((e) => ({ clubId: e.side === 0 ? f.homeId : f.awayId, playerId: e.playerId!, minute: e.minute, ...(s.players[e.playerId!] ? {} : { name: names?.[e.playerId!] }) })),
    stats: r.stats,
    ...(r.pens ? { pens: r.pens } : {}),
    ...(r.extraTime ? { et: true } : {}),
    ...matchLog(s, r, names),
  };

  const real = (cid: string) => !!s.clubs[cid];
  // suspensiones cumplidas
  for (const cid of [f.homeId, f.awayId]) {
    if (real(cid)) for (const p of squadOf(s, cid)) if (p.suspensionMatches > 0) p.suspensionMatches--;
  }

  const human = s.humanClubId;
  for (const pr of r.players) {
    const p = s.players[pr.id];
    if (!p) continue;
    const clubId = pr.side === 0 ? f.homeId : f.awayId;
    p.condition = pr.condition;
    p.stats.apps++;
    p.stats.goals += pr.goals;
    p.stats.assists += pr.assists;
    p.stats.ratingSum += pr.rating;
    p.recent = [...(p.recent ?? []), Math.round(pr.rating * 10) / 10].slice(-5);
    if (pr.yellow) {
      p.stats.yellow += pr.yellow >= 2 ? 0 : 1;
      p.yellowCards += pr.yellow >= 2 ? 0 : 1;
      if (p.yellowCards >= 5) {
        p.yellowCards = 0;
        p.suspensionMatches = 1;
        if (clubId === human) addNews(s, 'suspendedYellows', { player: `${p.firstName} ${p.lastName}` });
      }
    }
    if (pr.red) {
      p.stats.red++;
      p.suspensionMatches = pr.yellow >= 2 ? 1 : rng.int(1, 3);
      if (clubId === human) addNews(s, 'suspendedRed', { player: `${p.firstName} ${p.lastName}`, n: p.suspensionMatches });
    }
    if (pr.injured) {
      const med = s.clubs[clubId]?.facilities.medical.level ?? 1;
      p.injuryDays = Math.max(1, Math.round(rng.int(1, 14) * (1 - 0.06 * (med - 1))));
      if (clubId === human) addNews(s, 'injury', { player: `${p.firstName} ${p.lastName}`, days: p.injuryDays });
    }
    // moral
    const won = pr.side === 0 ? hg > ag : ag > hg;
    const lost = pr.side === 0 ? hg < ag : ag < hg;
    p.morale = Math.max(5, Math.min(100, p.morale + (won ? 7 : lost ? -6 : 1) + (pr.rating >= 7.5 ? 3 : pr.rating < 5.5 ? -3 : 0)));
    // los jóvenes también crecen jugando (vale para todos los clubes)
    const before = overall(p);
    const grew = matchGrowth(p, pr.minutes, pr.rating, rng);
    if (grew && clubId === human) {
      const after = overall(p);
      addNews(s, after > before ? 'matchGrowthOvr' : 'matchGrowth', { player: `${p.firstName} ${p.lastName}`, skill: grew, value: p.skills[grew], ovr: after });
    }
  }

  // los que no jugaron pierden un poco de moral; y el resto del plantel se mantiene
  for (const cid of [f.homeId, f.awayId]) {
    if (!real(cid)) continue;
    const played = new Set(r.players.map((x) => x.id));
    for (const p of squadOf(s, cid)) if (!played.has(p.id) && p.morale > 45 && p.injuryDays <= 0) p.morale -= 1;
    // tu plantel: los que nunca juegan se impacientan y piden minutos (los arqueros suplentes, no)
    if (cid !== human) continue;
    for (const p of squadOf(s, cid)) {
      if (played.has(p.id)) { p.benchStreak = 0; continue; }
      if (p.injuryDays > 0 || p.suspensionMatches > 0 || p.position === 'GK') continue;
      p.benchStreak = (p.benchStreak ?? 0) + 1;
      if (p.benchStreak >= WANTS_MINUTES) {
        p.morale = Math.max(5, p.morale - 2);
        if (p.benchStreak % WANTS_MINUTES === 0) addNews(s, 'wantsMinutes', { player: `${p.firstName} ${p.lastName}`, n: p.benchStreak });
      }
    }
  }

  // taquilla y tienda para el local (en copas, más interés según la fase)
  const home = s.clubs[f.homeId];
  if (home) {
    const cap = STADIUM_CAPACITY[home.facilities.stadium.level];
    const stageF = f.stage ? STAGE_GATE[f.stage] : 1;
    if (f.homeId === human) {
      // tu club: la asistencia depende de los hinchas, su ánimo y el precio de las entradas
      const fin = finance(s);
      const tk = TICKET[fin.ticket];
      const attendance = Math.min(cap, Math.round(home.fans * moodAttendance(fin.mood) * tk.attendance * (0.9 + rng.next() * 0.2) * Math.min(1.6, stageF)));
      const ticket = Math.round((18 + 3 * s.leagueLevel) * stageF * tk.price);
      const shop = Math.round(attendance * (2 + 1.5 * (home.facilities.shop.level - 1)));
      record(s, 'gate', attendance * ticket);
      record(s, 'shop', shop);
      fin.lastGate = { attendance, capacity: cap };
      changeMood(s, tk.mood);
      addNews(s, 'gate', { attendance, money: attendance * ticket + shop });
    } else {
      const attendance = Math.min(cap, Math.round(home.fans * (0.75 + rng.next() * 0.35) * Math.min(1.6, stageF)));
      const ticket = Math.round((18 + 3 * s.leagueLevel) * stageF);
      home.money += attendance * ticket + Math.round(attendance * 2);
    }
  }

  // hinchas: suben si ganás, bajan si perdés (en tu club, según el ánimo de la hinchada)
  for (const [cid, g, c] of [[f.homeId, hg, ag], [f.awayId, ag, hg]] as [string, number, number][]) {
    const club = s.clubs[cid];
    if (!club) continue;
    if (cid === human) {
      const res = g > c ? 'W' : g < c ? 'L' : 'D';
      const pr = progress(s);
      pr.goals += g;
      if (res === 'W') pr.wins++;
      if (g - c >= 4) pr.bigWins++;
      pr.unbeaten = res === 'L' ? 0 : pr.unbeaten + 1;
      pr.bestUnbeaten = Math.max(pr.bestUnbeaten, pr.unbeaten);
      const fin = finance(s);
      club.fans = fansAfterMatch(club.fans, res, fin.mood, marketingActive(s));
      changeMood(s, res === 'W' ? 3 + (g - c >= 3 ? 2 : 0) : res === 'L' ? -3 - (c - g >= 3 ? 2 : 0) : 0);
      // el bono por victoria es por partido de liga (si no, el que juega más copas cobra el doble)
      if (res === 'W' && (f.comp ?? 'league') === 'league') sponsorWinBonus(s);
      // la hinchada contagia (o pesa) al plantel
      const delta = fin.mood >= 80 ? 1 : fin.mood < 20 ? -2 : fin.mood < 40 ? -1 : 0;
      if (delta) for (const p of squadOf(s, cid)) p.morale = Math.max(5, Math.min(100, p.morale + delta));
    } else club.fans = Math.max(1000, Math.round(club.fans * (g > c ? 1.02 : g < c ? 0.992 : 1.004)));
  }

  // recompensa de objetos por ganar (siempre gratis: nada de pagar para ganar)
  if ((f.homeId === human && hg > ag) || (f.awayId === human && ag > hg)) {
    const item = rng.pick<ItemKind>(['rest', 'morale', 'medic']);
    s.items[item]++;
  }

  saveRng(s, rng);
  // copas: premios, llaves (global y penales) y sorteos
  afterCupResult(s, f);
  if (f.homeId === human || f.awayId === human) {
    // misiones del día
    const me = f.homeId === human ? 0 : 1;
    const t = now(s);
    track(s, t, 'official');
    if (hg !== ag && (me === 0 ? hg > ag : ag > hg)) track(s, t, 'win');
    track(s, t, 'goals', me === 0 ? hg : ag, 'official');
    if ((me === 0 ? ag : hg) === 0) track(s, t, 'clean');
    playReserve(s, f, r);
    s.lastMatch = { fixtureId: f.id, result: r, homeId: f.homeId, awayId: f.awayId, names, pens: f.result.pens };
    const ht = s.clubs[human].lineup.tactics;
    s.lastHumanTactics = { ...ht, instructions: [...ht.instructions] };
  }
}

/** Partidos oficiales seguidos en el banco tras los que un jugador pide minutos. */
export const WANTS_MINUTES = 5;

/**
 * Partido de reserva: después de cada partido oficial tuyo, los que no jugaron (completados
 * con chicos de la cantera) juegan solos contra la reserva de otro club. Suman experiencia (la mitad que
 * uno oficial), se cansan algo y pueden lesionarse. No da puntos ni premios.
 */
export function playReserve(s: GameState, f: Fixture, r: MatchResult) {
  const club = humanClub(s);
  const played = new Set(r.players.map((x) => x.id));
  const avail = squadOf(s, club.id).filter((p) => !played.has(p.id) && p.injuryDays <= 0 && p.suspensionMatches <= 0);
  if (avail.length < 4) return;
  const rng = rngOf(s);
  // completan chicos de la cantera del club (no ocupan lugar en tu plantel)
  const kids = generateSquad(new Rng(rng.int(1, 2 ** 31)), baseQualityForLevel(s.leagueLevel) - 9);
  const team = [...avail, ...kids];
  const oppName = clubInfo(s, f.homeId === club.id ? f.awayId : f.homeId).name;
  const oppSquad = generateSquad(new Rng(rng.int(1, 2 ** 31)), baseQualityForLevel(s.leagueLevel) - 7);
  const oppTactics = defaultTactics('4-4-2');
  const home: MatchTeamInput = {
    clubId: club.id, name: club.name, short: club.short, colors: club.colors, squad: team,
    lineup: autoLineup(team, club.lineup.tactics), aiControlled: true, kits: kitsOf(club), crest: crestOf(club),
  };
  const opp = clubInfo(s, f.homeId === club.id ? f.awayId : f.homeId);
  const away: MatchTeamInput = {
    clubId: 'reserve_opp', name: oppName, short: opp.short, colors: opp.colors, squad: oppSquad,
    lineup: autoLineup(oppSquad, oppTactics), aiControlled: true, kits: opp.kits, crest: opp.crest,
  };
  const sim = new MatchSim(home, away, rng.int(1, 2 ** 31));
  sim.runToEnd();
  const res = sim.result();
  let grew = 0;
  const mine = new Set(avail.map((p) => p.id));
  for (const pr of res.players) {
    const p = s.players[pr.id];
    if (!p || pr.side !== 0 || !mine.has(p.id)) continue;
    // cansa, pero menos que uno oficial
    p.condition = Math.max(pr.condition, p.condition - 15);
    if (pr.injured) {
      p.injuryDays = Math.max(1, Math.round(rng.int(1, 4) * (1 - 0.06 * (club.facilities.medical.level - 1))));
      addNews(s, 'injury', { player: `${p.firstName} ${p.lastName}`, days: p.injuryDays });
    }
    if (matchGrowth(p, pr.minutes, pr.rating, rng, 0.5)) grew++;
  }
  saveRng(s, rng);
  const [a, b] = res.score;
  addNews(s, 'reserveResult', { opp: oppName, score: `${a}-${b}`, n: grew });
}

/** Juega con el motor completo un partido (de liga, o de copa con el jugador). */
export function playFixture(s: GameState, f: Fixture) {
  // tu partido arrancó a su hora: se termina igual que como venía (mismo arranque)
  const k = s.kickoff?.fixtureId === f.id ? s.kickoff : undefined;
  const sim = k ? rebuildMatch(k.recipe, [], Infinity) : createMatch(s, f, false);
  sim.runToEnd();
  applyResult(s, f, sim.result(), simNames(sim));
  if (k) s.kickoff = undefined;
}

/** Cuánto dura en tiempo real tu partido (si no lo mirás, se termina solo después de esto). */
export const MATCH_REAL_MS = 5.5 * 60_000;
/** Ritmo con el que avanza tu partido mientras no estás (ticks por segundo real). */
export const MATCH_TICKS_PER_SEC = MATCH_TICKS / (MATCH_REAL_MS / 1000);

/**
 * A la hora en punto tu partido arranca: se guarda cómo empezó (tu once y tu táctica de ese
 * momento; si no estás, la computadora lo dirige). Si entrás tarde, lo seguís desde el minuto que va.
 */
export function ensureKickoff(s: GameState, f: Fixture) {
  if (s.kickoff?.fixtureId === f.id) return s.kickoff;
  ensureValidLineup(s);
  // si no estás, tu equipo lo dirige la computadora (cambios incluidos) hasta que entres
  const sim = createMatch(s, f, false);
  s.kickoff = { fixtureId: f.id, recipe: structuredClone(sim.recipe) };
  return s.kickoff;
}

/** Tu partido tal como va ahora (si arrancó a su hora y entrás tarde). */
export function matchInProgress(s: GameState, f: Fixture): MatchSim {
  const k = ensureKickoff(s, f);
  const elapsed = Math.max(0, now(s) - f.scheduledAt);
  const sim = rebuildMatch(k.recipe, [], Math.floor((elapsed / 1000) * MATCH_TICKS_PER_SEC));
  // desde que entrás, lo dirigís vos
  const side = sim.teams[0].input.clubId === s.humanClubId ? 0 : 1;
  sim.takeControl(side);
  return sim;
}

/** Nombres cortos de todos los jugadores de un partido (para el informe). */
export function simNames(sim: MatchSim): Record<string, string> {
  const m: Record<string, string> = {};
  for (const t of sim.teams) for (const sp of t.all) m[sp.p.id] = `${sp.p.firstName[0]}. ${sp.p.lastName}`;
  return m;
}

/**
 * Simula los partidos pendientes de un día. `due` limita a los que ya vencieron
 * (modo hora fija: un partido se juega solo si pasaron 2 horas de su horario).
 */
/** ponerse al día al sumarse a mitad de temporada (modelo rápido) */
let quickCatchUp = false;

export function simulateDay(s: GameState, day: number, due?: number) {
  const human = s.humanClubId;
  // los partidos de los demás se juegan a su hora (y se van mostrando en vivo en la fecha);
  // el tuyo espera: lo mirás en vivo o se simula solo 2 horas después
  const mine = (f: Fixture) => f.homeId === human || f.awayId === human;
  const pending = (f: Fixture) =>
    fixtureDay(f) === day && !f.result && f.id !== s.liveFixtureId && (due === undefined || (mine(f) ? f.scheduledAt + MATCH_REAL_MS + 30_000 < due : f.scheduledAt <= due));
  // copas entre clubes de la IA (modelo rápido)
  playAiCupFixtures(s, day, pending);
  // liga (todos) y copas del jugador, con el motor completo, en orden de horario
  const list = s.fixtures.filter((f) => pending(f) && (isLeague(f) || f.homeId === human || f.awayId === human)).sort((a, b) => a.scheduledAt - b.scheduledAt);
  if (quickCatchUp) {
    const rng = rngOf(s);
    for (const f of list) if (!f.result) quickPlay(s, f, rng);
    saveRng(s, rng);
    for (const f of list) if (f.comp && f.comp !== 'league') afterCupResult(s, f);
  } else for (const f of list) if (!f.result) playFixture(s, f);
  // selecciones (23:00): convocatorias el día 20 y partidos de la última semana
  playIntlDay(s, day, due);
}

/**
 * Al empezar tu partido en vivo: los demás de esa competición y día que todavía no se jugaron
 * arrancan junto con el tuyo (se van mostrando en vivo desde ahora).
 */
export function kickoffSiblings(s: GameState, f: Fixture) {
  const before = new Set(s.fixtures.filter((x) => x.result).map((x) => x.id));
  simulateSiblings(s, f);
  const t = now(s);
  for (const x of s.fixtures) if (x.result && !before.has(x.id) && x.id !== f.id) x.shownFrom = Math.max(t, x.scheduledAt);
}

/** Después de tu partido: se juegan los demás partidos de esa misma competición y día. */
export function simulateSiblings(s: GameState, f: Fixture) {
  const day = fixtureDay(f);
  const comp = f.comp ?? 'league';
  if (comp === 'league') {
    for (const x of s.fixtures) if (isLeague(x) && fixtureDay(x) === day && !x.result && x.id !== s.liveFixtureId) playFixture(s, x);
  } else playAiCupFixtures(s, day, (x) => x.comp === comp);
}

/** @deprecated usar simulateDay */
export function simulateRound(s: GameState, round: number) {
  simulateDay(s, round);
}

// ------------------------------------------------------------------ paso del tiempo

/** Recuperación física por horas transcurridas. */
function recover(s: GameState, hours: number) {
  if (hours <= 0) return;
  for (const club of Object.values(s.clubs)) {
    if (club.isHuman) continue; // el plantel propio usa el reloj de recuperación (applyRecovery)
    const rate = recoveryPerHour(club);
    for (const pid of club.playerIds) {
      const p = s.players[pid];
      if (!p) continue;
      p.condition = Math.min(100, p.condition + rate * hours * (0.8 + p.skills.stamina / 250));
    }
  }
}

function newDayTasks(s: GameState, days: number) {
  // ofertas de otros clubes por tus jugadores y, a mitad de temporada, anuncios de retiro
  const crng = rngOf(s);
  for (let i = 0; i < days; i++) maybeTransferOffer(s, crng);
  if (s.day >= 18 && s.retireSeason !== s.season) {
    s.retireSeason = s.season;
    announceRetirements(s, crng);
  }
  // el día de la última fecha: partido despedida de los que se retiran
  if (s.day === 25 && s.farewellSeason !== s.season) {
    s.farewellSeason = s.season;
    farewellMatchDay(s);
  }
  saveRng(s, crng);
  for (let i = 0; i < days; i++) {
    for (const club of Object.values(s.clubs)) {
      for (const pid of club.playerIds) {
        const p = s.players[pid];
        if (p && p.injuryDays > 0) {
          p.injuryDays--;
          if (p.injuryDays === 0 && club.isHuman) addNews(s, 'recovered', { player: `${p.firstName} ${p.lastName}` });
        }
      }
      // sueldos (diarios) y sponsors
      const wages = club.playerIds.reduce((acc, id) => acc + (s.players[id]?.wage ?? 0), 0) / 7;
      if (club.isHuman) {
        record(s, 'wages', -Math.round(wages));
        dailySponsorIncome(s);
        // una hinchada enojada se va alejando; una eufórica atrae gente nueva
        const mood = finance(s).mood;
        club.fans = Math.max(1000, Math.round(club.fans * (mood < 20 ? 0.996 : mood >= 80 ? 1.003 : 1) * (marketingActive(s) ? 1.012 : 1)));
        // el ánimo vuelve de a poco a la normalidad
        changeMood(s, mood > 60 ? -0.5 : mood < 50 ? 0.5 : 0);
      } else club.money += Math.round(25_000 * s.leagueLevel - wages);
    }
  }
}

/**
 * Sincroniza el estado con el reloj: recuperación, mejoras terminadas, subastas,
 * y en modo "hora fija" juega automáticamente los partidos vencidos.
 */
export function sync(s: GameState): void {
  const t = now(s);
  const hours = (t - s.lastSync) / HOUR;
  if (hours > 0) recover(s, Math.min(hours, 72));
  applyRecovery(s);
  s.lastSync = t;

  for (const club of Object.values(s.clubs)) {
    const done = processUpgrades(club, t);
    if (club.isHuman) done.forEach((k) => addNews(s, 'upgradeDone', { facility: k, level: club.facilities[k].level }));
  }

  resolveAuctions(s);
  refreshMarket(s);
  processYouth(s);

  if (s.scheduleMode === 'fixed' && clockReady) {
    // avanzar días según la hora real
    const targetDay = Math.floor((t - s.seasonStart) / DAY);
    while (s.day < Math.min(targetDay, SEASON_DAYS)) {
      // los partidos de ese día que nadie miró se juegan solos
      simulateDay(s, s.day);
      s.day++;
      newDayTasks(s, 1);
      refreshMarket(s);
    }
    // tu partido arranca a la hora en punto (estés o no)
    const mineNow = s.fixtures.find((f) => !f.result && fixtureDay(f) === s.day && (f.homeId === s.humanClubId || f.awayId === s.humanClubId) && f.scheduledAt <= t && f.id !== s.liveFixtureId);
    if (mineNow) ensureKickoff(s, mineNow);
    // los partidos que ya terminaron (el tuyo, a los 5 minutos y medio si no lo estás mirando)
    simulateDay(s, s.day, t);
    if (s.day >= SEASON_DAYS) endSeason(s);
  }
}

/** Modo libre: pasar al día siguiente (juega lo pendiente de hoy). */
export function advanceDay(s: GameState): void {
  simulateDay(s, s.day);
  s.day++;
  // el reloj del juego salta al día siguiente (08:00)
  const target = s.seasonStart + s.day * DAY + 8 * HOUR;
  const t = now(s);
  if (target > t) s.timeOffset += target - t;
  newDayTasks(s, 1);
  sync(s);
  refreshMarket(s);
  if (s.day >= SEASON_DAYS) endSeason(s);
}

// ------------------------------------------------------------------ entrenamiento

export function trainSquad(s: GameState, drillId: string, playerIds: string[], reports: TrainingReport[] = []): TrainingGain[] {
  const drill = DRILLS.find((d) => d.id === drillId);
  if (!drill || trainingsLeft(s) <= 0) return [];
  const today = localDay(now(s));
  if (s.trainDay !== today) {
    s.trainDay = today;
    s.trainToday = 0;
  }
  s.trainToday = (s.trainToday ?? 0) + 1;
  track(s, now(s), 'train');
  const rng = rngOf(s);
  const club = humanClub(s);
  const players = playerIds.map((id) => s.players[id]).filter((p) => p && club.playerIds.includes(p.id));
  // una leyenda como ayudante de campo: +10% en los entrenamientos
  const gains = train(rng, players, drill, trainingBonus(club) * (activeRole(s, 'coach') ? 1.1 : 1), reports);
  bump(s, 'trainings');
  for (const r of reports) {
    const p = s.players[r.playerId];
    if (r.injuredDays && p) addNews(s, 'trainingInjury', { player: `${p.firstName} ${p.lastName}`, days: r.injuredDays });
  }
  saveRng(s, rng);
  return gains;
}

export function trainingsLeft(s: GameState): number {
  const today = localDay(now(s));
  return s.trainDay !== today ? MAX_TRAININGS_PER_DAY : Math.max(0, MAX_TRAININGS_PER_DAY - (s.trainToday ?? 0));
}

/** Descansos que todavía se pueden usar hoy (el límite diario o los que tengas, lo que sea menos). */
export function restsLeft(s: GameState): number {
  const used = s.restDay !== localDay(now(s)) ? 0 : s.restToday ?? 0;
  return Math.max(0, Math.min(s.items.rest, MAX_RESTS_PER_DAY - used));
}

/** Descansos usados hoy. */
export function restsUsedToday(s: GameState): number {
  return s.restDay !== localDay(now(s)) ? 0 : s.restToday ?? 0;
}

/** Cuánto falta para que se renueven los entrenamientos (y los videos): el próximo día. */
export function nextDayIn(s: GameState): number {
  const d = new Date(now(s));
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime() - now(s);
}

/** Número de día según la hora local del jugador (los límites diarios se renuevan a la medianoche de su país). */
export function localDay(ms: number): number {
  return Math.floor((ms - new Date(ms).getTimezoneOffset() * 60_000) / DAY);
}

// ------------------------------------------------------------------ objetos y videos

export function applyItem(s: GameState, kind: ItemKind, playerId: string): boolean {
  const p = s.players[playerId];
  if (!p || s.items[kind] <= 0) return false;
  if (kind === 'rest') {
    if (p.condition >= 100 || restsLeft(s) <= 0) return false;
    const today = localDay(now(s));
    if (s.restDay !== today) {
      s.restDay = today;
      s.restToday = 0;
    }
    s.restToday = (s.restToday ?? 0) + 1;
    p.condition = Math.min(100, p.condition + 25);
  } else if (kind === 'morale') {
    if (p.morale >= 100) return false;
    p.morale = Math.min(100, p.morale + 20);
  } else {
    if (p.injuryDays <= 0) return false;
    p.injuryDays = Math.max(0, p.injuryDays - 3);
  }
  s.items[kind]--;
  if (kind === 'rest') track(s, now(s), 'rest');
  return true;
}

/** Ver un video (anuncio) da un objeto. Límite diario igual para todos. */
export function rewardVideo(s: GameState, kind: ItemKind): boolean {
  const today = localDay(now(s));
  if (s.videosDay !== today) {
    s.videosDay = today;
    s.videosToday = 0;
    s.videosKind = {};
  }
  const k = s.videosKind ?? (s.videosKind = {});
  if ((k[kind] ?? 0) >= MAX_VIDEOS_PER_DAY) return false;
  k[kind] = (k[kind] ?? 0) + 1;
  s.videosToday++;
  track(s, now(s), 'video');
  s.items[kind]++;
  return true;
}

const ITEM_KINDS: ItemKind[] = ['rest', 'morale', 'medic'];

/** Videos que quedan hoy: de un tipo (5 por tipo), o en total si no se indica. */
export function videosLeft(s: GameState, kind?: ItemKind): number {
  const today = localDay(now(s));
  const used = (k: ItemKind) => (s.videosDay !== today ? 0 : s.videosKind?.[k] ?? 0);
  if (kind) return Math.max(0, MAX_VIDEOS_PER_DAY - used(kind));
  return ITEM_KINDS.reduce((a, k) => a + Math.max(0, MAX_VIDEOS_PER_DAY - used(k)), 0);
}

// ------------------------------------------------------------------ mercado

export function aiClubNames(s: GameState): string[] {
  return Object.values(s.clubs).filter((c) => !c.isHuman).map((c) => c.name);
}

/** Subastas que siempre tiene que haber activas (para que el mercado nunca esté vacío). */
export const MIN_AUCTIONS = 10;
export const MIN_FREE_AGENTS = 6;

/**
 * Mercado: cada día se renuevan los jugadores libres, y en todo momento se reponen
 * subastas para que siempre haya al menos MIN_AUCTIONS activas.
 */
export function refreshMarket(s: GameState, force = false) {
  const rng = rngOf(s);
  const club = humanClub(s);
  const base = baseQualityForLevel(s.leagueLevel);
  const t = now(s);
  if (force || s.marketDay !== s.day) {
    s.freeAgents = generateFreeAgents(rng, base, club.facilities.scouting.level, 8);
    s.marketDay = s.day;
  }
  const open = s.auctions.filter((a) => !a.sellerIsHuman && a.endsAt > t);
  const missing = MIN_AUCTIONS - open.length;
  if (missing > 0) {
    // lista vacía (partida nueva o volviste después de un rato): escalonada 2-3-5 min; si no, cada nueva dura 5 min
    const minutes = open.length === 0 ? AUCTION_TIERS_MIN : Array(missing).fill(AUCTION_NEW_MIN);
    s.auctions.push(...generateAuctions(rng, base, club.facilities.scouting.level, t, missing, aiClubNames(s), minutes, open.map((a) => a.player.position)));
  }
  if (s.freeAgents.length < MIN_FREE_AGENTS) s.freeAgents.push(...generateFreeAgents(rng, base, club.facilities.scouting.level, MIN_FREE_AGENTS - s.freeAgents.length));
  saveRng(s, rng);
}

/**
 * Recuperación de condición del plantel propio: +1 punto por cada intervalo
 * (20 min con Centro médico nivel 1). Devuelve cuántos puntos se aplicaron.
 */
export function applyRecovery(s: GameState): number {
  const club = humanClub(s);
  const t = now(s);
  const step = recoveryIntervalMs(club);
  if (!s.recoveryAnchor || s.recoveryAnchor > t) s.recoveryAnchor = t;
  const ticks = Math.floor((t - s.recoveryAnchor) / step);
  if (ticks <= 0) return 0;
  s.recoveryAnchor += ticks * step;
  for (const p of squadOf(s, club.id)) p.condition = Math.min(100, p.condition + ticks);
  return ticks;
}

/** ms hasta el próximo punto de recuperación. */
export function nextRecoveryIn(s: GameState): number {
  const step = recoveryIntervalMs(humanClub(s));
  const anchor = s.recoveryAnchor ?? now(s);
  return Math.max(0, anchor + step - now(s));
}

/** ms hasta que un jugador esté al 100%. */
export function fullRecoveryIn(s: GameState, p: Player): number {
  const missing = Math.ceil(100 - p.condition);
  if (missing <= 0) return 0;
  return nextRecoveryIn(s) + (missing - 1) * recoveryIntervalMs(humanClub(s));
}

export function tickAuctions(s: GameState): boolean {
  const rng = rngOf(s);
  let changed = false;
  const t = now(s);
  for (const a of s.auctions) {
    if (a.endsAt > t && aiReact(rng, a, t, aiClubNames(s))) changed = true;
  }
  saveRng(s, rng);
  if (resolveAuctions(s)) changed = true;
  // reponer subastas para que nunca falten jugadores en venta
  const before = s.auctions.length;
  refreshMarket(s);
  if (s.auctions.length !== before) changed = true;
  return changed;
}

function resolveAuctions(s: GameState): boolean {
  const t = now(s);
  let changed = false;
  const club = humanClub(s);
  s.auctions = s.auctions.filter((a) => {
    if (a.endsAt > t) return true;
    changed = true;
    const winner = settle(a);
    if (a.sellerIsHuman) {
      // venta de un jugador propio
      const p = s.players[a.player.id];
      if (winner === 'ai' || (winner === 'none' && a.aiMax >= a.startPrice)) {
        const price = Math.max(a.currentBid, a.startPrice);
        record(s, 'sales', price);
        club.playerIds = club.playerIds.filter((id) => id !== a.player.id);
        removeFromLineup(club, a.player.id);
        delete s.players[a.player.id];
        addNews(s, 'sold', { player: `${a.player.firstName} ${a.player.lastName}`, money: price });
      } else if (p) {
        const value = playerValue(p);
        addNews(s, 'unsoldWhy', { player: `${p.firstName} ${p.lastName}`, price: a.startPrice, value, suggest: suggestedSellPrice(value) });
      }
      return false;
    }
    if (winner === 'human' && club.money >= a.currentBid) {
      record(s, 'transfers', -a.currentBid);
      signPlayer(s, a.player);
      (s.signings ??= []).push({ playerId: a.player.id, price: a.currentBid, at: t });
      addNews(s, 'auctionWon', { player: `${a.player.firstName} ${a.player.lastName}`, money: a.currentBid });
    } else if (a.leader === 'human' || (winner === 'ai' && a.bids > 0 && a.leader !== null)) {
      if (a.leader === 'human' || a.bids > 1) addNews(s, 'auctionLost', { player: `${a.player.firstName} ${a.player.lastName}` });
    }
    return false;
  });
  return changed;
}

export function signPlayer(s: GameState, p: Player) {
  const club = humanClub(s);
  if (p.rarity === 'legend') bump(s, 'phenoms');
  p.stats = emptyStats();
  p.condition = Math.max(p.condition, 80);
  p.morale = 70;
  // contrato nuevo: al menos 3 temporadas
  p.contractYears = Math.max(p.contractYears ?? 0, 3);
  p.retiring = undefined;
  s.players[p.id] = p;
  club.playerIds.push(p.id);
  p.shirt = 0;
  assignShirts(squadOf(s, club.id));
}

export function removeFromLineup(club: Club, playerId: string) {
  club.lineup.starters = club.lineup.starters.filter((id) => id !== playerId);
  club.lineup.subs = club.lineup.subs.filter((id) => id !== playerId);
}

export function listForSale(s: GameState, playerId: string, startPrice: number): boolean {
  const club = humanClub(s);
  const p = s.players[playerId];
  if (!p || !club.playerIds.includes(playerId)) return false;
  if (s.auctions.some((a) => a.player.id === playerId)) return false;
  const rng = rngOf(s);
  const value = playerValue(p);
  s.auctions.push({
    id: `sell${p.id}`,
    player: p,
    startPrice,
    currentBid: 0,
    leader: null,
    endsAt: now(s) + 10 * 60_000,
    aiMax: Math.round(value * rng.range(0.6, 1.3)),
    bids: 0,
    sellerIsHuman: true,
  });
  saveRng(s, rng);
  return true;
}

export function releasePlayer(s: GameState, playerId: string) {
  const club = humanClub(s);
  const p = s.players[playerId];
  if (!p) return;
  // indemnización: medio año de sueldo por año de contrato restante (simplificado)
  record(s, 'compensation', -Math.round(p.wage * 4 * Math.max(1, p.contractYears)));
  club.playerIds = club.playerIds.filter((id) => id !== playerId);
  removeFromLineup(club, playerId);
  delete s.players[playerId];
}

// ------------------------------------------------------------------ fin de temporada

export function endSeason(s: GameState) {
  const rng = rngOf(s);
  const tbl = table(s);
  const pos = tbl.findIndex((r) => r.clubId === s.humanClubId) + 1;
  const club = humanClub(s);
  let outcome: SeasonHistory['outcome'] = 'stayed';
  const oldLevel = s.leagueLevel;
  // goleador de la liga
  awardTopScorer(s, 'league', clubCompEntries(s, 'league'));
  if (pos <= promotionSpots(oldLevel)) {
    outcome = pos === 1 ? 'champion' : 'promoted';
    bump(s, 'promotions');
    if (pos === 1) bump(s, 'leagueTitles');
    s.leagueLevel++;
    if (s.leagueLevel === CUP_UNLOCK_LEVEL) addNews(s, 'cupsUnlocked', {});
    addNews(s, 'starsPromoted', { n: s.leagueLevel });
  } else if (pos > LEAGUE_SIZE - RELEGATION_SPOTS && s.leagueLevel > 1) {
    outcome = 'relegated';
    s.leagueLevel--;
  }
  const prize = Math.round((LEAGUE_SIZE + 1 - pos) * 60_000 * oldLevel);
  record(s, 'prize', prize);
  // la hinchada vive la temporada
  changeMood(s, outcome === 'champion' ? 20 : outcome === 'promoted' ? 15 : outcome === 'relegated' ? -25 : pos <= LEAGUE_SIZE / 2 ? 3 : -6);
  sponsorsSeasonEnd(s, pos, outcome === 'relegated');
  s.history.push({ season: s.season, level: oldLevel, position: pos, outcome });
  closeCabinetSeason(s, oldLevel, pos, outcome);
  addNews(s, 'seasonEnd', { position: pos, prize, outcome });
  // clasificación a las copas de la temporada siguiente
  s.qualified = qualificationFor(pos);
  if (cupsUnlocked(s.leagueLevel)) {
    if (s.qualified.elite) addNews(s, 'qualified', { cup: 'elite' });
    if (s.qualified.continental) addNews(s, 'qualified', { cup: 'continental' });
    if (s.qualified.national) addNews(s, 'qualified', { cup: 'national' });
  }

  // envejecimiento y evolución del plantel humano
  for (const p of squadOf(s, club.id)) {
    p.age++;
    p.contractYears = Math.max(0, p.contractYears - 1);
    if (p.age >= 31) {
      const decline = p.age - 30;
      for (const k of ['pace', 'stamina', 'strength'] as const) p.skills[k] = Math.max(1, p.skills[k] - rng.int(0, decline));
    }
    // retiros anunciados en la temporada: queda en las leyendas del club
    if (p.retiring) {
      retirePlayer(s, p);
      addNews(s, 'retired', { player: `${p.firstName} ${p.lastName}`, age: p.age });
      club.playerIds = club.playerIds.filter((id) => id !== p.id);
      removeFromLineup(club, p.id);
      delete s.players[p.id];
      continue;
    }
    // lo que hizo en el club (para el historial y su despedida)
    const c = p.career ?? { seasons: 0, apps: 0, goals: 0, assists: 0 };
    p.career = { seasons: c.seasons + 1, apps: c.apps + p.stats.apps, goals: c.goals + p.stats.goals, assists: c.assists + p.stats.assists };
    p.stats = emptyStats();
    p.yellowCards = 0;
    p.suspensionMatches = 0;
    // contrato vencido: se va libre
    if (p.contractYears <= 0) {
      addNews(s, 'contractExpired', { player: `${p.firstName} ${p.lastName}` });
      club.playerIds = club.playerIds.filter((id) => id !== p.id);
      removeFromLineup(club, p.id);
      delete s.players[p.id];
    }
  }

  // (la cantera ahora trae candidatos cada 7 días: ver youth.ts)

  // nueva temporada
  s.season++;
  s.day = 0;
  // cada temporada la liga recibe una nueva hora al azar
  s.matchHour = pickMatchHour(rng);
  // la temporada siguiente arranca en la fecha del calendario mundial
  s.seasonStart = s.scheduleMode === 'fixed' ? globalSeasonStart(now(s) + HOUR) : startOfDay(now(s));
  populateLeague(s, rng, true);
  buildFixtures(s, rng);
  club.lineup = { ...autoLineup(squadOf(s, club.id), club.lineup.tactics), tactics: club.lineup.tactics };
  s.lastMatch = undefined;
  saveRng(s, rng);
  createCups(s);
  createIntl(s);
  refreshMarket(s, true);
}

/** Valida y corrige una alineación del humano (por ejemplo, tras ventas o lesiones). */
export function ensureValidLineup(s: GameState) {
  const club = humanClub(s);
  const ids = new Set(club.playerIds);
  const l = club.lineup;
  l.starters = l.starters.filter((id) => ids.has(id));
  l.subs = l.subs.filter((id) => ids.has(id) && !l.starters.includes(id));
  if (l.starters.length < 11) {
    const auto = autoLineup(squadOf(s, club.id), l.tactics);
    for (const id of auto.starters) if (l.starters.length < 11 && !l.starters.includes(id)) l.starters.push(id);
    l.subs = l.subs.filter((id) => !l.starters.includes(id));
  }
}

export function squadOverall(s: GameState, clubId: string): number {
  const c = s.clubs[clubId];
  if (!c) return Math.round(clubQuality(s, clubId));
  const ps = c.lineup.starters.map((id) => s.players[id]).filter(Boolean);
  if (!ps.length) return 0;
  return Math.round(ps.reduce((a, p) => a + overall(p), 0) / ps.length);
}

/** Venta inmediata a un club de la IA (60% del valor). */
export function quickSell(s: GameState, playerId: string): number {
  const club = humanClub(s);
  const p = s.players[playerId];
  if (!p || !club.playerIds.includes(playerId)) return 0;
  const price = Math.round((playerValue(p) * 0.6) / 5_000) * 5_000;
  record(s, 'sales', price);
  club.playerIds = club.playerIds.filter((id) => id !== playerId);
  removeFromLineup(club, playerId);
  delete s.players[playerId];
  return price;
}

/**
 * Cambia el modo de calendario de una partida existente sin perder la fecha actual.
 * 'fixed': los partidos vuelven a la hora de la liga (real); 'free': modo pruebas.
 */
export function setScheduleMode(s: GameState, mode: ScheduleMode) {
  if (s.scheduleMode === mode) return;
  const rng = rngOf(s);
  s.scheduleMode = mode;
  if (mode === 'fixed') {
    s.timeOffset = 0;
    if (!s.matchHour) s.matchHour = pickMatchHour(rng);
    // el día actual de la temporada pasa a ser hoy (o mañana si ya pasó la hora del partido)
    const tNow = realNow();
    const today = startOfDay(tNow);
    s.seasonStart = (tNow < today + s.matchHour * HOUR ? today : today + DAY) - s.day * DAY;
    s.lastSync = tNow;
  } else {
    s.seasonStart = startOfDay(now(s)) - s.day * DAY;
  }
  rescheduleFixtures(s);
  saveRng(s, rng);
}

/** Recalcula el horario de todos los partidos (liga a la hora de la liga, copas a la suya). */
/**
 * Partidos de liga con resultado pero cuya hora todavía no llegó: sólo pueden venir del error del
 * modo pruebas (se jugaban cuando uno quería). Se anulan para que se jueguen a la hora pactada:
 * la tabla vuelve atrás, se descuentan los goles y, en tu partido, lo que entró por ese partido.
 */
export function annulEarlyResults(s: GameState): number {
  if (s.scheduleMode !== 'fixed') return 0;
  const t = now(s);
  const early = s.fixtures.filter((f) => f.result && f.scheduledAt > t + 60_000);
  if (!early.length) return 0;
  const bad = early.filter((f) => isLeague(f));
  const human = s.humanClubId;
  // copas: la plata de premios de esos días (si era tu partido) y las llaves se abren de nuevo
  const myCupDays = new Set(early.filter((f) => !isLeague(f) && (f.homeId === human || f.awayId === human)).map((f) => fixtureDay(f)));
  if (myCupDays.size) {
    const fin = finance(s);
    const club = humanClub(s);
    fin.ledger = fin.ledger.filter((e) => {
      if (e.season === s.season && myCupDays.has(e.day) && (e.kind === 'prize' || e.kind === 'gate' || e.kind === 'shop')) {
        club.money -= e.amount;
        return false;
      }
      return true;
    });
  }
  const cupN = annulEarlyCupFixtures(s, early.filter((f) => !isLeague(f)));
  for (const f of bad) {
    const r = f.result!;
    for (const sc of r.scorers) {
      const p = s.players[sc.playerId];
      if (p && p.stats.goals > 0) p.stats.goals--;
    }
    if (f.homeId === human || f.awayId === human) {
      const mine = f.homeId === human ? r.homeGoals : r.awayGoals;
      const theirs = f.homeId === human ? r.awayGoals : r.homeGoals;
      const pr = progress(s);
      pr.goals = Math.max(0, pr.goals - mine);
      if (mine > theirs) pr.wins = Math.max(0, pr.wins - 1);
      // la taquilla, la tienda y el bono del sponsor de ese partido se devuelven
      const fin = finance(s);
      const day = fixtureDay(f);
      const club = humanClub(s);
      fin.ledger = fin.ledger.filter((e) => {
        if (e.season === s.season && e.day === day && (e.kind === 'gate' || e.kind === 'shop' || e.kind === 'sponsorBonus')) {
          club.money -= e.amount;
          return false;
        }
        return true;
      });
      for (const p of squadOf(s, human)) if (p.stats.apps > 0 && club.lineup.starters.includes(p.id)) p.stats.apps--;
      if (s.lastMatch?.fixtureId === f.id) s.lastMatch = undefined;
    }
    f.result = undefined;
    f.shownFrom = undefined;
  }
  const total = bad.length + cupN;
  if (total) {
    addNews(s, 'resultsAnnulled', { n: total });
    // fue un error del juego, no del usuario: se explica y se compensa
    const mine = early.some((f) => f.homeId === human || f.awayId === human);
    if (mine) {
      s.items.rest++;
      s.items.morale++;
      s.annulNotice = { n: total, at: t };
    }
  }
  return total;
}

/**
 * Partidas en curso: las copas pasan al horario nuevo (6 horas de tu liga). Un partido de hoy cuyo
 * horario nuevo ya pasó (o está muy cerca) se queda en su hora de antes, para no jugarse sin aviso.
 */
export function spreadCupHours(s: GameState) {
  const t = now(s);
  for (const f of s.fixtures) {
    if (f.result || isLeague(f) || f.id === s.liveFixtureId) continue;
    const at = s.seasonStart + fixtureDay(f) * DAY + cupHour(f.comp as CupId, s.matchHour) * HOUR;
    if (at === f.scheduledAt) continue;
    if (fixtureDay(f) > s.day || (at > t + 30 * 60_000 && f.scheduledAt > t + 30 * 60_000)) f.scheduledAt = at;
  }
  // selecciones: lejos de tu liga y de tu copa
  for (const f of s.intl?.fixtures ?? []) {
    if (f.result || f.id === s.intl?.liveId) continue;
    const at = s.seasonStart + f.day * DAY + intlHour(s.matchHour) * HOUR;
    if (at === f.scheduledAt) continue;
    if (f.day > s.day || (at > t + 30 * 60_000 && f.scheduledAt > t + 30 * 60_000)) f.scheduledAt = at;
  }
}

export function rescheduleFixtures(s: GameState) {
  for (const f of s.fixtures) {
    const hour = isLeague(f) ? s.matchHour : cupHour(f.comp as CupId, s.matchHour);
    f.scheduledAt = s.seasonStart + fixtureDay(f) * DAY + hour * HOUR;
  }
  for (const f of s.intl?.fixtures ?? []) f.scheduledAt = s.seasonStart + f.day * DAY + intlHour(s.matchHour) * HOUR;
}

/** Partidas guardadas antes de las copas: se agregan para la temporada actual. */
export function ensureCups(s: GameState) {
  if (!s.ext) s.ext = {};
  // finanzas: partidas viejas sin ofertas de sponsors
  const fin = finance(s);
  if (!fin.offers.length && Object.keys(fin.sponsors).length < 3) {
    const free = (['main', 'stadium', 'kit'] as const).filter((sl) => !fin.sponsors[sl]);
    for (const sl of free) fin.offers.push(...generateOffers(s, sl));
  }
  // Copa de Ascenso para partidas existentes en la División 1 (si todavía no empezó)
  if (s.leagueLevel === 1 && s.cups && !s.cups.promo && s.day < 2) {
    createPromoCup(s);
    rescheduleFixtures(s);
  }
  // partidas existentes: si corresponde torneo de selecciones y todavía hay tiempo, se arma
  if (!s.intl && intlKindFor(s.season, s.leagueLevel) && s.day < CALLUP_DAY) createIntl(s);
  if (s.cups) {
    enforceCupLocks(s);
    return;
  }
  for (const f of s.fixtures) {
    f.comp = f.comp ?? 'league';
    f.day = f.day ?? f.round;
  }
  createCups(s);
  rescheduleFixtures(s);
  // copas cuyos días ya pasaron se juegan solas
  for (let d = 0; d < s.day; d++) {
    playAiCupFixtures(s, d);
    for (const f of s.fixtures) if (fixtureDay(f) === d && !f.result && !isLeague(f)) playFixture(s, f);
  }
}
