/**
 * EVENTOS: calendario y registro de lo que hace el jugador (para las misiones diarias).
 * Módulo sin dependencias del resto del juego: se puede llamar desde cualquier lado.
 */
import type { FlashCup } from './flashCup';
import type { ProdeState } from './prode';
import type { ScoutState } from './scoutTrip';

export const DAY_MS = 86_400_000;
/** los eventos arrancan con la temporada mundial que empieza el lunes 28/12/2026 (la 3ª) */
export const EVENTS_START = new Date(2026, 10, 2).getTime() + 56 * DAY_MS;
export const SEASON_MS = 28 * DAY_MS;

/** cosas que cuentan para las misiones */
export type MissionKind = 'official' | 'win' | 'goals' | 'clean' | 'train' | 'academy' | 'friendly' | 'watch' | 'rest' | 'video' | 'market';

export interface EvState {
  /** temporada mundial (índice) a la que pertenecen los datos del pase */
  season: number;
  /** día (local) de los contadores de hoy */
  day: number;
  counts: Partial<Record<MissionKind, number>>;
  /** misiones de hoy ya cumplidas (dan su experiencia una sola vez) */
  done: string[];
  /** experiencia del pase de temporada */
  xp: number;
  /** escalones del pase ya cobrados */
  claimed: number[];
  /** insignias ganadas (para siempre) */
  badges: string[];
  /** Copa Relámpago de esta temporada */
  cup?: FlashCup;
  /** Prode de esta temporada */
  prode?: ProdeState;
  /** Expedición de ojeadores de esta temporada */
  scout?: ScoutState;
  /** Semana del Gol: goles oficiales y de práctica (con tope diario) */
  goals?: { official: number; practice: number; day: number; today: number; claimed: number[] };
}

/** día local (cambia a la medianoche de cada uno) */
export function localDayOf(t: number): number {
  const d = new Date(t);
  return Math.floor((t - d.getTimezoneOffset() * 60_000) / DAY_MS);
}

/** índice de la temporada mundial en ese momento (la de los eventos arranca en 0) */
export function eventSeasonOf(t: number): number {
  return Math.floor((t - EVENTS_START) / SEASON_MS);
}

export function eventsActive(t: number): boolean {
  return t >= EVENTS_START;
}

/** día (0-27) y semana (0-3) de la temporada mundial */
export function seasonDayOf(t: number): number {
  return Math.floor(((t - EVENTS_START) % SEASON_MS + SEASON_MS) % SEASON_MS / DAY_MS);
}
export function eventWeekOf(t: number): number {
  return Math.floor(seasonDayOf(t) / 7);
}

/** estado de los eventos (se crea o se renueva al cambiar de temporada o de día) */
export function evState(s: { ev?: EvState }, t: number): EvState {
  const season = eventSeasonOf(t);
  if (!s.ev || s.ev.season !== season) s.ev = { season, day: localDayOf(t), counts: {}, done: [], xp: 0, claimed: [], badges: s.ev?.badges ?? [] };
  const day = localDayOf(t);
  if (s.ev.day !== day) {
    s.ev.day = day;
    s.ev.counts = {};
    s.ev.done = [];
  }
  return s.ev;
}

/** oyentes: cuando algo suma, se revisan las misiones (lo engancha events.ts) */
type Hook = (s: { ev?: EvState }, t: number) => void;
let onTrack: Hook | null = null;
export function setTrackHook(h: Hook) {
  onTrack = h;
}

/** goles de práctica (amistosos, Academia, desafíos) que cuentan por día en la Semana del Gol */
export const PRACTICE_GOALS_PER_DAY = 5;

/**
 * Anota algo que hizo el jugador (cuenta para las misiones del día). Los goles, además, suman
 * para la Semana del Gol (los de práctica, con tope diario).
 */
export function track(s: { ev?: EvState }, t: number, kind: MissionKind, n = 1, src: 'official' | 'practice' = 'practice') {
  if (!eventsActive(t) || n <= 0) return;
  const ev = evState(s, t);
  ev.counts[kind] = (ev.counts[kind] ?? 0) + n;
  if (kind === 'goals' && eventWeekOf(t) === 3) {
    const g = (ev.goals ??= { official: 0, practice: 0, day: localDayOf(t), today: 0, claimed: [] });
    if (src === 'official') g.official += n;
    else {
      if (g.day !== localDayOf(t)) {
        g.day = localDayOf(t);
        g.today = 0;
      }
      const add = Math.min(n, PRACTICE_GOALS_PER_DAY - g.today);
      if (add > 0) {
        g.practice += add;
        g.today += add;
      }
    }
  }
  onTrack?.(s, t);
}
