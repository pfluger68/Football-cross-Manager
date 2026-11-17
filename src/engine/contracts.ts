/**
 * CONTRATOS, RENOVACIONES, RETIROS Y OFERTAS ENTRE CLUBES
 * - Cada jugador tiene contrato por temporadas. Si llega a 0 al terminar la temporada, se va libre.
 * - Se renueva negociando: el jugador pide un sueldo según su nivel, su edad y su moral.
 * - Los veteranos pueden anunciar su retiro a mitad de temporada (y se retiran al final).
 * - Otros clubes piden permiso para negociar con tus jugadores: si aceptás, cobrás el pase.
 * - Vos también podés ofertar por jugadores de los clubes de tu liga.
 */
import { addNews, humanClub, localDay, now, removeFromLineup, signPlayer, squadOf, type GameState } from './career';
import { finance, record } from './finance';
import { fairWage, overall, playerValue } from './player';
import { Rng } from './rng';
import { autoLineup } from './tactics';
import { MAX_SQUAD } from './market';
import type { Player } from './types';

/** Una oferta por uno de tus jugadores (pedido de permiso para negociar). */
export interface TransferOffer {
  id: string;
  playerId: string;
  clubName: string;
  clubId?: string;
  fee: number;
  at: number;
  expiresAt: number;
}

export const OFFER_HOURS = 48;
/** Con menos jugadores que esto, los clubes de la computadora no venden. */
export const MIN_AI_SQUAD = 18;
/** Con tu plantel en este número o menos, no llegan ofertas por tus jugadores. */
export const MIN_SQUAD_SELL = 18;

// ------------------------------------------------------------------ renovaciones

/** Hasta cuántas temporadas acepta firmar según la edad. */
export function maxContractYears(p: Player): number {
  return p.age >= 33 ? 1 : p.age >= 31 ? 2 : p.age >= 29 ? 3 : 4;
}

/** Sueldo semanal que pide para renovar por esa cantidad de temporadas. */
export function renewalDemand(s: GameState, p: Player, years: number): number {
  let w = fairWage(p);
  // la moral pesa: contento pide menos, enojado pide más
  w *= p.morale < 40 ? 1.2 : p.morale > 80 ? 0.95 : 1.05;
  // es figura del equipo
  const squad = squadOf(s, s.humanClubId);
  const avg = squad.reduce((a, x) => a + overall(x), 0) / Math.max(1, squad.length);
  if (overall(p) > avg + 6) w *= 1.12;
  // los jóvenes piden un poco más por contratos largos, los grandes prefieren cortos
  w *= 1 + (p.age <= 26 ? 0.03 : -0.02) * (years - 1);
  // los jóvenes no aceptan cobrar menos; desde los 30 aceptan una rebaja (hasta un 25%)
  const floor = p.age >= 30 ? p.wage * 0.75 : p.wage;
  return Math.max(Math.round(w / 500) * 500, Math.round(floor / 500) * 500);
}

export type RenewResult = 'accepted' | 'rejected' | 'refuses' | 'retiring' | 'tooLong';

/** Ofrecer renovación. Si se ofrece lo que pide, acepta; si se ofrece menos, puede aceptar o no. */
export function renewContract(s: GameState, playerId: string, years: number, wage: number): RenewResult {
  const p = s.players[playerId];
  if (!p || !humanClub(s).playerIds.includes(playerId)) return 'refuses';
  if (p.retiring) return 'retiring';
  if (years > maxContractYears(p)) return 'tooLong';
  const today = localDay(now(s));
  if (p.renewBlockedDay === today) return 'refuses';
  const demand = renewalDemand(s, p, years);
  const rng = new Rng((s.rngState ^ hashStr(playerId) ^ (wage | 0)) >>> 0);
  const ratio = wage / demand;
  const ok = ratio >= 1 || rng.chance(Math.max(0, (ratio - 0.85) * 5) * (p.morale / 100));
  if (ok) {
    p.wage = wage;
    p.contractYears = Math.min(5, Math.max(1, p.contractYears) + years);
    p.morale = Math.min(100, p.morale + 5);
    return 'accepted';
  }
  p.morale = Math.max(5, p.morale - 4);
  p.renewTries = (p.renewTries ?? 0) + 1;
  if (p.renewTries >= 2) {
    // se ofendió: hasta mañana no negocia más
    p.renewBlockedDay = today;
    p.renewTries = 0;
    return 'refuses';
  }
  return 'rejected';
}

