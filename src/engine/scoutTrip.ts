/**
 * EXPEDICIÓN DE OJEADORES (evento de la semana 3): mandás a tus ojeadores a una región y
 * vuelven en unas horas con una promesa de ahí (16 a 19 años) que podés fichar gratis.
 * Cuanto más lejos (y más horas), más chances de una joya; los Ojeadores del club también suman.
 * Una expedición a la vez y hasta 3 por día. Puntos por cada hallazgo para el ranking de la liga.
 * Como siempre: la mayoría son promesas normales; las joyas son raras.
 */
import { addNews, baseQualityForLevel, humanClub, signPlayer, type GameState } from './career';
import { clubInfo } from './clubs';
import { badgeId } from './events';
import { evState, eventWeekOf, localDayOf, seasonDayOf } from './eventsTrack';
import { MAX_SQUAD } from './market';
import { NATIONS } from './names';
import { NATION_LIST, type Confed } from './nations';
import { fairWage, generatePlayer, overall } from './player';
import { Rng } from './rng';
import type { Player, Position } from './types';

export interface Region {
  id: Confed;
  icon: string;
  hours: number;
  /** chance de buen proyecto y de joya */
  good: number;
  gem: number;
}
export const REGIONS: Region[] = [
  { id: 'samerica', icon: '🌎', hours: 4, good: 0.25, gem: 0.03 },
  { id: 'africa', icon: '🌍', hours: 6, good: 0.32, gem: 0.05 },
  { id: 'europe', icon: '🏰', hours: 8, good: 0.38, gem: 0.07 },
  { id: 'asia', icon: '🌏', hours: 12, good: 0.45, gem: 0.11 },
];
export const TRIPS_PER_DAY = 3;
/** puntos por hallazgo: normal, buen proyecto, joya */
export const FIND_POINTS = [10, 20, 40];
export type FindTier = 0 | 1 | 2;

export interface ScoutState {
  active?: { region: Confed; endsAt: number; seed: number };
  /** la promesa que trajeron (esperando que decidas) */
  found?: Player & { tier: FindTier; region: Confed };
  day: number;
  today: number;
  points: number;
  finds: { name: string; tier: FindTier; region: Confed; signed?: boolean }[];
}

export const scoutWeek = (t: number) => eventWeekOf(t) === 2;

export function scoutOf(s: GameState, t: number): ScoutState {
  const ev = evState(s, t);
  if (!ev.scout) ev.scout = { day: localDayOf(t), today: 0, points: 0, finds: [] };
  if (ev.scout.day !== localDayOf(t)) {
    ev.scout.day = localDayOf(t);
    ev.scout.today = 0;
  }
  return ev.scout;
}

export type TripStatus = 'closed' | 'idle' | 'away' | 'back' | 'decide' | 'limit';
export function tripStatus(s: GameState, t: number): TripStatus {
  const sc = scoutOf(s, t);
  if (sc.found) return 'decide';
  if (sc.active) return t >= sc.active.endsAt ? 'back' : 'away';
  if (!scoutWeek(t)) return 'closed';
  if (sc.today >= TRIPS_PER_DAY) return 'limit';
  return 'idle';
}

export function startTrip(s: GameState, t: number, region: Confed): boolean {
  if (tripStatus(s, t) !== 'idle') return false;
  const r = REGIONS.find((x) => x.id === region);
  if (!r) return false;
  const sc = scoutOf(s, t);
  sc.today++;
  sc.active = { region, endsAt: t + r.hours * 3_600_000, seed: (s.rngState ^ (t & 0xffffffff)) >>> 0 };
  return true;
}

