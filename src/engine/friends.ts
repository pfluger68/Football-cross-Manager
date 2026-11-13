/**
 * AMIGOS
 * Lista de amigos guardada en tu partida (viaja con tu cuenta). Cada amigo guarda la última foto de su
 * equipo (la del link que te mandó). Al desafiarlo, su equipo lo dirige la IA con su táctica, y los
 * efectos del partido (cansancio, moral, lesiones) los sufre sólo TU equipo.
 */
import { humanClub, type GameState } from './career';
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