function hashStr(x: string) {
  let h = 0;
  for (let i = 0; i < x.length; i++) h = (h * 31 + x.charCodeAt(i)) | 0;
  return h >>> 0;
}

/** Tus jugadores en el último año de contrato (sin renovar y sin anunciar el retiro). */
export function expiringPlayers(s: GameState): Player[] {
  return squadOf(s, s.humanClubId).filter((p) => p.contractYears <= 1 && !p.retiring);
}

// ------------------------------------------------------------------ retiros

/** A mitad de temporada, algunos veteranos anuncian que se retiran al final. */
export function announceRetirements(s: GameState, rng: Rng) {
  for (const p of squadOf(s, s.humanClubId)) {
    if (p.retiring || p.age < 33) continue;
    const chance = p.age >= 36 ? 0.85 : p.age >= 35 ? 0.55 : p.age >= 34 ? 0.3 : 0.1;
    if (rng.chance(chance)) {
      p.retiring = true;
      addNews(s, 'retiringSoon', { player: `${p.firstName} ${p.lastName}`, age: p.age });
    }
  }
}

// ------------------------------------------------------------------ ofertas por tus jugadores

export function offersOf(s: GameState): TransferOffer[] {
  const t0 = now(s);
  s.transferOffers = (s.transferOffers ?? []).filter((o) => o.expiresAt > t0 && s.players[o.playerId] && humanClub(s).playerIds.includes(o.playerId));
  return s.transferOffers;
}

/** Cada día, algún club puede pedir permiso para negociar con uno de tus jugadores. */
export function maybeTransferOffer(s: GameState, rng: Rng) {
  const club = humanClub(s);
  const list = offersOf(s);
  if (list.length >= 3 || club.playerIds.length <= MIN_SQUAD_SELL || !rng.chance(0.3)) return;
  const squad = squadOf(s, club.id).filter((p) => !p.retiring && p.injuryDays <= 0 && !list.some((o) => o.playerId === p.id));
  if (!squad.length) return;
  // los del último año de contrato y los mejores son los más buscados
  const weight = (p: Player) => (p.contractYears <= 1 ? 3 : 1) * Math.pow(overall(p) / 50, 3);
  const total = squad.reduce((a, p) => a + weight(p), 0);
  let r = rng.next() * total;
  let target = squad[0];
  for (const p of squad) {
    r -= weight(p);
    if (r <= 0) {
      target = p;
      break;
    }
  }
  const rivals = Object.values(s.clubs).filter((c) => !c.isHuman);
  const from = rng.pick(rivals);
  const factor = target.contractYears <= 1 ? 0.65 : target.contractYears === 2 ? 0.95 : 1.15;
  const fee = Math.round((playerValue(target) * factor * rng.range(0.9, 1.18)) / 5000) * 5000;
  const t0 = now(s);
  s.transferOffers = [...list, { id: `of${t0.toString(36)}${rng.int(0, 1e5)}`, playerId: target.id, clubName: from.name, clubId: from.id, fee, at: t0, expiresAt: t0 + OFFER_HOURS * 3600_000 }];
  addNews(s, 'transferOffer', { player: `${target.firstName} ${target.lastName}`, club: from.name, money: fee });
}

