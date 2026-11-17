/**
 * LA FECHA EN VIVO
 * Qué partidos se juegan hoy y cómo van "ahora": los de los demás se simulan a su hora y se
 * muestran como si se estuvieran jugando (minuto y goles a medida que pasan, en 5 minutos reales).
 */
import { LIVE_SHOW_MS, MATCH_REAL_MS, now, type GameState } from './career';
import { fixtureDay } from './cups';
import type { Fixture } from './types';

export type RoundStatus = 'upcoming' | 'live' | 'final' | 'waiting';

export interface RoundMatch {
  f: Fixture;
  status: RoundStatus;
  minute: number;
  score: [number, number];
  /** goles que ya se vieron (minuto, equipo, jugador) */
  goals: { minute: number; side: 0 | 1; name: string }[];
  /** partido del jugador */
  mine: boolean;
  /** el tuyo sin jugar: se simula solo a esta hora */
  autoAt?: number;
}

/** Fecha de liga que corresponde mostrar: la de hoy (o la última jugada al final de la temporada). */
export function currentRound(s: GameState): number {
  return Math.min(25, s.day);
}

export function roundState(s: GameState, f: Fixture, at = now(s)): RoundMatch {
  const mine = f.homeId === s.humanClubId || f.awayId === s.humanClubId;
  const r = f.result;
  const base = { f, mine, score: [0, 0] as [number, number], goals: [] as RoundMatch['goals'], minute: 0 };
  if (!r) {
    if (at < f.scheduledAt) return { ...base, status: 'upcoming' };
    // ya es la hora: los de los demás se están por simular; el tuyo se está jugando (entrá a dirigirlo)
    const min = Math.min(90, Math.floor(((at - f.scheduledAt) / MATCH_REAL_MS) * 90) + 1);
    return { ...base, status: mine ? 'waiting' : 'live', minute: mine ? min : 0, autoAt: mine ? f.scheduledAt + MATCH_REAL_MS : undefined };
  }
  const full = r.et ? 120 : 90;
  const elapsed = at - (f.shownFrom ?? f.scheduledAt);
  // el tuyo (o uno simulado más tarde) ya terminó: se muestra completo
  const showLive = !mine && elapsed >= 0 && elapsed < LIVE_SHOW_MS * (full / 90);
  const minute = showLive ? Math.min(full, Math.floor((elapsed / (LIVE_SHOW_MS * (full / 90))) * full) + 1) : full;
  const names = s.lastMatch?.fixtureId === f.id ? s.lastMatch.names : undefined;
  const goals = r.scorers
    .filter((g) => g.minute <= minute)
    .sort((a, b) => a.minute - b.minute)
    .map((g) => {
      const p = s.players[g.playerId];
      return { minute: g.minute, side: (g.clubId === f.homeId ? 0 : 1) as 0 | 1, name: p ? p.lastName : g.name ?? names?.[g.playerId] ?? '' };
    });
  const score: [number, number] = [goals.filter((g) => g.side === 0).length, goals.filter((g) => g.side === 1).length];
  return { ...base, status: showLive ? 'live' : 'final', minute, score: showLive ? score : [r.homeGoals, r.awayGoals], goals };
}

/** Todos los partidos de la fecha de liga actual, con su estado. */
export function roundMatches(s: GameState): RoundMatch[] {
  const round = currentRound(s);
  const at = now(s);
  return s.fixtures
    .filter((f) => (f.comp ?? 'league') === 'league' && f.round === round)
    .map((f) => roundState(s, f, at))
    .sort((a, b) => Number(b.mine) - Number(a.mine) || a.f.scheduledAt - b.f.scheduledAt);
}

/** Los otros partidos de la misma competición y día que tu partido (para mirarlos mientras jugás). */
export function siblingMatches(s: GameState, fixtureId: string): RoundMatch[] {
  const f = s.fixtures.find((x) => x.id === fixtureId);
  if (!f) return [];
  const comp = f.comp ?? 'league';
  const day = fixtureDay(f);
  const at = now(s);
  return s.fixtures
    .filter((x) => x.id !== f.id && (x.comp ?? 'league') === comp && fixtureDay(x) === day)
    .map((x) => roundState(s, x, at))
    .sort((a, b) => a.f.scheduledAt - b.f.scheduledAt || a.f.id.localeCompare(b.f.id));
}

/** Tu partido de copa de hoy (si hay), para mostrarlo junto a la fecha. */
export function todayCupMatch(s: GameState): RoundMatch | null {
  const f = s.fixtures.find((x) => x.comp && x.comp !== 'league' && fixtureDay(x) === s.day && (x.homeId === s.humanClubId || x.awayId === s.humanClubId));
  return f ? roundState(s, f) : null;
}
