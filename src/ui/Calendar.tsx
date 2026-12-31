/**
 * CALENDARIO DE LA TEMPORADA: todos tus partidos (liga, copas, selecciones y desafíos programados)
 * día por día, con horario, rival y resultado. Arranca mostrando el día de hoy.
 */
import { useEffect, useRef, useState } from 'react';
import { DAY, localDay, now, SEASON_DAYS } from '../engine/career';
import { t } from '../i18n';
import { useGameState } from '../store/game';
import { Crest, Seg } from './common';
import { agendaRows, myScore, type AgendaRow } from './DayAgenda';
import { useTeamSheet } from './TeamSheet';
import { useMatchDetail } from './MatchDetail';

type Filter = 'all' | 'league' | 'cup';
type View = 'month' | 'list';


export function Calendar() {
  const g = useGameState();
  const [filter, setFilter] = useState<Filter>('all');
  const [view, setView] = useState<View>('month');
  const [pick, setPick] = useState<number | null>(null);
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
    if (view === 'list') todayRef.current?.scrollIntoView({ block: 'center' });
  }, [filter, view]);

  const es = g.lang === 'es';
  const hhmm = (ms: number) => new Date(ms).toLocaleTimeString(g.lang, { hour: '2-digit', minute: '2-digit' });
  const dayName = (ms: number) => {
    const x = new Date(ms).toLocaleDateString(g.lang, { weekday: 'long', day: 'numeric', month: 'long' });
    return x.charAt(0).toUpperCase() + x.slice(1);
  };

  const row = (r: AgendaRow) => {
    const live = !r.score && t0 >= r.at && r.kind !== 'challenge';
    const sc = myScore(r, es);
    const club = r.rivalId ? g.clubs[r.rivalId] : undefined;
    return (
      <div
        key={r.id}
        className={`agenda-row ${live ? 'live' : ''} ${r.score ? 'done' : ''} ${r.rivalId ? 'tap' : ''}`}
        onClick={() => (r.score && r.fx ? openMatch(r.id) : r.rivalId && open(r.rivalId))}
        role={r.rivalId ? 'button' : undefined}
        tabIndex={r.rivalId ? 0 : undefined}
        onKeyDown={(e) => e.key === 'Enter' && (e.currentTarget as HTMLElement).click()}
      >
        <span className="agenda-time">{hhmm(r.at)}</span>
        {club && <Crest c={club} size={28} />}
        <span className="grow" style={{ minWidth: 0 }}>
          <b className="small ellipsis" style={{ display: 'block' }}>{r.home === undefined ? r.rival : `vs ${r.rival}`}</b>
          <span className="tiny muted">
            {r.icon} {r.comp}{r.detail ? ` · ${r.detail}` : ''}{r.home !== undefined && ` · ${t(r.home ? 'agenda.home' : 'agenda.away')}`}
          </span>
        </span>
        <span className="small" style={{ whiteSpace: 'nowrap' }}>
          {sc ? <b className={`cal-score ${r.outcome ?? ''}`}>{sc}</b> : live ? <b className="bad">🔴</b> : null}
        </span>
      </div>
    );
  };

  // ---- vista de mes: la temporada entera (28 días) en semanas de lunes a domingo
  const all = agendaRows(g);
  const byDay = new Map<number, AgendaRow[]>();
  for (const r of all) {
    const d = localDay(r.at);
    byDay.set(d, [...(byDay.get(d) ?? []), r]);
  }
  const first = localDay(g.seasonStart + g.matchHour * 3600_000);
  const last = first + SEASON_DAYS - 1;
  const dow = (d: number) => (new Date(d * DAY + 12 * 3600_000).getUTCDay() + 6) % 7; // 0 = lunes
  const gridStart = first - dow(first);
  const cells: number[] = [];
  for (let d = gridStart; d <= last || cells.length % 7; d++) cells.push(d);
  const sel = pick ?? (byDay.has(today) ? today : focus ?? today);
  const dateOf = (d: number) => new Date(d * DAY + 12 * 3600_000);
  const wk = [...Array(7)].map((_, i) => dateOf(gridStart + i).toLocaleDateString(g.lang, { weekday: 'narrow', timeZone: 'UTC' }).toUpperCase());
  const range = `${dateOf(first).toLocaleDateString(g.lang, { day: 'numeric', month: 'short', timeZone: 'UTC' })} – ${dateOf(last).toLocaleDateString(g.lang, { day: 'numeric', month: 'short', timeZone: 'UTC' })}`;
  const dayLabel = (d: number) => {
    const x = dateOf(d).toLocaleDateString(g.lang, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
    return (d === today ? `${t('agenda.title')} · ` : '') + x.charAt(0).toUpperCase() + x.slice(1);
  };

  const month = (
    <div className="card">
      <div className="tiny muted" style={{ marginBottom: 8 }}>
        {t('calendar.season', { n: g.season })} · {range}
      </div>
      <div className="cal-grid" role="grid">
        {wk.map((w, i) => (
          <div key={`h${i}`} className="cal-wk">{w}</div>
        ))}
        {cells.map((d) => {
          const items = byDay.get(d) ?? [];
          const out = d < first || d > last;
          const main = items.find((r) => r.kind === 'league') ?? items[0];
          const cup = items.some((r) => r.kind === 'cup');
          const club = main?.rivalId ? g.clubs[main.rivalId] : undefined;
          const sc = main ? myScore(main, es) : null;
          return (
            <button
              key={d}
              type="button"
              className={`cal-cell ${d === today ? 'today' : ''} ${d === sel ? 'sel' : ''} ${out ? 'out' : ''} ${d < today ? 'past' : ''}`}
              onClick={() => setPick(d)}
              disabled={out && !items.length}
              aria-label={dayLabel(d)}
            >
              <span className="cal-num">
                {dateOf(d).getUTCDate()}
                {cup && <span className="cal-cup">🏆</span>}
              </span>
              {main && (club ? <Crest c={club} size={26} /> : <span className="cal-ico">{main.icon}</span>)}
              {main && (
                <span className={`cal-tag ${main.outcome ?? ''}`}>
                  {sc ?? (main.home === undefined ? '' : t(main.home ? 'calendar.homeShort' : 'calendar.awayShort'))}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <div className="small" style={{ margin: '14px 0 8px', fontWeight: 700 }}>{dayLabel(sel)}</div>
      <div className="col" style={{ gap: 6 }}>
        {(byDay.get(sel) ?? []).map(row)}
        {!(byDay.get(sel) ?? []).length && <div className="tiny muted">{t('calendar.free')}</div>}
      </div>
    </div>
  );

  return (
    <div className="col" style={{ gap: 12 }}>
      <div className="card">
        <div className="row between wrap" style={{ gap: 8 }}>
          <Seg<View>
            value={view}
            onChange={setView}
            options={[
              { v: 'month', label: `📅 ${t('calendar.month')}` },
              { v: 'list', label: `☰ ${t('calendar.list')}` },
            ]}
          />
          <span className="small">
            {t('calendar.record')}: <b className="good">{rec.W}{es ? 'G' : 'W'}</b> · <b>{rec.D}{es ? 'E' : 'D'}</b> · <b className="bad">{rec.L}{es ? 'P' : 'L'}</b>
          </span>
        </div>
      </div>
      {view === 'month' ? (
        <>
          {month}
          {sheet}
          {detail}
        </>
      ) : (
        listView()
      )}
    </div>
  );

  function listView() {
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
            <div className="col" style={{ gap: 6 }}>{items.map(row)}
            </div>
          </div>
        );
      })}
      {sheet}
      {detail}
    </div>
    );
  }
}
