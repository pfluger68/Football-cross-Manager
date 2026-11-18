/**
 * ACADEMIA DE ESTRATEGAS
 * Mientras esperás tu partido oficial: 8 rivales, cada uno con un estilo bien marcado.
 * Antes de jugar, el asistente te explica cómo juega y cómo ganarle (formación y ajustes).
 * Se juega con tu plantel pero NO cansa, no lesiona y no cambia tu táctica oficial
 * (el plan es sólo para ese partido). Sirve para aprender el juego.
 *
 * Premios (todos de orgullo, nada que dé ventaja en la liga):
 *  - estrellas por rival: ★ ganar · ★★ ganar por 2+ · ★★★ ganar por 2+ sin recibir goles;
 *  - "Copa del Estratega" al vencer a los 8;
 *  - título de "Gran Maestro Táctico" con las 24 estrellas (se muestra junto a tu nombre).
 */
import { rotationLineup } from './friendly';
import { addNews, matchInput, squadOverall, type GameState } from './career';
import { bump } from './achievements';
import type { ExtClub } from './clubs';
import { initialsOf, randomIdentity } from './design';
import { MatchSim, type MatchTeamInput } from './match';
import { CLUB_COLORS } from './names';
import { Rng } from './rng';
import { generateSquad } from './squad';
import { autoLineup, defaultTactics } from './tactics';
import type { Tactics } from './types';

type Patch = Partial<Omit<Tactics, 'instructions' | 'formation'>>;

export interface AcademyRival {
  id: string;
  icon: string;
  formation: string;
  patch: Patch;
  /** calidad respecto de tu once (para que siempre sea un desafío parejo) */
  qOffset: number;
  /** cómo ganarle: formación sugerida y ajustes (cada uno con su explicación en i18n) */
  counter: { formation: string; tips: { key: string; patch: Patch }[] };
}

export const ACADEMY: AcademyRival[] = [
  {
    id: 'wall', icon: '🧱', formation: '5-3-2', qOffset: -4,
    patch: { mentality: -2, defensiveLine: 0, pressing: 0, defWidth: 0, focus: 'center' },
    counter: { formation: '4-3-3', tips: [{ key: 'wings', patch: { focus: 'wings' } }, { key: 'patience', patch: { passing: 'short', mentality: 1 } }] },
  },
  {
    id: 'press', icon: '🔥', formation: '4-3-3', qOffset: -2,
    patch: { pressing: 2, defensiveLine: 2, mentality: 1, passing: 'short' },
    counter: { formation: '4-2-3-1', tips: [{ key: 'long', patch: { passing: 'long' } }, { key: 'counter', patch: { counterAttack: true } }] },
  },
  {
    id: 'tiki', icon: '🔁', formation: '4-3-3', qOffset: -1,
    patch: { passing: 'short', mentality: 0, pressing: 1, focus: 'center' },
    counter: { formation: '4-4-2', tips: [{ key: 'pressHigh', patch: { pressing: 2 } }, { key: 'closeCenter', patch: { defWidth: 0 } }] },
  },
  {
    id: 'route1', icon: '🚀', formation: '4-4-2', qOffset: 0,
    patch: { passing: 'long', focus: 'center', mentality: 0 },
    counter: { formation: '4-1-4-1', tips: [{ key: 'short', patch: { passing: 'short' } }, { key: 'lowLine', patch: { defensiveLine: 0 } }] },
  },
  {
    id: 'wings', icon: '↔️', formation: '4-4-2', qOffset: 1,
    patch: { focus: 'wings', mentality: 1 },
    counter: { formation: '5-3-2', tips: [{ key: 'coverWings', patch: { defWidth: 2 } }, { key: 'counter', patch: { counterAttack: true } }] },
  },
  {
    id: 'counter', icon: '⚡', formation: '4-5-1', qOffset: 2,
    patch: { mentality: -1, counterAttack: true, defensiveLine: 0 },
    counter: { formation: '4-2-3-1', tips: [{ key: 'safeLine', patch: { defensiveLine: 1, mentality: 0 } }, { key: 'short', patch: { passing: 'short' } }] },
  },
  {
    id: 'allout', icon: '⚔️', formation: '3-4-3', qOffset: 3,
    patch: { mentality: 2, defensiveLine: 2, pressing: 2 },
    counter: { formation: '4-4-2', tips: [{ key: 'counter', patch: { counterAttack: true, mentality: -1 } }, { key: 'long', patch: { passing: 'long' } }] },
  },
  {
    id: 'champion', icon: '👑', formation: '4-2-3-1', qOffset: 5,
    patch: { mentality: 0, pressing: 1, passing: 'mixed' },
    counter: { formation: '4-2-3-1', tips: [{ key: 'rested', patch: {} }, { key: 'adapt', patch: {} }] },
  },
];

