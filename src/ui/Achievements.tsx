import { ACHIEVEMENTS, progress } from '../engine/achievements';
import { t } from '../i18n';
import { useGameState } from '../store/game';
import { Bar, Help } from './common';

/** Insignias: desbloqueadas a color; bloqueadas en gris con su barra de progreso. */
export function AchievementsCard() {
  const g = useGameState();
  const p = progress(g);
  const got = g.achievements ?? {};
  const n = Object.keys(got).length;
  const sorted = [...ACHIEVEMENTS].sort((a, b) => Number(!!got[b.id]) - Number(!!got[a.id]));
  return (
    <div className="card">
      <div className="card-title">
        <div className="row" style={{ gap: 8 }}><h3>🏅 {t('achievements.title')}</h3><Help title={t('achievements.title')}><div>{t('achievements.hint')}</div></Help></div>
        <span className="chip">{n} / {ACHIEVEMENTS.length}</span>
      </div>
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
