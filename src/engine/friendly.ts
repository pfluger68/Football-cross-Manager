/**
 * AMISTOSOS Y DESAFÍOS
 *  - Amistoso: contra un rival de tu liga o un "rival sorpresa" de tu nivel.
 *  - Desafío por link: tu equipo se codifica en un link; quien lo abre juega contra
 *    tu equipo (dirigido por la IA con tu táctica).
 * No suman puntos, premios ni recursos, pero SÍ cansan, cambian la moral y puede
 * haber lesiones.
 */
import { cleanName } from './profanity';
import { track } from './eventsTrack';
import { addNews, baseQualityForLevel, humanClub, localDay, matchInput, now, squadOf, type GameState } from './career';
import { matchGrowth } from './training';
import type { ExtClub } from './clubs';
import { crestOf, initialsOf, kitsOf, randomIdentity } from './design';
import { MatchSim, type MatchResult, type MatchTeamInput } from './match';
import { CLUB_COLORS, randomClubName, shortName } from './names';
import { bump } from './achievements';
import { recordFriendResult } from './friends';
import { emptyStats, overall } from './player';
import { Rng } from './rng';
import { generateSquad } from './squad';
import { autoLineup, defaultTactics } from './tactics';
import { SKILLS, type ClubKits, type CrestDesign, type Lineup, type Player, type Position, type Tactics } from './types';

// ------------------------------------------------------------------ desafíos por link

export interface ChallengeTeam {
  v: 1;
  manager: string;
  name: string;
  short: string;
  crest: CrestDesign;
  kits: ClubKits;
  tactics: Tactics;
  ovr: number;
  /** jugadores compactos: nombre, apellido, nacionalidad, edad, altura, puesto, dorsal y habilidades
   *  (+ id real, condición y moral, para los desafíos en vivo) */
  players: { f: string; l: string; n: string; a: number; h: number; p: Position; s: number; k: number[]; i?: string; c?: number; m?: number }[];
  /** identificador del mánager (para saber si está conectado y desafiarlo en vivo) */
  uid?: string;
}

