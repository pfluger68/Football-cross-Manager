import { useState } from 'react';
import { isLeague, LEAGUE_SIZE, promotionSpots, RELEGATION_SPOTS, table } from '../engine/career';
import { cupsUnlocked, type CupId } from '../engine/cups';
import { CupView } from './Cups';
import { NationalView } from './National';
import { t } from '../i18n';
import { useGameState } from '../store/game';
import { Crest, Tabs } from './common';

type Tab = 'table' | 'fixtures' | 'scorers' | 'history';
type Comp = 'league' | CupId | 'intl';

export function League() {
  const g = useGameState();
  const [comp, setComp] = useState<Comp>('league');
  return (
    <div>
      <div className="row between section wrap">
        <h1>{t('league.title')}</h1>
        <span className="chip">{t('league.division', { n: g.leagueLevel })}</span>
      </div>
      <div className="comp-switch section">
        {((g.leagueLevel === 1 ? ['league', 'promo', 'elite', 'continental', 'national', 'intl'] : ['league', 'elite', 'continental', 'national', 'intl']) as Comp[]).map((c) => (
          <button key={c} className={`comp-btn ${c} ${comp === c ? 'on' : ''}`} onClick={() => setComp(c)}>
            <span className="comp-ico">{c === 'league' ? '🏟️' : c === 'elite' ? '🏆' : c === 'continental' ? '🥈' : c === 'national' ? '🛡️' : c === 'promo' ? '🚀' : '🌍'}</span>
            {c === 'intl' ? t('intl.title') : t(`cups.${c}`)}
            {c !== 'league' && c !== 'intl' && c !== 'promo' && !cupsUnlocked(g.leagueLevel) && <span aria-label="🔒">🔒</span>}
            {c === 'intl' && !g.intl && <span aria-label="🔒">🔒</span>}
          </button>
        ))}
      </div>
      {comp === 'league' ? <LeagueView /> : comp === 'intl' ? <NationalView /> : <CupView id={comp} />}
    </div>
  );
}

function LeagueView() {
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
                const zone = i < promotionSpots(g.leagueLevel) ? 'var(--good)' : i >= LEAGUE_SIZE - RELEGATION_SPOTS && g.leagueLevel > 1 ? 'var(--danger)' : 'transparent';
                const q = i < 3 ? 'elite' : i < 6 ? 'continental' : null;
                return (
                  <tr key={r.clubId} className={c.isHuman ? 'me' : ''}>
                    <td style={{ borderLeft: `3px solid ${zone}` }}>{i + 1}</td>
                    <td style={{ minWidth: 160 }}>
                      <div className="row" style={{ gap: 8 }}>
                        <Crest c={c} size={18} />
                        <span className="ellipsis" style={{ fontWeight: c.isHuman ? 800 : 500 }}>{c.name}</span>
                        {q && <span className={`qbadge ${q}`} title={t(`cups.${q}`)}>{q === 'elite' ? 'É' : 'C'}</span>}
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
          <div className="row wrap tiny muted" style={{ marginTop: 8, gap: 14 }}>
            <span><span style={{ color: 'var(--good)' }}>■</span> {t('league.promotion')}</span>
            {g.leagueLevel > 1 && <span><span style={{ color: 'var(--danger)' }}>■</span> {t('league.relegation')}</span>}
            <span><span className="qbadge elite">É</span> {t('cups.elite')}</span>
            <span><span className="qbadge continental">C</span> {t('cups.continental')}</span>
            <span>1º-6º → {t('cups.national')}</span>
            <span>({t('league.nextSeason')})</span>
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
              .filter((f) => f.round === round && isLeague(f))
              .map((f) => {
                const h = g.clubs[f.homeId];
                const a = g.clubs[f.awayId];
                const mine = h.isHuman || a.isHuman;
                return (
                  <div key={f.id} className="row" style={{ padding: '8px 6px', borderRadius: 10, background: mine ? 'rgba(34,211,166,0.08)' : undefined }}>
                    <span className="grow ellipsis right small" style={{ fontWeight: h.isHuman ? 800 : 500 }}>{h.name}</span>
                    <Crest c={h} size={16} />
                    <b className="display" style={{ minWidth: 54, textAlign: 'center', fontSize: '1.1rem' }}>
                      {f.result ? `${f.result.homeGoals} - ${f.result.awayGoals}` : '-'}
                    </b>
                    <Crest c={a} size={16} />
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
                      <Crest c={club!} size={14} />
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
