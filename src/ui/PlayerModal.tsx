import { askConfirm } from './confirm';
import { ContractBox, PlayerOffers } from './Contracts';
import { useState } from 'react';
import { applyItem, fullRecoveryIn, MAX_RESTS_PER_DAY, restsLeft, restsUsedToday, humanClub, listForSale, quickSell, releasePlayer } from '../engine/career';
import { quickSalePrice, sellChance, suggestedSellPrice } from '../engine/market';
import { overall, playerValue } from '../engine/player';
import { potentialRange } from '../engine/youth';
import { SKILL_GROUPS, type Skill } from '../engine/types';
import { duration, money, t } from '../i18n';
import { useGame, useGameState } from '../store/game';
import { Bar, Nat, Modal, Ovr, Pos, Rarity, Stars } from './common';
import { cm } from './OpponentReport';
import { PositionMap, RecentForm, SkillRadar } from './PlayerVisuals';


export function PlayerModal({ id, onClose, readOnly }: { id: string; onClose: () => void; readOnly?: boolean }) {
  const g = useGameState();
  const { mutate, toast } = useGame.getState();
  const p = g.players[id];
  const club = humanClub(g);
  const [priceText, setPriceText] = useState(() => String(p ? Math.round((playerValue(p) * 0.5) / 5000) * 5000 : 10000));
  const price = Math.max(10000, Number(priceText) || 0);
  if (!p) return null;
  const ovr = overall(p);
  const mine = club.playerIds.includes(p.id) && !readOnly;
  const listed = g.auctions.some((a) => a.player.id === p.id);
  // los ojeadores afinan la estimación del potencial
  const [potLo, potHi] = potentialRange(p, club.facilities.scouting.level);
  return (
    <Modal onClose={onClose}>
      <div className="row between" style={{ alignItems: 'flex-start' }}>
        <div className="row">
          <Ovr v={ovr} />
          <div>
            <h2>{p.firstName} {p.lastName}</h2>
            <div className="small" style={{ marginBottom: 4 }}><Nat code={p.nationality} full /></div>
            <div className="row small muted wrap" style={{ gap: 6 }}>
              <Pos p={p.position} />
              {p.altPositions.length > 0 && <span>{t('squad.altPositions')}: {p.altPositions.map((x) => t(`positions.${x}`)).join(', ')}</span>}
              <span>· {t('common.age')} {p.age}</span>
              <span>· {cm(p.height)}</span>
              <Rarity p={p} />
            </div>
          </div>
        </div>
        <button className="btn sm" onClick={onClose}>✕</button>
      </div>

      <div className="grid3" style={{ marginTop: 14, gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))' }}>
        <Info label="★" value={<Stars ovr={ovr} />} />
        <Info label={t('common.potential')} value={potLo === potHi ? `${potHi}` : `${potLo}-${potHi}`} />
        <Info label={t('common.value')} value={money(playerValue(p))} />
        <Info label={t('common.wage')} value={money(p.wage)} />
        <Info
          label={t('common.cond')}
          value={
            <span className="col" style={{ gap: 0, alignItems: 'center' }}>
              {Math.round(p.condition)}%
              {mine && (
                <span className="tiny muted" style={{ fontWeight: 500 }}>
                  {p.condition >= 100 ? t('recovery.isFull') : t('recovery.full', { time: duration(fullRecoveryIn(g, p)) })}
                </span>
              )}
            </span>
          }
        />
        <Info label={t('common.morale')} value={`${Math.round(p.morale)}%`} />
      </div>
      {p.intl && (p.intl.caps > 0 || p.intl.honors.length > 0) && (
        <div className="small" style={{ marginTop: 8 }}>
          🌍 {t('intl.caps', { caps: p.intl.caps, goals: p.intl.goals })}
          {p.intl.honors.length > 0 && <span> · 🏆 {p.intl.honors.map((h) => `${t(`intl.${h.split(':')[0]}`)} (${t('common.season', { n: h.split(':')[1] })})`).join(', ')}</span>}
        </div>
      )}
      {(p.awards?.length ?? 0) > 0 && (
        <div className="small" style={{ marginTop: 6 }}>
          👟 {p.awards!.map((a) => {
            const [c, season] = a.split(':');
            const name = ['world', 'europe', 'samerica', 'north', 'asia', 'africa'].includes(c) ? t(`intl.${c}`) : t(`cups.${c}`);
            return `${t('scorers.honor', { comp: name })} (${t('common.season', { n: season })})`;
          }).join(' · ')}
        </div>
      )}
      {mine && (
        <div className="row wrap" style={{ marginTop: 10, gap: 6 }}>
          <button className="btn sm" disabled={!restsLeft(g) || p.condition >= 100} title={t('items.restToday', { n: restsUsedToday(g), max: MAX_RESTS_PER_DAY })} onClick={() => mutate((s) => applyItem(s, 'rest', p.id))}>
            🔋 {t('items.rest')} +25 · ×{g.items.rest} · {t('items.restTodayShort', { n: restsUsedToday(g), max: MAX_RESTS_PER_DAY })}
          </button>
          <button className="btn sm" disabled={g.items.morale <= 0 || p.morale >= 100} onClick={() => mutate((s) => applyItem(s, 'morale', p.id))}>
            📣 {t('items.morale')} +20 · ×{g.items.morale}
          </button>
          {p.injuryDays > 0 && (
            <button className="btn sm" disabled={g.items.medic <= 0} onClick={() => mutate((s) => applyItem(s, 'medic', p.id))}>
              🩺 {t('items.medic')} −3d · ×{g.items.medic}
            </button>
          )}
        </div>
      )}
      {mine && <PlayerOffers playerId={p.id} />}
      {mine && <ContractBox p={p} />}
      {p.injuryDays > 0 && <div className="bad small" style={{ marginTop: 8 }}>🩹 {t('common.injured')}: {t('common.days', { n: p.injuryDays })}</div>}
      {p.suspensionMatches > 0 && <div className="bad small">🟥 {t('common.suspended')}</div>}

      <div className="grid2" style={{ marginTop: 14, alignItems: 'center' }}>
        <div className="card flat" style={{ padding: 10, display: 'grid', placeItems: 'center' }}>
          <SkillRadar p={p} />
        </div>
        <div className="card flat" style={{ padding: 12 }}>
          <h3 style={{ marginBottom: 8 }}>{t('player.positions')}</h3>
          <PositionMap p={p} />
          <div className="tiny muted" style={{ marginTop: 6 }}>{t('player.positionsHint')}</div>
        </div>
      </div>

      <div className="grid2" style={{ marginTop: 14 }}>
        {(Object.keys(SKILL_GROUPS) as (keyof typeof SKILL_GROUPS)[])
          .filter((gname) => (p.position === 'GK') === (gname === 'goalkeeping') || gname === 'physical')
          .map((gname) => (
            <div key={gname} className="card flat" style={{ padding: 12 }}>
              <h3 style={{ marginBottom: 8 }}>{t(`skillGroups.${gname}`)}</h3>
              {SKILL_GROUPS[gname].map((s: Skill) => (
                <div key={s} style={{ marginBottom: 7 }}>
                  <div className="row between small">
                    <span>{t(`skills.${s}`)}</span>
                    <b>{p.skills[s]}</b>
                  </div>
                  <Bar v={p.skills[s]} color="var(--accent)" />
                  {mine && (p.trainingProgress[s] ?? 0) > 0 && (
                    <div style={{ marginTop: 2, opacity: 0.7 }}>
                      <Bar v={p.trainingProgress[s] ?? 0} max={100 + Math.max(0, p.skills[s] - 60) * 4} color="var(--accent2)" />
                    </div>
                  )}
                </div>
              ))}
            </div>
          ))}
      </div>

      <div className="card flat" style={{ marginTop: 14, padding: 12 }}>
        <div className="row between wrap" style={{ marginBottom: 8 }}>
          <h3>{t('squad.seasonStats')}</h3>
          <div className="row" style={{ gap: 8 }}>
            <span className="tiny muted">{t('player.lastRatings')}</span>
            <RecentForm p={p} />
          </div>
        </div>
        <div className="row" style={{ justifyContent: 'space-around' }}>
          <Info label={t('squad.apps')} value={p.stats.apps} />
          <Info label={t('squad.goals')} value={p.stats.goals} />
          <Info label={t('squad.assists')} value={p.stats.assists} />
          <Info label={t('squad.avgRating')} value={p.stats.apps ? (p.stats.ratingSum / p.stats.apps).toFixed(1) : '-'} />
        </div>
      </div>

      {mine && (
        <div className="col" style={{ marginTop: 14 }}>
          {listed ? (
            <div className="chip">🏷️ {t('squad.listed')}</div>
          ) : (
            <>
              <div className="row wrap">
                <label className="field grow">
                  {t('squad.startPrice')}
                  <div className="row" style={{ gap: 6 }}>
                    <button type="button" className="btn sm" onClick={() => setPriceText(String(Math.max(10000, price - 5000)))}>−</button>
                    <input type="text" inputMode="numeric" value={priceText} style={{ minWidth: 0, flex: 1, textAlign: 'center' }}
                      onChange={(e) => setPriceText(e.target.value.replace(/\D/g, ''))} onBlur={() => setPriceText(String(price))} />
                    <button type="button" className="btn sm" onClick={() => setPriceText(String(price + 5000))}>+</button>
                  </div>
                  <SellHint price={price} value={playerValue(p)} onSuggest={(v) => setPriceText(String(v))} />
                </label>
                <button
                  className="btn accent"
                  style={{ alignSelf: 'flex-end' }}
                  disabled={club.playerIds.length <= 16}
                  onClick={() => {
                    mutate((s) => listForSale(s, p.id, price));
                    toast(t('squad.listed'), 'good');
                  }}
                >
                  🏷️ {t('squad.sell')}
                </button>
              </div>
              <div className="row wrap">
                <button
                  className="btn"
                  disabled={club.playerIds.length <= 16}
                  onClick={() => {
                    const v = quickSalePrice(p);
                    askConfirm({
                      title: t('confirm.quickTitle', { player: `${p.firstName} ${p.lastName}` }),
                      text: t('confirm.quickText', { money: money(v) }),
                      ok: t('confirm.sellOk', { money: money(v) }),
                      onOk: () => {
                        mutate((s) => quickSell(s, p.id));
                        toast(t('news.sold', { player: `${p.firstName} ${p.lastName}`, money: money(v) }), 'good');
                        onClose();
                      },
                    });
                  }}
                >
                  💸 {t('squad.quickSell', { money: money(quickSalePrice(p)) })}
                </button>
                <button
                  className="btn danger"
                  disabled={club.playerIds.length <= 16}
                  onClick={() =>
                    askConfirm({
                      title: t('confirm.releaseTitle', { player: `${p.firstName} ${p.lastName}` }),
                      text: t('confirm.releaseText', { money: money(Math.round(p.wage * 4 * Math.max(1, p.contractYears))) }),
                      ok: t('confirm.releaseOk'),
                      danger: true,
                      onOk: () => {
                        mutate((s) => releasePlayer(s, p.id));
                        onClose();
                      },
                    })
                  }
                >
                  {t('squad.release')}
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </Modal>
  );
}

function Info({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="col" style={{ gap: 2, alignItems: 'center' }}>
      <span className="tiny muted">{label}</span>
      <b>{value}</b>
    </div>
  );
}

/** Semáforo del precio de venta: ¿van a pujar los clubes a ese precio? (con el precio sugerido) */
export function SellHint({ price, value, onSuggest }: { price: number; value: number; onSuggest?: (v: number) => void }) {
  const c = sellChance(price, value);
  const sug = suggestedSellPrice(value);
  const [icon, cls, key] = c >= 0.85 ? ['🟢', 'good', 'sure'] : c > 0 ? ['🟡', 'warn', 'maybe'] : ['🔴', 'bad', 'never'];
  return (
    <span className={`tiny ${cls}`} style={{ display: 'block', fontWeight: 400 }}>
      {money(price)} · {icon} {t(`market.sellChance.${key}`, { p: Math.round(c * 100), value: money(value) })}
      {c < 0.85 && onSuggest && (
        <>
          {' '}
          <button type="button" className="btn sm ghost" style={{ padding: '0 6px' }} onClick={(e) => { e.preventDefault(); onSuggest(sug); }}>
            {t('market.sellSuggest', { price: money(sug) })}
          </button>
        </>
      )}
    </span>
  );
}
