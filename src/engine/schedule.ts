/**
 * HORARIOS DE LAS COMPETENCIAS
 * Los define el juego (nosotros), no los jugadores. Para cambiar el horario de
 * una competencia, se edita esta tabla.
 *
 * - league: cada liga recibe una hora al azar de la lista al empezar la temporada
 *   (como en los managers online: todos los equipos de esa liga juegan a esa hora).
 * - Las demás competencias quedan preparadas para cuando se agreguen.
 */
import type { Rng } from './rng';
import type { CompId, CupStage } from './types';

export type Competition = CompId | 'worldcup';

export const COMPETITION_SCHEDULE: Record<Competition, { hours: number[] }> = {
  // la liga se sortea entre estas horas; las copas van más tarde para no superponerse
  league: { hours: [12, 13, 14, 15, 16, 17, 18, 19] },
  national: { hours: [20] },
  promo: { hours: [20] },
  elite: { hours: [21] },
  continental: { hours: [21] },
  super: { hours: [21] },
  worldcup: { hours: [16, 20] },
};

export function pickMatchHour(rng: Rng, comp: Competition = 'league'): number {
  return rng.pick(COMPETITION_SCHEDULE[comp].hours);
}

/** Horas entre tu partido de liga y el de copa del mismo día (cambios, táctica y recuperación). */
export const CUP_GAP_HOURS = 6;

/**
 * Hora de las copas para tu club: siempre separada 6 horas de tu partido de liga
 * (si la liga es temprano, la copa a la noche; si la liga es tarde, la copa a la mañana).
 */
export function cupHour(_comp: Exclude<CompId, 'league'>, leagueHour: number): number {
  return leagueHour <= 15 ? leagueHour + CUP_GAP_HOURS : leagueHour - CUP_GAP_HOURS;
}

/**
 * Días de la temporada (0-27) en que se juega cada fase de las copas.
 * Las copas internacionales van en días pares y la Copa Nacional en impares,
 * así nadie juega más de dos partidos por día (liga + una copa).
 */
export const CUP_DAYS: Record<Exclude<CompId, 'league'>, Partial<Record<CupStage, number[]>>> = {
  elite: { groups: [2, 4, 6], r16: [12, 14], qf: [16, 18], sf: [20, 22], third: [24], final: [24] },
  continental: { groups: [2, 4, 6], playoff: [8, 10], r16: [12, 14], qf: [16, 18], sf: [20, 22], final: [24] },
  national: { r32: [3, 5], r16: [7, 9], qf: [11, 13], sf: [15, 17], final: [23] },
  // Copa de Ascenso (sólo División 1): octavos, cuartos y semis de ida y vuelta, final única
  promo: { r16: [2, 4], qf: [8, 10], sf: [14, 16], final: [21] },
  // Supercopa de Campeones: el campeón de la Élite contra el de la Continental, el último día
  super: { final: [27] },
};

/**
 * Hora de los partidos de selecciones (Copa del Mundo y copas continentales) para tu partida:
 * la más lejana posible de tu liga y de tu copa de ese día (entre las 10 y las 23), así tus
 * convocados no juegan dos partidos seguidos. Queda a 4 horas o más de los dos.
 */
export function intlHour(leagueHour: number): number {
  const cup = cupHour('national', leagueHour);
  let best = 23;
  let gap = -1;
  for (let h = 23; h >= 10; h--) {
    const g = Math.min(Math.abs(h - leagueHour), Math.abs(h - cup));
    if (g > gap) {
      gap = g;
      best = h;
    }
  }
  return best;
}
