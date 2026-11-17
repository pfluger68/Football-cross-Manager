/**
 * DETALLE DE UN PARTIDO JUGADO: resultado, goles (con asistencias), tarjetas, cambios, lesiones,
 * la figura y las estadísticas. En las llaves de ida y vuelta se elige cada partido.
 */
import { useState } from 'react';
import { clubInfo } from '../engine/clubs';
import type { GameState } from '../engine/career';
import type { Fixture, MatchStats } from '../engine/types';
import { t } from '../i18n';
import { useGameState } from '../store/game';
import { Modal, Seg } from './common';
import { CrestSvg } from './design';

const ICON: Record<string, string> = { G: '⚽', P: '⚽', Y: '🟨', R: '🟥', S: '🔄', I: '🚑' };

export function MatchDetail({ fixtureIds, onClose }: { fixtureIds: string[]; onClose: () => void }) {
  const g = useGameState();
  const legs = fixtureIds.map((id) => g.fixtures.find((f) => f.id === id)).filter((f): f is Fixture => !!f && !!f.result);
  const [i, setI] = useState(Math.max(0, legs.length - 1));
  const f = legs[Math.min(i, legs.length - 1)];
  if (!f?.result) return null;
  const r = f.result;
  const h = clubInfo(g, f.homeId);
  const a = clubInfo(g, f.awayId);
  const comp = f.comp ?? 'league';
  const detail = comp === 'league' ? t('home.matchday', { n: f.round + 1, total: 26 }) : f.stage === 'groups' ? t('cups.group', { g: f.group ?? '' }) : f.stage ? t(`cups.stages.${f.stage}`) : '';
  return (
    <Modal onClose={onClose}>
      <div className="card-title">
        <span className="tiny muted">{t(`cups.${comp}`)}{detail ? ` · ${detail}` : ''} · {new Date(f.scheduledAt).toLocaleDateString(g.lang, { day: 'numeric', month: 'short' })}</span>
        <button className="btn sm ghost" onClick={onClose}>✕</button>
      </div>
      {legs.length > 1 && (
        <div style={{ marginBottom: 10 }}>
          <Seg value={i} onChange={setI} options={legs.map((l, k) => ({ v: k, label: l.leg === 2 || k === 1 ? t('cups.leg2') : t('cups.leg1') }))} />
        </div>
      )}
      <div className="md-score">
        <div className="md-team">
          <CrestSvg d={h.crest} size={44} />
          <b className="small">{h.name}</b>
        </div>
        <div className="md-result">
          <div className="display">{r.homeGoals} - {r.awayGoals}</div>
          {r.et && <div className="tiny muted">{t('detail.et')}</div>}
          {r.pens && <div className="tiny warn">{t('cups.pens', { a: r.pens[0], b: r.pens[1] })}</div>}
        </div>
        <div className="md-team">
          <CrestSvg d={a.crest} size={44} />
          <b className="small">{a.name}</b>
        </div>
      </div>

      {r.log ? <Timeline log={r.log} /> : <QuickScorers g={g} f={f} />}

      {r.mvp && (
        <div className="md-mvp small">
          ⭐ {t('detail.mvp')}: <b>{r.mvp.name}</b> <span className="muted">({r.mvp.side === 0 ? h.short : a.short})</span> · {r.mvp.rating.toFixed(1)}
        </div>
      )}
      {r.stats ? <Stats st={r.stats} /> : <div className="tiny muted" style={{ marginTop: 10 }}>{t('detail.quick')}</div>}
    </Modal>
  );
}

