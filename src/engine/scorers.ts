/**
 * GOLEADORES Y PREMIOS
 * Tabla de goleadores de cada competición y premio al goleador cuando termina.
 * Si el goleador es tuyo: trofeo en su ficha, moral al máximo, +1 en Definición,
 * más valor de mercado, premio en dinero para el club y una alegría para la hinchada.
 */
import { addNews, humanClub, LEAGUE_SIZE, promotionSpots, table, type GameState } from './career';
import { bump } from './achievements';
import { changeMood, record } from './finance';
import type { Rng } from './rng';
import type { CupStage, Player } from './types';
import type { CupId } from './cups';

export type AwardComp = 'league' | 'promo' | 'elite' | 'continental' | 'national' | 'world' | 'europe' | 'samerica' | 'north' | 'asia' | 'africa';

/** Premio al club por el goleador (por nivel de división). */
export const TOP_SCORER_PRIZE: Record<AwardComp, number> = {
  league: 60_000, promo: 25_000, national: 40_000, continental: 50_000, elite: 100_000,
  world: 150_000, europe: 75_000, samerica: 75_000, north: 60_000, asia: 60_000, africa: 60_000,
};

export interface ScorerEntry {
  /** club o selección (código) */
  team: string;
  playerId: string;
  name: string;
  /** clave para sumar goles: id si es un jugador real, si no equipo+nombre */
  key: string;
}

export interface ScorerRow {
  playerId: string;
  name: string;
  team: string;
  goals: number;
}

const POS_WEIGHT: Record<string, number> = { ST: 6, AML: 3.5, AMR: 3.5, AMC: 3.5, ML: 1.6, MR: 1.6, MC: 1.4, DM: 0.6, DL: 0.5, DR: 0.5, DC: 0.6, GK: 0 };

/** Elige quién hizo un gol (resultados rápidos): delanteros y buenos definidores primero. */
export function pickScorer(rng: Rng, squad: Player[]): Player | null {
  const xi = squad.slice(0, Math.min(16, squad.length));
  if (!xi.length) return null;
  const idx = rng.weighted(xi.map((p) => (POS_WEIGHT[p.position] ?? 1) * (0.5 + p.skills.finishing / 100)));
  return xi[idx];
}

/** Goleadores de una lista de anotaciones (de mayor a menor). */
export function tally(entries: ScorerEntry[]): ScorerRow[] {
  const m = new Map<string, ScorerRow>();
  for (const e of entries) {
    const r = m.get(e.key) ?? { playerId: e.playerId, name: e.name, team: e.team, goals: 0 };
    r.goals++;
    m.set(e.key, r);
  }
  return [...m.values()].sort((a, b) => b.goals - a.goals || a.name.localeCompare(b.name));
}

/** Anotaciones de una competición de clubes (liga o copas). */
export function clubCompEntries(s: GameState, comp: string): ScorerEntry[] {
  const out: ScorerEntry[] = [];
  for (const f of s.fixtures) {
    if ((f.comp ?? 'league') !== comp || !f.result) continue;
    for (const sc of f.result.scorers) {
      const p = s.players[sc.playerId];
      const name = p ? `${p.firstName[0]}. ${p.lastName}` : sc.name ?? '?';
      out.push({ team: sc.clubId, playerId: sc.playerId, name, key: p ? sc.playerId : `${sc.clubId}|${name}` });
    }
  }
  return out;
}

/** Anotaciones de un torneo de selecciones. */
export function intlEntries(s: GameState, tid: string): ScorerEntry[] {
  const out: ScorerEntry[] = [];
  for (const f of s.intl?.fixtures ?? []) {
    if (f.tid !== tid || !f.result?.scorers) continue;
    for (const sc of f.result.scorers) {
      const real = !!s.players[sc.playerId];
      out.push({ team: sc.code, playerId: sc.playerId, name: sc.name, key: real ? sc.playerId : `${sc.code}|${sc.name}` });
    }
  }
  return out;
}

export interface SeasonAward {
  comp: AwardComp;
  playerId: string;
  name: string;
  team: string;
  goals: number;
  mine: boolean;
}

