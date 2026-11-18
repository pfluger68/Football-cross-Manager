import { Help } from './common';
import { TrophyRoom } from './Trophies';
import { useState } from 'react';
import { seasonShowcase, type CabinetSeason, type GoalStatus } from '../engine/scorers';
import { t } from '../i18n';
import { useGameState } from '../store/game';

/** Traduce los parámetros que son claves de i18n (nombres de copas). */
function tp(params?: Record<string, string | number>) {
  if (!params) return undefined;
  const out: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(params)) out[k] = typeof v === 'string' && /^(cups|intl)\./.test(v) ? t(v) : v;
  return out;
}

const MARK: Record<GoalStatus, { icon: string; cls: string }> = {
  done: { icon: '✔', cls: 'good' },
  live: { icon: '⏳', cls: 'warn' },
  missed: { icon: '✘', cls: 'bad' },
  locked: { icon: '🔒', cls: 'muted' },
};

/**
 * Vitrina: lo que se puede ganar esta temporada (✔ logrado, ⏳ en juego, ✘ no logrado)
 * y los trofeos de las temporadas anteriores.
 */
export function VitrinaCard() {
  const g = useGameState();
  const [tab, setTab] = useState<'now' | 'past' | 'record'>('now');
  const goals = seasonShowcase(g);
  const done = goals.filter((x) => x.status === 'done').length;
  const open = goals.filter((x) => x.status !== 'locked').length;
  const past = [...(g.cabinet ?? [])].reverse();
  return (
    <div className="card">
      <div className="card-title">
        <div className="row" style={{ gap: 8 }}><h3>🏆 {t('vitrina.title')}</h3><Help title={t('vitrina.title')}><div>{t('vitrina.hint')}</div></Help></div>
        <span className="chip">{t('common.season', { n: g.season })} · {done} / {open}</span>
      </div>
      <TrophyRoom />
      <div className="row" style={{ gap: 6, marginBottom: 10 }}>
        <button className={`btn sm ${tab === 'now' ? 'accent' : ''}`} onClick={() => setTab('now')}>{t('vitrina.now')}</button>
        <button className={`btn sm ${tab === 'past' ? 'accent' : ''}`} onClick={() => setTab('past')}>{t('vitrina.past')} ({past.length})</button>
        <button className={`btn sm ${tab === 'record' ? 'accent' : ''}`} onClick={() => setTab('record')}>🏅 {t('vitrina.record')}</button>
      </div>
      {tab === 'now' && (
        <div className="col" style={{ gap: 6 }}>
          {goals.map((x) => (
            <div key={x.id} className="row between vitrina-row" style={{ gap: 10, opacity: x.status === 'locked' ? 0.6 : 1 }}>
              <div className="row" style={{ gap: 10, minWidth: 0 }}>
                <span style={{ fontSize: '1.4rem' }}>{x.icon}</span>
                <div style={{ minWidth: 0 }}>
                  <b className="small">{t(x.label, tp(x.labelParams))}</b>
                  <div className="tiny muted">{t(x.detail, tp(x.params))}</div>
                </div>
              </div>
              <b className={MARK[x.status].cls} style={{ whiteSpace: 'nowrap' }}>{MARK[x.status].icon} {t(`vitrina.status.${x.status}`)}</b>
            </div>
          ))}
        </div>
      )}
      {tab === 'record' && <Palmares />}
      {tab === 'past' && (
        <div className="col" style={{ gap: 8 }}>
          {past.length === 0 && <div className="small muted">{t('vitrina.noPast')}</div>}
          {past.map((c) => <PastSeason key={c.season} c={c} />)}
        </div>
      )}
    </div>
  );
}

const CUP_ICON: Record<string, string> = { super: '👑', elite: '🌟', continental: '🥈', national: '🛡️', promo: '🚀' };

