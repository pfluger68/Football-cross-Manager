import { overall, playerValue } from '../engine/player';
import { SKILL_GROUPS, type Player } from '../engine/types';
import { money, t } from '../i18n';
import { Bar, Nat, Modal, Ovr, Pos, Rarity, Stars } from './common';
import { cm } from './OpponentReport';
import { potentialRange } from '../engine/youth';
import { humanClub } from '../engine/career';
import { useGameState } from '../store/game';
import { PositionMap, SkillRadar } from './PlayerVisuals';

/** Ficha de solo lectura (jugadores de mercado o rivales). */
export function PlayerCardModal({ p, onClose, children }: { p: Player; onClose: () => void; children?: React.ReactNode }) {
  const g = useGameState();
  const ovr = overall(p);
  // potencial estimado por los ojeadores (mejores ojeadores = rango más fino)
  const [potLo, potHi] = potentialRange(p, humanClub(g).facilities.scouting.level);
  const grows = potHi > ovr && p.age <= 27;
  return (
    <Modal onClose={onClose}>
      <div className="row between" style={{ alignItems: 'flex-start' }}>
        <div className="row">
          <Ovr v={ovr} />
          <div>
            <h2>{p.firstName} {p.lastName}</h2>
            <div className="small" style={{ marginBottom: 4 }}><Nat code={p.nationality} full /></div>
            <div className="row small muted" style={{ gap: 6 }}>
              <Pos p={p.position} /> <span>{t('common.age')} {p.age}</span> <span>{cm(p.height)}</span> <Stars ovr={ovr} /> <Rarity p={p} />
            </div>
          </div>
        </div>
        <button className="btn sm" onClick={onClose}>✕</button>
      </div>
      <div className="row small muted wrap" style={{ margin: '8px 0', gap: 10 }}>
        <span>{t('common.value')}: {money(playerValue(p))}</span>
        <span className={grows ? 'good' : undefined}>📈 {t('common.potential')}: <b>{potLo === potHi ? potHi : `${potLo}-${potHi}`}</b></span>
      </div>
      {/* la subasta, en vivo, dentro de la ficha */}
      {children && <div style={{ marginBottom: 12 }}>{children}</div>}
      <div className="grid2" style={{ marginBottom: 14, alignItems: 'center' }}>
        <div className="card flat" style={{ padding: 10, display: 'grid', placeItems: 'center' }}>
          <SkillRadar p={p} />
        </div>
        <div className="card flat" style={{ padding: 12 }}>
          <h3 style={{ marginBottom: 8 }}>{t('player.positions')}</h3>
          <PositionMap p={p} />
        </div>
      </div>
      <div className="grid2">
        {(Object.keys(SKILL_GROUPS) as (keyof typeof SKILL_GROUPS)[])
          .filter((gname) => (p.position === 'GK') === (gname === 'goalkeeping') || gname === 'physical')
          .map((gname) => (
            <div key={gname} className="card flat" style={{ padding: 12 }}>
              <h3 style={{ marginBottom: 8 }}>{t(`skillGroups.${gname}`)}</h3>
              {SKILL_GROUPS[gname].map((s) => (
                <div key={s} style={{ marginBottom: 6 }}>
                  <div className="row between small"><span>{t(`skills.${s}`)}</span><b>{p.skills[s]}</b></div>
                  <Bar v={p.skills[s]} color="var(--accent)" />
                </div>
              ))}
            </div>
          ))}
      </div>
    </Modal>
  );
}