/** Entrega el premio al goleador de una competición que terminó. */
export function awardTopScorer(s: GameState, comp: AwardComp, entries: ScorerEntry[]) {
  const rows = tally(entries);
  if (!rows.length) return;
  const top = rows[0];
  const mine = humanClub(s).playerIds.includes(top.playerId) && !!s.players[top.playerId];
  if (!s.seasonAwards) s.seasonAwards = [];
  if (s.seasonAwards.some((a) => a.comp === comp)) return;
  s.seasonAwards.push({ comp, playerId: top.playerId, name: top.name, team: top.team, goals: top.goals, mine });
  if (mine) {
    const p = s.players[top.playerId];
    p.awards = [...(p.awards ?? []), `${comp}:${s.season}`];
    p.morale = 100;
    p.skills.finishing = Math.min(99, p.skills.finishing + 1);
    const prize = TOP_SCORER_PRIZE[comp] * s.leagueLevel;
    record(s, 'prize', prize);
    changeMood(s, 2);
    bump(s, 'topScorers');
    addNews(s, 'topScorerMine', { player: `${p.firstName} ${p.lastName}`, comp, goals: top.goals, money: prize });
  } else {
    addNews(s, 'topScorer', { player: top.name, comp, goals: top.goals });
  }
}

/** Goles de un resultado rápido repartidos entre jugadores del plantel. */
export function quickScorers(rng: Rng, squad: Player[], goals: number): { playerId: string; name: string; minute: number }[] {
  const out: { playerId: string; name: string; minute: number }[] = [];
  for (let i = 0; i < goals; i++) {
    const p = pickScorer(rng, squad);
    if (p) out.push({ playerId: p.id, name: `${p.firstName[0]}. ${p.lastName}`, minute: rng.int(1, 90) });
  }
  return out.sort((a, b) => a.minute - b.minute);
}

// ------------------------------------------------------------------ vitrina

export type CupFinish = 'champion' | 'runnerUp' | CupStage;

export interface CabinetSeason {
  season: number;
  level: number;
  position: number;
  outcome: 'promoted' | 'relegated' | 'stayed' | 'champion';
  /** hasta dónde llegaste en cada copa que jugaste */
  cups: { id: CupId; finish: CupFinish }[];
  /** premios de goleador de jugadores tuyos */
  awards: SeasonAward[];
  /** jugadores tuyos convocados a su selección */
  calledUp: number;
}

/** Hasta dónde llegó el jugador en una copa (o undefined si no la jugó). */
export function cupFinish(s: GameState, id: CupId): CupFinish | undefined {
  const cup = s.cups?.[id];
  if (!cup || !cup.humanIn) return undefined;
  if (cup.champion === s.humanClubId) return 'champion';
  if (cup.runnerUp === s.humanClubId) return 'runnerUp';
  return cup.humanOut ?? (cup.stage === 'done' ? 'final' : cup.stage);
}

/** Cantidad de convocados tuyos en la temporada. */
export function calledUpThisSeason(s: GameState): number {
  const intl = s.intl;
  if (!intl || intl.season !== s.season || !intl.announced) return 0;
  return Object.values(intl.called).reduce((a, ids) => a + ids.length, 0);
}

/** Guarda la temporada en la vitrina (al terminar). */
export function closeCabinetSeason(s: GameState, level: number, position: number, outcome: CabinetSeason['outcome']) {
  if (!s.cabinet) s.cabinet = [];
  const cups: CabinetSeason['cups'] = [];
  for (const id of ['super', 'elite', 'continental', 'national', 'promo'] as CupId[]) {
    const f = cupFinish(s, id);
    if (f) cups.push({ id, finish: f });
  }
  s.cabinet.push({
    season: s.season, level, position, outcome, cups,
    awards: (s.seasonAwards ?? []).filter((a) => a.mine), calledUp: calledUpThisSeason(s),
  });
  // la vitrina guarda todas las temporadas (son pocos datos): el palmarés cuenta todo
  if (s.cabinet.length > 400) s.cabinet.shift();
  // dobletes, tripletes y la temporada perfecta (la liga y todas las copas que jugaste)
  const titles = (position === 1 ? 1 : 0) + cups.filter((c) => c.finish === 'champion').length;
  if (titles >= 2) bump(s, 'doubles');
  if (titles >= 3) bump(s, 'trebles');
  if (position === 1 && cups.length >= 1 && cups.every((c) => c.finish === 'champion')) bump(s, 'perfectSeasons');
  s.seasonAwards = [];
}

// ------------------------------------------------------------------ objetivos de la temporada

export type GoalStatus = 'done' | 'live' | 'missed' | 'locked';

export interface ShowcaseGoal {
  id: string;
  icon: string;
  /** clave i18n del nombre y parámetros */
  label: string;
  labelParams?: Record<string, string | number>;
  status: GoalStatus;
  /** clave i18n del detalle y parámetros */
  detail: string;
  params?: Record<string, string | number>;
}

