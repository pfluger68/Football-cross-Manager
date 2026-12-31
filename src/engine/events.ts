/**
 * EVENTOS Y PASE DE TEMPORADA
 * - Desde la temporada mundial del 28/12/2026, cada temporada (28 días) tiene 4 semanas con un
 *   evento distinto cada una, igual para todos.
 * - Todos los días hay 3 misiones cortas (las mismas para todos ese día). Cumplirlas da
 *   experiencia para el pase de temporada: una tira de premios (recursos, plata e insignias).
 * Nada se compra: el que juega más días, llega más lejos.
 */
import { addNews, type GameState, type ItemKind } from './career';
import { record } from './finance';
import { DAY_MS, EVENTS_START, SEASON_MS, eventSeasonOf, eventsActive, eventWeekOf, evState, localDayOf, seasonDayOf, setTrackHook, type EvState, type MissionKind } from './eventsTrack';

export { EVENTS_START, eventsActive, eventWeekOf, eventSeasonOf, seasonDayOf } from './eventsTrack';

// ------------------------------------------------------------------ eventos de la semana

export type WeekEvent = 'cup' | 'prode' | 'scout' | 'goals';
/** semana 1: Copa Relámpago · 2: Prode · 3: Expedición de ojeadores · 4: Semana del Gol */
export const WEEK_EVENTS: WeekEvent[] = ['cup', 'prode', 'scout', 'goals'];
export const WEEK_ICON: Record<WeekEvent, string> = { cup: '🏆', prode: '🎯', scout: '🔭', goals: '⚽' };

export function weekEvent(t: number): WeekEvent {
  return WEEK_EVENTS[eventWeekOf(t)];
}

/** cuándo termina la semana de evento actual (y el día de la temporada) */
export function weekEndsAt(t: number): number {
  return EVENTS_START + eventSeasonOf(t) * SEASON_MS + (eventWeekOf(t) + 1) * 7 * DAY_MS;
}

// ------------------------------------------------------------------ misiones diarias

export interface MissionDef {
  id: string;
  kind: MissionKind;
  goal: number;
  icon: string;
}

const POOL: MissionDef[] = [
  { id: 'official', kind: 'official', goal: 1, icon: '🏟️' },
  { id: 'win', kind: 'win', goal: 1, icon: '🥇' },
  { id: 'goals3', kind: 'goals', goal: 3, icon: '⚽' },
  { id: 'clean', kind: 'clean', goal: 1, icon: '🧤' },
  { id: 'train2', kind: 'train', goal: 2, icon: '🏋️' },
  { id: 'academy', kind: 'academy', goal: 1, icon: '🎓' },
  { id: 'friendly', kind: 'friendly', goal: 1, icon: '🤝' },
  { id: 'watch', kind: 'watch', goal: 1, icon: '📺' },
  { id: 'rest', kind: 'rest', goal: 1, icon: '🔋' },
  { id: 'video', kind: 'video', goal: 1, icon: '🎁' },
  { id: 'market', kind: 'market', goal: 1, icon: '💼' },
];
/** misiones que necesitan un partido oficial ese día (no se piden los días sin fecha de liga) */
const NEEDS_MATCH = new Set(['official', 'watch']);
export const MISSIONS_PER_DAY = 3;
export const MISSION_XP = 100;

const hashStr = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
};

/** Las 3 misiones de hoy (las mismas para todos ese día). */
export function missionsFor(t: number): MissionDef[] {
  const d = new Date(t);
  const seed = hashStr(`${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`);
  const noMatch = seasonDayOf(t) >= 26;
  const pool = POOL.filter((m) => !(noMatch && NEEDS_MATCH.has(m.id)));
  const out: MissionDef[] = [];
  let k = seed;
  while (out.length < MISSIONS_PER_DAY && pool.length) {
    k = (Math.imul(k, 1103515245) + 12345) >>> 0;
    const m = pool.splice(k % pool.length, 1)[0];
    // no dos que pidan lo mismo
    if (!out.some((x) => x.kind === m.kind)) out.push(m);
  }
  return out;
}

