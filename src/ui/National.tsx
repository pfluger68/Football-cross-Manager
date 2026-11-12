import { useState } from 'react';
import { now, type GameState } from '../engine/career';
import { CALLUP_DAY, CONTINENTAL_UNLOCK_LEVEL, intlGroupTable, involvesHuman, intlKindFor, nationIdentity, WORLD_UNLOCK_LEVEL, type IntlFixture, type IntlId, type IntlTournament } from '../engine/national';
import type { CupStage } from '../engine/types';
import { duration, t } from '../i18n';
import { useGame, useGameState } from '../store/game';
import { countryName, Nat, Pos, Tabs } from './common';
import { CrestSvg } from './design';
import { useTicker } from './hooks';
import { ScorersCard } from './Scorers';
import { intlEntries } from '../engine/scorers';

function NationName({ code, bold }: { code: string; bold?: boolean }) {
  return (
    <span className="row" style={{ gap: 6, minWidth: 0 }}>
      <CrestSvg d={nationIdentity(code).crest} size={16} />
      <span className="ellipsis" style={{ fontWeight: bold ? 800 : 500 }}>{countryName(code)}</span>
    </span>
  );
}

/** Estado de un partido de selecciones para el jugador: ver en vivo, cuenta regresiva o resultado. */
export function intlStatus(g: GameState, f: IntlFixture): 'live' | 'waiting' | 'done' | 'past' {
  if (f.result) return 'done';
  const tnow = now(g);
  if (g.scheduleMode === 'free') return f.day <= g.day ? 'live' : 'waiting';
  if (tnow < f.scheduledAt) return 'waiting';
  return tnow < f.scheduledAt + 2 * 3600_000 ? 'live' : 'past';
}

/** Lista de los partidos de tus convocados con botón para mirarlos. */
export function MyIntlMatches({ limit }: { limit?: number }) {
  const g = useGameState();
  const startIntlLive = useGame((s) => s.startIntlLive);
  useTicker(1000);
  const list = (g.intl?.fixtures ?? []).filter((f) => involvesHuman(g, f)).sort((a, b) => a.day - b.day || a.id.localeCompare(b.id));
  const pending = list.filter((f) => !f.result);
  const shown = (limit ? [...pending.slice(0, limit), ...list.filter((f) => f.result).slice(-2)] : list);
  if (!shown.length) return null;
  return (
    <div className="col" style={{ gap: 6 }}>
      {shown.map((f) => {
        const st = intlStatus(g, f);
        return (
          <div key={f.id} className="row wrap intl-match">
            <span className="tiny muted" style={{ minWidth: 60 }}>{t('common.day', { n: f.day + 1 })} · 23:00</span>
            <span className="grow row" style={{ gap: 8, minWidth: 0 }}>
              <NationName code={f.home} bold={(g.intl!.called[f.home] ?? []).length > 0} />
              <b>{f.result ? `${f.result.homeGoals}-${f.result.awayGoals}` : 'vs'}</b>
              <NationName code={f.away} bold={(g.intl!.called[f.away] ?? []).length > 0} />
              {f.result?.pens && <span className="tiny warn">({t('cups.pens', { a: f.result.pens[0], b: f.result.pens[1] })})</span>}
            </span>
            {st === 'live' && <button className="btn primary sm" onClick={() => startIntlLive(f.id)}>🔴 {t('intl.watch')}</button>}
            {st === 'waiting' && <span className="chip tiny">⏳ {t('intl.startsIn', { time: duration(f.scheduledAt - now(g)) })}</span>}
          </div>
        );
      })}
    </div>
  );
}

/** Tus convocados, por selección. */
export function MyCalledPlayers() {
  const g = useGameState();
  const intl = g.intl;
  if (!intl) return null;
  if (!intl.announced) return <div className="small muted">{t('intl.noneYet', { d: CALLUP_DAY + 1 })}</div>;
  const entries = Object.entries(intl.called);
  if (!entries.length) return <div className="small muted">{t('intl.noneCalled')}</div>;
  return (
    <div className="col" style={{ gap: 4 }}>
      {entries.flatMap(([code, ids]) =>
        ids.map((id) => {
          const p = g.players[id];
          if (!p) return null;
          return (
            <div key={id} className="row small" style={{ gap: 8 }}>
              <Pos p={p.position} />
              <span className="grow ellipsis">{p.firstName} {p.lastName}</span>
              <Nat code={code} full />
            </div>
          );
        }),
      )}
    </div>
  );
}

const STAGES: CupStage[] = ['r16', 'qf', 'sf', 'third', 'final'];