function scorerGoal(s: GameState, comp: AwardComp, entries: ScorerEntry[], label: string, labelParams?: Record<string, string | number>): ShowcaseGoal {
  const award = s.seasonAwards?.find((a) => a.comp === comp);
  const base = { id: `scorer-${comp}`, icon: '👟', label, labelParams };
  if (award) {
    return award.mine
      ? { ...base, status: 'done', detail: 'vitrina.d.scorerMine', params: { player: award.name, goals: award.goals } }
      : { ...base, status: 'missed', detail: 'vitrina.d.scorerOther', params: { player: award.name, goals: award.goals } };
  }
  const rows = tally(entries);
  const mine = new Set(humanClub(s).playerIds);
  const best = rows.find((r) => mine.has(r.playerId));
  const lead = rows[0];
  if (!lead) return { ...base, status: 'live', detail: 'vitrina.d.scorerNone' };
  return {
    ...base, status: 'live', detail: best ? 'vitrina.d.scorerRace' : 'vitrina.d.scorerRaceNone',
    params: { leader: lead.name, lg: lead.goals, player: best?.name ?? '', goals: best?.goals ?? 0 },
  };
}

/** Lo que se puede ganar en la temporada actual y cómo vas en cada cosa. */
export function seasonShowcase(s: GameState): ShowcaseGoal[] {
  const goals: ShowcaseGoal[] = [];
  const league = s.fixtures.filter((f) => (f.comp ?? 'league') === 'league');
  const leagueOver = league.length > 0 && league.every((f) => f.result);
  const pos = table(s).findIndex((r) => r.clubId === s.humanClubId) + 1;
  const spots = promotionSpots(s.leagueLevel);
  goals.push({
    id: 'leagueTitle', icon: '👑', label: 'vitrina.leagueTitle',
    status: leagueOver ? (pos === 1 ? 'done' : 'missed') : 'live',
    detail: leagueOver ? 'vitrina.d.finished' : 'vitrina.d.position', params: { pos, n: LEAGUE_SIZE },
  });
  goals.push({
    id: 'promotion', icon: '🚀', label: 'vitrina.promotion', labelParams: { n: spots },
    status: leagueOver ? (pos <= spots ? 'done' : 'missed') : 'live',
    detail: leagueOver ? 'vitrina.d.finished' : pos <= spots ? 'vitrina.d.inZone' : 'vitrina.d.outZone', params: { pos, n: spots },
  });
  goals.push(scorerGoal(s, 'league', clubCompEntries(s, 'league'), 'vitrina.scorer', { comp: 'cups.league' }));
  for (const id of ['super', 'elite', 'continental', 'national', 'promo'] as CupId[]) {
    const cup = s.cups?.[id];
    if (!cup?.humanIn) continue;
    const champ = cup.champion === s.humanClubId;
    const out = !champ && (cup.humanOut || cup.stage === 'done');
    goals.push({
      id: `cup-${id}`, icon: id === 'super' ? '👑' : id === 'elite' ? '🌟' : '🏆', label: 'vitrina.cup', labelParams: { cup: `cups.${id}` },
      status: champ ? 'done' : out ? 'missed' : 'live',
      detail: champ ? 'vitrina.d.cupChampion' : out ? 'vitrina.d.cupOut' : 'vitrina.d.cupLive',
      params: { stage: `cups.stages.${out ? cup.humanOut ?? 'final' : cup.stage}` },
    });
    if (id !== 'super') goals.push(scorerGoal(s, id, clubCompEntries(s, id), 'vitrina.scorer', { comp: `cups.${id}` }));
  }
  // selecciones: no se ganan como club, pero sí se puede ser el mayor formador
  const intl = s.intl && s.intl.season === s.season ? s.intl : undefined;
  if (!intl) {
    goals.push({ id: 'former', icon: '🎖️', label: 'vitrina.former', status: 'locked', detail: 'vitrina.d.formerLocked' });
  } else if (!intl.announced) {
    goals.push({ id: 'former', icon: '🎖️', label: 'vitrina.former', status: 'live', detail: 'vitrina.d.formerSoon' });
  } else {
    const n = calledUpThisSeason(s);
    goals.push({ id: 'former', icon: '🎖️', label: 'vitrina.former', status: n ? 'done' : 'missed', detail: n ? 'vitrina.d.formerN' : 'vitrina.d.formerNone', params: { n } });
    // ¿algún convocado tuyo puede ser goleador de su torneo?
    for (const tt of intl.tournaments) {
      const yours = Object.entries(intl.called).some(([code, ids]) => ids.length && tt.teams.includes(code));
      if (yours) goals.push(scorerGoal(s, tt.id, intlEntries(s, tt.id), 'vitrina.scorer', { comp: `intl.${tt.id}` }));
    }
  }
  return goals;
}