function PastSeason({ c }: { c: CabinetSeason }) {
  const titles = (c.position === 1 ? 1 : 0) + c.cups.filter((x) => x.finish === 'champion').length;
  return (
    <div className="vitrina-row">
      <div className="row between small">
        <b>{t('common.season', { n: c.season })} · {t('league.division', { n: c.level })}</b>
        <span className={c.outcome === 'relegated' ? 'bad' : c.outcome === 'stayed' ? 'muted' : 'good'}>{t(`outcome.${c.outcome}`)}</span>
      </div>
      <div className="row wrap" style={{ gap: 5, marginTop: 6 }}>
        <span className={`trophy-chip ${c.position === 1 ? 'gold' : c.position <= 3 ? 'silver' : ''}`}>{c.position === 1 ? '🏆' : '🏟️'} {t('cups.league')}: {c.position}º</span>
        {c.cups.map((x) => (
          <span key={x.id} className={`trophy-chip ${x.finish === 'champion' ? 'gold' : x.finish === 'runnerUp' ? 'silver' : ''}`}>
            {x.finish === 'champion' ? '🏆' : CUP_ICON[x.id]} {t(`cups.${x.id}`)}: {x.finish === 'champion' ? t('vitrina.champ') : x.finish === 'runnerUp' ? t('vitrina.runnerUp') : t(`cups.stages.${x.finish}`)}
          </span>
        ))}
        {c.awards.map((a, i) => (
          <span key={i} className="trophy-chip gold">👟 {t('vitrina.scorerShort', { player: a.name, comp: t(a.comp in { world: 1, europe: 1, samerica: 1, north: 1, asia: 1, africa: 1 } ? `intl.${a.comp}` : `cups.${a.comp}`) })}</span>
        ))}
      </div>
      {(titles >= 2 || c.calledUp > 0) && (
        <div className="tiny muted" style={{ marginTop: 4 }}>
          {titles >= 2 && (
            <b className="good">
              {c.position === 1 && c.cups.length > 0 && c.cups.every((x) => x.finish === 'champion')
                ? `💎 ${t('achievements.list.perfectSeason.name')}`
                : titles >= 3 ? `🔱 ${t('vitrina.treble')}` : `✌️ ${t('vitrina.double')}`}{' '}
            </b>
          )}
          {c.calledUp > 0 && `🎖️ ${t('vitrina.d.formerN', { n: c.calledUp })}`}
        </div>
      )}
    </div>
  );
}

/** Palmarés: cuántas veces ganaste cada cosa a lo largo de todas las temporadas. */
function Palmares() {
  const g = useGameState();
  const cab = g.cabinet ?? [];
  // copas ya ganadas esta temporada (la vitrina las guarda al terminarla)
  const nowWon = (['super', 'elite', 'continental', 'national', 'promo'] as const).filter((id) => g.cups?.[id]?.champion === g.humanClubId);
  const count = (id: string) => cab.filter((c) => c.cups.some((x) => x.id === id && x.finish === 'champion')).length + (nowWon.includes(id as (typeof nowWon)[number]) ? 1 : 0);
  const finals = (id: string) => cab.filter((c) => c.cups.some((x) => x.id === id && x.finish === 'runnerUp')).length;
  const p = g.progress;
  const rows: { icon: string; name: string; n: number; sub?: string }[] = [
    { icon: '🏆', name: t('vitrina.leagueTitle'), n: cab.filter((c) => c.position === 1).length },
    { icon: '🚀', name: t('vitrina.promotions'), n: cab.filter((c) => c.outcome === 'promoted' || c.outcome === 'champion').length },
    ...(['super', 'elite', 'continental', 'national', 'promo'] as const).map((id) => ({
      icon: CUP_ICON[id], name: t(`cups.${id}`), n: count(id), sub: finals(id) ? t('vitrina.finalsLost', { n: finals(id) }) : undefined,
    })),
    { icon: '👟', name: t('vitrina.scorerAwards'), n: cab.reduce((a, c) => a + c.awards.length, 0) },
    { icon: '✌️', name: t('vitrina.double'), n: p?.doubles ?? 0 },
    { icon: '🔱', name: t('vitrina.treble'), n: p?.trebles ?? 0 },
    { icon: '💎', name: t('achievements.list.perfectSeason.name'), n: p?.perfectSeasons ?? 0 },
  ];
  const total = rows.slice(0, 1).concat(rows.slice(2, 7)).reduce((a, r) => a + r.n, 0);
  const best = cab.length ? Math.max(...cab.map((c) => c.level)) : g.leagueLevel;
  return (
    <div className="col" style={{ gap: 8 }}>
      <div className="row wrap" style={{ gap: 6 }}>
        <span className="chip">🏆 {t('vitrina.totalTitles', { n: total })}</span>
        <span className="chip">📅 {t('vitrina.seasonsPlayed', { n: cab.length })}</span>
        <span className="chip">⬆️ {t('vitrina.bestDivision', { n: best })}</span>
      </div>
      <div className="palmares">
        {rows.map((r) => (
          <div key={r.name} className={`palm-tile ${r.n > 0 ? 'won' : ''}`}>
            <span className="palm-ico">{r.icon}</span>
            <b className="palm-n">×{r.n}</b>
            <span className="tiny">{r.name}</span>
            {r.sub && <span className="tiny muted">{r.sub}</span>}
          </div>
        ))}
      </div>
    </div>
  );
}