function toB64(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromB64(code: string): string {
  const b64 = code.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '==='.slice((b64.length + 3) % 4));
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

/** Codifica tu once titular + suplentes en un texto para compartir. */
export function encodeChallenge(s: GameState, uid?: string): string {
  return toB64(JSON.stringify(challengeTeam(s, uid)));
}

/** Foto de tu equipo (once, suplentes, táctica, condición y moral) para desafíos. */
export function challengeTeam(s: GameState, uid?: string): ChallengeTeam {
  const club = humanClub(s);
  const ids = [...club.lineup.starters, ...club.lineup.subs];
  const players = ids.map((id) => s.players[id]).filter(Boolean);
  const ct: ChallengeTeam = {
    v: 1,
    manager: s.managerName,
    name: club.name,
    short: club.short,
    crest: crestOf(club),
    kits: kitsOf(club),
    tactics: club.lineup.tactics,
    ovr: Math.round(players.slice(0, 11).reduce((a, p) => a + overall(p), 0) / Math.max(1, Math.min(11, players.length))),
    players: players.map((p) => ({
      f: p.firstName, l: p.lastName, n: p.nationality, a: p.age, h: p.height, p: p.position, s: p.shirt, k: SKILLS.map((k) => p.skills[k]),
      i: p.id, c: Math.round(p.condition), m: Math.round(p.morale),
    })),
    ...(uid ? { uid } : {}),
  };
  return ct;
}

/** Nombres que llegan de otro jugador: sin insultos (se tapan con asteriscos). */
export function sanitizeTeam(ct: ChallengeTeam): ChallengeTeam {
  return { ...ct, name: cleanName(String(ct.name ?? '')).slice(0, 40), manager: cleanName(String(ct.manager ?? '')).slice(0, 30) };
}

export function decodeChallenge(code: string): ChallengeTeam | null {
  try {
    const ct = JSON.parse(fromB64(code)) as ChallengeTeam;
    if (ct.v !== 1 || !Array.isArray(ct.players) || ct.players.length < 11) return null;
    return sanitizeTeam(ct);
  } catch {
    return null;
  }
}

function challengeSquad(ct: ChallengeTeam): Player[] {
  return ct.players.map((x, i) => {
    const skills = {} as Player['skills'];
    SKILLS.forEach((k, j) => (skills[k] = Math.max(1, Math.min(99, Number(x.k[j]) || 30))));
    return {
      id: x.i ?? `ch${i}`, firstName: x.f, lastName: x.l, nationality: x.n, age: x.a, height: x.h || 180, position: x.p, altPositions: [],
      skills, potential: 0, rarity: 'normal', condition: x.c ?? 100, morale: x.m ?? 75, trainingProgress: {}, injuryDays: 0, suspensionMatches: 0,
      yellowCards: 0, wage: 0, contractYears: 1, stats: emptyStats(), shirt: x.s,
    };
  });
}

// ------------------------------------------------------------------ rivales

export type FriendlyOpponent = { kind: 'club'; id: string } | { kind: 'surprise' } | { kind: 'challenge'; team: ChallengeTeam };

/** Registra al rival (para mostrarlo en el informe) y arma su equipo para el partido. */
function opponentInput(s: GameState, opp: FriendlyOpponent): MatchTeamInput {
  if (opp.kind === 'club') return matchInput(s, opp.id, true);
  if (opp.kind === 'challenge') return challengeInput(s, opp.team, true);
  // rival sorpresa de tu nivel
  return surpriseInput(s);
}

/**
 * Equipo armado desde una foto (link o desafío en vivo). Con `asHuman`, es TU equipo (para que los
 * efectos del partido se apliquen a tus jugadores); si no, se registra como club externo.
 */
export function challengeInput(s: GameState, ct: ChallengeTeam, aiControlled: boolean, asHuman = false): MatchTeamInput {
  {
    const squad = challengeSquad(ct);
    const id = asHuman ? s.humanClubId : `challenge_${ct.short}`;
    const colors = { primary: ct.kits.home.primary, secondary: ct.kits.home.secondary };
    if (!asHuman) {
      s.ext[id] = { id, name: ct.name, short: ct.short, colors, crest: ct.crest, kits: ct.kits, quality: ct.ovr, seed: 0, tactics: ct.tactics, origin: '' };
    }
    // el orden del link respeta titulares y suplentes del que desafía
    const lineup = { starters: squad.slice(0, 11).map((p) => p.id), subs: squad.slice(11).map((p) => p.id), tactics: { ...ct.tactics, instructions: [...ct.tactics.instructions] } };
    return { clubId: id, name: ct.name, short: ct.short, colors, squad, lineup, aiControlled, kits: ct.kits, crest: ct.crest };
  }
}

/** Rival sorpresa de tu nivel. */
function surpriseInput(s: GameState): MatchTeamInput {
  const rng = new Rng((Date.now() ^ s.rngState) >>> 0);
  const used = new Set(Object.values(s.clubs).map((c) => c.name));
  const name = randomClubName(rng, used);
  const colors = rng.pick(CLUB_COLORS);
  const identity = randomIdentity(rng, colors, initialsOf(name));
  const q = baseQualityForLevel(s.leagueLevel) + rng.gauss() * 3;
  const id = `friendly_${rng.int(0, 1e9).toString(36)}`;
  const e: ExtClub = {
    id, name, short: shortName(name), colors: { primary: colors[0], secondary: colors[1] }, ...identity, quality: q, seed: rng.int(1, 2 ** 31),
    tactics: defaultTactics(rng.pick(['4-4-2', '4-3-3', '4-2-3-1', '3-5-2', '4-3-1-2', '4-2-2-2'])), origin: '',
  };
  s.ext[id] = e;
  const squad = generateSquad(new Rng(e.seed), q);
  return { clubId: id, name, short: e.short, colors: e.colors, squad, lineup: autoLineup(squad, e.tactics), aiControlled: true, kits: e.kits, crest: e.crest };
}

export function createFriendly(s: GameState, opp: FriendlyOpponent, humanWatching: boolean): MatchSim {
  const home = matchInput(s, s.humanClubId, !humanWatching);
  if (s.rotatePractice) home.lineup = rotationLineup(s, home.lineup.tactics);
  const away = opponentInput(s, opp);
  return new MatchSim(home, away, (Date.now() ^ 0x9e3779b9) >>> 0);
}

/** Efectos del amistoso sobre tu plantel: cansancio, moral y lesiones (sin puntos ni premios). */
export function applyFriendly(s: GameState, sim: MatchSim, r: MatchResult, challenge?: ChallengeTeam) {
  const rng = new Rng(s.rngState ^ 0xf00d);
  // (en un desafío en vivo podés ser local o visitante)
  const side = sim.teams[0].input.clubId === s.humanClubId ? 0 : 1;
  const hg = r.score[side];
  const ag = r.score[1 - side];
  const res = hg > ag ? 'W' : hg < ag ? 'L' : 'D';
  if (res === 'W') bump(s, 'friendlyWins');
  // misiones del día
  const t = now(s);
  track(s, t, 'friendly');
  if (res === 'W') track(s, t, 'win');
  track(s, t, 'goals', hg);
  if (ag === 0) track(s, t, 'clean');
  if (challenge) {
    bump(s, 'challenges');
    recordFriendResult(s, challenge, hg, ag);
  }
  practiceEffects(s, r, res, rng);
  s.rngState = rng.getState() ^ 0xf00d;
  const names: Record<string, string> = {};
  for (const tm of sim.teams) for (const sp of tm.all) names[sp.p.id] = `${sp.p.firstName[0]}. ${sp.p.lastName}`;
  s.lastMatch = { fixtureId: challenge ? 'challenge' : 'friendly', result: r, homeId: sim.teams[0].input.clubId, awayId: sim.teams[1].input.clubId, names };
  addNews(s, challenge ? 'challengeResult' : 'friendlyResult', { opp: sim.teams[1 - side].input.name, score: `${hg}-${ag}` });
}

/** Jugadores disponibles (para avisar si el plantel está muy cansado antes de un amistoso). */
export function tiredStarters(s: GameState): number {
  const club = humanClub(s);
  return squadOf(s, club.id).filter((p) => club.lineup.starters.includes(p.id) && p.condition < 50).length;
}

/** Partidos de práctica por día que le dan experiencia a cada jugador (para que no se abuse). */
export const PRACTICE_XP_PER_DAY = 2;
/** La experiencia de un partido de práctica, comparada con uno oficial. */
export const PRACTICE_XP = 0.6;

/**
 * Lo que le pasa a TU plantel en un partido de práctica (amistoso, desafío o Academia),
 * igual que en uno oficial: cansancio, moral, lesiones y experiencia para los jóvenes.
 */
export function practiceEffects(s: GameState, r: MatchResult, res: 'W' | 'D' | 'L', rng: Rng) {
  const club = humanClub(s);
  const mine = new Set(club.playerIds);
  const today = localDay(now(s));
  let grew = 0;
  for (const pr of r.players) {
    if (!mine.has(pr.id)) continue;
    const p = s.players[pr.id];
    p.condition = pr.condition;
    p.morale = Math.max(5, Math.min(100, p.morale + (res === 'W' ? 3 : res === 'L' ? -2 : 1)));
    if (pr.injured) {
      const med = club.facilities.medical.level;
      p.injuryDays = Math.max(1, Math.round(rng.int(1, 7) * (1 - 0.06 * (med - 1))));
      addNews(s, 'injury', { player: `${p.firstName} ${p.lastName}`, days: p.injuryDays });
    }
    // experiencia (con tope diario por jugador)
    if (p.practiceDay !== today) { p.practiceDay = today; p.practiceN = 0; }
    if ((p.practiceN ?? 0) < PRACTICE_XP_PER_DAY && pr.minutes > 0) {
      p.practiceN = (p.practiceN ?? 0) + 1;
      if (matchGrowth(p, pr.minutes, pr.rating, rng, PRACTICE_XP)) grew++;
    }
  }
  if (grew) addNews(s, 'practiceGrowth', { n: grew });
}

/**
 * Once alternativo para amistosos y Academia: suplentes y juveniles descansados primero,
 * así los titulares descansan y los demás suman minutos. Si no alcanzan, completa con titulares.
 */
export function rotationLineup(s: GameState, tactics: Tactics): Lineup {
  const club = humanClub(s);
  const squad = squadOf(s, club.id).filter((p) => p.injuryDays <= 0 && p.suspensionMatches <= 0);
  const starters = new Set(club.lineup.starters);
  const others = squad.filter((p) => !starters.has(p.id));
  const pool = [...others];
  if (!pool.some((p) => p.position === 'GK')) {
    const gk = squad.filter((p) => p.position === 'GK').sort((a, b) => b.condition - a.condition)[0];
    if (gk) pool.push(gk);
  }
  // si no llegan a 11, los titulares más frescos
  const fill = squad.filter((p) => starters.has(p.id) && !pool.includes(p)).sort((a, b) => b.condition - a.condition);
  while (pool.length < 11 && fill.length) pool.push(fill.shift()!);
  const xi = autoLineup(pool, tactics);
  // suplentes: los demás (también los titulares, por si hace falta)
  const used = new Set(xi.starters);
  const subs = squad.filter((p) => !used.has(p.id)).sort((a, b) => overall(b) - overall(a)).slice(0, 7).map((p) => p.id);
  return { ...xi, subs };
}

/** Promesas (hasta 21, con margen) que casi no juegan: conviene darles rodaje. */
export function benchProspects(s: GameState): Player[] {
  const club = humanClub(s);
  return squadOf(s, club.id).filter((p) => p.age <= 21 && p.potential - overall(p) >= 6 && !club.lineup.starters.includes(p.id) && p.injuryDays <= 0);
}
