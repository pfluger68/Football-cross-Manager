import { useState } from 'react';
import { MatchPrep } from './MatchPrep';
import { humanClub, squadOf } from '../engine/career';
import { kitsOf } from '../engine/design';
import { FORMATIONS } from '../engine/formations';
import type { Kit } from '../engine/types';
import { overall, overallAt, positionFamiliarity, POSITION_ORDER } from '../engine/player';
import { autoLineup, isAvailable } from '../engine/tactics';
import type { Lineup, Player, PlayerInstruction } from '../engine/types';
import { t } from '../i18n';
import { useGame, useGameState } from '../store/game';
import { Bar, ovrColor, Pos, Seg, StatusIcons } from './common';
import { TacticsControls } from './TacticsControls';

type Sel = { kind: 'slot'; i: number } | { kind: 'player'; id: string } | null;

const INSTR_ICON: Record<PlayerInstruction, string> = { hold: '⬇', normal: '', forward: '⬆', press: '⚡' };

export function TacticsScreen() {
  const g = useGameState();
  const { mutate } = useGame.getState();
  const club = humanClub(g);
  const lineup = club.lineup;
  const squad = squadOf(g, club.id);
  const byId = new Map(squad.map((p) => [p.id, p]));
  const [sel, setSel] = useState<Sel>(null);
  const slots = FORMATIONS[lineup.tactics.formation];
  const kits = kitsOf(club);

  const update = (fn: (l: Lineup) => void) =>
    mutate((s) => {
      fn(humanClub(s).lineup);
    });

  const clickSlot = (i: number) => {
    if (!sel) return setSel({ kind: 'slot', i });
    if (sel.kind === 'slot') {
      if (sel.i !== i)
        update((l) => {
          const a = l.starters[sel.i];
          l.starters[sel.i] = l.starters[i];
          l.starters[i] = a;
        });
      return setSel(null);
    }
    // jugador del banco/reserva -> al puesto
    update((l) => placePlayer(l, sel.id, i));
    setSel(null);
  };

  const clickPlayer = (id: string) => {
    if (!sel) return setSel({ kind: 'player', id });
    if (sel.kind === 'slot') {
      update((l) => placePlayer(l, id, sel.i));
      return setSel(null);
    }
    if (sel.id !== id)
      update((l) => {
        // intercambio entre suplentes y reservas
        const a = l.subs.indexOf(sel.id);
        const b = l.subs.indexOf(id);
        if (a >= 0 && b < 0) l.subs[a] = id;
        else if (b >= 0 && a < 0) l.subs[b] = sel.id;
        else if (a >= 0 && b >= 0) [l.subs[a], l.subs[b]] = [l.subs[b], l.subs[a]];
      });
    setSel(null);
  };

  const others = squad.filter((p) => !lineup.starters.includes(p.id));
  const bench = lineup.subs.map((id) => byId.get(id)).filter((p): p is Player => !!p);
  const reserves = others
    .filter((p) => !lineup.subs.includes(p.id))
    .sort((a, b) => POSITION_ORDER.indexOf(a.position) - POSITION_ORDER.indexOf(b.position) || overall(b) - overall(a));
  const selSlot = sel?.kind === 'slot' ? sel.i : -1;

  return (
    <div>
      <div className="row between wrap section">
        <h1>{t('tactics.title')}</h1>
        <button
          className="btn accent"
          data-tour="autopick"
          onClick={() =>
            mutate((s) => {
              const c = humanClub(s);
              const auto = autoLineup(squadOf(s, c.id), c.lineup.tactics);
              c.lineup = { ...c.lineup, starters: auto.starters, subs: auto.subs };
            })
          }
        >
          ✨ {t('tactics.autoPick')}
        </button>
      </div>
      <div data-tour="prep">
        <MatchPrep />
      </div>
      <div className="grid2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))' }}>
        <div className="col">
          <div className="card" data-tour="pitch" style={{ padding: 10 }}>
            <Pitch>
              {slots.map((slot, i) => {
                const p = byId.get(lineup.starters[i]);
                const fam = p ? positionFamiliarity(p, slot.pos) : 1;
                const instr = lineup.tactics.instructions[i] ?? 'normal';
                const v = p ? overallAt(p, slot.pos) : 0;
                return (
                  <div
                    key={i}
                    className={`slot ${selSlot === i ? 'sel' : ''}`}
                    style={{ left: `${slot.y * 100}%`, top: `${Math.min(93, Math.max(7, (1 - slot.x) * 100))}%` }}
                    onClick={() => clickSlot(i)}
                  >
                    <div className="disc" style={kitStyle(slot.pos === 'GK' ? kits.gkHome : kits.home)}>
                      {p?.shirt ?? '?'}
                      {INSTR_ICON[instr] && <span className="instr">{INSTR_ICON[instr]}</span>}
                      {fam < 1 && <span className="warn-pos" title={t('tactics.outOfPosition')}>⚠️</span>}
                      {p && p.condition < 30 && <span className="tired-pos" title={t('training.exhaustedHint')}>😵</span>}
                    </div>
                    <div className="nm ellipsis">{p ? p.lastName : '—'}</div>
                    <div className="meta">
                      <span style={{ color: ovrColor(v) }}>{v || ''}</span>
                      <span className="muted">{t(`positions.${slot.pos}`)}</span>
                    </div>
                    {p && (
                      <div style={{ width: 40 }}>
                        <Bar v={p.condition} />
                      </div>
                    )}
                  </div>
                );
              })}
            </Pitch>
            <div className="tiny muted center" style={{ marginTop: 8 }}>{t('tactics.tapToSwap')}</div>
          </div>
          {selSlot >= 0 && (
            <div className="card">
              <h3 style={{ marginBottom: 8 }}>
                {t('tactics.instructions')} · {t(`positions.${slots[selSlot].pos}`)}
              </h3>
              <Seg<PlayerInstruction>
                value={lineup.tactics.instructions[selSlot] ?? 'normal'}
                onChange={(v) =>
                  update((l) => {
                    l.tactics.instructions[selSlot] = v;
                  })
                }
                options={(['hold', 'normal', 'forward', 'press'] as const).map((v) => ({ v, label: `${INSTR_ICON[v]} ${t(`tactics.instr.${v}`)}` }))}
              />
              {slots[selSlot].pos.startsWith('D') && <div className="tiny muted" style={{ marginTop: 8 }}>{t('tactics.hints.press')}</div>}
            </div>
          )}
          <div className="card">
            <h3 style={{ marginBottom: 8 }}>{t('tactics.bench')}</h3>
            <PlayerList players={bench} sel={sel} onClick={clickPlayer} />
            <h3 style={{ margin: '14px 0 8px' }}>{t('tactics.reserves')}</h3>
            <PlayerList players={reserves} sel={sel} onClick={clickPlayer} />
          </div>
        </div>
        <div className="card" data-tour="tactic-controls" style={{ alignSelf: 'start' }}>
          <TacticsControls
            value={lineup.tactics}
            onChange={(tc) =>
              update((l) => {
                l.tactics = tc;
              })
            }
          />
        </div>
      </div>
    </div>
  );
}

