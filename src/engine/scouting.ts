/**
 * INFORME DEL RIVAL
 * Resume cómo juega el próximo rival y compara las cualidades físicas clave,
 * para que el manager elija la táctica que lo contrarresta.
 */
import type { GameState } from './career';
import { clubSquad, clubTactics } from './clubs';
import { FORMATIONS } from './formations';
import { positionLine } from './player';
import { adaptChance, autoLineup } from './tactics';
import type { Player, Tactics } from './types';

export type Advice =
  | 'vsPress' | 'vsShort' | 'vsLong' | 'vsAttacking' | 'vsNarrow' | 'vsCenter' | 'vsWings' | 'balanced';

export interface ScoutReport {
  tactics: Tactics;
  advice: Advice[];
  oppDefHeight: number;
  myFwdHeight: number;
  oppFwdHeight: number;
  myDefHeight: number;
  oppFwdPace: number;
  myDefPace: number;
  myFwdPace: number;
  oppDefPace: number;
  /** true si tus delanteros pierden claramente de arriba */
  aerialDisadvantage: boolean;
  /** Probabilidad de que su técnico se adapte a tu estilo. */
  adaptChance: number;
  /** true si tus delanteros son claramente más rápidos que sus defensores */
  paceAdvantage: boolean;
}

function xi(s: GameState, clubId: string): { p: Player; line: string }[] {
  const c = s.clubs[clubId];
  const squad = clubSquad(s, clubId);
  const lineup = c?.isHuman ? c.lineup : autoLineup(squad, clubTactics(s, clubId));
  const byId = new Map(squad.map((p) => [p.id, p]));
  const slots = FORMATIONS[lineup.tactics.formation] ?? FORMATIONS['4-4-2'];
  return lineup.starters
    .map((id, i) => ({ p: byId.get(id) ?? s.players[id], line: slots[i] ? positionLine(slots[i].pos) : 'MID' }))
    .filter((x) => !!x.p);
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

export function scoutReport(s: GameState, oppId: string, myId: string): ScoutReport {
  const t = clubTactics(s, oppId);
  const o = xi(s, oppId);
  const m = xi(s, myId);
  const h = (list: typeof o, line: string) => Math.round(avg(list.filter((x) => x.line === line).map((x) => x.p.height)));
  const pace = (list: typeof o, line: string) => Math.round(avg(list.filter((x) => x.line === line).map((x) => x.p.skills.pace)));
  // los mediapuntas también cuentan como "delanteros" si no hay extremos
  const fwdLine = (list: typeof o) => (list.some((x) => x.line === 'ATT') ? 'ATT' : 'MID');

  const r: ScoutReport = {
    tactics: t,
    advice: [],
    oppDefHeight: h(o, 'DEF'),
    myFwdHeight: h(m, fwdLine(m)),
    oppFwdHeight: h(o, fwdLine(o)),
    myDefHeight: h(m, 'DEF'),
    oppFwdPace: pace(o, fwdLine(o)),
    myDefPace: pace(m, 'DEF'),
    myFwdPace: pace(m, fwdLine(m)),
    oppDefPace: pace(o, 'DEF'),
    aerialDisadvantage: false,
    paceAdvantage: false,
    adaptChance: s.clubs[oppId]?.isHuman ? 0 : adaptChance(s.leagueLevel),
  };
  r.aerialDisadvantage = r.myFwdHeight < r.oppDefHeight - 5;
  r.paceAdvantage = r.myFwdPace > r.oppDefPace + 4;

  if (t.pressing === 2) r.advice.push('vsPress');
  if (t.passing === 'short') r.advice.push('vsShort');
  if (t.passing === 'long') r.advice.push('vsLong');
  if (t.mentality >= 1 || t.defensiveLine === 2) r.advice.push('vsAttacking');
  if ((t.defWidth ?? 1) === 0) r.advice.push('vsNarrow');
  if (t.focus === 'center') r.advice.push('vsCenter');
  if (t.focus === 'wings') r.advice.push('vsWings');
  if (!r.advice.length) r.advice.push('balanced');
  return r;
}
