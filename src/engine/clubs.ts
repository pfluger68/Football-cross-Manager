/**
 * Acceso unificado a clubes: los de tu liga (completos, en `s.clubs`) y los de
 * otras ligas que sólo aparecen en las copas (livianos, en `s.ext`).
 * A un club externo se le genera el plantel a partir de una semilla sólo cuando
 * hace falta (por ejemplo, cuando juega contra vos): no ocupa lugar en el guardado.
 */
import type { GameState } from './career';
import { crestOf, kitsOf } from './design';
import { overall } from './player';
import { Rng } from './rng';
import { generateSquad } from './squad';
import { defaultTactics } from './tactics';
import type { ClubKits, CrestDesign, Player, Tactics } from './types';

export interface ExtClub {
  id: string;
  name: string;
  short: string;
  colors: { primary: string; secondary: string };
  crest: CrestDesign;
  kits: ClubKits;
  /** media aproximada del plantel */
  quality: number;
  seed: number;
  tactics: Tactics;
  /** de dónde viene, por ejemplo "División 2 · Zona C · 2º" */
  origin: string;
}

export interface ClubInfo {
  id: string;
  name: string;
  short: string;
  colors: { primary: string; secondary: string };
  crest: CrestDesign;
  kits: ClubKits;
  isHuman: boolean;
  external: boolean;
  origin?: string;
}

export function clubInfo(s: GameState, id: string): ClubInfo {
  const c = s.clubs[id];
  if (c) return { id, name: c.name, short: c.short, colors: c.colors, crest: crestOf(c), kits: kitsOf(c), isHuman: c.isHuman, external: false };
  const e = s.ext?.[id];
  if (e) return { id, name: e.name, short: e.short, colors: e.colors, crest: e.crest, kits: e.kits, isHuman: false, external: true, origin: e.origin };
  return {
    id, name: '?', short: '?', colors: { primary: '#555', secondary: '#fff' },
    crest: crestOf({ colors: { primary: '#555', secondary: '#fff' }, short: '?' }),
    kits: kitsOf({ colors: { primary: '#555', secondary: '#fff' } }), isHuman: false, external: true,
  };
}

// el plantel de un club externo se genera una vez por sesión y se reutiliza
const extSquadCache = new Map<string, Player[]>();

export function clubSquad(s: GameState, id: string): Player[] {
  const c = s.clubs[id];
  if (c) return c.playerIds.map((pid) => s.players[pid]).filter(Boolean);
  const e = s.ext?.[id];
  if (!e) return [];
  let sq = extSquadCache.get(`${id}:${e.seed}`);
  if (!sq) {
    sq = generateSquad(new Rng(e.seed), e.quality);
    extSquadCache.set(`${id}:${e.seed}`, sq);
  }
  return sq;
}

export function clubTactics(s: GameState, id: string): Tactics {
  return s.clubs[id]?.lineup.tactics ?? s.ext?.[id]?.tactics ?? defaultTactics();
}

/** Media del once titular (para clubes externos, su calidad de referencia). */
export function clubQuality(s: GameState, id: string): number {
  const c = s.clubs[id];
  if (!c) return s.ext?.[id]?.quality ?? 50;
  const ps = c.lineup.starters.map((pid) => s.players[pid]).filter(Boolean);
  return ps.length ? ps.reduce((a, p) => a + overall(p), 0) / ps.length : c.reputation;
}
