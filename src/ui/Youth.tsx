import { useState } from 'react';
import { humanClub, now } from '../engine/career';
import { overall } from '../engine/player';
import { batchSize, dismissYouth, potentialRange, promoteYouth } from '../engine/youth';
import { duration, money, t } from '../i18n';
import { useGame, useGameState } from '../store/game';
import { Nat, Ovr, Pos, Rarity, Stars } from './common';
import { useTicker } from './hooks';
import { cm } from './OpponentReport';
import { PlayerCardModal } from './PlayerCardModal';

/** Pantalla de cantera: candidatos juveniles para promover o descartar. */
export function YouthAcademyView() {
  const g = useGameState();
  const { mutate, toast } = useGame.getState();
  useTicker(1000);
  const [view, setView] = useState<string | null>(null);
  const club = humanClub(g);
  const y = g.youth;
  const cands = y?.candidates ?? [];
  const scouting = club.facilities.scouting.level;
  const viewed = cands.find((c) => c.player.id === view)?.player;

  return (
    <div className="col" style={{ gap: 14 }}>
      <div className="card">
        <div className="small">{t('youth.desc', { n: batchSize(club.facilities.youth.level), level: club.facilities.youth.level })}</div>
        <div className="row wrap" style={{ marginTop: 8, gap: 8 }}>
          {y && <span className="chip">🌱 {t('youth.next', { time: duration(y.nextAt - now(g)) })}</span>}
          <span className="chip">🔭 {t('youth.scouting', { level: scouting })}</span>
        </div>
      </div>
      {cands.length === 0 && <div className="card muted small">{t('youth.empty')}</div>}
      <div className="grid2">
        {cands.map((c) => {
          const p = c.player;
          const ovr = overall(p);
          const [lo, hi] = potentialRange(p, scouting);
          return (
            <div key={p.id} className="card" style={{ borderColor: p.rarity === 'legend' ? 'var(--accent3)' : p.rarity === 'talent' ? 'var(--accent2)' : undefined }}>
              <div className="row" style={{ cursor: 'pointer' }} onClick={() => setView(p.id)}>
                <Ovr v={ovr} />
                <div className="grow" style={{ minWidth: 0 }}>
                  <div className="row" style={{ gap: 6 }}>
                    <b className="ellipsis">{p.firstName} {p.lastName}</b>
                    <Rarity p={p} />
                  </div>
                  <div className="row wrap small muted" style={{ gap: 6 }}>
                    <Pos p={p.position} />
                    <Nat code={p.nationality} />
                    <span>{t('common.age')} {p.age}</span>
                    <span>{cm(p.height)}</span>
                  </div>
                </div>
              </div>
              <div className="row between small" style={{ marginTop: 10 }}>
                <span>{t('common.potential')}: <b className="good">{lo === hi ? hi : `${lo}-${hi}`}</b> <Stars ovr={hi} /></span>
                <span className="muted">{t('common.wage')}: {money(p.wage)}</span>
              </div>
              <div className="tiny warn" style={{ marginTop: 4 }}>⏳ {t('youth.expires', { time: duration(c.expiresAt - now(g)) })}</div>
              <div className="row" style={{ marginTop: 10 }}>
                <button
                  className="btn primary sm grow"
                  onClick={() => {
                    let err: string | null = null;
                    mutate((s) => {
                      err = promoteYouth(s, p.id);
                    });
                    if (err === 'squadFull') toast(t('market.errors.squadFull'), 'bad');
                    else toast(t('youth.promoted', { player: `${p.firstName} ${p.lastName}` }), 'good');
                  }}
                >
                  ⬆ {t('youth.promote')}
                </button>
                <button className="btn sm ghost" onClick={() => setView(p.id)}>{t('youth.view')}</button>
                <button className="btn sm danger" onClick={() => mutate((s) => dismissYouth(s, p.id))}>{t('youth.dismiss')}</button>
              </div>
            </div>
          );
        })}
      </div>
      {viewed && <PlayerCardModal p={viewed} onClose={() => setView(null)} />}
    </div>
  );
}