/** Pone a un jugador (suplente o reserva) en un puesto del once. */
function placePlayer(l: Lineup, id: string, slot: number) {
  const prev = l.starters[slot];
  const fromSlot = l.starters.indexOf(id);
  if (fromSlot >= 0) {
    l.starters[fromSlot] = prev;
    l.starters[slot] = id;
    return;
  }
  l.starters[slot] = id;
  const subIdx = l.subs.indexOf(id);
  if (subIdx >= 0) {
    if (prev) l.subs[subIdx] = prev;
    else l.subs.splice(subIdx, 1);
  } else if (prev && l.subs.length < 9) {
    l.subs.push(prev);
  }
}

export function Pitch({ children }: { children: React.ReactNode }) {
  return (
    <div className="pitch">
      <div className="ln" style={{ inset: '3%', borderRadius: 4 }} />
      <div className="ln" style={{ left: '3%', right: '3%', top: '50%', height: 0, borderWidth: '2px 0 0 0' }} />
      <div className="ln" style={{ left: '50%', top: '50%', width: '26%', aspectRatio: '1', transform: 'translate(-50%,-50%)', borderRadius: '50%' }} />
      <div className="ln" style={{ left: '22%', right: '22%', top: '3%', height: '15%', borderTop: 0 }} />
      <div className="ln" style={{ left: '22%', right: '22%', bottom: '3%', height: '15%', borderBottom: 0 }} />
      {children}
    </div>
  );
}

function PlayerList({ players, sel, onClick }: { players: Player[]; sel: Sel; onClick: (id: string) => void }) {
  return (
    <div className="col" style={{ gap: 2 }}>
      {players.map((p) => (
        <div
          key={p.id}
          className={`list-player ${sel?.kind === 'player' && sel.id === p.id ? 'sel' : ''}`}
          style={{ opacity: isAvailable(p) ? 1 : 0.5 }}
          onClick={() => onClick(p.id)}
        >
          <Pos p={p.position} />
          <span className="grow ellipsis small" style={{ fontWeight: 600 }}>
            {p.firstName[0]}. {p.lastName} <StatusIcons p={p} />
          </span>
          <span className="small" style={{ color: ovrColor(overall(p)), fontWeight: 800 }}>{overall(p)}</span>
          <div style={{ width: 60 }}>
            <Bar v={p.condition} />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Estilo CSS de la ficha de un jugador según su camiseta. */
export function kitStyle(k: Kit): React.CSSProperties {
  const bg =
    k.pattern === 'vstripes' ? `repeating-linear-gradient(90deg, ${k.primary} 0 7px, ${k.secondary} 7px 12px)`
    : k.pattern === 'hstripes' ? `repeating-linear-gradient(0deg, ${k.primary} 0 7px, ${k.secondary} 7px 12px)`
    : k.pattern === 'halves' ? `linear-gradient(90deg, ${k.primary} 50%, ${k.secondary} 50%)`
    : k.pattern === 'sash' ? `linear-gradient(135deg, ${k.primary} 38%, ${k.secondary} 38% 62%, ${k.primary} 62%)`
    : k.primary;
  return { background: bg, color: k.number, textShadow: '0 1px 2px rgba(0,0,0,0.6)' };
}
