/**
 * PRODE DE LA FECHA (evento de la semana 2): cada día pronosticás los partidos de tu liga de
 * ese día (menos el tuyo). Se cierra cuando empiezan. 3 puntos por el resultado exacto y 1 por
 * acertar quién gana (o el empate). Premios por metas en la semana y la insignia de Profeta.
 * Los otros clubes de tu liga también juegan: sus puntos aparecen a medida que se juegan los partidos.
 */
import { addNews, humanClub, isLeague, type GameState } from './career';
import { clubInfo } from './clubs';
import { badgeId } from './events';
import { evState, eventWeekOf } from './eventsTrack';
import { record } from './finance';
import type { Fixture } from './types';

export interface ProdeState {
  /** pronósticos: id del partido → [local, visitante] */
  picks: Record<string, [number, number]>;
  /** metas ya cobradas */
  claimed: number[];
}

/** metas de la semana (puntos) y su premio */
export const PRODE_GOALS = [
  { pts: 8, money: 30_000, items: { morale: 2 } },
  { pts: 20, money: 60_000, items: { rest: 2 } },
  { pts: 35, money: 120_000, badge: true },
] as const;

export const prodeWeek = (t: number) => eventWeekOf(t) === 1;

export function prodeOf(s: GameState, t: number): ProdeState {
  const ev = evState(s, t);
  if (!ev.prode) ev.prode = { picks: {}, claimed: [] };
  return ev.prode;
}

const dayStart = (t: number) => new Date(t).setHours(0, 0, 0, 0);

/** Partidos de liga de hoy (menos el tuyo), los que se pueden pronosticar. */
export function prodeToday(s: GameState, t: number): Fixture[] {
  const a = dayStart(t);
  const me = s.humanClubId;
  return s.fixtures
    .filter((f) => isLeague(f) && f.scheduledAt >= a && f.scheduledAt < a + 86_400_000 && f.homeId !== me && f.awayId !== me)
    .sort((x, y) => x.scheduledAt - y.scheduledAt || x.id.localeCompare(y.id));
}

/** se cierra cuando empieza el primero */
export const prodeLocked = (s: GameState, t: number) => {
  const list = prodeToday(s, t);
  return !list.length || t >= list[0].scheduledAt;
};

export function setPick(s: GameState, t: number, fixtureId: string, h: number, a: number): boolean {
  if (!prodeWeek(t) || prodeLocked(s, t)) return false;
  if (!prodeToday(s, t).some((f) => f.id === fixtureId)) return false;
  prodeOf(s, t).picks[fixtureId] = [Math.max(0, Math.min(9, h)), Math.max(0, Math.min(9, a))];
  return true;
}

/** puntos de un pronóstico (null si el partido no se jugó todavía) */
export function pickPoints(pick: [number, number], f: Fixture): number | null {
  if (!f.result) return null;
  const { homeGoals: h, awayGoals: a } = f.result;
  if (pick[0] === h && pick[1] === a) return 3;
  return Math.sign(pick[0] - pick[1]) === Math.sign(h - a) ? 1 : 0;
}

export function prodePoints(s: GameState, t: number): number {
  const p = prodeOf(s, t);
  let n = 0;
  for (const [id, pick] of Object.entries(p.picks)) {
    const f = s.fixtures.find((x) => x.id === id);
    if (f) n += pickPoints(pick, f) ?? 0;
  }
  return n;
}

/** Cobra una meta alcanzada. */
export function claimProde(s: GameState, t: number, i: number): boolean {
  const p = prodeOf(s, t);
  const g = PRODE_GOALS[i];
  if (!g || p.claimed.includes(i) || prodePoints(s, t) < g.pts) return false;
  if (g.money) record(s, 'prize', g.money * s.leagueLevel);
  if ('items' in g) for (const [k, v] of Object.entries(g.items)) s.items[k as keyof GameState['items']] += v;
  if ('badge' in g && g.badge) {
    const ev = evState(s, t);
    const id = badgeId(ev.season, 'prode');
    if (!ev.badges.includes(id)) ev.badges.push(id);
    addNews(s, 'prodeProphet', {});
  }
  p.claimed.push(i);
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

/**
 * Ranking de tu liga: los otros clubes también pronostican; sus puntos de cada día aparecen
 * cuando ya se jugaron los partidos de ese día.
 */
export function prodeRanking(s: GameState, t: number): { clubId: string; name: string; points: number; you: boolean }[] {
  const season = evState(s, t).season;
  const me = humanClub(s);
  // días de la semana del Prode con partidos ya jugados
  const weekStart = dayStart(t) - ((new Date(t).getDay() + 6) % 7) * 86_400_000;
  const playedDays = new Set<number>();
  for (const f of s.fixtures) if (isLeague(f) && f.result && f.scheduledAt >= weekStart && f.scheduledAt <= t) playedDays.add(dayStart(f.scheduledAt));
  return Object.values(s.clubs)
    .map((c) => {
      if (c.id === me.id) return { clubId: c.id, name: c.name, points: prodePoints(s, t), you: true };
      let pts = 0;
      for (const d of playedDays) pts += hash(`prode-${season}-${c.id}-${d}`) % 9;
      return { clubId: c.id, name: clubInfo(s, c.id).name, points: pts, you: false };
    })
    .sort((a, b) => b.points - a.points || Number(b.you) - Number(a.you));
}

export function prodeClaimable(s: GameState, t: number): number[] {
  if (!prodeWeek(t)) return [];
  const pts = prodePoints(s, t);
  const p = prodeOf(s, t);
  return PRODE_GOALS.map((g, i) => (pts >= g.pts && !p.claimed.includes(i) ? i : -1)).filter((i) => i >= 0);
}