/** Aceptar: el jugador negocia con el otro club y se va; tu club cobra el pase. */
export function acceptOffer(s: GameState, offerId: string): boolean {
  const o = offersOf(s).find((x) => x.id === offerId);
  const club = humanClub(s);
  const p = o && s.players[o.playerId];
  if (!o || !p) return false;
  record(s, 'sales', o.fee);
  club.playerIds = club.playerIds.filter((id) => id !== p.id);
  removeFromLineup(club, p.id);
  // pasa al otro club (si es de tu liga) o se va de la partida
  const to = o.clubId ? s.clubs[o.clubId] : undefined;
  if (to && !to.isHuman) {
    p.contractYears = 3;
    p.retiring = undefined;
    to.playerIds.push(p.id);
    to.lineup = { ...autoLineup(to.playerIds.map((id) => s.players[id]).filter(Boolean), to.lineup.tactics), tactics: to.lineup.tactics };
  } else delete s.players[p.id];
  s.transferOffers = (s.transferOffers ?? []).filter((x) => x.playerId !== p.id);
  addNews(s, 'transferDone', { player: `${p.firstName} ${p.lastName}`, club: o.clubName, money: o.fee });
  return true;
}

export function rejectOffer(s: GameState, offerId: string) {
  s.transferOffers = (s.transferOffers ?? []).filter((x) => x.id !== offerId);
}

// ------------------------------------------------------------------ ofertas tuyas por jugadores de otros clubes

/** Lo que pide un club de la computadora por un jugador (según su valor, el contrato y si es titular). */
export function askingPrice(s: GameState, clubId: string, p: Player): number {
  const c = s.clubs[clubId];
  const starter = !!c?.lineup.starters.includes(p.id);
  const factor = p.contractYears <= 1 ? 0.7 : p.contractYears === 2 ? 1 : 1.3;
  return Math.round((playerValue(p) * factor * (starter ? 1.15 : 1)) / 5000) * 5000;
}

export type BuyResult = 'accepted' | 'rejected' | 'noMoney' | 'squadFull' | 'notSelling' | 'tooSoon';

/** Ofertar por un jugador de otro club de tu liga. Si aceptan, se firma por 3 temporadas. */
export function offerForPlayer(s: GameState, clubId: string, playerId: string, fee: number): BuyResult {
  const c = s.clubs[clubId];
  const p = s.players[playerId];
  const me = humanClub(s);
  if (!c || c.isHuman || !p || !c.playerIds.includes(playerId)) return 'notSelling';
  if (c.playerIds.length <= MIN_AI_SQUAD) return 'notSelling';
  if (me.playerIds.length >= MAX_SQUAD) return 'squadFull';
  if (me.money < fee) return 'noMoney';
  const today = localDay(now(s));
  if (p.bidDay === today && (p.bidTries ?? 0) >= 2) return 'tooSoon';
  if (p.bidDay !== today) p.bidTries = 0;
  p.bidDay = today;
  p.bidTries = (p.bidTries ?? 0) + 1;
  const ask = askingPrice(s, clubId, p);
  const rng = new Rng((s.rngState ^ hashStr(playerId) ^ (fee | 0) ^ today) >>> 0);
  const ok = fee >= ask || (fee >= ask * 0.85 && rng.chance(0.45));
  if (!ok) return 'rejected';
  record(s, 'transfers', -fee);
  c.playerIds = c.playerIds.filter((id) => id !== playerId);
  c.lineup = { ...autoLineup(c.playerIds.map((id) => s.players[id]).filter(Boolean), c.lineup.tactics), tactics: c.lineup.tactics };
  p.wage = Math.max(p.wage, Math.round((fairWage(p) * 1.1) / 500) * 500);
  p.contractYears = 3;
  p.bidTries = 0;
  signPlayer(s, p);
  addNews(s, 'boughtPlayer', { player: `${p.firstName} ${p.lastName}`, club: c.name, money: fee });
  return 'accepted';
}

/** Días que faltan para que venza la oferta (para mostrar). */
export function offerLeft(s: GameState, o: TransferOffer): number {
  return Math.max(0, o.expiresAt - now(s));
}


