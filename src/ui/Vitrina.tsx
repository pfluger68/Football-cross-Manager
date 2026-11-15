import { Help } from './common';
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
  const [tab, setTab] = useState<'now' | 'past'>('now');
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
      <div className="row" style={{ gap: 6, marginBottom: 10 }}>
        <button className={`btn sm ${tab === 'now' ? 'accent' : ''}`} onClick={() => setTab('now')}>{t('vitrina.now')}</button>
        <button className={`btn sm ${tab === 'past' ? 'accent' : ''}`} onClick={() => setTab('past')}>{t('vitrina.past')} ({past.length})</button>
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
      {tab === 'past' && (
        <div className="col" style={{ gap: 8 }}>
          {past.length === 0 && <div className="small muted">{t('vitrina.noPast')}</div>}
          {past.map((c) => <PastSeason key={c.season} c={c} />)}
        </div>
      )}
    </div>
  );
}

function PastSeason({ c }: { c: CabinetSeason }) {
  const trophies: string[] = [];
  if (c.position === 1) trophies.push(`👑 ${t('vitrina.leagueTitle')}`);
  for (const cup of c.cups) if (cup.finish === 'champion') trophies.push(`🏆 ${t(`cups.${cup.id}`)}`);
  for (const a of c.awards) trophies.push(`👟 ${t('vitrina.scorerShort', { player: a.name, comp: t(a.comp in { world: 1, europe: 1, samerica: 1, north: 1, asia: 1, africa: 1 } ? `intl.${a.comp}` : `cups.${a.comp}`) })}`);
  return (
    <div className="vitrina-row">
      <div className="row between small">
        <b>{t('common.season', { n: c.season })} · {t('league.division', { n: c.level })}</b>
        <span>{c.position}º · <b className={c.outcome === 'relegated' ? 'bad' : c.outcome === 'stayed' ? '' : 'good'}>{t(`outcome.${c.outcome}`)}</b></span>
      </div>
      {trophies.length > 0 && <div className="small" style={{ marginTop: 4 }}>{trophies.join(' · ')}</div>}
      <div className="tiny muted" style={{ marginTop: 2 }}>
        {c.cups.filter((x) => x.finish !== 'champion').map((x) => `${t(`cups.${x.id}`)}: ${x.finish === 'runnerUp' ? t('vitrina.runnerUp') : t(`cups.stages.${x.finish}`)}`).join(' · ')}
        {c.calledUp > 0 && ` · 🎖️ ${t('vitrina.d.formerN', { n: c.calledUp })}`}
      </div>
    </div>
  );
}
