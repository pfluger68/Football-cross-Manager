/**
 * AVISOS DE TU PARTIDO: "tu partido comienza en 10 minutos" y "en 1 minuto" (en pantalla y, si el
 * navegador lo permite, como notificación), y una barra arriba con la cuenta regresiva y el botón
 * para entrar a jugarlo.
 */
import { useEffect } from 'react';
import { clubInfo } from '../engine/clubs';
import { MATCH_REAL_MS, matchAvailability, nextHumanFixture, now } from '../engine/career';
import { t } from '../i18n';
import { useGame, useGameState } from '../store/game';
import { useTicker } from './hooks';
import { askNotifyPermission } from './AuctionWatch';

const MARKS = [1, 10];
const KEY = 'fcm-match-warned';

const mmss = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

function notify(title: string, body: string) {
  try {
    navigator.vibrate?.([200, 80, 200]);
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted' || !document.hidden) return;
    new Notification(title, { body, tag: 'fcm-partido' });
  } catch {
    /* sin notificaciones */
  }
}

/** Revisa cada pocos segundos si falta poco para tu partido. */
export function useMatchAlerts() {
  useEffect(() => {
    const tick = () => {
      const st = useGame.getState();
      const g = st.game;
      if (!g || st.live) return;
      const f = nextHumanFixture(g);
      if (!f || g.scheduleMode !== 'fixed') return;
      const left = f.scheduledAt - now(g);
      if (left <= 0) return;
      // el aviso que corresponde ahora (si entrás a los 30 s, sólo el de 1 minuto)
      const mark = MARKS.find((m) => left <= m * 60_000);
      if (!mark) return;
      let warned: string[] = [];
      try {
        warned = JSON.parse(localStorage.getItem(KEY) ?? '[]');
      } catch {
        /* sin almacenamiento */
      }
      const key = `${f.id}@${mark}`;
      if (warned.includes(key)) return;
      // marca también los avisos más largos (no tiene sentido avisar "10 minutos" después del de 1)
      const keys = MARKS.filter((m) => m >= mark).map((m) => `${f.id}@${m}`);
      try {
        localStorage.setItem(KEY, JSON.stringify([...warned.filter((k) => !keys.includes(k)).slice(-40), ...keys]));
      } catch {
        /* sin almacenamiento */
      }
      const rival = clubInfo(g, f.homeId === g.humanClubId ? f.awayId : f.homeId).name;
      const msg = t(mark === 1 ? 'matchAlert.in1' : 'matchAlert.in10', { rival });
      st.toast(`⚽ ${msg}`, 'info');
      notify(t('matchAlert.title'), msg);
    };
    tick();
    const id = window.setInterval(tick, 5000);
    return () => window.clearInterval(id);
  }, []);
}

/** Barra arriba de todo: cuenta regresiva en los últimos 10 minutos y "¡Ya empezó!" con el botón para jugar. */
export function MatchCountdownBar() {
  const g = useGameState();
  const screen = useGame((s) => s.screen);
  const live = useGame((s) => s.live);
  const startLive = useGame((s) => s.startLive);
  useTicker(1000);
  if (live || screen === 'match' || g.scheduleMode !== 'fixed') return null;
  const f = nextHumanFixture(g);
  if (!f) return null;
  const left = f.scheduledAt - now(g);
  const ready = matchAvailability(g) === 'ready';
  if (left > 10 * 60_000 || (left <= 0 && !ready)) return null;
  const rival = clubInfo(g, f.homeId === g.humanClubId ? f.awayId : f.homeId).name;
  const canAsk = typeof Notification !== 'undefined' && Notification.permission === 'default';
  return (
    <div className={`match-bar ${left <= 60_000 ? 'urgent' : ''} ${left <= 0 ? 'started' : ''}`}>
      <span className="mb-time">{left > 0 ? `⏱️ ${mmss(left)}` : '🔴'}</span>
      <span className="grow small" style={{ minWidth: 0 }}>
        <b className="ellipsis" style={{ display: 'block' }}>{left > 0 ? t('matchAlert.bar', { rival }) : t('matchAlert.started', { rival, minute: Math.min(90, Math.floor((-left / MATCH_REAL_MS) * 90) + 1) })}</b>
        {canAsk && left > 0 && (
          <button className="link-btn tiny muted" onClick={askNotifyPermission}>🔔 {t('matchAlert.allowNotify')}</button>
        )}
      </span>
      {ready && <button className="btn sm primary" onClick={() => startLive()}>▶ {t('agenda.play')}</button>}
    </div>
  );
}