export interface AcademyState {
  stars: Record<string, number>;
  /** fecha en que ganaste la Copa del Estratega (los 8 vencidos) */
  cup?: number;
  /** fecha en que lograste las 24 estrellas */
  master?: number;
}

export function academy(s: GameState): AcademyState {
  if (!s.academy) s.academy = { stars: {} };
  return s.academy;
}

/** Cada rival se habilita al vencer al anterior. */
export function academyUnlocked(s: GameState, index: number): boolean {
  if (index === 0) return true;
  return (academy(s).stars[ACADEMY[index - 1].id] ?? 0) > 0;
}

export function totalStars(s: GameState): number {
  return Object.values(academy(s).stars).reduce((a, b) => a + b, 0);
}

export function rivalTactics(r: AcademyRival): Tactics {
  return { ...defaultTactics(r.formation), ...r.patch };
}

/** El plan sugerido: tu táctica con la formación y los ajustes para ganarle a ese rival. */
export function suggestedPlan(base: Tactics, r: AcademyRival): Tactics {
  let t: Tactics = { ...base, formation: r.counter.formation, instructions: Array(11).fill('normal') };
  for (const tip of r.counter.tips) t = { ...t, ...tip.patch };
  return t;
}

export function starsFor(mine: number, theirs: number): number {
  if (mine <= theirs) return 0;
  if (mine - theirs >= 2 && theirs === 0) return 3;
  if (mine - theirs >= 2) return 2;
  return 1;
}

/** Arma el partido de la academia con tu plantel y el plan elegido (no toca tu táctica oficial). */
export function createAcademyMatch(s: GameState, r: AcademyRival, plan: Tactics, rivalName: string, humanWatching: boolean): MatchSim {
  const home = matchInput(s, s.humanClubId, !humanWatching);
  const sameShape = home.lineup.tactics.formation === plan.formation;
  home.lineup = sameShape ? { ...home.lineup, tactics: plan } : { ...autoLineup(home.squad, plan), tactics: plan };
  if (s.rotatePractice) home.lineup = rotationLineup(s, plan);
  const id = `academy_${r.id}`;
  const seed = Array.from(r.id).reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7);
  const rng = new Rng(seed);
  const colors = CLUB_COLORS[seed % CLUB_COLORS.length];
  const identity = randomIdentity(rng, colors, initialsOf(rivalName));
  const q = squadOverall(s, s.humanClubId) + r.qOffset;
  const tactics = rivalTactics(r);
  const e: ExtClub = { id, name: rivalName, short: initialsOf(rivalName).slice(0, 3), colors: { primary: colors[0], secondary: colors[1] }, ...identity, quality: q, seed, tactics, origin: '' };
  s.ext[id] = e;
  const squad = generateSquad(new Rng(seed ^ Date.now()), q);
  const away: MatchTeamInput = { clubId: id, name: rivalName, short: e.short, colors: e.colors, squad, lineup: autoLineup(squad, tactics), aiControlled: true, kits: e.kits, crest: e.crest };
  return new MatchSim(home, away, (Date.now() ^ 0x5bd1e995) >>> 0);
}

export interface AcademyOutcome {
  stars: number;
  best: number;
  improved: boolean;
  cup: boolean;
  master: boolean;
}

/** Guarda el resultado y entrega los premios (los efectos en el plantel: practiceEffects). */
export function recordAcademy(s: GameState, r: AcademyRival, mine: number, theirs: number): AcademyOutcome {
  const st = academy(s);
  const stars = starsFor(mine, theirs);
  const prev = st.stars[r.id] ?? 0;
  const improved = stars > prev;
  if (improved) st.stars[r.id] = stars;
  if (stars > 0) bump(s, 'academyWins');
  let cup = false;
  let master = false;
  if (!st.cup && ACADEMY.every((x) => (st.stars[x.id] ?? 0) > 0)) {
    st.cup = Date.now();
    cup = true;
    addNews(s, 'academyCup', {});
  }
  if (!st.master && totalStars(s) >= ACADEMY.length * 3) {
    st.master = Date.now();
    master = true;
    addNews(s, 'academyMaster', {});
  }
  if (improved && !cup && !master) addNews(s, 'academyStars', { rival: r.id, n: stars });
  return { stars, best: Math.max(prev, stars), improved, cup, master };
}
