import { track } from '../engine/eventsTrack';
import { SellHint } from './PlayerModal';
import { useEffect, useState } from 'react';
import { humanClub, now, signPlayer, tickAuctions } from '../engine/career';
import { freeReason, minIncrement, offerContract, placeHumanBid, type Auction, type FreeAgent } from '../engine/market';
import { overall, positionLine, type PosLine, playerValue } from '../engine/player';
import type { Player } from '../engine/types';
import { Rng } from '../engine/rng';
import { duration, money, t } from '../i18n';
import { useGame, useGameState } from '../store/game';
import { Nat, Ovr, Pos, Rarity, Seg, Stars, Tabs, Help } from './common';
import { useTicker } from './hooks';
import { PlayerCardModal } from './PlayerCardModal';
import { askNotifyPermission } from './AuctionWatch';

type Tab = 'auctions' | 'free' | 'sell';

export function Market() {
  const g = useGameState();
  const [tab, setTab] = useState<Tab>('auctions');
  const [view, setView] = useState<string | null>(null);
  // filtro por línea (arqueros, defensores, mediocampistas, delanteros)
  const [line, setLine] = useState<'all' | PosLine>('all');
  const fits = (p: { position: Auction['player']['position'] }) => line === 'all' || positionLine(p.position) === line;
  useTicker(1000);

  useEffect(() => {
    const id = window.setInterval(() => {
      const st = useGame.getState();
      if (st.game && tickAuctions(st.game)) st.mutate(() => {});
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const buying = g.auctions.filter((a) => !a.sellerIsHuman && fits(a.player)).sort((a, b) => a.endsAt - b.endsAt);
  const lineFilter = (
    <Seg
      value={line}
      onChange={setLine}
      options={[
        { v: 'all' as const, label: t('market.lines.all') },
        { v: 'GK' as const, label: t('market.lines.GK') },
        { v: 'DEF' as const, label: t('market.lines.DEF') },
        { v: 'MID' as const, label: t('market.lines.MID') },
        { v: 'ATT' as const, label: t('market.lines.ATT') },
      ]}
    />
  );
  const selling = g.auctions.filter((a) => a.sellerIsHuman);
  // la ficha queda abierta aunque la lista cambie (aparecen y terminan subastas)
  const [kept, setKept] = useState<Player | null>(null);
  const liveView = view ? [...g.auctions.map((a) => a.player), ...g.freeAgents.map((f) => f.player)].find((p) => p.id === view) : null;
  const viewed = liveView ?? (view && kept?.id === view ? kept : null);
  const viewedAuction = view ? g.auctions.find((a) => a.player.id === view && !a.sellerIsHuman) : undefined;
  const openView = (p: Player) => {
    setKept(p);
    setView(p.id);
  };

  return (
    <div>
      <div className="row between section wrap">
        <h1>{t('market.title')}</h1>
        <Help title={t('market.title')}>
          <div>{t('market.refreshNote')}</div>
          <div>⏱️ {t('market.antiSnipe')}</div>
        </Help>
      </div>
      <div data-tour="market-tabs">
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { v: 'auctions', label: `🔨 ${t('market.auctions')}` },
          { v: 'free', label: `📝 ${t('market.freeAgents')}` },
          { v: 'sell', label: `🏷️ ${t('market.sell')}` },
        ]}
      />
      </div>
      {tab === 'auctions' && (
        <>
          <div className="row wrap between section" style={{ gap: 8 }}>
            {lineFilter}
          </div>
          {buying.length === 0 && <div className="card muted small">{t('market.noneOfLine')}</div>}
          <div className="grid2">
            {buying.map((a) => (
              <AuctionCard key={a.id} a={a} onView={() => openView(a.player)} />
            ))}
          </div>
        </>
      )}
      {tab === 'free' && (
        <div className="grid2">
          <div style={{ gridColumn: '1 / -1' }}>{lineFilter}</div>
          {g.freeAgents.filter((fa) => fits(fa.player)).map((fa) => (
            <FreeAgentCard key={fa.player.id} fa={fa} onView={() => openView(fa.player)} />
          ))}
        </div>
      )}
      {tab === 'sell' && (
        <div className="col">
          <div className="muted small">{t('market.sellInfo')}</div>
          <h3>{t('market.yourListings')}</h3>
          <div className="grid2">
            {selling.map((a) => (
              <div key={a.id} className="col" style={{ gap: 4 }}>
                <AuctionCard a={a} onView={() => openView(a.player)} />
                {a.bids === 0 && <SellHint price={a.startPrice} value={playerValue(a.player)} />}
              </div>
            ))}
          </div>
        </div>
      )}
      {viewed && (
        <PlayerCardModal p={viewed} onClose={() => setView(null)}>
          {viewedAuction ? (
            <AuctionCard a={viewedAuction} inModal />
          ) : view && kept && !liveView ? (
            <div className="card flat small">
              {humanClub(g).playerIds.includes(view) ? `✅ ${t('watch.won', { player: kept.lastName })}` : `⏱️ ${t('market.auctionOver')}`}
            </div>
          ) : null}
        </PlayerCardModal>
      )}
    </div>
  );
}

function PlayerHead({ p, onView }: { p: Auction['player']; onView?: () => void }) {
  const ovr = overall(p);
  return (
    <div className="row" style={{ cursor: onView ? 'pointer' : undefined }} onClick={onView}>
      <Ovr v={ovr} />
      <div className="grow" style={{ minWidth: 0 }}>
        <div className="row" style={{ gap: 6 }}>
          <Nat code={p.nationality} /> <b className="ellipsis">{p.firstName} {p.lastName}</b>
          <Rarity p={p} />
        </div>
        <div className="row small muted" style={{ gap: 6 }}>
          <Pos p={p.position} />
          <span>{t('common.age')} {p.age}</span>
          <Stars ovr={ovr} />
          {p.age <= 21 && p.potential - ovr >= 8 && <span className="chip good" style={{ padding: '0 6px' }}>📈 {t('market.prospect')}</span>}
        </div>
      </div>
    </div>
  );
}

function AuctionCard({ a, onView, inModal }: { a: Auction; onView?: () => void; inModal?: boolean }) {
  const g = useGameState();
  const { mutate, toast } = useGame.getState();
  const club = humanClub(g);
  const remaining = a.endsAt - now(g);
  const next = a.currentBid === 0 ? a.startPrice : a.currentBid + minIncrement(a.currentBid);
  const leading = a.leader === 'human';

  return (
    <div className="card" data-tour="auction" style={{ borderColor: leading ? 'var(--good)' : undefined }}>
      {!inModal && <PlayerHead p={a.player} onView={onView} />}
      <div className="row between" style={{ marginTop: inModal ? 0 : 12 }}>
        <div>
          <div className="tiny muted">{a.currentBid ? t('market.currentBid') : t('market.startPrice')}</div>
          <div className="display" style={{ fontSize: '1.5rem', color: 'var(--accent3)' }}>{money(a.currentBid || a.startPrice)}</div>
          <div className={`tiny ${leading ? 'good' : 'muted'}`}>
            {leading ? t('market.youLead') : a.leader === 'ai' ? t('market.leader', { name: a.leaderName ?? '?' }) : t('market.noBids')}
          </div>
        </div>
        <div className="col" style={{ alignItems: 'flex-end', gap: 6 }}>
          <span className={`chip ${remaining < 30_000 ? 'bad' : ''}`}>⏱️ {remaining > 0 ? duration(remaining) : t('market.ended')}</span>
          {!a.sellerIsHuman && (
            <button
              className="btn primary sm"
              disabled={leading || remaining <= 0 || club.money < next}
              onClick={() => {
                let err: string | null = null;
                askNotifyPermission();
                mutate((s) => {
                  const live = s.auctions.find((x) => x.id === a.id)!;
                  err = placeHumanBid(live, next, humanClub(s).money, humanClub(s).playerIds.length, now(s));
                  if (!err) track(s, now(s), 'market');
                });
                if (err) toast(t(`market.errors.${err}`), 'bad');
              }}
            >
              🔨 {t('market.bid', { money: money(next) })}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function FreeAgentCard({ fa, onView }: { fa: FreeAgent; onView: () => void }) {
  const g = useGameState();
  const { mutate, toast } = useGame.getState();
  // texto libre mientras escribe (se puede borrar todo); el número real se valida al ofertar
  const [text, setText] = useState(String(fa.askingWage));
  const offer = Math.max(500, Math.round(Number(text.replace(/\D/g, '')) || 0));
  const step = (d: number) => setText(String(Math.max(500, offer + d)));

  return (
    <div className="card">
      <PlayerHead p={fa.player} onView={onView} />
      <div className="tiny muted" style={{ marginTop: 6, fontStyle: 'italic' }}>💬 {t(`freeWhy.${freeReason(fa.player)}`, { name: fa.player.lastName })}</div>
      <div className="row between small" style={{ marginTop: 10 }}>
        <span>{t('market.askingWage', { money: money(fa.askingWage) })}</span>
        <span className="muted">{t('market.attempts', { n: fa.attemptsLeft })}</span>
      </div>
      <div className="row" style={{ marginTop: 8 }}>
        <button className="btn sm" onClick={() => step(-500)} aria-label="-500">−</button>
        <input
          type="text"
          inputMode="numeric"
          value={text}
          onChange={(e) => setText(e.target.value.replace(/\D/g, ''))}
          onBlur={() => setText(String(offer))}
          aria-label={t('market.yourOffer')}
          style={{ minWidth: 0, flex: 1, textAlign: 'center' }}
        />
        <button className="btn sm" onClick={() => step(500)} aria-label="+500">+</button>
        <button
          className="btn accent"
          disabled={fa.attemptsLeft <= 0}
          onClick={() => {
            let res = '';
            mutate((s) => {
              const live = s.freeAgents.find((x) => x.player.id === fa.player.id);
              if (!live) return;
              const rng = new Rng(s.rngState ^ Date.now());
              res = offerContract(rng, live, offer, s.leagueLevel);
              s.rngState = rng.getState();
              track(s, now(s), 'market');
              if (res === 'accepted') {
                signPlayer(s, live.player);
                s.freeAgents = s.freeAgents.filter((x) => x !== live);
              } else if (res === 'walkedAway') {
                s.freeAgents = s.freeAgents.filter((x) => x !== live);
              }
            });
            if (res === 'accepted') toast(t('market.accepted', { player: `${fa.player.firstName} ${fa.player.lastName}` }), 'good');
            else if (res === 'rejected') toast(t('market.rejected'), 'bad');
            else if (res === 'walkedAway') toast(t('market.walkedAway'), 'bad');
          }}
        >
          {t('market.offer')}
        </button>
      </div>
      <div className="tiny muted" style={{ marginTop: 4 }}>{t('market.yourOffer')}: <b>{money(offer)}</b></div>
      {g.clubs[g.humanClubId].playerIds.length >= 32 && <div className="tiny bad">{t('market.errors.squadFull')}</div>}
    </div>
  );
}
