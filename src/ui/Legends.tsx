/**
 * DESPEDIDAS Y LEYENDAS: cuando un jugador se retira en tu club, aparece su despedida con lo que
 * hizo y elegís su homenaje: un rol en el club la temporada siguiente. Quedan en "Leyendas del club".
 */
import { useState } from 'react';
import { activeRole, chooseLegendRole, type Legend, type LegendRole } from '../engine/contracts';
import { humanClub } from '../engine/career';
import { crestOf } from '../engine/design';
import { t } from '../i18n';
import { useGame, useGameState } from '../store/game';
import { Modal, Nat, Pos } from './common';
import { CrestSvg } from './design';

const ROLES: { role: LegendRole; icon: string }[] = [
  { role: 'coach', icon: '🧑‍🏫' },
  { role: 'youth', icon: '🌱' },
  { role: 'ambassador', icon: '🎤' },
];

function LegendStats({ l }: { l: Legend }) {
  return (
    <div className="legend-stats">
      <div><b>{l.seasons}</b><span>{t('legends.seasons')}</span></div>
      <div><b>{l.apps}</b><span>{t('legends.apps')}</span></div>
      <div><b>{l.goals}</b><span>{t('legends.goals')}</span></div>
      <div><b>{l.assists}</b><span>{t('legends.assists')}</span></div>
    </div>
  );
}

/** La despedida: aparece al terminar la temporada por cada jugador que se retiró. */
export function FarewellModal() {
  const g = useGameState();
  const screen = useGame((s) => s.screen);
  const { mutate } = useGame.getState();
  const [role, setRole] = useState<LegendRole>('coach');
  const id = g.farewells?.[0];
  const l = id ? g.legends?.find((x) => x.id === id) : undefined;
  if (!l || screen === 'match') return null;
  const club = humanClub(g);
  return (
    <Modal onClose={() => {}}>
      <div className="col center farewell" style={{ alignItems: 'center', gap: 10, textAlign: 'center' }}>
        <CrestSvg d={crestOf(club)} size={50} />
        <div className="tiny muted">{t('legends.farewellTitle')}</div>
        <h2>👋 {t('legends.thanks', { name: l.name })}</h2>
        <div className="row center small" style={{ gap: 8 }}>
          <span className="shirt-num">{l.shirt}</span> <Pos p={l.position} /> <Nat code={l.nationality} /> <span className="muted">{t('legends.age', { n: l.age })}</span>
        </div>
        <LegendStats l={l} />
        <div className="small">{t('legends.choose')}</div>
        <div className="col" style={{ gap: 6, width: '100%' }}>
          {ROLES.map((r) => (
            <button key={r.role} className={`legend-role ${role === r.role ? 'on' : ''}`} onClick={() => setRole(r.role)}>
              <span style={{ fontSize: '1.5rem' }}>{r.icon}</span>
              <span style={{ textAlign: 'left' }}>
                <b className="small">{t(`legends.roles.${r.role}.name`)}</b>
                <span className="tiny muted" style={{ display: 'block' }}>{t(`legends.roles.${r.role}.desc`)}</span>
              </span>
            </button>
          ))}
        </div>
        <button className="btn primary" onClick={() => mutate((s) => chooseLegendRole(s, l.id, role))}>🏛️ {t('legends.confirm')}</button>
      </div>
    </Modal>
  );
}

/** Leyendas del club (en Club). */
export function LegendsCard() {
  const g = useGameState();
  const list = [...(g.legends ?? [])].reverse();
  if (!list.length) return null;
  return (
    <div className="card">
      <div className="card-title">
        <h3>🏛️ {t('legends.title')}</h3>
        <span className="chip">{list.length}</span>
      </div>
      <div className="col" style={{ gap: 8 }}>
        {list.map((l) => {
          const active = l.role && activeRole(g, l.role)?.id === l.id;
          return (
            <div key={l.id} className="card flat" style={{ padding: 10 }}>
              <div className="row between wrap" style={{ gap: 6 }}>
                <span className="row" style={{ gap: 6 }}>
                  <span className="shirt-num">{l.shirt}</span>
                  <b className="small">{l.name}</b>
                  <Pos p={l.position} />
                </span>
                <span className="tiny muted">{t('legends.retiredIn', { n: l.season })}</span>
              </div>
              <LegendStats l={l} />
              {l.role && (
                <div className={`tiny ${active ? 'good' : 'muted'}`}>
                  {ROLES.find((r) => r.role === l.role)?.icon} {t(`legends.roles.${l.role}.name`)}{active ? ` · ${t('legends.activeNow')}` : ''}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
