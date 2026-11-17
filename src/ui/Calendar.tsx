/**
 * CALENDARIO DE LA TEMPORADA: todos tus partidos (liga, copas, selecciones y desafíos programados)
 * día por día, con horario, rival y resultado. Arranca mostrando el día de hoy.
 */
import { useEffect, useRef, useState } from 'react';
import { localDay, now } from '../engine/career';
import { t } from '../i18n';
import { useGameState } from '../store/game';
import { Seg } from './common';
import { agendaRows, type AgendaRow } from './DayAgenda';
import { useTeamSheet } from './TeamSheet';
import { useMatchDetail } from './MatchDetail';

type Filter = 'all' | 'league' | 'cup';

export function Calendar() {
  const g = useGameState();
  const [filter, setFilter] = useState<Filter>('all');
  const { open, sheet } = useTeamSheet();
  const { openMatch, detail } = useMatchDetail();
  const todayRef = useRef<HTMLDivElement>(null);
  const t0 = now(g);
  const today = localDay(t0);
  const rows = agendaRows(g).filter((r) => filter === 'all' || r.kind === filter || (filter === 'cup' && r.kind === 'intl'));

  // agrupar por día
  const days = new Map<number, AgendaRow[]>();
  for (const r of rows) {
    const d = localDay(r.at);
    days.set(d, [...(days.get(d) ?? []), r]);
  }
  const list = [...days.entries()];
  // el día de hoy o el próximo con partidos
  const focus = list.find(([d]) => d >= today)?.[0];

  const played = rows.filter((r) => r.outcome);
  const rec = { W: played.filter((r) => r.outcome === 'W').length, D: played.filter((r) => r.outcome === 'D').length, L: played.filter((r) => r.outcome === 'L').length };

  useEffect(() => {
    todayRef.current?.scrollIntoView({ block: 'center' });
  }, [filter]);

  const es = g.lang === 'es';
  const hhmm = (ms: number) => new Date(ms).toLocaleTimeString(g.lang, { hour: '2-digit', minute: '2-digit' });
  const dayName = (ms: number) => {
    const x = new Date(ms).toLocaleDateString(g.lang, { weekday: 'long', day: 'numeric', month: 'long' });
    return x.charAt(0).toUpperCase() + x.slice(1);
  };

  return (
    <div className="col" style={{ gap: 12 }}>
      <div className="card">
        <div className="row between wrap" style={{ gap: 8 }}>
          <Seg<Filter>
            value={filter}
            onChange={setFilter}
            options={[
              { v: 'all', label: t('calendar.all') },
              { v: 'league', label: `🏟️ ${t('cups.league')}` },
              { v: 'cup', label: `🏆 ${t('calendar.cups')}` },
            ]}
          />
          <span className="small">
            {t('calendar.record')}: <b className="good">{rec.W}{es ? 'G' : 'W'}</b> · <b>{rec.D}{es ? 'E' : 'D'}</b> · <b className="bad">{rec.L}{es ? 'P' : 'L'}</b>
          </span>
        </div>
        <div className="tiny muted" style={{ marginTop: 8 }}>{t('calendar.hint')}</div>
      </div>

      {!list.length && <div className="card muted small">{t('agenda.none')}</div>}
      {list.map(([d, items]) => {
        const isToday = d === today;
        const past = d < today;
        return (
          <div key={d} ref={d === focus ? todayRef : undefined} className={`cal-day ${isToday ? 'today' : ''} ${past ? 'past' : ''}`}>
            <div className="cal-date">
              {isToday ? <b className="good">{t('agenda.title')}</b> : <b>{dayName(items[0].at)}</b>}
              {isToday && <span className="tiny muted"> · {dayName(items[0].at)}</span>}
            </div>
            <div className="col" style={{ gap: 6 }}>
              {items.map((r) => {
                const live = !r.score && t0 >= r.at && r.kind !== 'challenge';
                return (
                  <div
                    key={r.id}
                    className={`agenda-row ${live ? 'live' : ''} ${r.score ? 'done' : ''} ${r.rivalId ? 'tap' : ''}`}
                    onClick={() => (r.score && r.fx ? openMatch(r.id) : r.rivalId && open(r.rivalId))}
                  >
                    <span className="agenda-time">{hhmm(r.at)}</span>
                    <span className="grow" style={{ minWidth: 0 }}>
                      <b className="small ellipsis" style={{ display: 'block' }}>{r.home === undefined ? r.rival : `vs ${r.rival}`}</b>
                      <span className="tiny muted">
                        {r.icon} {r.comp}{r.detail ? ` · ${r.detail}` : ''}{r.home !== undefined && ` · ${t(r.home ? 'agenda.home' : 'agenda.away')}`}
                      </span>
                    </span>
                    <span className="small" style={{ whiteSpace: 'nowrap' }}>
                      {r.score ? (
                        <b className={`cal-score ${r.outcome ?? ''}`}>{r.score}</b>
                      ) : live ? (
                        <b className="bad">🔴</b>
                      ) : null}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
      {sheet}
      {detail}
    </div>
  );
}
