/**
 * PREMIOS DE BIENVENIDA: 7 premios, uno por día, para los que recién empiezan (sólo partidas
 * nuevas). Ayudan a arrancar sin desbalancear: recursos y algo de plata según la división.
 * Si un día no entrás, no se pierde: el siguiente premio queda esperando.
 */
import { localDay, now, type GameState, type ItemKind } from './career';
import { record } from './finance';

export interface WelcomeState {
  /** día (local) en que empezó la partida */
  start: number;
  /** días (local) en que se cobró cada premio */
  claimed: number[];
}

export interface WelcomeReward {
  items?: Partial<Record<ItemKind, number>>;
  /** plata = este número × nivel de la división */
  money?: number;
}

export const WELCOME: WelcomeReward[] = [
  { items: { rest: 2 } },
  { money: 50_000 },
  { items: { morale: 2 } },
  { items: { medic: 2 } },
  { money: 100_000 },
  { items: { rest: 3, morale: 1 } },
  { money: 200_000, items: { rest: 2, medic: 1 } },
];

/** Hasta cuándo se pueden cobrar (días desde que empezaste). */
const WINDOW_DAYS = 14;

export function welcomeOf(s: GameState): WelcomeState | null {
  const w = s.welcome;
  if (!w || w.start < 0) return null;
  if (w.claimed.length >= WELCOME.length) return null;
  if (localDay(now(s)) - w.start > WINDOW_DAYS) return null;
  return w;
}

/** ¿Hay un premio para cobrar hoy? (uno por día) */
export function canClaimWelcome(s: GameState): boolean {
  const w = welcomeOf(s);
  return !!w && !w.claimed.includes(localDay(now(s)));
}

/** Cobra el premio que sigue. Devuelve cuál fue (o null). */
export function claimWelcome(s: GameState): { index: number; reward: WelcomeReward; money: number } | null {
  if (!canClaimWelcome(s)) return null;
  const w = s.welcome!;
  const index = w.claimed.length;
  const reward = WELCOME[index];
  for (const [k, n] of Object.entries(reward.items ?? {})) s.items[k as ItemKind] += n ?? 0;
  const money = (reward.money ?? 0) * s.leagueLevel;
  // (record suma la plata al club y la anota en Finanzas)
  if (money) record(s, 'prize', money);
  w.claimed.push(localDay(now(s)));
  return { index, reward, money };
}
