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

export type Competition = 'league' | 'cup' | 'champions' | 'worldcup';

export const COMPETITION_SCHEDULE: Record<Competition, { hours: number[] }> = {
  league: { hours: [12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22] },
  cup: { hours: [21] },
  champions: { hours: [21] },
  worldcup: { hours: [16, 20] },
};

export function pickMatchHour(rng: Rng, comp: Competition = 'league'): number {
  return rng.pick(COMPETITION_SCHEDULE[comp].hours);
}