// ------------------------------------------------------------------ despedidas y leyendas

/** Una leyenda del club: un jugador que se retiró en tu equipo. */
export interface Legend {
  id: string;
  name: string;
  nationality: string;
  position: Player['position'];
  shirt: number;
  age: number;
  /** temporada en la que se retiró */
  season: number;
  seasons: number;
  apps: number;
  goals: number;
  assists: number;
  ovr: number;
  /** su rol en el club después de retirarse (lo elegís en la despedida), vale la temporada siguiente */
  role?: LegendRole;
}

/** Roles del club: hay UN lugar por rol cada temporada. El homenaje en el estadio no tiene límite. */
export type LegendRole = 'coach' | 'youth' | 'ambassador' | 'tribute';
export const LIMITED_ROLES: LegendRole[] = ['coach', 'youth', 'ambassador'];

/** Al retirarse: queda en las leyendas del club y espera su despedida (elegir su rol). */
export function retirePlayer(s: GameState, p: Player) {
  const c = p.career ?? { seasons: 0, apps: 0, goals: 0, assists: 0 };
  const legend: Legend = {
    id: p.id, name: `${p.firstName} ${p.lastName}`, nationality: p.nationality, position: p.position, shirt: p.shirt, age: p.age,
    season: s.season, seasons: c.seasons + 1, apps: c.apps + p.stats.apps, goals: c.goals + p.stats.goals, assists: c.assists + p.stats.assists, ovr: overall(p),
  };
  s.legends = [...(s.legends ?? []), legend];
  s.farewells = [...(s.farewells ?? []), p.id];
}

/** Rol activo de una leyenda (durante la temporada siguiente a su retiro). */
export function activeRole(s: GameState, role: LegendRole): Legend | undefined {
  return (s.legends ?? []).find((l) => l.role === role && s.season === l.season + 1);
}

/** ¿Ese rol ya lo tiene otra leyenda que se retiró en la misma temporada? (un lugar por rol) */
export function roleTakenBy(s: GameState, l: Legend, role: LegendRole): Legend | undefined {
  if (!LIMITED_ROLES.includes(role)) return undefined;
  return (s.legends ?? []).find((x) => x.id !== l.id && x.season === l.season && x.role === role);
}

/** Elegir el homenaje: ayudante de campo, formador, embajador (un lugar cada uno) u homenaje en el estadio. */
export function chooseLegendRole(s: GameState, id: string, role: LegendRole): boolean {
  const l = (s.legends ?? []).find((x) => x.id === id);
  if (!l) {
    s.farewells = (s.farewells ?? []).filter((x) => x !== id);
    return false;
  }
  if (roleTakenBy(s, l, role)) return false;
  s.farewells = (s.farewells ?? []).filter((x) => x !== id);
  l.role = role;
  if (role === 'tribute') {
    // homenaje en el estadio: la hinchada lo ovaciona
    const f = finance(s);
    f.mood = Math.min(100, f.mood + 4);
  }
  if (role === 'ambassador') {
    // la hinchada lo quiere: más ánimo, más hinchas y mejores sponsors la temporada que viene
    const f = finance(s);
    f.mood = Math.min(100, f.mood + 10);
    humanClub(s).fans = Math.round(humanClub(s).fans * 1.04);
    f.prestige = (f.prestige ?? 0) + 0.05;
  }
  addNews(s, 'legendRole', { player: l.name, role });
  return true;
}

/** Antes del último partido de la temporada: el plantel quiere despedir a los que se retiran. */
export function farewellMatchDay(s: GameState) {
  const leaving = squadOf(s, s.humanClubId).filter((p) => p.retiring);
  if (!leaving.length) return;
  for (const p of squadOf(s, s.humanClubId)) p.morale = Math.min(100, p.morale + (p.retiring ? 30 : 6));
  for (const p of leaving) addNews(s, 'farewellMatch', { player: `${p.firstName} ${p.lastName}` });
}
