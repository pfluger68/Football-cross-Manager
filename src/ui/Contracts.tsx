/**
 * Contratos y ofertas en la interfaz: renovación en la ficha del jugador, ofertas de otros clubes
 * por tus jugadores, y ofertar por jugadores de otros clubes de tu liga.
 */
import { askConfirm } from './confirm';
import { useEffect, useRef, useState } from 'react';
import { askingPrice, acceptOffer, maxContractYears, offerForPlayer, offerLeft, offersOf, rejectOffer, renewalDemand, renewContract } from '../engine/contracts';
import { humanClub } from '../engine/career';
import { overall, playerValue } from '../engine/player';
import type { Player } from '../engine/types';
import { duration, money, t } from '../i18n';
import { useGame, useGameState } from '../store/game';
import { Ovr, Pos, Seg } from './common';

/** Contrato de un jugador tuyo: cuánto le queda y la renovación. */
export function ContractBox({ p }: { p: Player }) {
  const g = useGameState();
  const { mutate, toast } = useGame.getState();
  const maxY = maxContractYears(p);
  const [years, setYears] = useState(Math.min(2, maxY));
  const demand = renewalDemand(g, p, Math.min(years, maxY));
  const last = p.contractYears <= 1;
  const renew = (wage: number) => {
    let r = '';
    mutate((s) => {
      r = renewContract(s, p.id, Math.min(years, maxY), wage);
    });
    toast(t(`contracts.result.${r}`, { player: p.lastName, years: Math.min(years, maxY), money: money(wage) }), r === 'accepted' ? 'good' : 'bad');
  };
  return (
    <div className={`card flat contract-box ${last && !p.retiring ? 'warn' : ''}`} style={{ marginTop: 10, padding: 12 }}>
      <div className="row between wrap" style={{ gap: 6 }}>
        <b className="small">📝 {t('contracts.title')}</b>
        <span className={`small ${last ? 'warn' : 'muted'}`}>
          {p.retiring ? `👋 ${t('contracts.retiring')}` : last ? `⚠️ ${t('contracts.lastYear')}` : t('contracts.left', { n: p.contractYears })}
        </span>
      </div>
      {!p.retiring && (
        <>
          <div className="tiny muted" style={{ margin: '6px 0' }}>{last ? t('contracts.lastYearHint') : t('contracts.renewHint')}</div>
          <div className="row wrap" style={{ gap: 8, alignItems: 'center' }}>
            <span className="tiny">{t('contracts.more')}</span>
            <Seg value={Math.min(years, maxY)} onChange={setYears} options={Array.from({ length: maxY }, (_, i) => ({ v: i + 1, label: `${i + 1}` }))} />
            {maxY < 4 && <span className="tiny muted">{t('contracts.ageLimit', { n: maxY })}</span>}
          </div>
          <div className="small" style={{ margin: '8px 0' }}>
            {t('contracts.demand', { money: money(demand), now: money(p.wage) })}
          </div>
          <div className="row wrap" style={{ gap: 6 }}>
            <button className="btn sm primary" onClick={() => renew(demand)}>✍️ {t('contracts.renew', { money: money(demand) })}</button>
            <button className="btn sm" onClick={() => renew(Math.round((demand * 0.9) / 500) * 500)}>🤝 {t('contracts.offerLess', { money: money(Math.round((demand * 0.9) / 500) * 500) })}</button>
          </div>
        </>
      )}
    </div>
  );
}

/** Abre la ficha del jugador en el Plantel (estadísticas, contrato y la oferta). */
export function openInSquad(playerId: string) {
  useGame.setState({ openPlayer: playerId });
  useGame.getState().go('squad');
}

/** Las ofertas por un jugador, dentro de su ficha: decidir ahí mismo. */
export function PlayerOffers({ playerId }: { playerId: string }) {
  const g = useGameState();
  const { mutate, toast } = useGame.getState();
  const list = offersOf(g).filter((o) => o.playerId === playerId);
  const p = g.players[playerId];
  if (!list.length || !p) return null;
  return (
    <div className="card flat offers-card" style={{ marginTop: 10, padding: 12, borderColor: 'var(--accent3)' }}>
      <b className="small">💼 {t('contracts.offersFor')}</b>
      {list.map((o) => (
        <div key={o.id} style={{ marginTop: 8 }}>
          <div className="small">{t('contracts.offerText', { club: o.clubName, money: money(o.fee) })} <span className="tiny muted">({t('contracts.valueRef', { money: money(playerValue(p)) })} · ⏱️ {duration(offerLeft(g, o))})</span></div>
          <div className="row wrap" style={{ gap: 6, marginTop: 6 }}>
            <button className="btn sm primary" onClick={() => askConfirm({ title: t('confirm.sellTitle', { player: `${p.firstName} ${p.lastName}` }), text: t('confirm.sellText', { club: o.clubName, money: money(o.fee) }), ok: t('confirm.sellOk', { money: money(o.fee) }), onOk: () => { mutate((s) => acceptOffer(s, o.id)); toast(t('contracts.sold', { player: p.lastName, money: money(o.fee) }), 'good'); } })}>✅ {t('contracts.authorize')}</button>
            <button className="btn sm ghost" onClick={() => mutate((s) => rejectOffer(s, o.id))}>{t('contracts.reject')}</button>
          </div>
        </div>
      ))}
    </div>
  );
}

