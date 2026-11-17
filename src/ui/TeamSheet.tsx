/**
 * FICHA DE UN EQUIPO: tocando un club (por ejemplo en la llave de una copa) se ve su formación
 * con el once titular en la cancha, su estilo de juego y la media.
 */
import { useState } from 'react';
import { clubInfo, clubSquad, clubTactics } from '../engine/clubs';
import { FORMATIONS } from '../engine/formations';
import { overall, overallAt, POSITION_ORDER } from '../engine/player';
import type { Player } from '../engine/types';
import { autoLineup } from '../engine/tactics';
import { t, tl } from '../i18n';
import { useGameState } from '../store/game';
import { Modal, ovrColor, Pos } from './common';
import { BuyBox } from './Contracts';
import { CrestSvg } from './design';
import { originLabel } from './Cups';
import { kitStyle, Pitch } from './Tactics';

export function TeamSheet({ clubId, onClose }: { clubId: string; onClose: () => void }) {
  const g = useGameState();
  const info = clubInfo(g, clubId);
  const squad = clubSquad(g, clubId);
  const club = g.clubs[clubId];
  const tactics = clubTactics(g, clubId);
  // tu equipo: tu once; los demás: el once que pondrían hoy (los más en forma)
  const lineup = club?.isHuman ? club.lineup : autoLineup(squad, tactics);
  const slots = FORMATIONS[tactics.formation] ?? FORMATIONS['4-4-2'];
  const byId = new Map(squad.map((p) => [p.id, p]));
  const starters = lineup.starters.map((id) => byId.get(id));
  const vals = starters.map((p, i) => (p ? overallAt(p, slots[i].pos) : 0)).filter(Boolean);
  const avg = vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : 0;
  const tags = [
    tactics.formation,
    tl('tactics.mentalities')[tactics.mentality + 2],
    `${t('tactics.passing')}: ${t(`tactics.passingOpts.${tactics.passing}`)}`,
    `${t('tactics.pressing')}: ${tl('tactics.levels')[tactics.pressing]}`,
    ...(tactics.counterAttack ? [t('tactics.counter')] : []),
  ];
  return (
    <Modal onClose={onClose}>
      <div className="card-title">
        <div className="row" style={{ gap: 10, minWidth: 0 }}>
          <CrestSvg d={info.crest} size={40} />
          <div style={{ minWidth: 0 }}>
            <h3 className="ellipsis">{info.name}</h3>
            <div className="tiny muted">
              {t('common.ovr')} <b style={{ color: ovrColor(avg) }}>{avg}</b>
              {info.origin ? ` · ${originLabel(info.origin)}` : ''}
            </div>
          </div>
        </div>
        <button className="btn sm ghost" onClick={onClose}>✕</button>
      </div>
      <div className="row wrap" style={{ gap: 6, margin: '4px 0 10px' }}>
        {tags.map((x) => <span key={x} className="chip" style={{ fontSize: '0.72rem', padding: '3px 8px' }}>{x}</span>)}
      </div>
      <div className="team-sheet">
        <Pitch>
          {slots.map((slot, i) => {
            const p = starters[i];
            const v = p ? overallAt(p, slot.pos) : 0;
            return (
              <div key={i} className="slot" style={{ left: `${slot.y * 100}%`, top: `${Math.min(93, Math.max(7, (1 - slot.x) * 100))}%` }}>
                <div className="disc" style={kitStyle(slot.pos === 'GK' ? info.kits.gkHome : info.kits.home)}>{p?.shirt || ''}</div>
                <div className="nm ellipsis">{p ? p.lastName : '—'}</div>
                <div className="meta">
                  <span style={{ color: ovrColor(v) }}>{v || ''}</span>
                  <span className="muted">{t(`positions.${slot.pos}`)}</span>
                </div>
              </div>
            );
          })}
        </Pitch>
      </div>
      {!club?.isHuman && <div className="tiny muted" style={{ marginTop: 8 }}>{t('teamSheet.note')}</div>}
      {club && !club.isHuman && <SquadForSale clubId={clubId} squad={squad} />}
    </Modal>
  );
}

/** Nombre de un club que se puede tocar para ver su ficha. */
export function useTeamSheet() {
  const [id, setId] = useState<string | null>(null);
  const sheet = id ? <TeamSheet clubId={id} onClose={() => setId(null)} /> : null;
  return { open: setId, sheet };
}

/** El plantel de otro club de tu liga: tocando un jugador, le hacés una oferta. */
function SquadForSale({ clubId, squad }: { clubId: string; squad: Player[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const list = [...squad].sort((a, b) => POSITION_ORDER.indexOf(a.position) - POSITION_ORDER.indexOf(b.position) || overall(b) - overall(a));
  return (
    <div style={{ marginTop: 12 }}>
      <h3 style={{ marginBottom: 4 }}>👥 {t('teamSheet.squad')}</h3>
      <div className="tiny muted" style={{ marginBottom: 6 }}>{t('teamSheet.buyHint')}</div>
      <div className="col" style={{ gap: 3 }}>
        {list.map((p) => (
          <div key={p.id}>
            <div className={`list-player ${open === p.id ? 'sel' : ''}`} onClick={() => setOpen(open === p.id ? null : p.id)}>
              <Pos p={p.position} />
              <span className="grow ellipsis small" style={{ fontWeight: 600 }}>{p.firstName[0]}. {p.lastName}</span>
              <span className="tiny muted">{p.age} {t('common.yearsShort')}</span>
              {p.contractYears <= 1 && <span className="tiny warn" title={t('contracts.lastYear')}>📝1</span>}
              <span style={{ color: ovrColor(overall(p)), fontWeight: 800 }} className="small">{overall(p)}</span>
            </div>
            {open === p.id && <BuyBox clubId={clubId} p={p} />}
          </div>
        ))}
      </div>
    </div>
  );
}
