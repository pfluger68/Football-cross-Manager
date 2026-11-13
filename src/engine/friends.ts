/**
 * AMIGOS
 * Lista de amigos guardada en tu partida (viaja con tu cuenta). Cada amigo guarda la última foto de su
 * equipo (la del link que te mandó). Al desafiarlo, su equipo lo dirige la IA con su táctica, y los
 * efectos del partido (cansancio, moral, lesiones) los sufre sólo TU equipo.
 */
import { HOUR, humanClub, now, type GameState } from './career';
import type { Fixture } from './types';
import type { ChallengeTeam } from './friendly';

export interface Friend {
  id: string;
  manager: string;
  club: string;
  team: ChallengeTeam;
  addedAt: number;
  /** fecha de la foto de su equipo (se actualiza con cada link nuevo) */
  updatedAt: number;
  w: number;
  d: number;
  l: number;
}

export const friendId = (ct: Pick<ChallengeTeam, 'manager' | 'name'>) => `${ct.manager}|${ct.name}`.trim().toLowerCase();

export function friendsOf(s: GameState): Friend[] {
  if (!s.friends) s.friends = [];
  return s.friends;
}

/** Agrega (o actualiza el equipo de) un amigo. */
export function addFriend(s: GameState, ct: ChallengeTeam): 'added' | 'updated' | 'self' {
  if (ct.manager === s.managerName && ct.name === humanClub(s).name) return 'self';
  const list = friendsOf(s);
  const id = friendId(ct);
  const f = list.find((x) => x.id === id);
  if (f) {
    f.team = ct;
    f.updatedAt = Date.now();
    return 'updated';
  }
  list.push({ id, manager: ct.manager, club: ct.name, team: ct, addedAt: Date.now(), updatedAt: Date.now(), w: 0, d: 0, l: 0 });
  return 'added';
}

export function removeFriend(s: GameState, id: string) {
  s.friends = friendsOf(s).filter((f) => f.id !== id);
}

/** Suma el resultado al historial contra ese amigo. */
export function recordFriendResult(s: GameState, ct: ChallengeTeam, mine: number, theirs: number) {
  const f = friendsOf(s).find((x) => x.id === friendId(ct));
  if (!f) return;
  if (mine > theirs) f.w++;
  else if (mine === theirs) f.d++;
  else f.l++;
}

/** Lee un link (o el código solo) de desafío pegado por el usuario. */
export function codeFromText(text: string): string {
  const s = text.trim();
  const i = s.indexOf('#desafio=');
  const raw = i >= 0 ? s.slice(i + '#desafio='.length) : s;
  return raw.split(/[\s&]/)[0];
}

// ------------------------------------------------------------------ horarios: primero los partidos oficiales

/** No se juegan desafíos si falta menos de esto para un partido oficial (o si se está jugando). */
export const BUSY_BEFORE_MS = 15 * 60_000;
/** Después del partido oficial, el desafío se propone con este margen. */
export const AFTER_OFFICIAL_MS = 15 * 60_000;

/**
 * ¿Hay un partido oficial (liga o copa) muy cerca o en juego? Devuelve el partido y a partir de qué hora
 * se puede jugar un desafío (redondeado a 5 minutos). Los partidos oficiales siempre tienen prioridad.
 */
export function officialBusy(s: GameState, at = now(s)): { fixture: Fixture; from: number } | null {
  if (s.scheduleMode !== 'fixed') return null;
  const h = s.humanClubId;
  const mine = s.fixtures.filter((f) => !f.result && (f.homeId === h || f.awayId === h)).sort((a, b) => a.scheduledAt - b.scheduledAt);
  let t = at;
  let hit: Fixture | null = null;
  for (const f of mine) {
    // muy cerca de empezar, o ya empezó y todavía no se jugó (se juega solo 2 horas después)
    if (f.scheduledAt - t < BUSY_BEFORE_MS && f.scheduledAt + 2 * HOUR > t) {
      hit = hit ?? f;
      t = Math.max(t, f.scheduledAt + AFTER_OFFICIAL_MS);
    }
  }
  if (!hit) return null;
  const step = 5 * 60_000;
  return { fixture: hit, from: Math.ceil(t / step) * step };
}

/** Desafío programado para más tarde (por un partido oficial). */
export interface ChallengePlan {
  id: string;
  friendId: string;
  at: number;
}

export function plansOf(s: GameState): ChallengePlan[] {
  if (!s.challengePlans) s.challengePlans = [];
  return s.challengePlans;
}

export function planChallenge(s: GameState, friendId: string, at: number) {
  const list = plansOf(s).filter((p) => p.friendId !== friendId);
  list.push({ id: `${friendId}@${at}`, friendId, at });
  s.challengePlans = list;
}

export function dropPlan(s: GameState, friendId: string) {
  s.challengePlans = plansOf(s).filter((p) => p.friendId !== friendId);
}
