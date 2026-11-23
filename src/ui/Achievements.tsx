import { useState } from 'react';
import { ACHIEVEMENTS, progress } from '../engine/achievements';
import { t } from '../i18n';
import { useGameState } from '../store/game';
import { Bar, Help, Modal } from './common';

/** Insignias: desbloqueadas a color; bloqueadas en gris con su barra de progreso. */
/**
 * Logros en el Club: una tarjeta chica (cuántos, avance y los últimos ganados) que abre
 * la lista completa en una ventana (así no tapa las instalaciones y los recursos).
 */
export function AchievementsCard() {
  const g = useGameState();
  const [open, setOpen] = useState(false);
  const got = g.achievements ?? {};
  const n = Object.keys(got).length;
  const last = ACHIEVEMENTS.filter((a) => got[a.id]).sort((a, b) => got[b.id] - got[a.id]).slice(0, 5);
  return (
    <div className="card" data-tour="achievements">
      <div className="card-title">
        <div className="row" style={{ gap: 8 }}><h3>🏅 {t('achievements.title')}</h3><Help title={t('achievements.title')}><div>{t('achievements.hint')}</div></Help></div>
        <span className="chip">{n} / {ACHIEVEMENTS.length}</span>
      </div>
      <Bar v={n} max={ACHIEVEMENTS.length} color="var(--accent2)" />
      <div className="row between wrap" style={{ marginTop: 10, gap: 8 }}>
        <div className="row" style={{ gap: 6, fontSize: '1.5rem' }} title={t('achievements.latest')}>
          {last.length ? last.map((a) => <span key={a.id} title={t(`achievements.list.${a.id}.name`)}>{a.icon}</span>) : <span className="tiny muted">{t('achievements.none')}</span>}
        </div>
        <button className="btn sm accent" onClick={() => setOpen(true)}>🏅 {t('achievements.seeAll')} →</button>
      </div>
      {open && (
        <Modal onClose={() => setOpen(false)}>
          <div className="card-title">
            <h2>🏅 {t('achievements.title')} <span className="chip">{n} / {ACHIEVEMENTS.length}</span></h2>
            <button className="btn sm" onClick={() => setOpen(false)} aria-label={t('common.close')}>✕</button>
          </div>
          <AchievementsGrid />
        </Modal>
      )}
    </div>
  );
}

/** Todos los logros, primero los ganados, con su avance. */
function AchievementsGrid() {
  const g = useGameState();
  const p = progress(g);
  const got = g.achievements ?? {};
  const sorted = [...ACHIEVEMENTS].sort((a, b) => Number(!!got[b.id]) - Number(!!got[a.id]));
  return (
    <div>
      <div className="badges">
        {sorted.map((a) => {
          const [v, goal] = a.check(g, p);
          const done = !!got[a.id];
          return (
            <div key={a.id} className={`badge ${a.tier} ${done ? 'done' : ''}`} title={t(`achievements.list.${a.id}.desc`)}>
              <div className="badge-ico">{a.icon}</div>
              <b className="small">{t(`achievements.list.${a.id}.name`)}</b>
              <span className="tiny muted">{t(`achievements.list.${a.id}.desc`)}</span>
              {!done && (
                <div style={{ width: '100%' }}>
                  <Bar v={Math.min(v, goal)} max={goal} color="var(--accent2)" />
                  <span className="tiny muted">{Math.min(v, goal).toLocaleString()} / {goal.toLocaleString()}</span>
                </div>
              )}
              {done && <span className="tiny good">✔ {new Date(got[a.id]).toLocaleDateString(g.lang)}</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
