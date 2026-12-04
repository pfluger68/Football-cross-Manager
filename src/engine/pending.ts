/**
 * PENDIENTES: lo que todavía podés hacer para tener al equipo al máximo
 * (firmar sponsors, el evento con la hinchada, entrenar, descansar a los cansados, juveniles...).
 * Se muestra en Inicio, con un numerito en el menú y un recordatorio antes de cada partido.
 */
import { humanClub, nextHumanFixture, restsLeft, trainingsLeft, videosLeft, type GameState, now } from './career';
import { fanEventAvailable, finance, INVESTMENTS, type SponsorSlot } from './finance';
import type { Screen } from '../store/game';
import { expiringPlayers, offersOf } from './contracts';
import { benchProspects } from './friendly';
import { canClaimWelcome } from './welcome';
import { unclaimedTiers } from './events';
import { cupStatus } from './flashCup';
import { tripStatus } from './scoutTrip';
import { goalClaimable } from './goalWeek';
import { prodeClaimable, prodeLocked, prodeOf, prodeToday, prodeWeek } from './prode';

export interface Pending {
  id: 'sponsors' | 'fanEvent' | 'train' | 'rest' | 'lineup' | 'youth' | 'videos' | 'contracts' | 'offers' | 'squadShort' | 'rotate' | 'welcome' | 'events';
  icon: string;
  /** clave i18n y sus datos */
  text: string;
  params?: Record<string, string | number>;
  screen: Screen;
  /** jugador cuya ficha se abre (en el Plantel) */
  player?: string;
  /** parte de la pantalla a la que lleva (data-tour) */
  anchor?: string;
  /** importante: se recuerda antes del partido */
  important: boolean;
}

export function pendingTasks(s: GameState): Pending[] {
  const out: Pending[] = [];
  const club = humanClub(s);
  const f = finance(s);
  const next = nextHumanFixture(s);

  // sponsors sin firmar (con ofertas esperando)
  const empty = (['main', 'stadium', 'kit'] as SponsorSlot[]).filter((sl) => !f.sponsors[sl] && f.offers.some((o) => o.slot === sl));
  if (empty.length) out.push({ id: 'sponsors', icon: '🤝', text: 'pending.sponsors', params: { n: empty.length }, screen: 'finance', anchor: 'sponsors', important: true });

  // evento con la hinchada (firma de autógrafos) antes del próximo partido
  const cost = INVESTMENTS.fanEvent.cost * s.leagueLevel;
  if (next && fanEventAvailable(s) && club.money >= cost * 2) out.push({ id: 'fanEvent', icon: '✍️', text: 'pending.fanEvent', screen: 'finance', anchor: 'fan-event', important: true });

  // el once: lesionados o suspendidos
  const starters = club.lineup.starters.map((id) => s.players[id]).filter(Boolean);
  const out11 = starters.filter((p) => p.injuryDays > 0 || p.suspensionMatches > 0).length;
  if (next && (out11 > 0 || starters.length < 11)) out.push({ id: 'lineup', icon: '🚑', text: 'pending.lineup', params: { n: Math.max(out11, 11 - starters.length) }, screen: 'tactics', important: true });

  // descansos para los titulares cansados
  const tired = starters.filter((p) => p.condition < 70 && p.injuryDays <= 0).length;
  if (next && tired > 0 && restsLeft(s) > 0) out.push({ id: 'rest', icon: '🔋', text: 'pending.rest', params: { n: tired, r: restsLeft(s) }, screen: 'training', important: true });

  // plantel corto (retiros, contratos vencidos, ventas): conviene sumar jugadores
  if (club.playerIds.length < 18) out.push({ id: 'squadShort', icon: '👥', text: 'pending.squadShort', params: { n: club.playerIds.length }, screen: 'market', important: club.playerIds.length < 16 });

  // ofertas de otros clubes por tus jugadores
  const offers = offersOf(s);
  if (offers.length) out.push({ id: 'offers', icon: '💼', text: 'contracts.offersPending', params: { n: offers.length }, screen: 'squad', player: offers[0].playerId, important: true });

  // contratos que vencen esta temporada (a partir de la mitad, es importante)
  const exp = expiringPlayers(s).length;
  if (exp) out.push({ id: 'contracts', icon: '📝', text: 'contracts.expiringPending', params: { n: exp }, screen: 'squad', anchor: 'squad-table', important: s.day >= 13 });

  // eventos: escalones del pase y metas para cobrar, ronda de la Copa, Prode sin completar
  const tE = now(s);
  const tiers = unclaimedTiers(s, tE).length + prodeClaimable(s, tE).length + goalClaimable(s, tE).length;
  if (tiers) out.push({ id: 'events', icon: '🎟️', text: 'pending.events', params: { n: tiers }, screen: 'events', important: false });
  if (cupStatus(s, tE) === 'play') out.push({ id: 'events', icon: '⚡', text: 'pending.cupRound', screen: 'events', important: false });
  const ts = tripStatus(s, tE);
  if (ts === 'back' || ts === 'decide') out.push({ id: 'events', icon: '🔭', text: 'pending.scoutBack', screen: 'events', important: false });
  if (prodeWeek(tE) && !prodeLocked(s, tE) && prodeToday(s, tE).some((f) => !prodeOf(s, tE).picks[f.id])) out.push({ id: 'events', icon: '🎯', text: 'pending.prode', screen: 'events', important: false });

  // premio de bienvenida para cobrar
  if (canClaimWelcome(s)) out.push({ id: 'welcome', icon: '🎁', text: 'pending.welcome', screen: 'home', important: false });

  // promesas en el banco: conviene darles rodaje en amistosos o la Academia con el once alternativo
  const prospects = benchProspects(s).length;
  if (prospects > 0 && !s.rotatePractice) out.push({ id: 'rotate', icon: '🔄', text: 'pending.rotate', params: { n: prospects }, screen: 'home', anchor: 'friends', important: false });

  // entrenamientos que quedan hoy
  const left = trainingsLeft(s);
  if (left > 0) out.push({ id: 'train', icon: '🏋️', text: 'pending.train', params: { n: left }, screen: 'training', important: false });

  // juveniles esperando decisión
  const youth = s.youth?.candidates.length ?? 0;
  if (youth > 0) out.push({ id: 'youth', icon: '🌱', text: 'pending.youth', params: { n: youth }, screen: 'squad', anchor: 'squad-switch', important: false });

  // videos para ganar recursos
  const v = videosLeft(s);
  if (v > 0) out.push({ id: 'videos', icon: '🎁', text: 'pending.videos', params: { n: v }, screen: 'club', anchor: 'resources', important: false });

  return out;
}

/** Cuántos pendientes hay por pantalla (para el numerito del menú). */
export function pendingByScreen(s: GameState): Partial<Record<Screen, number>> {
  const m: Partial<Record<Screen, number>> = {};
  for (const p of pendingTasks(s)) if (p.id !== 'videos' && p.id !== 'rotate' && p.id !== 'welcome') m[p.screen] = (m[p.screen] ?? 0) + 1;
  return m;
}
