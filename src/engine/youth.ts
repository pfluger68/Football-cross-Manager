/**
 * CANTERA
 * Cada 7 días llegan candidatos juveniles (más y mejores según el nivel de la Cantera).
 * El manager decide: promoverlos al plantel o descartarlos. Si no decide en 3 días, se van.
 * Con muy baja probabilidad aparece un "fenómeno" (más probable con mejores Ojeadores).
 */
import { addNews, baseQualityForLevel, humanClub, now, signPlayer, type GameState } from './career';
import { MAX_SQUAD } from './market';
import { activeRole } from './contracts';
import { bump } from './achievements';
import { generateYouth, overall } from './player';
import { Rng } from './rng';
import type { Player } from './types';

// (constante propia: career.ts importa este módulo y no se puede usar su DAY al cargar)
const DAY = 24 * 3600_000;
export const YOUTH_INTERVAL = 7 * DAY;
export const YOUTH_DECISION_TIME = 3 * DAY;

export interface YouthCandidate {
  player: Player;
  arrivedAt: number;
  expiresAt: number;
}

export interface YouthAcademy {
  candidates: YouthCandidate[];
  nextAt: number;
}

/** Candidatos por camada según el nivel de la Cantera. */
export function batchSize(youthLevel: number): number {
  return youthLevel >= 7 ? 4 : youthLevel >= 4 ? 3 : 2;
}

export function youthQuality(s: GameState): number {
  const club = humanClub(s);
  return baseQualityForLevel(s.leagueLevel) - 12 + club.facilities.youth.level * 1.5;
}

/** Llega una nueva camada si ya pasaron 7 días; los candidatos vencidos se van. */
export function processYouth(s: GameState) {
  const t = now(s);
  if (!s.youth) s.youth = { candidates: [], nextAt: t };
  const y = s.youth;
  const before = y.candidates.length;
  y.candidates = y.candidates.filter((c) => c.expiresAt > t);
  if (y.candidates.length < before) addNews(s, 'youthLeft', { n: before - y.candidates.length });
  if (t < y.nextAt) return;
  const rng = new Rng(s.rngState);
  const club = humanClub(s);
  // una leyenda como formador en la Cantera: un juvenil más por camada y un poco mejores
  const mentor = !!activeRole(s, 'youth');
  const n = batchSize(club.facilities.youth.level) + (mentor ? 1 : 0);
  const q = youthQuality(s) + (mentor ? 2 : 0);
  let legend = '';
  for (let i = 0; i < n; i++) {
    const p = generateYouth(rng, q, club.facilities.scouting.level);
    p.wage = Math.max(1000, Math.round(p.wage * 0.4 / 500) * 500);
    y.candidates.push({ player: p, arrivedAt: t, expiresAt: t + YOUTH_DECISION_TIME });
    if (p.rarity === 'legend') legend = `${p.firstName} ${p.lastName}`;
  }
  s.rngState = rng.getState();
  // la próxima camada, 7 días después (si estuvo mucho tiempo sin jugar, no se acumulan)
  y.nextAt = Math.max(y.nextAt + YOUTH_INTERVAL, t + YOUTH_INTERVAL - DAY);
  addNews(s, legend ? 'youthLegendArrived' : 'youthArrived', { n, player: legend });
}

export type PromoteError = 'squadFull' | 'notFound';

export function promoteYouth(s: GameState, playerId: string): PromoteError | null {
  const y = s.youth;
  const c = y?.candidates.find((x) => x.player.id === playerId);
  if (!y || !c) return 'notFound';
  if (humanClub(s).playerIds.length >= MAX_SQUAD) return 'squadFull';
  y.candidates = y.candidates.filter((x) => x !== c);
  bump(s, 'youthPromoted');
  signPlayer(s, c.player);
  addNews(s, c.player.rarity === 'legend' ? 'youthLegend' : 'youth', { player: `${c.player.firstName} ${c.player.lastName}`, pos: c.player.position });
  return null;
}

export function dismissYouth(s: GameState, playerId: string) {
  if (!s.youth) return;
  s.youth.candidates = s.youth.candidates.filter((x) => x.player.id !== playerId);
}

function hash(str: string) {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/**
 * Estimación del potencial que ve el manager: un rango que se achica con mejores
 * Ojeadores (nivel 7+: valor exacto). Es estable para cada jugador.
 */
export function potentialRange(p: Player, scoutingLevel: number): [number, number] {
  const ovr = overall(p);
  const width = Math.max(0, 12 - 2 * (scoutingLevel - 1));
  const off = width ? hash(p.id) % (width + 1) : 0;
  const lo = Math.max(ovr, p.potential - off);
  return [lo, Math.min(99, lo + width)];
}
