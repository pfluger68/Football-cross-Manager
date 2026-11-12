import { useState } from 'react';
import { humanClub, squadOf, trainSquad } from '../engine/career';
import { overall, positionLine, POSITION_ORDER } from '../engine/player';
import type { Player } from '../engine/types';
import { DRILLS } from '../engine/training';
import type { TrainingGain } from '../engine/training';
import { t } from '../i18n';
import { useGame, useGameState } from '../store/game';
import { Bar, Pos, StatusIcons } from './common';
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
  };
  const toggleLine = (line: Line) => {
    const ids = squad.filter((p) => lineOf(p) === line && p.injuryDays <= 0).map((p) => p.id);
    const allIn = ids.every((id) => selected.has(id));
    const n = new Set(selected);
    ids.forEach((id) => (allIn ? n.delete(id) : n.add(id)));
    setSelected(n);
  };
  const [gains, setGains] = useState<TrainingGain[] | null>(null);

  const toggle = (id: string) => {
    const n = new Set(selected);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    setSelected(n);
  };

  const currentDrill = DRILLS.find((d) => d.id === drill)!;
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
        <div style={{ marginTop: 8 }}><RecoveryInfo /></div>
      </div>
      <div className="grid3 section" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))' }}>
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

      <div className="card section">
        <div className="row between wrap" style={{ marginBottom: 10 }}>
          <div className="col" style={{ gap: 8 }}>
            <div className="row wrap">
              <button className="btn sm accent" onClick={() => setSelected(new Set(rec))}>⭐ {t('training.recommended', { n: rec.length })}</button>
              <button className="btn sm" onClick={() => setSelected(new Set())}>{t('training.selectNone')}</button>
              <button className="btn sm" onClick={() => setSelected(new Set(squad.filter((p) => p.injuryDays <= 0).map((p) => p.id)))}>{t('training.selectAll')}</button>
            </div>
            <div className="row wrap">
              <span className="tiny muted">{t('training.byLine')}:</span>
              {(['GK', 'DEF', 'MID', 'ATT'] as Line[]).map((l) => (
                <button key={l} className="btn sm ghost" onClick={() => toggleLine(l)}>{t(`training.lines.${l}`)}</button>
              ))}
            </div>
            <div className="tiny muted">💡 {t(`training.tips.${drill}`)}</div>
          </div>
          <button className="btn primary" disabled={!selected.size} onClick={run}>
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
                </span>
                {currentDrill.skills.length > 0 && (
                  <span className="tiny muted ellipsis">{currentDrill.skills.map((sk) => `${t(`skills.${sk}`)} ${p.skills[sk]}`).join(' · ')}</span>
                )}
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
