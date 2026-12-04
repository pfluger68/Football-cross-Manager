import { track } from '../engine/eventsTrack';
import { useEffect, useRef } from 'react';
import { humanClub, now, tickAuctions } from '../engine/career';
import { minIncrement, placeHumanBid, type Auction } from '../engine/market';
import { money, t } from '../i18n';
import { useGame, useGameState } from '../store/game';
import { useTicker } from './hooks';
import { Modal, Ovr, Pos } from './common';
import { overall } from '../engine/player';

/** Avisa aunque la app esté en segundo plano (si el navegador lo permite). */
function notify(title: string, body: string) {
  try {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted' || !document.hidden) return;
    new Notification(title, { body, tag: 'fcm-subasta' });
    navigator.vibrate?.([120, 60, 120]);
  } catch {
    /* sin notificaciones */
  }
}

/** Pide permiso para avisar (se llama al pujar, que es un gesto del usuario). */
export function askNotifyPermission() {
  try {
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') void Notification.requestPermission();
  } catch {
    /* sin notificaciones */
  }
}

const name = (a: Auction) => `${a.player.firstName[0]}. ${a.player.lastName}`;
const mmss = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/**
 * Seguimiento de tus subastas desde cualquier pantalla: la subasta sigue viva (los clubes de la IA
 * pueden pujar), te avisa si te superan, cuando entra en el último minuto y cómo terminó.
 */
export function useAuctionWatch() {
  const seen = useRef(new Map<string, { leader: Auction['leader']; warned: boolean; name: string; playerId: string }>());
  useEffect(() => {
    const id = window.setInterval(() => {
      const st = useGame.getState();
      const g = st.game;
      if (!g) return;
      const mine = g.auctions.filter((a) => a.humanBid && !a.sellerIsHuman);
      const tracked = seen.current;
      if (!mine.length && !tracked.size) return;
      // fuera del mercado, la subasta sigue viva mientras tengas una puja (en el mercado ya se actualiza sola)
      if (st.screen !== 'market' && mine.length && tickAuctions(g)) st.mutate(() => {});
      const t0 = now(g);
      const open = new Set<string>();
      for (const a of useGame.getState().game!.auctions.filter((x) => x.humanBid && !x.sellerIsHuman)) {
        open.add(a.id);
        const prev = tracked.get(a.id);
        const left = a.endsAt - t0;
        if (prev && prev.leader === 'human' && a.leader === 'ai') {
          const msg = t('watch.outbid', { player: name(a), money: money(a.currentBid), time: mmss(left) });
          st.toast(`💥 ${msg}`, 'bad');
          notify(t('watch.title'), msg);
        }
        const warned = prev?.warned ?? false;
        if (!warned && left <= 60_000 && left > 0) {
          const msg = t(a.leader === 'human' ? 'watch.lastMinuteLead' : 'watch.lastMinuteBehind', { player: name(a) });
          st.toast(`⏰ ${msg}`, a.leader === 'human' ? 'info' : 'bad');
          notify(t('watch.title'), msg);
        }
        tracked.set(a.id, { leader: a.leader, warned: warned || left <= 60_000, name: name(a), playerId: a.player.id });
      }
      // terminadas: ¿la ganaste?
      for (const [aid, info] of tracked) {
        if (open.has(aid)) continue;
        tracked.delete(aid);
        const won = humanClub(useGame.getState().game!).playerIds.includes(info.playerId);
        const msg = t(won ? 'watch.won' : 'watch.lost', { player: info.name });
        // si ganaste, aparece el cartel del fichaje (SigningModal); si perdiste, un aviso
        if (!won) st.toast(`❌ ${msg}`, 'bad');
        notify(t('watch.title'), msg);
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, []);
}

/** Barra arriba de todo con tus subastas en curso (pujar sin ir al mercado). */
export function AuctionWatchBar() {
  const g = useGameState();
  const screen = useGame((s) => s.screen);
  const { mutate, toast, go } = useGame.getState();
  useTicker(1000);
  if (screen === 'market') return null;
  const t0 = now(g);
  const club = humanClub(g);
  const mine = g.auctions.filter((a) => a.humanBid && !a.sellerIsHuman && a.endsAt > t0).sort((a, b) => a.endsAt - b.endsAt);
  if (!mine.length) return null;
  return (
    <div className="auction-watch">
      {mine.map((a) => {
        const left = a.endsAt - t0;
        const lead = a.leader === 'human';
        const next = a.currentBid + minIncrement(a.currentBid);
        return (
          <div key={a.id} className={`aw-row ${lead ? 'lead' : 'behind'} ${left < 60_000 ? 'urgent' : ''}`}>
            <span className="aw-time">⏱️ {mmss(left)}</span>
            <b className="ellipsis">{name(a)}</b>
            <span className="tiny">{lead ? t('watch.leading', { money: money(a.currentBid) }) : t('watch.behind', { money: money(a.currentBid) })}</span>
            {!lead && (
              <button
                className="btn sm primary"
                disabled={club.money < next}
                onClick={() => {
                  let err: string | null = null;
                  mutate((s) => {
                    const live = s.auctions.find((x) => x.id === a.id);
                    if (live) err = placeHumanBid(live, next, humanClub(s).money, humanClub(s).playerIds.length, now(s));
                    if (live && !err) track(s, now(s), 'market');
                  });
                  if (err) toast(t(`market.errors.${err}`), 'bad');
                }}
              >
                🔨 {money(next)}
              </button>
            )}
            <button className="btn sm ghost" onClick={() => go('market')}>{t('watch.goMarket')}</button>
          </div>
        );
      })}
    </div>
  );
}

/**
 * ¡Fichaje! Cartel grande cuando ganás una subasta: aparece en cualquier pantalla (después del partido
 * si estabas mirando uno) y también al abrir el juego si la subasta terminó mientras no estabas.
 */
export function SigningModal() {
  const g = useGameState();
  const screen = useGame((s) => s.screen);
  const { mutate, go } = useGame.getState();
  const queue = (g.signings ?? []).filter((x) => g.players[x.playerId]);
  if (!queue.length || screen === 'match') return null;
  const sg = queue[0];
  const p = g.players[sg.playerId];
  const done = (then?: () => void) => {
    mutate((s) => {
      s.signings = (s.signings ?? []).filter((x) => x.playerId !== sg.playerId);
    });
    then?.();
  };
  return (
    <Modal onClose={() => done()}>
      <div className="col center signing" style={{ alignItems: 'center', gap: 10, textAlign: 'center' }}>
        <div style={{ fontSize: 44 }}>🎉</div>
        <h2>{t('signing.title')}</h2>
        <div className="row center" style={{ gap: 10, alignItems: 'center' }}>
          <Pos p={p.position} />
          <b style={{ fontSize: 20 }}>{p.firstName} {p.lastName}</b>
          <Ovr v={overall(p)} />
        </div>
        <div className="small muted">{t('signing.desc', { money: money(sg.price) })}</div>
        {queue.length > 1 && <div className="tiny good">{t('signing.more', { n: queue.length - 1 })}</div>}
        <div className="row wrap" style={{ justifyContent: 'center' }}>
          <button className="btn primary" onClick={() => done(() => go('squad'))}>👥 {t('signing.toSquad')}</button>
          <button className="btn ghost" onClick={() => done()}>{t('signing.ok')}</button>
        </div>
      </div>
    </Modal>
  );
}
