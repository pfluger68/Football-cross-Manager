import { Help } from './common';
import type { ReactNode } from 'react';
import { TOP_SCORER_PRIZE, tally, type AwardComp, type ScorerEntry } from '../engine/scorers';
import { money, t } from '../i18n';
import { useGameState } from '../store/game';

/** Tabla de goleadores de una competición, con el premio al goleador. */
export function ScorersCard({ comp, entries, team, limit = 10 }: { comp: AwardComp; entries: ScorerEntry[]; team: (code: string) => ReactNode; limit?: number }) {
  const g = useGameState();
  const rows = tally(entries).slice(0, limit);
  const mine = new Set(g.clubs[g.humanClubId]?.playerIds ?? []);
  const award = g.seasonAwards?.find((a) => a.comp === comp);
  return (
    <div className="card" style={{ padding: 10 }}>
      <div className="card-title">
        <div className="row" style={{ gap: 8 }}><h3>👟 {t('scorers.title')}</h3><Help title={t('scorers.title')}><div>{t('scorers.hint')}</div></Help></div>
        <span className="chip money">🏆 {money(TOP_SCORER_PRIZE[comp] * g.leagueLevel)}</span>
      </div>
      {award && <div className={`small ${award.mine ? 'good' : ''}`} style={{ marginBottom: 6 }}>👟 {t('scorers.winner', { player: award.name, goals: award.goals })}</div>}
      {rows.length === 0 && <div className="small muted">{t('vitrina.d.scorerNone')}</div>}
      {rows.map((r, i) => (
        <div key={`${r.team}|${r.playerId}`} className={`row small ${mine.has(r.playerId) ? 'me' : ''}`} style={{ padding: '3px 4px', gap: 8, borderRadius: 6, background: mine.has(r.playerId) ? 'var(--bg2)' : undefined }}>
          <span className="muted" style={{ width: 18 }}>{i + 1}</span>
          <b className={mine.has(r.playerId) ? 'good' : ''} style={{ minWidth: 0 }}>{r.name}</b>
          <span className="grow tiny muted ellipsis" style={{ minWidth: 0 }}>{team(r.team)}</span>
          <b>{r.goals} ⚽</b>
        </div>
      ))}
    </div>
  );
}
