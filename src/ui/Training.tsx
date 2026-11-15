import { useState } from 'react';
import { applyItem, humanClub, MAX_RESTS_PER_DAY, MAX_TRAININGS_PER_DAY, nextDayIn, restsLeft, restsUsedToday, squadOf, trainingsLeft, trainSquad } from '../engine/career';
import { overall, positionLine, POSITION_ORDER } from '../engine/player';
import type { Player } from '../engine/types';
import { DRILLS } from '../engine/training';
import { EXHAUSTED, type TrainingGain, type TrainingReport } from '../engine/training';
import { duration, t } from '../i18n';
import { useGame, useGameState } from '../store/game';
import { Bar, Help, Modal, Pos, StatusIcons } from './common';
import { RecoveryInfo } from './Recovery';

const DRILL_ICON: Record<string, string> = {
  attack: '🎯', passing: '🎯', defense: '🛡️', positional: '🧠', physical: '🏃', goalkeeping: '🧤', recovery: '🧘',
};

type Line = 'GK' | 'DEF' | 'MID' | 'ATT';

/** Líneas que más aprovechan cada ejercicio. */
const DRILL_LINES: Record<string, Line[]> = {
  goalkeeping: ['GK'],
  defense: ['DEF'],
  positional: ['DEF'],
  attack: ['ATT'],
  passing: ['MID'],
  physical: ['DEF', 'MID', 'ATT'],
  recovery: ['GK', 'DEF', 'MID', 'ATT'],
};

function lineOf(p: Player): Line {
  const l = positionLine(p.position);
  // mediocampistas defensivos también aprovechan defensa; mediapuntas, ataque
  return l;
}

/** Jugadores recomendados para un ejercicio: los de la línea que lo aprovecha y en condiciones de entrenar. */
export function recommended(players: Player[], drillId: string): string[] {
  const drill = DRILLS.find((d) => d.id === drillId)!;
  const lines = DRILL_LINES[drillId] ?? [];
  return players
    .filter((p) => p.injuryDays <= 0)
    .filter((p) => {
      if (drillId === 'recovery') return p.condition < 75;
      const extra =
        (drillId === 'defense' && p.position === 'DM') ||
        (drillId === 'positional' && (p.position === 'ST' || p.position === 'DM')) ||
        (drillId === 'attack' && (p.position === 'AMC' || p.position === 'MC')) ||
        (drillId === 'passing' && (p.position === 'DL' || p.position === 'DR' || p.position === 'AMC' || p.position === 'AML' || p.position === 'AMR'));
      if (!lines.includes(lineOf(p)) && !extra) return false;
      const cost = drill.cost * (1.25 - p.skills.stamina / 200);
      return p.condition >= Math.max(drillId === 'physical' ? 80 : 60, cost + 5);
    })
    .map((p) => p.id);
}

