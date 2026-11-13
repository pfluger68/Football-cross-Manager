import { useState } from 'react';
import { clubInfo } from '../engine/clubs';
import { currentRound, roundMatches, todayCupMatch, type RoundMatch } from '../engine/round';
import { t } from '../i18n';
import { useGameState } from '../store/game';
import { Crest } from './common';

/** La fecha de hoy: todos los partidos, con los que se están jugando en vivo. */
export function RoundCard() {
  const g = useGameState();
  const [open, setOpen] = useState<string | null>(null);
  const list = roundMatches(g);
  const cup = todayCupMatch(g);
  if (!list.length) return null;
  const live = list.filter((m) => m.status === 'live').length;
  const all = cup ? [cup, ...list] : list;
  return (
    <div className="card round-card" data-tour="round">
      <div className="card-title">
        <h3>📅 {t('round.title', { n: currentRound(g) + 1 })}</h3>
        {live > 0 ? <span className="chip live-chip">🔴 {t('round.liveNow', { n: live })}</span> : <span className="tiny muted">{t('round.hint')}</span>}
      </div>
      <div className="col" style={{ gap: 4 }}>
        {all.map((m) => (
          <Row key={m.f.id} m={m} open={open === m.f.id} onToggle={() => setOpen(open === m.f.id ? null : m.f.id)} />
        ))}
      </div>
    </div>
  );
}

/** Lista de partidos (con goles al tocarlos), para la pantalla del partido. */
export function MatchList({ matches }: { matches: RoundMatch[] }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div className="col compact-round" style={{ gap: 4 }}>
      {matches.map((m) => (
        <Row key={m.f.id} m={m} open={open === m.f.id} onToggle={() => setOpen(open === m.f.id ? null : m.f.id)} />
      ))}
    </div>
  );
}

function Row({ m, open, onToggle }: { m: RoundMatch; open: boolean; onToggle: () => void }) {
  const g = useGameState();
  const h = clubInfo(g, m.f.homeId);
  const a = clubInfo(g, m.f.awayId);
  const time = new Date(m.f.scheduledAt).toLocaleTimeString(g.lang, { hour: '2-digit', minute: '2-digit' });
  const showScore = m.status === 'live' || m.status === 'final';
  const lastGoal = m.goals[m.goals.length - 1];
  return (
    <div className={`round-row ${m.mine ? 'me' : ''} ${m.status}`} onClick={onToggle}>
      <div className="round-main">
        <span className="round-team right">
          <span className="ellipsis long-name">{h.name}</span>
          <span className="short-name">{h.short}</span>
          <Crest c={h} size={18} />
        </span>
        <span className="round-score">
          {showScore ? (
            <b>{m.score[0]} - {m.score[1]}</b>
          ) : (
            <span className="small muted">{time}</span>
          )}
          {m.f.result?.pens && m.status === 'final' && <span className="tiny warn">({m.f.result.pens[0]}-{m.f.result.pens[1]} p)</span>}
        </span>
        <span className="round-team">
          <Crest c={a} size={18} />
          <span className="ellipsis long-name">{a.name}</span>
          <span className="short-name">{a.short}</span>
        </span>
        <span className="round-status">
          {m.status === 'live' && <span className="live-dot">{m.minute}'</span>}
          {m.status === 'final' && <span className="tiny muted">{t('round.final')}</span>}
          {m.status === 'upcoming' && m.f.comp && m.f.comp !== 'league' && <span className="tiny muted">{t(`cups.${m.f.comp}`)}</span>}
          {m.status === 'waiting' && <span className="tiny warn">{t('round.yours')}</span>}
        </span>
      </div>
      {m.status === 'live' && lastGoal && !open && (
        <div className="tiny muted round-goals">⚽ {lastGoal.minute}' {lastGoal.name}</div>
      )}
      {open && m.goals.length > 0 && (
        <div className="tiny round-goals">
          {m.goals.map((x, i) => (
            <span key={i} style={{ textAlign: x.side === 0 ? 'right' : 'left' }}>
              ⚽ {x.minute}' {x.name} <span className="muted">({x.side === 0 ? h.short : a.short})</span>
            </span>
          ))}
        </div>
      )}
      {m.status === 'waiting' && m.autoAt && (
        <div className="tiny muted round-goals">{t('round.waiting', { time: new Date(m.autoAt).toLocaleTimeString(g.lang, { hour: '2-digit', minute: '2-digit' }) })}</div>
      )}
    </div>
  );
}
