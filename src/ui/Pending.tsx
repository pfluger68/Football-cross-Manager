/**
 * Pendientes en Inicio y el recordatorio antes de cada partido oficial:
 * para no perderse la chance de tener al equipo al máximo.
 */
import { useEffect, useState } from 'react';
import { nextHumanFixture, now } from '../engine/career';
import { pendingTasks } from '../engine/pending';
import { duration, t } from '../i18n';
import { useGame, useGameState } from '../store/game';
import { openInSquad } from './Contracts';

export function PendingCard() {
  const g = useGameState();
  const go = useGame((s) => s.go);
  const list = pendingTasks(g);
  const [all, setAll] = useState(false);
  // lleva a la pantalla y a la parte exacta (y la ilumina un momento)
  const goTo = (screen: Parameters<typeof go>[0], anchor?: string) => {
    if (useGame.getState().screen !== screen) go(screen);
    if (!anchor) return;
    let tries = 0;
    const find = () => {
      const el = document.querySelector<HTMLElement>(`[data-tour="${anchor}"]`);
      if (!el) {
        if (tries++ < 15) window.setTimeout(find, 100);
        return;
      }
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.classList.remove('flash');
      void el.offsetWidth;
      el.classList.add('flash');
      window.setTimeout(() => el.classList.remove('flash'), 1800);
    };
    window.setTimeout(find, 80);
  };
  if (!list.length) return null;
  return (
    <div className="card pending-card" data-tour="pending">
      <div className="card-title">
        <h3>📋 {t('pending.title')}</h3>
        <span className="chip">{list.length}</span>
      </div>
      <div className="col" style={{ gap: 6 }}>
        {(all ? list : [...list].sort((a, b) => Number(!!b.important) - Number(!!a.important)).slice(0, 3)).map((p) => (
          <button key={p.id} className={`pending-row ${p.important ? 'imp' : ''}`} onClick={() => (p.player ? openInSquad(p.player) : goTo(p.screen, p.anchor))}>
            <span className="pending-ico">{p.icon}</span>
            <span className="grow small" style={{ textAlign: 'left' }}>{t(p.text, p.params)}</span>
            <span className="tiny muted">{t('pending.go')} →</span>
          </button>
        ))}
        {list.length > 3 && (
          <button className="btn sm ghost" onClick={() => setAll(!all)}>
            {all ? t('pending.less') : t('pending.all', { n: list.length })}
          </button>
        )}
      </div>
    </div>
  );
}

function notify(body: string) {
  try {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted' || !document.hidden) return;
    new Notification(t('pending.title'), { body, tag: 'fcm-pendientes' });
  } catch {
    /* sin notificaciones */
  }
}

const WARN_KEY = 'fcm-pending-warned';

/** Recordatorio: al abrir el juego y una hora y 15 minutos antes de cada partido oficial. */
export function usePendingReminder() {
  useEffect(() => {
    let opened = false;
    const tick = () => {
      const st = useGame.getState();
      const g = st.game;
      // no molesta durante un partido ni durante el recorrido guiado
      if (!g || st.screen === 'match' || st.tour !== null) return;
      const imp = pendingTasks(g).filter((p) => p.important);
      const f = nextHumanFixture(g);
      const left = f ? f.scheduledAt - now(g) : Infinity;
      if (!opened) {
        opened = true;
        if (imp.length && left > 60 * 60_000) {
          st.toast(`📋 ${t('pending.onOpen', { n: imp.length })}`, 'info');
          return;
        }
      }
      if (!f || !imp.length) return;
      for (const mark of [60, 15]) {
        if (left > 0 && left <= mark * 60_000) {
          const key = `${f.id}@${mark}`;
          let warned: string[] = [];
          try {
            warned = JSON.parse(localStorage.getItem(WARN_KEY) ?? '[]');
          } catch {
            /* sin almacenamiento */
          }
          if (warned.includes(key)) continue;
          try {
            localStorage.setItem(WARN_KEY, JSON.stringify([...warned.slice(-30), key]));
          } catch {
            /* sin almacenamiento */
          }
          const msg = t('pending.beforeMatch', { time: duration(left), list: imp.map((p) => t(`pending.short.${p.id}`)).join(', ') });
          st.toast(`⏰ ${msg}`, 'info');
          notify(msg);
          break;
        }
      }
    };
    const first = window.setTimeout(tick, 2500);
    const id = window.setInterval(tick, 20_000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, []);
}
