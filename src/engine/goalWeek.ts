/**
 * SEMANA DEL GOL (evento de la semana 4): sumás goles toda la semana. Los de partidos oficiales
 * cuentan siempre; los de amistosos, Academia y desafíos, hasta 5 por día (para que no se infle
 * jugando amistosos sin parar). Metas con premios y la insignia de Goleador de la semana.
 * Ranking de tu liga con los goles reales de liga de cada club (y algo de práctica).
 */
import { addNews, humanClub, isLeague, type GameState, type ItemKind } from './career';
import { clubInfo } from './clubs';
import { badgeId } from './events';
import { EVENTS_START, SEASON_MS, DAY_MS, evState, eventSeasonOf, eventWeekOf, seasonDayOf } from './eventsTrack';
import { record } from './finance';

export const GOAL_TARGETS: { goals: number; money: number; items?: Partial<Record<ItemKind, number>>; badge?: boolean }[] = [
  { goals: 10, money: 30_000, items: { rest: 2 } },
  { goals: 20, money: 60_000, items: { morale: 2 } },
  { goals: 35, money: 100_000, items: { medic: 2 } },
  { goals: 50, money: 150_000, badge: true },
];

export const goalWeek = (t: number) => eventWeekOf(t) === 3;

export function goalsOf(s: GameState, t: number) {
  const ev = evState(s, t);
  return (ev.goals ??= { official: 0, practice: 0, day: -1, today: 0, claimed: [] });
}

export function goalTotal(s: GameState, t: number): number {
  const g = goalsOf(s, t);
  return g.official + g.practice;
}

export function goalClaimable(s: GameState, t: number): number[] {
  if (!goalWeek(t)) return [];
  const tot = goalTotal(s, t);
  const g = goalsOf(s, t);
  return GOAL_TARGETS.map((x, i) => (tot >= x.goals && !g.claimed.includes(i) ? i : -1)).filter((i) => i >= 0);
}

export function claimGoalTarget(s: GameState, t: number, i: number): boolean {
  const g = goalsOf(s, t);
  const x = GOAL_TARGETS[i];
  if (!x || g.claimed.includes(i) || goalTotal(s, t) < x.goals) return false;
  record(s, 'prize', x.money * s.leagueLevel);
  for (const [k, v] of Object.entries(x.items ?? {})) s.items[k as ItemKind] += v ?? 0;
  if (x.badge) {
    const ev = evState(s, t);
    const id = badgeId(ev.season, 'goals');
    if (!ev.badges.includes(id)) ev.badges.push(id);
    addNews(s, 'goalWeekBadge', {});
  }
  g.claimed.push(i);
  return true;
}

const hash = (x: string) => {
  let h = 2166136261;
  for (let i = 0; i < x.length; i++) {
    h ^= x.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
};

/** Ranking de tu liga: goles de liga reales de la semana (más algo de práctica, día a día). */
export function goalRanking(s: GameState, t: number): { clubId: string; name: string; points: number; you: boolean }[] {
  const season = evState(s, t).season;
  const me = humanClub(s);
  const from = EVENTS_START + eventSeasonOf(t) * SEASON_MS + 21 * DAY_MS;
  const days = Math.max(0, Math.min(7, seasonDayOf(t) - 21));
  const leagueGoals = new Map<string, number>();
  for (const f of s.fixtures) {
    if (!isLeague(f) || !f.result || f.scheduledAt < from || f.scheduledAt > t) continue;
    leagueGoals.set(f.homeId, (leagueGoals.get(f.homeId) ?? 0) + f.result.homeGoals);
    leagueGoals.set(f.awayId, (leagueGoals.get(f.awayId) ?? 0) + f.result.awayGoals);
  }
  return Object.values(s.clubs)
    .map((c) => {
      if (c.id === me.id) return { clubId: c.id, name: c.name, points: goalTotal(s, t), you: true };
      let practice = 0;
      for (let d = 0; d < days; d++) practice += hash(`goals-${season}-${c.id}-${d}`) % 6;
      return { clubId: c.id, name: clubInfo(s, c.id).name, points: (leagueGoals.get(c.id) ?? 0) + practice, you: false };
    })
    .sort((a, b) => b.points - a.points || Number(b.you) - Number(a.you));
}