/** Volvieron: arma la promesa que encontraron (queda esperando tu decisión). */
export function collectTrip(s: GameState, t: number): (Player & { tier: FindTier }) | null {
  const sc = scoutOf(s, t);
  if (!sc.active || t < sc.active.endsAt) return null;
  const r = REGIONS.find((x) => x.id === sc.active!.region)!;
  const rng = new Rng(sc.active.seed);
  const scouting = humanClub(s).facilities.scouting.level;
  const x = rng.next();
  const gem = r.gem + scouting * 0.008;
  const tier: FindTier = x < gem ? 2 : x < gem + r.good + scouting * 0.01 ? 1 : 0;
  const nations = NATION_LIST.filter((n) => n.confed === r.id && NATIONS.includes(n.code)).map((n) => n.code);
  const nation = nations.length ? rng.pick(nations) : undefined;
  const position = rng.pick<Position>(['GK', 'DC', 'DC', 'DL', 'DR', 'DM', 'MC', 'MC', 'ML', 'MR', 'AMC', 'AML', 'AMR', 'ST', 'ST']);
  let p = generatePlayer(rng, { position, quality: baseQualityForLevel(s.leagueLevel) - 6 + rng.gauss() * 3 + tier * 2, age: rng.int(16, 19), nation, rarity: 'normal', idPrefix: 'x' });
  // que sea de la región (el nombre y la bandera)
  for (let i = 0; i < 6 && nation && p.nationality !== nation; i++) p = generatePlayer(rng, { position, quality: baseQualityForLevel(s.leagueLevel) - 6 + tier * 2, age: rng.int(16, 19), nation, rarity: 'normal', idPrefix: 'x' });
  const ovr = overall(p);
  const margin = tier === 2 ? rng.int(22, 30) : tier === 1 ? rng.int(13, 20) : rng.int(5, 12);
  p.potential = Math.min(95, ovr + margin);
  if (tier === 2) p.rarity = 'talent';
  p.wage = fairWage(p);
  const found = Object.assign(p, { tier, region: r.id });
  sc.found = found;
  sc.active = undefined;
  sc.points += FIND_POINTS[tier];
  sc.finds.push({ name: `${p.firstName} ${p.lastName}`, tier, region: r.id });
  if (tier === 2) {
    const ev = evState(s, t);
    const id = badgeId(ev.season, 'scout');
    if (!ev.badges.includes(id)) ev.badges.push(id);
    addNews(s, 'scoutGem', { player: `${p.firstName} ${p.lastName}` });
  }
  return found;
}

/** Fichar a la promesa (gratis; sueldo según su nivel). */
export function signFound(s: GameState, t: number): 'ok' | 'full' | 'none' {
  const sc = scoutOf(s, t);
  if (!sc.found) return 'none';
  if (humanClub(s).playerIds.length >= MAX_SQUAD) return 'full';
  const { tier: _tier, region: _region, ...p } = sc.found;
  void _tier;
  void _region;
  p.contractYears = 3;
  signPlayer(s, p as Player);
  const last = sc.finds[sc.finds.length - 1];
  if (last) last.signed = true;
  sc.found = undefined;
  addNews(s, 'scoutSigned', { player: `${p.firstName} ${p.lastName}` });
  return 'ok';
}

export function releaseFound(s: GameState, t: number) {
  scoutOf(s, t).found = undefined;
}

const hash = (x: string) => {
  let h = 2166136261;
  for (let i = 0; i < x.length; i++) {
    h ^= x.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
};

/** Ranking de tu liga: los otros clubes también mandan ojeadores (puntos que aparecen día a día). */
export function scoutRanking(s: GameState, t: number): { clubId: string; name: string; points: number; you: boolean }[] {
  const season = evState(s, t).season;
  const me = humanClub(s);
  // días de la semana 3 ya terminados (y el de hoy, a medias)
  const dayIdx = Math.max(0, Math.min(7, seasonDayOf(t) - 14));
  return Object.values(s.clubs)
    .map((c) => {
      if (c.id === me.id) return { clubId: c.id, name: c.name, points: scoutOf(s, t).points, you: true };
      let pts = 0;
      for (let d = 0; d < dayIdx; d++) {
        const h = hash(`scout-${season}-${c.id}-${d}`);
        pts += FIND_POINTS[h % 10 === 0 ? 2 : h % 3 === 0 ? 1 : 0] * (1 + (h % 3));
      }
      return { clubId: c.id, name: clubInfo(s, c.id).name, points: pts, you: false };
    })
    .sort((a, b) => b.points - a.points || Number(b.you) - Number(a.you));
}
