import { fairWage, generatePlayer, overall, playerValue, rollRarity } from './player';
import type { Rng } from './rng';
import type { Player, Position } from './types';

/**
 * MERCADO
 * - Subastas: compiten varios clubes; la puja más alta al final del tiempo se lleva al jugador.
 *   Si alguien puja en los últimos 30 s, el reloj se extiende (anti "último segundo").
 * - Jugadores libres: se negocia el sueldo; sin costo de traspaso.
 */

export interface Auction {
  id: string;
  player: Player;
  startPrice: number;
  currentBid: number;
  leader: 'human' | 'ai' | null;
  leaderName?: string;
  endsAt: number;
  /** Máximo que está dispuesta a pagar la IA (oculto al jugador). */
  aiMax: number;
  bids: number;
  /** si es un jugador nuestro puesto en venta */
  sellerIsHuman?: boolean;
  /** el jugador pujó alguna vez en esta subasta (para avisarle) */
  humanBid?: boolean;
}

export interface FreeAgent {
  player: Player;
  askingWage: number;
  attemptsLeft: number;
  /** cuánto le cae bien el club (0-1): baja con cada oferta rechazada */
  mood: number;
}

/**
 * Pujas al final: si alguien puja cuando quedan menos de 20 s, la subasta queda con 12 s
 * (tiempo para pensar y responder, pero no demasiado).
 */
export const ANTI_SNIPE_WINDOW_MS = 20_000;
export const ANTI_SNIPE_MS = 12_000;

/**
 * Ritmo del mercado: al llenarse la lista, los 3 primeros terminan a los 2 min, del 4 al 6 a los 3 min y
 * del 7 al 10 a los 5 min; cada uno que termina se reemplaza por uno nuevo de 5 min. Así aparecen
 * jugadores todo el tiempo (uno cada ~30 s).
 */
export const AUCTION_TIERS_MIN = [2, 2, 2, 3, 3, 3, 5, 5, 5, 5];
export const AUCTION_NEW_MIN = 5;
export const MIN_SQUAD = 16;
export const MAX_SQUAD = 32;

const SQUAD_SHAPE: Position[] = ['GK', 'DC', 'DL', 'DR', 'DM', 'MC', 'ML', 'MR', 'AMC', 'AML', 'AMR', 'ST'];

export function minIncrement(bid: number): number {
  return Math.max(10_000, Math.round((bid * 0.05) / 5_000) * 5_000);
}

export function generateAuctions(
  rng: Rng, baseQuality: number, scouting: number, now: number, count: number, aiClubNames: string[],
  /** minutos de cada subasta nueva (si no se indica, el ritmo normal del mercado) */
  minutes?: number[],
  /** puestos que ya están en venta (se prefieren los que faltan) */
  present: Position[] = [],
): Auction[] {
  const list: Auction[] = [];
  const have = [...present];
  for (let i = 0; i < count; i++) {
    const rarity = rollRarity(rng, scouting);
    const age = rarity === 'legend' ? rng.int(17, 20) : rng.int(18, 32);
    const q = baseQuality + rng.gauss() * 5 + 2 + (rarity === 'legend' ? 8 : rarity === 'talent' ? 3 : 0);
    // variedad: los puestos que no están en la lista tienen más chances de aparecer
    const pos = SQUAD_SHAPE[rng.weighted(SQUAD_SHAPE.map((x) => (x === 'ST' || x === 'DC' ? 1.4 : 1) / (1 + 2 * have.filter((h) => h === x).length)))];
    have.push(pos);
    const player = generatePlayer(rng, { position: pos, quality: q, age, rarity, idPrefix: 'm' });
    const value = playerValue(player);
    const startPrice = Math.max(20_000, Math.round((value * 0.45) / 5_000) * 5_000);
    // el interés de la IA es aleatorio: a veces nadie lo quiere, a veces se vuelve una guerra
    const aiMax = Math.round(value * rng.range(0.55, rarity === 'legend' ? 2.2 : 1.35));
    list.push({
      id: `a${player.id}`,
      player,
      startPrice,
      currentBid: 0,
      leader: null,
      // finales escalonados (con unos segundos de diferencia para que no terminen todas juntas)
      endsAt: now + (minutes?.[i] ?? AUCTION_NEW_MIN) * 60_000 + rng.int(-15, 15) * 1000,
      aiMax,
      bids: 0,
      leaderName: rng.pick(aiClubNames),
    });
  }
  return list;
}

export function generateFreeAgents(rng: Rng, baseQuality: number, scouting: number, count: number): FreeAgent[] {
  const list: FreeAgent[] = [];
  for (let i = 0; i < count; i++) {
    const rarity = rollRarity(rng, scouting);
    const young = rng.chance(0.3);
    const age = rarity === 'legend' ? rng.int(16, 18) : young ? rng.int(17, 21) : rng.int(24, 34);
    const q = baseQuality - 3 + rng.gauss() * 5 + (rarity === 'legend' ? 6 : 0) - (young ? 4 : 0);
    const player = generatePlayer(rng, { position: rng.pick(SQUAD_SHAPE), quality: q, age, rarity, idPrefix: 'f' });
    const askingWage = Math.round((fairWage(player) * rng.range(1.0, 1.4)) / 500) * 500;
    player.wage = askingWage;
    list.push({ player, askingWage, attemptsLeft: 3, mood: 1 });
  }
  return list;
}

export type BidError = 'ended' | 'tooLow' | 'noMoney' | 'squadFull' | 'alreadyLeading';

