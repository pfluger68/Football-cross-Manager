import { matchVerdict } from '../engine/verdict';
import { shortPlayerName } from '../engine/player';
import { t } from '../i18n';
import { useGame, useGameState } from '../store/game';
import { Crest } from './common';
import { clubInfo } from '../engine/clubs';
import { MatchTag } from './Home';
import { StatsView } from './Match';
import { AcademyResult } from './Academy';

export function Report() {
  const g = useGameState();
  const go = useGame((s) => s.go);
  const lm = g.lastMatch;
  if (!lm) {
    return (
      <button className="btn" onClick={() => go('home')}>
        {t('match.backHome')}
      </button>
    );
  }
  const home = clubInfo(g, lm.homeId);
  const away = clubInfo(g, lm.awayId);
  const fx = g.fixtures.find((x) => x.id === lm.fixtureId);
  const r = lm.result;
  const name = (id?: string) => (id && g.players[id] ? shortPlayerName(g.players[id]) : (id && lm.names?.[id]) || '—');
  const humanSide = lm.homeId === g.humanClubId ? 0 : 1;
  const keyEvents = r.events.filter((e) => ['goal', 'penaltyGoal', 'red', 'secondYellow', 'injury', 'penaltyMiss'].includes(e.type));
  const ratings = r.players.filter((p) => p.side === humanSide).sort((a, b) => b.rating - a.rating);
  const mvp = [...r.players].sort((a, b) => b.rating - a.rating)[0];

  return (
    <div className="col" style={{ gap: 16 }}>
      <div className="row between">
        <h1>{t('match.report')}</h1>
        <button className="btn primary" onClick={() => go('home')}>{t('match.backHome')}</button>
      </div>
      <AcademyResult />
      <div className="card hero">
        <div className="scoreboard" style={{ padding: 0 }}>
          <div className="col" style={{ alignItems: 'center' }}>
            {home && <Crest c={home} size={48} />}
            <b className="center">{home?.name}</b>
          </div>
          <div className="col" style={{ alignItems: 'center', gap: 4 }}>
            {fx && <MatchTag f={fx} />}
            {!fx && (lm.fixtureId === 'friendly' || lm.fixtureId === 'challenge' || lm.fixtureId === 'academy' || lm.fixtureId === 'flash') && (
              <span className="comp-tag league">{lm.fixtureId === 'challenge' ? `⚔️ ${t('friendly.challengeLabel')}` : lm.fixtureId === 'academy' ? `🎓 ${t('academy.title')}` : lm.fixtureId === 'flash' ? `⚡ ${t('events.names.cup')}` : `🤝 ${t('friendly.label')}`}</span>
            )}
            <div className="score">{r.score[0]} - {r.score[1]}</div>
            {r.extraTime && <div className="tiny muted">⏱️ {t('match.et')}</div>}
            {(lm.pens ?? r.pens) && <div className="small warn">{t('cups.pens', { a: (lm.pens ?? r.pens)![0], b: (lm.pens ?? r.pens)![1] })}</div>}
          </div>
          <div className="col" style={{ alignItems: 'center' }}>
            {away && <Crest c={away} size={48} />}
            <b className="center">{away?.name}</b>
          </div>
        </div>
        <div className="col small" style={{ marginTop: 12, gap: 4 }}>
          {keyEvents.map((e, i) => (
            <div key={i} className="row" style={{ justifyContent: e.side === 0 ? 'flex-start' : 'flex-end' }}>
              <span className="muted">{e.minute}'</span>
              <span>{e.type.includes('oal') ? '⚽' : e.type === 'injury' ? '🩹' : e.type === 'penaltyMiss' ? '❌' : '🟥'}</span>
              <span>{name(e.playerId)}{e.type === 'goal' && e.otherId ? <span className="muted"> ({name(e.otherId)})</span> : null}</span>
            </div>
          ))}
        </div>
        {lm.fixtureId === 'challenge' && (
          <div className="center" style={{ marginTop: 10 }}>
            <button
              className="btn sm accent"
              onClick={() =>
                window.open(
                  `https://wa.me/?text=${encodeURIComponent(t('friendly.resultText', { home: home.name, hg: r.score[0], ag: r.score[1], away: away.name }))}`,
                  '_blank',
                  'noopener',
                )
              }
            >
              📲 {t('friendly.resultShare')}
            </button>
          </div>
        )}
        {mvp && <div className="center small" style={{ marginTop: 10 }}>⭐ MVP: <b>{name(mvp.id)}</b> ({mvp.rating.toFixed(1)})</div>}
      </div>
      {/* por qué ganaste / perdiste */}
      <div className="card">
        <h3 style={{ marginBottom: 8 }}>🧠 {t('verdict.title')}</h3>
        <div className="col" style={{ gap: 6 }}>
          {matchVerdict(r, humanSide).map((x) => (
            <div key={x.key} className="row small" style={{ gap: 8, alignItems: 'flex-start' }}>
              <span>{x.icon}</span>
              <span>{t(`verdict.${x.key}`, x.params)}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="grid2">
        <div className="card">
          <h3 style={{ marginBottom: 10 }}>{t('match.stats')}</h3>
          <StatsView stats={r.stats} />
        </div>
        <div className="card">
          <h3 style={{ marginBottom: 10 }}>{t('match.ratings')}</h3>
          <div className="col" style={{ gap: 4 }}>
            {ratings.map((p) => (
              <div key={p.id} className="row small">
                <span className="grow ellipsis">{name(p.id)} {p.goals > 0 && '⚽'.repeat(p.goals)} {p.assists > 0 && '🅰️'.repeat(p.assists)} {p.red && '🟥'} {p.injured && '🩹'}</span>
                <span className="muted tiny">{p.minutes}'</span>
                <b style={{ width: 36, textAlign: 'right', color: p.rating >= 7.5 ? 'var(--good)' : p.rating < 6 ? 'var(--danger)' : undefined }}>
                  {p.rating.toFixed(1)}
                </b>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
