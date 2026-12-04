/**
 * COPA RELÁMPAGO (evento de la semana 1): 5 rondas (16avos → final), se abre una por día.
 * Los rivales se miden contra TU equipo (más débiles al principio, más fuertes en la final),
 * así es pareja para todos, sin importar la división. Es eliminación: con empate, alargue y
 * penales. Dos intentos por día (el partido y un reintento si perdés).
 * Los otros clubes de tu liga también la juegan (según su nivel): el ranking siempre está lleno.
 */
import { addNews, humanClub, matchInput, now, squadOverall, type GameState } from './career';
import type { ExtClub } from './clubs';
import { initialsOf, randomIdentity } from './design';
import { badgeId } from './events';
import { evState, eventWeekOf, seasonDayOf, track } from './eventsTrack';
import { record } from './finance';
import { practiceEffects, rotationLineup } from './friendly';
import { MatchSim, type MatchResult } from './match';
import { CLUB_COLORS, randomClubName, shortName } from './names';
import { Rng } from './rng';
import { generateSquad } from './squad';
import { autoLineup, defaultTactics } from './tactics';

export const CUP_ROUNDS = 5;
/** rival = tu media + esto, ronda por ronda */
const OFFSETS = [-6, -3, 0, 3, 6];
/** puntos para el ranking por cada ronda ganada */
export const ROUND_POINTS = [10, 20, 30, 40, 60];
/** plata por ronda ganada (× nivel de la división) */
export const ROUND_MONEY = [20_000, 30_000, 40_000, 60_000, 100_000];
export const TRIES_PER_DAY = 2;

export interface FlashCup {
  /** rondas ganadas (0-5) */
  won: number;
  /** intentos usados hoy */
  triesDay: number;
  tries: number;
  log: { round: number; score: [number, number]; pens?: [number, number]; win: boolean }[];
}

export function cupOf(s: GameState, t: number): FlashCup {
  const ev = evState(s, t);
  if (!ev.cup) ev.cup = { won: 0, triesDay: -1, tries: 0, log: [] };
  return ev.cup;
}

/** ¿Es la semana de la Copa? */
export const cupWeek = (t: number) => eventWeekOf(t) === 0;
/** rondas abiertas hasta hoy (una por día) */
export const roundsOpen = (t: number) => Math.min(CUP_ROUNDS, seasonDayOf(t) + 1);

export function triesLeft(s: GameState, t: number): number {
  const c = cupOf(s, t);
  const day = evState(s, t).day;
  return c.triesDay === day ? Math.max(0, TRIES_PER_DAY - c.tries) : TRIES_PER_DAY;
}

export type CupStatus = 'champion' | 'play' | 'wait' | 'noTries' | 'closed';
export function cupStatus(s: GameState, t: number): CupStatus {
  if (!cupWeek(t)) return 'closed';
  const c = cupOf(s, t);
  if (c.won >= CUP_ROUNDS) return 'champion';
  if (c.won >= roundsOpen(t)) return 'wait';
  if (triesLeft(s, t) <= 0) return 'noTries';
  return 'play';
}

