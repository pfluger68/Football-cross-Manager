/** Puntos de la semana en el evento actual (para subirlos al ranking de amigos y global). */
import type { GameState } from './career';
import { weekEvent, type WeekEvent } from './events';
import { cupOf, cupPoints } from './flashCup';
import { goalTotal } from './goalWeek';
import { prodePoints } from './prode';
import { scoutOf } from './scoutTrip';

export function weekPoints(s: GameState, t: number): { event: WeekEvent; points: number } {
  const event = weekEvent(t);
  const points = event === 'cup' ? cupPoints(cupOf(s, t)) : event === 'prode' ? prodePoints(s, t) : event === 'scout' ? scoutOf(s, t).points : goalTotal(s, t);
  return { event, points };
}