export function placeHumanBid(a: Auction, amount: number, money: number, squadSize: number, now: number): BidError | null {
  if (now >= a.endsAt) return 'ended';
  if (a.leader === 'human') return 'alreadyLeading';
  if (squadSize >= MAX_SQUAD) return 'squadFull';
  const min = a.currentBid === 0 ? a.startPrice : a.currentBid + minIncrement(a.currentBid);
  if (amount < min) return 'tooLow';
  if (amount > money) return 'noMoney';
  a.currentBid = amount;
  a.leader = 'human';
  a.humanBid = true;
  a.bids++;
  if (a.endsAt - now < ANTI_SNIPE_WINDOW_MS) a.endsAt = Math.max(a.endsAt, now + ANTI_SNIPE_MS);
  return null;
}

/**
 * La IA reacciona (se llama cada segundo mientras la subasta está abierta y
 * también al resolver). Devuelve true si la IA pujó.
 */
export function aiReact(rng: Rng, a: Auction, now: number, names: string[]): boolean {
  if (now >= a.endsAt || a.leader === 'ai') {
    if (a.leader === null && now < a.endsAt && rng.chance(0.02) && a.aiMax >= a.startPrice) {
      a.currentBid = a.startPrice;
      a.leader = 'ai';
      a.leaderName = rng.pick(names);
      a.bids++;
      return true;
    }
    return false;
  }
  const next = a.currentBid === 0 ? a.startPrice : a.currentBid + minIncrement(a.currentBid);
  if (next > a.aiMax) return false;
  const remaining = a.endsAt - now;
  // cuanto más cerca del final, más probable que la IA responda
  const p = a.leader === 'human' ? (remaining < 6_000 ? 1 : remaining < 20_000 ? 0.35 : 0.12) : 0.03;
  if (rng.chance(p)) {
    a.currentBid = next;
    a.leader = 'ai';
    a.leaderName = rng.pick(names);
    a.bids++;
    if (remaining < ANTI_SNIPE_WINDOW_MS) a.endsAt = Math.max(a.endsAt, now + ANTI_SNIPE_MS);
    return true;
  }
  return false;
}

/** Resultado final de una subasta: ¿la ganó el humano? */
export function settle(a: Auction): 'human' | 'ai' | 'none' {
  if (a.leader === 'human') {
    // si la IA estaba dispuesta a pagar más, hubiera respondido antes del final
    if (a.aiMax >= a.currentBid + minIncrement(a.currentBid)) return 'ai';
    return 'human';
  }
  if (a.leader === 'ai') return 'ai';
  return 'none';
}

export type OfferResult = 'accepted' | 'rejected' | 'walkedAway';

/**
 * Oferta de sueldo a un jugador libre. Aceptación según lo ofrecido frente a
 * lo pedido, la categoría del club y el humor del jugador.
 */
export function offerContract(rng: Rng, fa: FreeAgent, wage: number, leagueLevel: number): OfferResult {
  if (fa.attemptsLeft <= 0) return 'walkedAway';
  fa.attemptsLeft--;
  const ratio = wage / fa.askingWage;
  const prestige = Math.min(0.1, (leagueLevel - 1) * 0.02);
  const ovr = overall(fa.player);
  const starPenalty = fa.player.rarity === 'legend' ? 0.15 : ovr > 75 ? 0.05 : 0;
  const p = Math.max(0, Math.min(0.97, (ratio - 0.8) * 2.2 + prestige - starPenalty)) * fa.mood;
  if (rng.chance(p)) {
    fa.player.wage = wage;
    return 'accepted';
  }
  fa.mood *= ratio < 0.85 ? 0.75 : 0.92;
  if (fa.attemptsLeft <= 0) return 'walkedAway';
  return 'rejected';
}

/** Venta rápida a un club de la IA (por debajo del valor). */
export function quickSalePrice(p: Player): number {
  return Math.round((playerValue(p) * 0.6) / 5_000) * 5_000;
}

/**
 * Por qué está libre: una historia corta y estable para cada jugador (sale de su id),
 * acorde a su edad.
 */
const FREE_REASONS = {
  young: ['academyCut', 'lateBloomer', 'amateur', 'trialAbroad', 'youthInjury', 'agentFight'],
  prime: ['contractEnd', 'bankrupt', 'injuryBack', 'coachClash', 'contractEnd', 'relegatedClub'],
  veteran: ['contractEnd', 'backHome', 'wageCut', 'lastDance', 'bankrupt'],
} as const;
export function freeReason(p: Player): string {
  let h = 0;
  for (const c of p.id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const list = p.age <= 21 ? FREE_REASONS.young : p.age <= 29 ? FREE_REASONS.prime : FREE_REASONS.veteran;
  return list[h % list.length];
}

/** Lo que los clubes están dispuestos a pagar por un jugador tuyo: entre estas veces su valor. */
export const AI_PAY_MIN = 0.6;
export const AI_PAY_MAX = 1.3;

/**
 * Probabilidad (0-1) de que algún club puje por tu jugador con ese precio inicial: cada subasta,
 * los clubes deciden un tope al azar entre el 60% y el 130% de su valor; si pedís más, nadie puja.
 */
export function sellChance(startPrice: number, value: number): number {
  if (value <= 0) return 0;
  const k = startPrice / value;
  return Math.max(0, Math.min(1, (AI_PAY_MAX - k) / (AI_PAY_MAX - AI_PAY_MIN)));
}

/** Precio inicial sugerido: casi seguro que pujan (y se puede ir más arriba en la subasta). */
export function suggestedSellPrice(value: number): number {
  return Math.max(10000, Math.round((value * 0.7) / 5000) * 5000);
}
