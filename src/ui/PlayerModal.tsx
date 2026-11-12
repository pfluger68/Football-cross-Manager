import { useState } from 'react';
import { humanClub, listForSale, quickSell, releasePlayer } from '../engine/career';
import { quickSalePrice } from '../engine/market';
import { overall, playerValue } from '../engine/player';
import { SKILL_GROUPS, type Skill } from '../engine/types';
import { money, t } from '../i18n';
import { useGame, useGameState } from '../store/game';
import { Bar, Nat, Modal, Ovr, Pos, Rarity, Stars } from './common';
import { cm } from './OpponentReport';

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export function PlayerModal({ id, onClose, readOnly }: { id: string; onClose: () => void; readOnly?: boolean }) {
  const g = useGameState();
  const { mutate, toast } = useGame.getState();
  const p = g.players[id];
  const club = humanClub(g);
  const [price, setPrice] = useState(() => Math.round((playerValue(p) * 0.5) / 5000) * 5000);
  const [confirmRelease, setConfirmRelease] = useState(false);
  if (!p) return null;
  const ovr = overall(p);
  const mine = club.playerIds.includes(p.id) && !readOnly;
  const listed = g.auctions.some((a) => a.player.id === p.id);
  // los ojeadores afinan la estimación del potencial
  const width = Math.max(0, 12 - 2 * (club.facilities.scouting.level - 1));
  const off = width ? hash(p.id) % (width + 1) : 0;
  const potLo = Math.max(ovr, p.potential - off);
  const potHi = Math.min(99, potLo + width);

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
        <Info label={t('common.cond')} value={`${Math.round(p.condition)}%`} />
        <Info label={t('common.morale')} value={`${Math.round(p.morale)}%`} />
      </div>
      {p.injuryDays > 0 && <div className="bad small" style={{ marginTop: 8 }}>🩹 {t('common.injured')}: {t('common.days', { n: p.injuryDays })}</div>}
      {p.suspensionMatches > 0 && <div className="bad small">🟥 {t('common.suspended')}</div>}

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
        <h3 style={{ marginBottom: 6 }}>{t('squad.seasonStats')}</h3>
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
                  <input type="number" min={10000} step={5000} value={price} onChange={(e) => setPrice(Math.max(10000, Number(e.target.value) || 0))} />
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
                    mutate((s) => quickSell(s, p.id));
                    toast(t('news.sold', { player: `${p.firstName} ${p.lastName}`, money: money(v) }), 'good');
                    onClose();
                  }}
                >
                  💸 {t('squad.quickSell', { money: money(quickSalePrice(p)) })}
                </button>
                {!confirmRelease ? (
                  <button className="btn danger" disabled={club.playerIds.length <= 16} onClick={() => setConfirmRelease(true)}>{t('squad.release')}</button>
                ) : (
                  <button
                    className="btn danger"
                    onClick={() => {
                      mutate((s) => releasePlayer(s, p.id));
                      onClose();
                    }}
                  >
                    {t('squad.releaseConfirm', { money: money(Math.round(p.wage * 4 * Math.max(1, p.contractYears))) })}
                  </button>
                )}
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