export function Training() {
  const g = useGameState();
  const { mutate, toast } = useGame.getState();
  const club = humanClub(g);
  const squad = squadOf(g, club.id).sort((a, b) => POSITION_ORDER.indexOf(a.position) - POSITION_ORDER.indexOf(b.position));
  const [drill, setDrill] = useState('attack');
  const [selected, setSelected] = useState<Set<string>>(() => new Set(recommended(squad, 'attack')));
  const rec = recommended(squad, drill);
  const chooseDrill = (id: string) => {
    setDrill(id);
    setSelected(new Set(recommended(squad, id)));
    setGains(null);
    setReports(null);
  };
  const toggleLine = (line: Line) => {
    const ids = squad.filter((p) => lineOf(p) === line && p.injuryDays <= 0 && p.condition >= EXHAUSTED).map((p) => p.id);
    const allIn = ids.every((id) => selected.has(id));
    const n = new Set(selected);
    ids.forEach((id) => (allIn ? n.delete(id) : n.add(id)));
    setSelected(n);
  };
  const [gains, setGains] = useState<TrainingGain[] | null>(null);
  const [reports, setReports] = useState<TrainingReport[] | null>(null);
  const [confirmTired, setConfirmTired] = useState(false);
  const exhausted = (p: Player) => p.condition < EXHAUSTED && p.injuryDays <= 0;

  const toggle = (id: string) => {
    const n = new Set(selected);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    setSelected(n);
  };

  const currentDrill = DRILLS.find((d) => d.id === drill)!;
  const trainLeft = trainingsLeft(g);
  const tiredSelected = [...selected].map((id) => g.players[id]).filter((p) => p && exhausted(p) && drill !== 'recovery');
  const run = (force = false) => {
    if (!force && tiredSelected.length) {
      setConfirmTired(true);
      return;
    }
    setConfirmTired(false);
    let res: TrainingGain[] = [];
    const reps: TrainingReport[] = [];
    mutate((s) => {
      res = trainSquad(s, drill, [...selected], reps);
    });
    setGains(res);
    setReports(reps);
    const ovrUps = reps.filter((r) => r.ovrAfter > r.ovrBefore).length;
    if (res.length) toast(t('training.upToast', { n: res.length, ovr: ovrUps }), 'good');
    if (reps.some((r) => r.injuredDays)) toast(t('training.injuredToast'), 'bad');
  };

  return (
    <div>
      <div className="section">
        <div className="row" style={{ gap: 10 }}>
          <h1>{t('training.title')}</h1>
          <Help title={t('training.title')}><div>{t('training.desc')}</div></Help>
        </div>
        <div style={{ marginTop: 8 }}><RecoveryInfo /></div>
        <div className="row wrap" style={{ marginTop: 8, gap: 6 }}>
          <span className={`chip ${trainLeft ? '' : 'bad'}`}>
            🏋️ {t('training.sessionsLeft', { n: trainLeft, max: MAX_TRAININGS_PER_DAY })}
            {!trainLeft && ` · ${t('training.renewIn', { time: duration(nextDayIn(g)) })}`}
          </span>
          <span className="chip" title={t('items.restDesc')}>🔋 {t('training.restItems', { n: g.items.rest })} · {t('items.restTodayShort', { n: restsUsedToday(g), max: MAX_RESTS_PER_DAY })}</span>
        </div>
      </div>
      <div className="grid3 section" data-tour="drills" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))' }}>
        {DRILLS.map((d) => (
          <button
            key={d.id}
            className="card flat"
            style={{ cursor: 'pointer', textAlign: 'left', padding: 12, outline: drill === d.id ? '2px solid var(--accent)' : 'none' }}
            onClick={() => chooseDrill(d.id)}
          >
            <div style={{ fontSize: '1.5rem' }}>{DRILL_ICON[d.id]}</div>
            <div style={{ fontWeight: 700 }}>{t(`training.drills.${d.id}`)}</div>
            <div className="tiny muted">
              {d.id === 'recovery' ? t('training.recoveryDesc') : d.skills.map((s) => t(`skills.${s}`)).join(' · ')}
            </div>
            {d.cost > 0 && <div className="tiny warn" style={{ marginTop: 4 }}>{t('training.cost', { n: d.cost })}</div>}
          </button>
        ))}
      </div>

      <div className="card section" data-tour="train-players">
        <div className="row between wrap" style={{ marginBottom: 10 }}>
          <div className="col" style={{ gap: 8 }}>
            <div className="row wrap">
              <button className="btn sm accent" onClick={() => setSelected(new Set(rec))}>⭐ {t('training.recommended', { n: rec.length })}</button>
              <button className="btn sm" onClick={() => setSelected(new Set())}>{t('training.selectNone')}</button>
              <button className="btn sm" onClick={() => setSelected(new Set(squad.filter((p) => p.injuryDays <= 0 && p.condition >= EXHAUSTED).map((p) => p.id)))}>{t('training.selectAll')}</button>
            </div>
            <div className="row wrap">
              <span className="tiny muted">{t('training.byLine')}:</span>
              {(['GK', 'DEF', 'MID', 'ATT'] as Line[]).map((l) => (
                <button key={l} className="btn sm ghost" onClick={() => toggleLine(l)}>{t(`training.lines.${l}`)}</button>
              ))}
            </div>
            <div className="tiny muted">💡 {t(`training.tips.${drill}`)}</div>
            {squad.some((p) => exhausted(p)) && (
              <button
                className="btn sm"
                style={{ alignSelf: 'flex-start' }}
                disabled={!restsLeft(g)}
                onClick={() => {
                  let used = 0;
                  mutate((s) => {
                    for (const p of squad.filter((x) => exhausted(x)).sort((a, b) => a.condition - b.condition)) {
                      if (!restsLeft(s)) break;
                      if (applyItem(s, 'rest', p.id)) used++;
                    }
                  });
                  toast(t('training.restedToast', { n: used }), 'good');
                }}
              >
                🔋 {t('training.restExhausted', { n: squad.filter((x) => exhausted(x)).length, items: restsLeft(g) })}
              </button>
            )}
          </div>
          <button className="btn primary" disabled={!selected.size || !trainLeft} onClick={() => run()}>
            {DRILL_ICON[drill]} {t('training.train')} ({selected.size})
          </button>
        </div>
        <div className="grid2" style={{ gap: 4, gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))' }}>
          {squad.map((p) => (
            <label key={p.id} className={`list-player ${selected.has(p.id) ? 'sel' : ''}`} style={{ opacity: p.injuryDays > 0 ? 0.45 : 1 }}>
              <input type="checkbox" checked={selected.has(p.id)} disabled={p.injuryDays > 0} onChange={() => toggle(p.id)} />
              <Pos p={p.position} />
              <span className="grow col" style={{ gap: 0, minWidth: 0 }}>
                <span className="ellipsis small" style={{ fontWeight: 600 }}>
                  {rec.includes(p.id) && <span title={t('training.recommendedOne')}>⭐ </span>}
                  {p.firstName[0]}. {p.lastName} <span className="muted">{overall(p)}</span> <StatusIcons p={p} />
                  {exhausted(p) && <span className="tired-badge" title={t('training.exhaustedHint')}>😵 {t('training.exhausted')}</span>}
                </span>
                {currentDrill.skills.length > 0 && (
                  <span className="tiny muted ellipsis">{currentDrill.skills.map((sk) => `${t(`skills.${sk}`)} ${p.skills[sk]}`).join(' · ')}</span>
                )}
              </span>
              <div style={{ width: 70 }}>
                <Bar v={p.condition} />
              </div>
              <span className={`tiny ${exhausted(p) ? 'bad' : ''}`} style={{ width: 26, textAlign: 'right', fontWeight: exhausted(p) ? 800 : 400 }}>{Math.round(p.condition)}</span>
            </label>
          ))}
        </div>
      </div>

      {confirmTired && (
        <Modal onClose={() => setConfirmTired(false)}>
          <h2 style={{ marginBottom: 8 }}>😵 {t('training.confirmTitle')}</h2>
          <div className="small" style={{ marginBottom: 8 }}>{t('training.confirmText', { n: EXHAUSTED })}</div>
          <div className="col small" style={{ gap: 4, marginBottom: 14 }}>
            {tiredSelected.map((p) => (
              <div key={p.id} className="row">
                <Pos p={p.position} />
                <span className="grow">{p.firstName[0]}. {p.lastName}</span>
                <b className="bad">{Math.round(p.condition)}%</b>
              </div>
            ))}
          </div>
          <div className="row wrap" style={{ justifyContent: 'flex-end' }}>
            <button
              className="btn primary"
              onClick={() => {
                const n = new Set(selected);
                tiredSelected.forEach((p) => n.delete(p.id));
                setSelected(n);
                setConfirmTired(false);
              }}
            >
              {t('training.removeTired')}
            </button>
            <button className="btn danger" onClick={() => run(true)}>⚠️ {t('training.trainAnyway')}</button>
          </div>
        </Modal>
      )}

      {gains && reports && (
        <Modal onClose={() => { setGains(null); setReports(null); }}>
          <div className="card-title">
            <h2>{DRILL_ICON[drill]} {t('training.results')}</h2>
            <button className="btn sm" onClick={() => { setGains(null); setReports(null); }}>✕</button>
          </div>
          {gains.length > 0 ? (
            <div className="level-up">
              <div className="level-up-title">⬆ {t('training.upTitle', { n: gains.length })}</div>
              <div className="col" style={{ gap: 4 }}>
                {gains.map((x, i) => {
                  const p = g.players[x.playerId];
                  return (
                    <div key={i} className="row small level-row" style={{ animationDelay: `${i * 0.08}s` }}>
                      <b className="grow">{p ? `${p.firstName[0]}. ${p.lastName}` : '?'}</b>
                      <span>{t(`skills.${x.skill}`)}</span>
                      <span className="muted">{x.newValue - 1}</span>→<b className="good">{x.newValue}</b>
                    </div>
                  );
                })}
                {reports.filter((r) => r.ovrAfter > r.ovrBefore).map((r) => {
                  const p = g.players[r.playerId];
                  return (
                    <div key={`o${r.playerId}`} className="row small level-row ovr-up">
                      <b className="grow">⭐ {p ? `${p.firstName[0]}. ${p.lastName}` : '?'}</b>
                      <span>{t('training.ovrUp')}</span>
                      <span className="muted">{r.ovrBefore}</span>→<b>{r.ovrAfter}</b>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="muted small" style={{ marginBottom: 10 }}>{t('training.noGains')}</div>
          )}
          <h3 style={{ margin: '14px 0 8px' }}>{t('training.progressTitle')}</h3>
          <div className="col" style={{ gap: 8 }}>
            {[...reports]
              .sort((x, y) => {
                const score = (r: TrainingReport) => (r.injuredDays ? 3 : 0) + (r.progress.some((pr) => pr.up > 0) ? 2 : 0) + (r.ovrAfter > r.ovrBefore ? 1 : 0) + (r.trained ? 0 : -1);
                return score(y) - score(x);
              })
              .map((r) => {
              const p = g.players[r.playerId];
              if (!p) return null;
              return (
                <div key={r.playerId} className="train-row">
                  <div className="row small" style={{ gap: 8 }}>
                    <Pos p={p.position} />
                    <b className="grow ellipsis">{p.firstName[0]}. {p.lastName}</b>
                    {r.skipped === 'tooTired' && <span className="tiny bad">{t('training.skippedTired')}</span>}
                    {r.skipped === 'injured' && <span className="tiny bad">{t('common.injured')}</span>}
                    {r.injuredDays && <span className="tiny bad">🩹 {t('training.gotInjured', { n: r.injuredDays })}</span>}
                    {r.trained && <span className="tiny muted">🔋 {Math.round(r.condBefore)}% → {Math.round(r.condAfter)}%</span>}
                  </div>
                  {r.progress.map((pr) => (
                    <div key={pr.skill} className="row tiny" style={{ gap: 8, marginTop: 4 }}>
                      <span style={{ width: 110 }} className="ellipsis">{t(`skills.${pr.skill}`)} <b>{pr.value}</b>{pr.up > 0 && <b className="good"> (+{pr.up})</b>}</span>
                      <div className="grow progress-dual">
                        {pr.up === 0 && <i className="old" style={{ width: `${Math.min(100, pr.before)}%` }} />}
                        <i className="new" style={{ left: pr.up === 0 ? `${Math.min(100, pr.before)}%` : 0, width: `${Math.max(0, Math.min(100, pr.up === 0 ? pr.after - pr.before : pr.after))}%` }} />
                      </div>
                      <span className="muted" style={{ width: 70, textAlign: 'right' }}>
                        {pr.up > 0 ? t('training.newLevel') : `+${Math.round(pr.after - pr.before)}%`}
                      </span>
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
          <div className="row" style={{ justifyContent: 'flex-end', marginTop: 14 }}>
            <button className="btn primary" onClick={() => { setGains(null); setReports(null); }}>{t('common.close')}</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