export function NationalView() {
  const g = useGameState();
  const intl = g.intl;
  const [tid, setTid] = useState<IntlId | null>(null);

  if (!intl) {
    const lvl = g.leagueLevel;
    const unlocked = lvl >= WORLD_UNLOCK_LEVEL;
    const nextKind = intlKindFor(g.season + 1, lvl);
    return (
      <div className="card locked">
        <div style={{ fontSize: '2rem' }}>{unlocked ? '🌍' : '🔒'}</div>
        <h3>{t('intl.lockedTitle')}</h3>
        {unlocked ? (
          <div className="small">{t('intl.notThisSeason', { next: nextKind === 'world' ? t('intl.nextWorld') : nextKind === 'continental' ? t('intl.nextCont') : '' })}</div>
        ) : null}
        <div className="small muted">{t('intl.locked', { w: WORLD_UNLOCK_LEVEL, c: CONTINENTAL_UNLOCK_LEVEL })}</div>
      </div>
    );
  }

  const active = intl.tournaments.find((x) => x.id === tid) ?? intl.tournaments.find((x) => x.teams.some((c) => (intl.called[c] ?? []).length)) ?? intl.tournaments[0];
  return (
    <div className="col" style={{ gap: 14 }}>
      <div className="card">
        <div className="small muted">{t('intl.format', { d: CALLUP_DAY + 1 })}</div>
        <div className="grid2" style={{ marginTop: 12 }}>
          <div>
            <h3 style={{ marginBottom: 6 }}>{t('intl.yourPlayers')}</h3>
            <MyCalledPlayers />
          </div>
          <div>
            <h3 style={{ marginBottom: 6 }}>{t('intl.todayMatches')}</h3>
            <MyIntlMatches />
          </div>
        </div>
      </div>
      {intl.tournaments.length > 1 && (
        <Tabs value={active.id} onChange={(v) => setTid(v)} tabs={intl.tournaments.map((x) => ({ v: x.id, label: t(`intl.${x.id}`) }))} />
      )}
      <TournamentView t={active} />
    </div>
  );
}

function TournamentView({ t: tour }: { t: IntlTournament }) {
  const g = useGameState();
  const intl = g.intl!;
  return (
    <div className="col" style={{ gap: 14 }}>
      <h2>{t(`intl.${tour.id}`)}</h2>
      {tour.champion && (
        <div className="card row" style={{ gap: 10, borderColor: 'var(--accent3)' }}>
          🏆 <b>{t('intl.champion')}:</b> <NationName code={tour.champion} bold />
        </div>
      )}
      <ScorersCard comp={tour.id} entries={intlEntries(g, tour.id)} team={(code) => countryName(code)} />
      <h3>{t('intl.groups')}</h3>
      <div className="grid3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))' }}>
        {tour.groups.map((gr) => (
          <div key={gr.name} className="card" style={{ padding: 10 }}>
            <div className="row between" style={{ marginBottom: 4 }}>
              <b>{t('cups.group', { g: gr.name })}</b>
              <span className="tiny muted">{t('league.p')} · {t('league.gd')} · {t('league.pts')}</span>
            </div>
            {intlGroupTable(g, tour, gr.name).map((r, i) => (
              <div key={r.code} className="row small" style={{ padding: '3px 0 3px 6px', borderLeft: `3px solid ${i < 2 ? 'var(--good)' : 'transparent'}` }}>
                <span className="grow" style={{ minWidth: 0 }}><NationName code={r.code} bold={(intl.called[r.code] ?? []).length > 0} /></span>
                <span className="muted tiny" style={{ width: 18, textAlign: 'center' }}>{r.played}</span>
                <span className="muted tiny" style={{ width: 26, textAlign: 'center' }}>{r.gf - r.ga > 0 ? '+' : ''}{r.gf - r.ga}</span>
                <b style={{ width: 20, textAlign: 'right' }}>{r.points}</b>
              </div>
            ))}
          </div>
        ))}
      </div>
      {STAGES.filter((st) => tour.ties.some((x) => x.stage === st)).map((st) => (
        <div key={st}>
          <h3 className="section">{t(`cups.stages.${st}`)}</h3>
          <div className="grid2" style={{ gap: 8, gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))' }}>
            {tour.ties.filter((x) => x.stage === st).map((tie) => {
              const f = intl.fixtures.find((x) => x.tieId === tie.id);
              return (
                <div key={tie.id} className="card row" style={{ padding: 10, gap: 8 }}>
                  <span className="grow" style={{ minWidth: 0, opacity: tie.winner && tie.winner !== tie.a ? 0.5 : 1 }}><NationName code={tie.a} /></span>
                  <b>{f?.result ? `${f.result.homeGoals}-${f.result.awayGoals}` : 'vs'}</b>
                  <span className="grow" style={{ minWidth: 0, opacity: tie.winner && tie.winner !== tie.b ? 0.5 : 1 }}><NationName code={tie.b} /></span>
                  {tie.pens && <span className="tiny warn">{t('cups.pens', { a: tie.pens[0], b: tie.pens[1] })}</span>}
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