export interface MissionProgress extends MissionDef {
  have: number;
  done: boolean;
}

export function missionsToday(s: GameState, t: number): MissionProgress[] {
  const ev = evState(s, t);
  return missionsFor(t).map((m) => ({ ...m, have: Math.min(m.goal, ev.counts[m.kind] ?? 0), done: ev.done.includes(m.id) }));
}

/** Revisa las misiones de hoy: las que se cumplieron dan su experiencia (una vez). */
export function checkMissions(s: GameState, t: number) {
  if (!eventsActive(t)) return;
  const ev = evState(s, t);
  for (const m of missionsFor(t)) {
    if (ev.done.includes(m.id) || (ev.counts[m.kind] ?? 0) < m.goal) continue;
    ev.done.push(m.id);
    ev.xp += MISSION_XP;
    addNews(s, 'missionDone', { mission: m.id, xp: MISSION_XP });
  }
}
setTrackHook((s, t) => checkMissions(s as GameState, t));

// ------------------------------------------------------------------ pase de temporada

/** experiencia por escalón y cantidad de escalones (con 3 misiones por día se completa sin entrar los 28 días) */
export const TIER_XP = 200;
export const TIERS = 35;

/** insignias: las del pase y la de campeón de la Copa Relámpago */
export type BadgeKind = 'bronze' | 'silver' | 'gold' | 'legend' | 'flash' | 'prode' | 'scout' | 'goals';

export interface TierReward {
  items?: Partial<Record<ItemKind, number>>;
  /** plata = esto × nivel de la división */
  money?: number;
  badge?: BadgeKind;
}

export function tierReward(n: number): TierReward {
  if (n === TIERS) return { badge: 'legend', money: 300_000 };
  if (n === 30) return { badge: 'gold', money: 150_000 };
  if (n === 20) return { badge: 'silver', money: 100_000 };
  if (n === 10) return { badge: 'bronze', money: 60_000 };
  const cycle: TierReward[] = [{ items: { rest: 1 } }, { money: 20_000 }, { items: { morale: 1 } }, { items: { medic: 1 } }, { money: 30_000 }];
  return cycle[(n - 1) % cycle.length];
}

export function tierOf(ev: Pick<EvState, 'xp'>): number {
  return Math.min(TIERS, Math.floor(ev.xp / TIER_XP));
}

/** escalones alcanzados y sin cobrar */
export function unclaimedTiers(s: GameState, t: number): number[] {
  if (!eventsActive(t)) return [];
  const ev = evState(s, t);
  const out: number[] = [];
  for (let n = 1; n <= tierOf(ev); n++) if (!ev.claimed.includes(n)) out.push(n);
  return out;
}

/** id de la insignia de una temporada */
export const badgeId = (season: number, kind: BadgeKind) => `s${season}-${kind}`;

/** Cobra un escalón del pase. */
export function claimTier(s: GameState, t: number, n: number): TierReward | null {
  const ev = evState(s, t);
  if (n < 1 || n > tierOf(ev) || ev.claimed.includes(n)) return null;
  const r = tierReward(n);
  for (const [k, v] of Object.entries(r.items ?? {})) s.items[k as ItemKind] += v ?? 0;
  if (r.money) record(s, 'prize', r.money * s.leagueLevel);
  if (r.badge) {
    const id = badgeId(ev.season, r.badge);
    if (!ev.badges.includes(id)) ev.badges.push(id);
  }
  ev.claimed.push(n);
  return r;
}

/** misiones y escalones (para el numerito de pendientes) */
export function eventsPending(s: GameState, t: number): number {
  if (!eventsActive(t)) return 0;
  return unclaimedTiers(s, t).length + missionsToday(s, t).filter((m) => !m.done).length;
}

export { localDayOf };
