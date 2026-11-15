/**
 * AGENDA DEL DÍA: tus partidos de hoy (liga, copas, selecciones y desafíos programados) con su
 * horario, en una lista corta arriba de todo en Inicio. Si hoy no hay, muestra el próximo.
 */
import { humanClub, humanFixtures, localDay, now } from '../engine/career';
import { clubInfo } from '../engine/clubs';
import { friendsOf, plansOf } from '../engine/friends';
import { humanIntlFixtures } from '../engine/national';
import { duration, t } from '../i18n';
import { useGameState } from '../store/game';
import { countryName, flag } from './common';
import { useTicker } from './hooks';

interface Row {
  id: string;
  at: number;
  icon: string;
  comp: string;
  rival: string;
  home?: boolean;
  score?: string;
  outcome?: 'W' | 'D' | 'L';
  /** partido oficial: se puede tocar para ver el detalle */
  fx?: boolean;
}

export function DayAgenda({ selected, onSelect, playId, onPlay }: {
  selected: string | null;
  onSelect: (id: string | null) => void;
  /** partido que ya se puede jugar en vivo (botón directo en la fila) */
  playId?: string;
  onPlay: () => void;
}) {
  const g = useGameState();
  useTicker(30_000);
  const t0 = now(g);
  const today = localDay(t0);
  const club = humanClub(g);
  const rows: Row[] = [];

  for (const f of humanFixtures(g)) {
    const home = f.homeId === club.id;
    const comp = f.comp ?? 'league';
    const icon = comp === 'league' ? '🏟️' : comp === 'elite' ? '🏆' : comp === 'continental' ? '🥈' : comp === 'national' ? '🛡️' : '🚀';
    const r = f.result;
    const mine = r ? (home ? r.homeGoals - r.awayGoals : r.awayGoals - r.homeGoals) : 0;
    rows.push({
      id: f.id, at: f.scheduledAt, icon, comp: t(`cups.${comp}`), home, fx: true,
      rival: clubInfo(g, home ? f.awayId : f.homeId).name,
      score: r ? `${r.homeGoals}-${r.awayGoals}` : undefined,
      outcome: r ? (mine > 0 ? 'W' : mine < 0 ? 'L' : 'D') : undefined,
    });
  }
  for (const f of humanIntlFixtures(g)) {
    rows.push({
      id: f.id, at: f.scheduledAt, icon: '🌍', comp: t('intl.title'),
      rival: `${flag(f.home)} ${countryName(f.home)} - ${flag(f.away)} ${countryName(f.away)}`,
      score: f.result ? `${f.result.homeGoals}-${f.result.awayGoals}` : undefined,
    });
  }
  for (const p of plansOf(g)) {
    const fr = friendsOf(g).find((x) => x.id === p.friendId);
    if (fr) rows.push({ id: p.id, at: p.at, icon: '⚔️', comp: t('agenda.challenge'), rival: fr.club });
  }
  rows.sort((a, b) => a.at - b.at);

  const todays = rows.filter((r) => localDay(r.at) === today);
  const next = rows.find((r) => !r.score && r.at > t0);
  const hhmm = (ms: number) => new Date(ms).toLocaleTimeString(g.lang, { hour: '2-digit', minute: '2-digit' });
  const shown = todays.length ? todays : next ? [next] : [];

  return (
    <div className="card agenda" data-tour="agenda">
      <div className="card-title">
        <h3>📅 {t('agenda.title')}</h3>
        <span className="tiny muted">{new Date(t0).toLocaleDateString(g.lang, { weekday: 'long', day: 'numeric', month: 'long' })}</span>
      </div>
      {!todays.length && <div className="small muted" style={{ marginBottom: shown.length ? 8 : 0 }}>{t(next ? 'agenda.noneToday' : 'agenda.none')}</div>}
      {shown.some((r) => r.fx) && <div className="tiny muted" style={{ marginBottom: 6 }}>{t('agenda.tapHint')}</div>}
      <div className="col" style={{ gap: 6 }}>
        {shown.map((r) => {
          const live = !r.score && t0 >= r.at;
          const otherDay = localDay(r.at) !== today;
          return (
            <div
              key={r.id}
              className={`agenda-row ${live ? 'live' : ''} ${r.score ? 'done' : ''} ${r.fx ? 'tap' : ''} ${selected === r.id ? 'sel' : ''}`}
              role={r.fx ? 'button' : undefined}
              tabIndex={r.fx ? 0 : undefined}
              onClick={() => r.fx && onSelect(selected === r.id ? null : r.id)}
            >
              <span className="agenda-time">
                {otherDay && <span className="tiny muted" style={{ display: 'block' }}>{new Date(r.at).toLocaleDateString(g.lang, { weekday: 'short', day: 'numeric' })}</span>}
                {hhmm(r.at)}
              </span>
              <span className="grow" style={{ minWidth: 0 }}>
                <b className="small ellipsis" style={{ display: 'block' }}>
                  {r.home === undefined ? r.rival : `vs ${r.rival}`}
                </b>
                <span className="tiny muted">{r.icon} {r.comp}{r.home !== undefined && ` · ${t(r.home ? 'agenda.home' : 'agenda.away')}`}</span>
              </span>
              <span className="small" style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                {playId === r.id ? (
                  <button className="btn sm primary" onClick={(e) => { e.stopPropagation(); onPlay(); }}>▶ {t('agenda.play')}</button>
                ) : r.score ? (
                  <b className={r.outcome === 'W' ? 'good' : r.outcome === 'L' ? 'bad' : ''}>{r.score}</b>
                ) : live ? (
                  <b className="bad">🔴 {t('agenda.live')}</b>
                ) : (
                  <span className="muted">{t('agenda.in', { time: duration(r.at - t0) })}</span>
                )}
              </span>
              {r.fx && <span className={`agenda-chev ${selected === r.id ? 'open' : ''}`} aria-hidden>›</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