const hash = (x: string) => {
  let h = 2166136261;
  for (let i = 0; i < x.length; i++) {
    h ^= x.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
};

/** Rival de una ronda (el mismo para todos esa temporada; su nivel, según tu equipo). */
export function cupRival(s: GameState, round: number) {
  const season = evState(s, now(s)).season;
  const rng = new Rng(hash(`flash-${season}-${round}`));
  const name = randomClubName(rng, new Set(Object.values(s.clubs).map((c) => c.name)));
  const colors = rng.pick(CLUB_COLORS);
  const q = squadOverall(s, s.humanClubId) + OFFSETS[round];
  return { name, colors, q, seed: rng.int(1, 2 ** 31), formation: rng.pick(['4-4-2', '4-3-3', '4-2-3-1', '3-5-2', '4-3-1-2', '5-3-2']) };
}

/** Arma el partido de la ronda que sigue (eliminación: alargue y penales si empatan). */
export function createCupMatch(s: GameState, humanWatching: boolean): MatchSim {
  const round = cupOf(s, now(s)).won;
  const r = cupRival(s, round);
  const home = matchInput(s, s.humanClubId, !humanWatching);
  if (s.rotatePractice) home.lineup = rotationLineup(s, home.lineup.tactics);
  const id = `flash_${round}`;
  const identity = randomIdentity(new Rng(r.seed), r.colors, initialsOf(r.name));
  const e: ExtClub = { id, name: r.name, short: shortName(r.name), colors: { primary: r.colors[0], secondary: r.colors[1] }, ...identity, quality: r.q, seed: r.seed, tactics: defaultTactics(r.formation), origin: '' };
  s.ext[id] = e;
  const squad = generateSquad(new Rng(r.seed), r.q);
  const away = { clubId: id, name: r.name, short: e.short, colors: e.colors, squad, lineup: autoLineup(squad, e.tactics), aiControlled: true, kits: e.kits, crest: e.crest };
  return new MatchSim(home, away, (Date.now() ^ r.seed) >>> 0, { carry: [0, 0] });
}

/** Resultado de la ronda: efectos en el plantel, intentos, premio y avance. */
export function applyCupResult(s: GameState, r: MatchResult): { win: boolean; round: number; money: number; champion: boolean } {
  const t = now(s);
  const c = cupOf(s, t);
  const day = evState(s, t).day;
  if (c.triesDay !== day) {
    c.triesDay = day;
    c.tries = 0;
  }
  c.tries++;
  const round = c.won;
  const [hg, ag] = r.score;
  const win = hg > ag || (hg === ag && !!r.pens && r.pens[0] > r.pens[1]);
  const rng = new Rng(s.rngState ^ 0xf1a5);
  practiceEffects(s, r, win ? 'W' : hg === ag ? 'D' : 'L', rng);
  s.rngState = rng.getState() ^ 0xf1a5;
  // misiones del día
  if (win) track(s, t, 'win');
  track(s, t, 'goals', hg);
  if (ag === 0) track(s, t, 'clean');
  c.log.push({ round, score: [hg, ag], ...(r.pens ? { pens: r.pens } : {}), win });
  let money = 0;
  let champion = false;
  if (win) {
    c.won++;
    money = ROUND_MONEY[round] * s.leagueLevel;
    record(s, 'prize', money);
    if (c.won >= CUP_ROUNDS) {
      champion = true;
      const ev = evState(s, t);
      const id = badgeId(ev.season, 'flash');
      if (!ev.badges.includes(id)) ev.badges.push(id);
      addNews(s, 'flashChampion', { money });
    } else addNews(s, 'flashRound', { round: round + 1, money });
  }
  return { win, round, money, champion };
}

/** puntos de tu Copa */
export function cupPoints(c: FlashCup): number {
  return ROUND_POINTS.slice(0, c.won).reduce((a, b) => a + b, 0);
}

/**
 * Ranking de tu liga: los otros clubes también juegan la Copa (según su nivel). Sus rondas se
 * van revelando día a día (como si las jugaran), así la tabla se mueve toda la semana.
 */
export function cupRanking(s: GameState, t: number): { clubId: string; name: string; points: number; won: number; you: boolean }[] {
  const season = evState(s, t).season;
  const me = humanClub(s);
  const open = cupWeek(t) ? roundsOpen(t) : CUP_ROUNDS;
  const rows = Object.values(s.clubs)
    .map((c) => {
      if (c.id === me.id) {
        const won = cupOf(s, t).won;
        return { clubId: c.id, name: c.name, points: cupPoints(cupOf(s, t)), won, you: true };
      }
      // la IA: chance de ganar cada ronda según su nivel frente a la liga
      const rng = new Rng(hash(`flashAI-${season}-${c.id}`));
      const edge = (squadOverall(s, c.id) - squadOverall(s, me.id)) / 20;
      let won = 0;
      for (let r = 0; r < CUP_ROUNDS; r++) {
        const p = Math.max(0.15, Math.min(0.95, [0.86, 0.72, 0.56, 0.42, 0.32][r] + edge));
        if (rng.next() < p) won++;
        else break;
      }
      won = Math.min(won, open);
      return { clubId: c.id, name: c.name, points: ROUND_POINTS.slice(0, won).reduce((a, b) => a + b, 0), won, you: false };
    });
  return rows.sort((a, b) => b.points - a.points || Number(b.you) - Number(a.you));
}
