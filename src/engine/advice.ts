/**
 * CONSEJOS PRE-PARTIDO
 * Revisa tu once antes del próximo partido y devuelve avisos concretos.
 */
import { humanClub, nextHumanFixture, type GameState } from './career';
import { fixtureDay } from './cups';
import { FORMATIONS } from './formations';
import { positionFamiliarity } from './player';

export interface Tip {
  kind: 'exhausted' | 'tired' | 'unavailable' | 'outOfPosition' | 'lowMorale' | 'doubleDay' | 'useRest' | 'allGood' | 'thinBench';
  level: 'bad' | 'warn' | 'good' | 'info';
  players?: string[];
  n?: number;
}

export function preMatchTips(s: GameState): Tip[] {
  const club = humanClub(s);
  const l = club.lineup;
  const slots = FORMATIONS[l.tactics.formation];
  const starters = l.starters.map((id) => s.players[id]).filter(Boolean);
  const name = (p: { firstName: string; lastName: string }) => `${p.firstName[0]}. ${p.lastName}`;
  const tips: Tip[] = [];

  const unavailable = starters.filter((p) => p.injuryDays > 0 || p.suspensionMatches > 0);
  if (unavailable.length) tips.push({ kind: 'unavailable', level: 'bad', players: unavailable.map(name) });

  const exhausted = starters.filter((p) => p.condition < 30 && p.injuryDays <= 0);
  if (exhausted.length) tips.push({ kind: 'exhausted', level: 'bad', players: exhausted.map(name), n: exhausted.length });
  const tired = starters.filter((p) => p.condition < 70 && p.condition >= 30 && p.injuryDays <= 0);
  if (tired.length) tips.push({ kind: 'tired', level: tired.some((p) => p.condition < 55) ? 'bad' : 'warn', players: tired.slice(0, 4).map(name), n: tired.length });

  const oop = l.starters
    .map((id, i) => ({ p: s.players[id], pos: slots[i]?.pos }))
    .filter((x) => x.p && x.pos && positionFamiliarity(x.p, x.pos) < 1);
  if (oop.length) tips.push({ kind: 'outOfPosition', level: 'warn', players: oop.slice(0, 4).map((x) => name(x.p)), n: oop.length });

  const sad = starters.filter((p) => p.morale < 40);
  if (sad.length) tips.push({ kind: 'lowMorale', level: 'warn', players: sad.slice(0, 4).map(name), n: sad.length });

  const f = nextHumanFixture(s);
  if (f) {
    const today = s.fixtures.filter((x) => !x.result && fixtureDay(x) === fixtureDay(f) && (x.homeId === club.id || x.awayId === club.id));
    if (today.length >= 2) tips.push({ kind: 'doubleDay', level: 'info', n: today.length });
  }
  if (tired.length && s.items.rest > 0) tips.push({ kind: 'useRest', level: 'info', n: s.items.rest });

  const fitSubs = l.subs.map((id) => s.players[id]).filter((p) => p && p.injuryDays <= 0 && p.condition >= 70);
  if (fitSubs.length < 3) tips.push({ kind: 'thinBench', level: 'warn', n: fitSubs.length });

  if (!tips.some((x) => x.level === 'bad' || x.level === 'warn')) tips.unshift({ kind: 'allGood', level: 'good' });
  return tips;
}
