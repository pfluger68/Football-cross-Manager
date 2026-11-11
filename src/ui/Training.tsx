import { useState } from 'react';
import { humanClub, squadOf, trainSquad } from '../engine/career';
import { overall, POSITION_ORDER } from '../engine/player';
import { DRILLS } from '../engine/training';
import type { TrainingGain } from '../engine/training';
import { t } from '../i18n';
import { useGame, useGameState } from '../store/game';
import { Bar, Pos, StatusIcons } from './common';

const DRILL_ICON: Record<string, string> = {
  attack: '🎯', passing: '🎯', defense: '🛡️', positional: '🧠', physical: '🏃', goalkeeping: '🧤', recovery: '🧘',
};

export function Training() {
  const g = useGameState();
  const { mutate, toast } = useGame.getState();
  const club = humanClub(g);
  const squad = squadOf(g, club.id).sort((a, b) => POSITION_ORDER.indexOf(a.position) - POSITION_ORDER.indexOf(b.position));
  const [selected, setSelected] = useState<Set<string>>(() => new Set(squad.filter((p) => p.injuryDays <= 0 && p.condition >= 60).map((p) => p.id)));
  const [drill, setDrill] = useState('attack');
  const [gains, setGains] = useState<TrainingGain[] | null>(null);

  const toggle = (id: string) => {
    const n = new Set(selected);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    setSelected(n);
  };

  const run = () => {
    let res: TrainingGain[] = [];
    const before = new Map(squad.map((p) => [p.id, p.condition]));
    mutate((s) => {
      res = trainSquad(s, drill, [...selected]);
    });
    setGains(res);
    const skipped = [...selected].filter((id) => g.players[id] && before.get(id) === g.players[id].condition && drill !== 'recovery');
    if (skipped.length) toast(t('training.tooTired'), 'bad');
  };

  return (
    <div>
      <div className="section">
        <h1>{t('training.title')}</h1>
        <div className="muted small">{t('training.desc')}</div>
      </div>
      <div className="grid3 section" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))' }}>
        {DRILLS.map((d) => (
          <button
            key={d.id}
            className="card flat"
            style={{ cursor: 'pointer', textAlign: 'left', padding: 12, outline: drill === d.id ? '2px solid var(--accent)' : 'none' }}
            onClick={() => setDrill(d.id)}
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

      <div className="card section">
        <div className="row between wrap" style={{ marginBottom: 10 }}>
          <div className="row wrap">
            <button className="btn sm" onClick={() => setSelected(new Set(squad.filter((p) => p.injuryDays <= 0).map((p) => p.id)))}>{t('training.selectAll')}</button>
            <button className="btn sm" onClick={() => setSelected(new Set())}>{t('training.selectNone')}</button>
            <button className="btn sm" onClick={() => setSelected(new Set(squad.filter((p) => p.injuryDays <= 0 && p.condition >= 75).map((p) => p.id)))}>{t('training.selectFit')}</button>
          </div>
          <button className="btn primary" disabled={!selected.size} onClick={run}>
            {DRILL_ICON[drill]} {t('training.train')} ({selected.size})
          </button>
        </div>
        <div className="grid2" style={{ gap: 4, gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))' }}>
          {squad.map((p) => (
            <label key={p.id} className={`list-player ${selected.has(p.id) ? 'sel' : ''}`} style={{ opacity: p.injuryDays > 0 ? 0.45 : 1 }}>
              <input type="checkbox" checked={selected.has(p.id)} disabled={p.injuryDays > 0} onChange={() => toggle(p.id)} />
              <Pos p={p.position} />
              <span className="grow ellipsis small" style={{ fontWeight: 600 }}>
                {p.firstName[0]}. {p.lastName} <span className="muted">{overall(p)}</span> <StatusIcons p={p} />
              </span>
              <div style={{ width: 70 }}>
                <Bar v={p.condition} />
              </div>
              <span className="tiny" style={{ width: 26, textAlign: 'right' }}>{Math.round(p.condition)}</span>
            </label>
          ))}
        </div>
      </div>

      {gains && (
        <div className="card">
          <h3 style={{ marginBottom: 8 }}>{t('training.results')}</h3>
          {gains.length === 0 && <div className="muted small">{t('training.noGains')}</div>}
          <div className="col" style={{ gap: 4 }}>
            {gains.map((x, i) => {
              const p = g.players[x.playerId];
              return (
                <div key={i} className="small good">
                  ⬆ {t('training.gain', { player: p ? `${p.firstName[0]}. ${p.lastName}` : '?', skill: t(`skills.${x.skill}`), value: x.newValue })}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