/** Ofertas de otros clubes por tus jugadores (permiso para negociar). */
export function OffersCard() {
  const g = useGameState();
  const { mutate, toast } = useGame.getState();
  const list = offersOf(g);
  if (!list.length) return null;
  return (
    <div className="card offers-card" data-tour="offers">
      <div className="card-title">
        <h3>💼 {t('contracts.offersTitle')}</h3>
        <span className="chip">{list.length}</span>
      </div>
      <div className="tiny muted" style={{ marginBottom: 8 }}>{t('contracts.offersHint')}</div>
      <div className="col" style={{ gap: 8 }}>
        {list.map((o) => {
          const p = g.players[o.playerId];
          if (!p) return null;
          const value = playerValue(p);
          return (
            <div key={o.id} className="card flat" style={{ padding: 10 }}>
              <div className="row between wrap" style={{ gap: 6 }}>
                <span className="row link-player" style={{ gap: 6 }} onClick={() => openInSquad(p.id)} role="button">
                  <Pos p={p.position} />
                  <b className="small">{p.firstName[0]}. {p.lastName} ›</b>
                  <Ovr v={overall(p)} />
                  {p.contractYears <= 1 && <span className="tiny warn">{t('contracts.lastYearShort')}</span>}
                </span>
                <span className="tiny muted">⏱️ {duration(offerLeft(g, o))}</span>
              </div>
              <div className="small" style={{ margin: '6px 0' }}>
                {t('contracts.offerText', { club: o.clubName, money: money(o.fee) })} <span className="tiny muted">({t('contracts.valueRef', { money: money(value) })})</span>
              </div>
              <div className="row wrap" style={{ gap: 6 }}>
                <button className="btn sm primary" onClick={() => askConfirm({ title: t('confirm.sellTitle', { player: `${p.firstName} ${p.lastName}` }), text: t('confirm.sellText', { club: o.clubName, money: money(o.fee) }), ok: t('confirm.sellOk', { money: money(o.fee) }), onOk: () => { mutate((s) => acceptOffer(s, o.id)); toast(t('contracts.sold', { player: p.lastName, money: money(o.fee) }), 'good'); } })}>✅ {t('contracts.authorize')}</button>
                <button className="btn sm ghost" onClick={() => mutate((s) => rejectOffer(s, o.id))}>{t('contracts.reject')}</button>
                <button className="btn sm" onClick={() => openInSquad(p.id)}>👤 {t('contracts.seePlayer')}</button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Avisa cuando llega una oferta nueva por uno de tus jugadores. */
export function useOfferAlerts() {
  const seen = useRef<Set<string> | null>(null);
  useEffect(() => {
    const id = window.setInterval(() => {
      const st = useGame.getState();
      if (!st.game || st.screen === 'match') return;
      const list = offersOf(st.game);
      if (!seen.current) {
        seen.current = new Set(list.map((o) => o.id));
        return;
      }
      for (const o of list) {
        if (seen.current.has(o.id)) continue;
        seen.current.add(o.id);
        const p = st.game.players[o.playerId];
        if (p) st.toast(`💼 ${t('contracts.newOffer', { club: o.clubName, player: p.lastName, money: money(o.fee) })}`, 'info');
      }
    }, 4000);
    return () => window.clearInterval(id);
  }, []);
}

/** Ofertar por un jugador de otro club de tu liga. */
export function BuyBox({ clubId, p }: { clubId: string; p: Player }) {
  const g = useGameState();
  const { mutate, toast } = useGame.getState();
  const ask = askingPrice(g, clubId, p);
  const money0 = humanClub(g).money;
  const [fee, setFee] = useState(ask);
  const send = () => {
    let r = '';
    mutate((s) => {
      r = offerForPlayer(s, clubId, p.id, fee);
    });
    toast(t(`contracts.buy.${r}`, { player: p.lastName, money: money(fee) }), r === 'accepted' ? 'good' : 'bad');
  };
  const opts = [Math.round((ask * 0.85) / 5000) * 5000, ask, Math.round((ask * 1.1) / 5000) * 5000];
  return (
    <div className="card flat" style={{ padding: 10, marginTop: 6 }}>
      <div className="small">{t('contracts.asking', { money: money(ask) })} · <span className="muted">{t('contracts.contractLeft', { n: p.contractYears })}</span></div>
      <div className="row wrap" style={{ gap: 6, margin: '8px 0' }}>
        {opts.map((v) => (
          <button key={v} className={`btn sm ${fee === v ? 'accent' : ''}`} onClick={() => setFee(v)}>{money(v)}</button>
        ))}
      </div>
      <button className="btn sm primary" disabled={money0 < fee} onClick={send}>💼 {t('contracts.makeOffer', { money: money(fee) })}</button>
      {money0 < fee && <div className="tiny bad" style={{ marginTop: 4 }}>{t('contracts.buy.noMoney')}</div>}
    </div>
  );
}
