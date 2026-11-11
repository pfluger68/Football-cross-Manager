import { useState } from 'react';
import { LEAGUE_SIZE, PROMOTION_SPOTS, table } from '../engine/career';
import { t } from '../i18n';
import { useGameState } from '../store/game';
import { Crest, Tabs } from './common';

type Tab = 'table' | 'fixtures' | 'scorers' | 'history';

export function League() {
  const g = useGameState();
  const [tab, setTab] = useState<Tab>('table');
  const [round, setRound] = useState(() => Math.min(25, g.day));
  const tbl = table(g);

  const scorers = Object.values(g.players)
    .filter((p) => p.stats.goals > 0)
    .map((p) => ({ p, club: Object.values(g.clubs).find((c) => c.playerIds.includes(p.id)) }))
    .filter((x) => x.club)
    .sort((a, b) => b.p.stats.goals - a.p.stats.goals || b.p.stats.assists - a.p.stats.assists)
    .slice(0, 20);

  return (
    <div>
      <div className="row between section">
        <h1>{t('league.title')}</h1>
        <span className="chip">{t('league.division', { n: g.leagueLevel })}</span>
      </div>
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { v: 'table', label: t('league.table') },
          { v: 'fixtures', label: t('league.fixtures') },
          { v: 'scorers', label: t('league.scorers') },
          { v: 'history', label: t('league.history') },
        ]}
      />
      {tab === 'table' && (
        <div className="card scroll-x" style={{ padding: 8 }}>
          <table className="table">
            <thead>
              <tr>
                <th>#</th>
                <th></th>
                <th className="num">{t('league.p')}</th>
                <th className="num">{t('league.w')}</th>
                <th className="num">{t('league.d')}</th>
                <th className="num">{t('league.l')}</th>
                <th className="num">{t('league.gd')}</th>
                <th className="num">{t('league.pts')}</th>
                <th>{t('league.form')}</th>
              </tr>
            </thead>
            <tbody>
              {tbl.map((r, i) => {
                const c = g.clubs[r.clubId];
                const zone = i < PROMOTION_SPOTS ? 'var(--good)' : i >= LEAGUE_SIZE - PROMOTION_SPOTS && g.leagueLevel > 1 ? 'var(--danger)' : 'transparent';
                return (
                  <tr key={r.clubId} className={c.isHuman ? 'me' : ''}>
                    <td style={{ borderLeft: `3px solid ${zone}` }}>{i + 1}</td>
                    <td style={{ minWidth: 160 }}>
                      <div className="row" style={{ gap: 8 }}>
                        <Crest colors={c.colors} size={18} />
                        <span className="ellipsis" style={{ fontWeight: c.isHuman ? 800 : 500 }}>{c.name}</span>
                      </div>
                    </td>
                    <td className="num">{r.played}</td>
                    <td className="num">{r.won}</td>
                    <td className="num">{r.drawn}</td>
                    <td className="num">{r.lost}</td>
                    <td className="num">{r.gf - r.ga > 0 ? '+' : ''}{r.gf - r.ga}</td>
                    <td className="num"><b>{r.points}</b></td>
                    <td>
                      <div className="row" style={{ gap: 3 }}>
                        {r.form.map((f, j) => (
                          <span key={j} className={`form-dot ${f}`}>{f === 'W' ? (g.lang === 'es' ? 'G' : 'W') : f === 'D' ? (g.lang === 'es' ? 'E' : 'D') : g.lang === 'es' ? 'P' : 'L'}</span>
                        ))}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="row tiny muted" style={{ marginTop: 8, gap: 14 }}>
            <span><span style={{ color: 'var(--good)' }}>■</span> {t('league.promotion')}</span>
            {g.leagueLevel > 1 && <span><span style={{ color: 'var(--danger)' }}>■</span> {t('league.relegation')}</span>}
          </div>
        </div>
      )}
      {tab === 'fixtures' && (
        <div className="card">
          <div className="row between" style={{ marginBottom: 10 }}>
            <button className="btn sm" disabled={round <= 0} onClick={() => setRound(round - 1)}>←</button>
            <h3>{t('league.round', { n: round + 1 })}</h3>
            <button className="btn sm" disabled={round >= 25} onClick={() => setRound(round + 1)}>→</button>
          </div>
          <div className="col" style={{ gap: 6 }}>
            {g.fixtures
              .filter((f) => f.round === round)
              .map((f) => {
                const h = g.clubs[f.homeId];
                const a = g.clubs[f.awayId];
                const mine = h.isHuman || a.isHuman;
                return (
                  <div key={f.id} className="row" style={{ padding: '8px 6px', borderRadius: 10, background: mine ? 'rgba(34,211,166,0.08)' : undefined }}>
                    <span className="grow ellipsis right small" style={{ fontWeight: h.isHuman ? 800 : 500 }}>{h.name}</span>
                    <Crest colors={h.colors} size={16} />
                    <b className="display" style={{ minWidth: 54, textAlign: 'center', fontSize: '1.1rem' }}>
                      {f.result ? `${f.result.homeGoals} - ${f.result.awayGoals}` : '-'}
                    </b>
                    <Crest colors={a.colors} size={16} />
                    <span className="grow ellipsis small" style={{ fontWeight: a.isHuman ? 800 : 500 }}>{a.name}</span>
                  </div>
                );
              })}
          </div>
        </div>
      )}
      {tab === 'scorers' && (
        <div className="card scroll-x" style={{ padding: 8 }}>
          <table className="table">
            <thead>
              <tr>
                <th>#</th>
                <th></th>
                <th></th>
                <th className="num">⚽</th>
                <th className="num">🅰️</th>
              </tr>
            </thead>
            <tbody>
              {scorers.map(({ p, club }, i) => (
                <tr key={p.id} className={club!.isHuman ? 'me' : ''}>
                  <td>{i + 1}</td>
                  <td>{p.firstName[0]}. {p.lastName}</td>
                  <td>
                    <div className="row small muted" style={{ gap: 6 }}>
                      <Crest colors={club!.colors} size={14} />
                      <span className="ellipsis">{club!.name}</span>
                    </div>
                  </td>
                  <td className="num"><b>{p.stats.goals}</b></td>
                  <td className="num">{p.stats.assists}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {tab === 'history' && (
        <div className="card">
          {g.history.length === 0 && <div className="muted small">—</div>}
          {g.history.map((h) => (
            <div key={h.season} className="row between small" style={{ padding: '6px 0' }}>
              <span>{t('common.season', { n: h.season })} · {t('league.division', { n: h.level })}</span>
              <span>{h.position}º · <b className={h.outcome === 'relegated' ? 'bad' : h.outcome === 'stayed' ? '' : 'good'}>{t(`outcome.${h.outcome}`)}</b></span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