function Timeline({ log }: { log: NonNullable<NonNullable<Fixture['result']>['log']> }) {
  if (!log.length) return <div className="small muted center" style={{ margin: '10px 0' }}>{t('detail.nothing')}</div>;
  return (
    <div className="md-timeline">
      {log.map(([min, kind, side, who, other], k) => {
        const sub = kind === 'P' ? t('detail.pen') : kind === 'G' && other ? t('detail.assist', { name: other }) : kind === 'S' && other ? `↓ ${other}` : kind === 'I' ? t('detail.injury') : '';
        const text = (
          <span className="md-text">
            <b>{kind === 'S' ? `↑ ${who}` : who}</b>
            {sub && <span className="tiny muted md-sub">{sub}</span>}
          </span>
        );
        return (
          <div key={k} className={`md-ev ${side === 0 ? 'h' : 'a'} ${kind === 'G' || kind === 'P' ? 'goal' : ''}`}>
            <span className="md-side">{side === 0 && <>{text} {ICON[kind]}</>}</span>
            <span className="md-min">{min}'</span>
            <span className="md-side">{side === 1 && <>{ICON[kind]} {text}</>}</span>
          </div>
        );
      })}
    </div>
  );
}

/** Partidos simulados rápido (entre clubes de la computadora): sólo se registran los goles. */
function QuickScorers({ g, f }: { g: GameState; f: Fixture }) {
  const list = [...(f.result?.scorers ?? [])].sort((x, y) => x.minute - y.minute);
  if (!list.length) return <div className="small muted center" style={{ margin: '10px 0' }}>{t('detail.nothing')}</div>;
  return (
    <div className="md-timeline">
      {list.map((x, k) => {
        const p = g.players[x.playerId];
        const name = p ? `${p.firstName[0]}. ${p.lastName}` : x.name ?? '?';
        const home = x.clubId === f.homeId;
        return (
          <div key={k} className={`md-ev ${home ? 'h' : 'a'} goal`}>
            <span className="md-side">{home && <><b>{name}</b> ⚽</>}</span>
            <span className="md-min">{x.minute}'</span>
            <span className="md-side">{!home && <>⚽ <b>{name}</b></>}</span>
          </div>
        );
      })}
    </div>
  );
}

function Stats({ st }: { st: MatchStats }) {
  const pos = st.possession[0] + st.possession[1] || 1;
  const rows: [string, number, number, string?][] = [
    [t('detail.stats.possession'), Math.round((st.possession[0] / pos) * 100), Math.round((st.possession[1] / pos) * 100), '%'],
    [t('detail.stats.shots'), st.shots[0], st.shots[1]],
    [t('detail.stats.onTarget'), st.shotsOnTarget[0], st.shotsOnTarget[1]],
    [t('detail.stats.xg'), Math.round(st.xg[0] * 10) / 10, Math.round(st.xg[1] * 10) / 10],
    [t('detail.stats.passes'), st.passes[0], st.passes[1]],
    [t('detail.stats.corners'), st.corners[0], st.corners[1]],
    [t('detail.stats.fouls'), st.fouls[0], st.fouls[1]],
    [t('detail.stats.offsides'), st.offsides[0], st.offsides[1]],
    [t('detail.stats.yellow'), st.yellow[0], st.yellow[1]],
    [t('detail.stats.red'), st.red[0], st.red[1]],
  ];
  return (
    <div className="col" style={{ gap: 7, marginTop: 12 }}>
      {rows.map(([label, x, y, unit]) => {
        const tot = x + y || 1;
        return (
          <div key={label}>
            <div className="row between tiny">
              <b>{x}{unit ?? ''}</b>
              <span className="muted">{label}</span>
              <b>{y}{unit ?? ''}</b>
            </div>
            <div className="md-bar">
              <i className="h" style={{ width: `${(x / tot) * 100}%` }} />
              <i className="a" style={{ width: `${(y / tot) * 100}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Para abrir el detalle de un partido desde cualquier lista. */
export function useMatchDetail() {
  const [ids, setIds] = useState<string[] | null>(null);
  const detail = ids ? <MatchDetail fixtureIds={ids} onClose={() => setIds(null)} /> : null;
  return { openMatch: (x: string | string[]) => setIds(Array.isArray(x) ? x : [x]), detail };
}
