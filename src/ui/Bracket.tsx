/**
 * LLAVE de una copa con cuadro fijo (Copa de Ascenso desde octavos, Copa Nacional desde 16avos):
 * las rondas a los costados, la final y la copa en el centro. Con los nombres de los clubes (más
 * fácil que reconocer escudos). Cuando una llave tiene ganador, ya aparece en la ronda siguiente,
 * y el camino de tu equipo queda resaltado.
 */
import { useEffect, useRef } from 'react';
import { clubInfo } from '../engine/clubs';
import type { Cup, CupTie } from '../engine/cups';
import type { GameState } from '../engine/career';
import type { CupStage } from '../engine/types';
import { t } from '../i18n';
import { Crest } from './common';
import { useTeamSheet } from './TeamSheet';
import { useMatchDetail } from './MatchDetail';

/** Goles de cada club en la serie (ida y vuelta sumadas). */
function tieGoals(g: GameState, tie: CupTie): [number | null, number | null] {
  const legs = g.fixtures.filter((f) => f.tieId === tie.id && f.result);
  if (!legs.length) return [null, null];
  let a = 0;
  let b = 0;
  for (const f of legs) {
    a += f.homeId === tie.a ? f.result!.homeGoals : f.result!.awayGoals;
    b += f.homeId === tie.b ? f.result!.homeGoals : f.result!.awayGoals;
  }
  return [a, b];
}

function Slot({ g, id, goals, tie, onOpen }: { g: GameState; id?: string; goals: number | null; tie?: CupTie; onOpen: (id: string) => void }) {
  if (!id) return <div className="br-team tbd">{t('cups.tbd')}</div>;
  const c = clubInfo(g, id);
  const lost = tie?.winner && tie.winner !== id;
  const won = tie?.winner === id;
  return (
    <div className={`br-team tap ${c.isHuman ? 'me' : ''} ${lost ? 'out' : ''} ${won ? 'won' : ''}`} title={c.name} role="button" onClick={() => onOpen(id)}>
      <Crest c={c} size={14} />
      <span className="br-name">{c.name}</span>
      {goals !== null && <b className="br-goals">{goals}</b>}
    </div>
  );
}

function TieBox({ g, tie, onOpen, onMatch }: { g: GameState; tie?: CupTie; onOpen: (id: string) => void; onMatch: (ids: string[]) => void }) {
  const [ga, gb] = tie ? tieGoals(g, tie) : [null, null];
  const played = tie ? g.fixtures.filter((f) => f.tieId === tie.id && f.result).sort((x, y) => (x.leg ?? 1) - (y.leg ?? 1)).map((f) => f.id) : [];
  // tu camino: la llave la ganaste vos (la línea hacia la ronda siguiente se ilumina)
  const mine = !!tie && (tie.a === g.humanClubId || tie.b === g.humanClubId);
  return (
    <div className={`br-tie ${mine ? 'mine' : ''} ${mine && tie?.winner === g.humanClubId ? 'path' : ''}`}>
      <Slot g={g} id={tie?.a} goals={ga} tie={tie} onOpen={onOpen} />
      <Slot g={g} id={tie?.b} goals={gb} tie={tie} onOpen={onOpen} />
      {tie?.pens && <div className="br-pens">{t('cups.pens', { a: tie.pens[0], b: tie.pens[1] })}</div>}
      {played.length > 0 && <button className="br-detail" onClick={() => onMatch(played)}>📋 {t('detail.open')}</button>}
    </div>
  );
}

function Column({ g, ties, n, label, side, onOpen, onMatch }: { g: GameState; ties: (CupTie | undefined)[]; n: number; label: string; side: 'l' | 'r'; onOpen: (id: string) => void; onMatch: (ids: string[]) => void }) {
  return (
    <div className={`br-col ${side}`}>
      <div className="br-label">{label}</div>
      <div className="br-ties">
        {Array.from({ length: n }, (_, i) => <TieBox key={i} g={g} tie={ties[i]} onOpen={onOpen} onMatch={onMatch} />)}
      </div>
    </div>
  );
}

export function Bracket({ g, cup }: { g: GameState; cup: Cup }) {
  const by = (st: CupStage) => cup.ties.filter((x) => x.stage === st);
  // rondas a cada costado (de afuera hacia adentro) y cuántas llaves tiene cada una por lado
  const rounds: CupStage[] = cup.ties.some((x) => x.stage === 'r32') ? ['r32', 'r16', 'qf', 'sf'] : ['r16', 'qf', 'sf'];
  const size = (i: number) => 2 ** (rounds.length - 1 - i);
  // llaves de cada ronda; las que todavía no se armaron se completan con los ganadores ya conocidos
  const cols = new Map<CupStage, (CupTie | undefined)[]>();
  [...rounds, 'final' as CupStage].forEach((st, i) => {
    const real = by(st);
    const n = st === 'final' ? 1 : size(i) * 2;
    const prev = i > 0 ? cols.get(i === rounds.length ? rounds[rounds.length - 1] : rounds[i - 1]) : undefined;
    cols.set(st, Array.from({ length: n }, (_, k) => {
      if (real[k]) return real[k];
      const fa = prev?.[k * 2]?.winner;
      const fb = prev?.[k * 2 + 1]?.winner;
      return fa || fb ? ({ id: `v-${st}-${k}`, stage: st, a: fa, b: fb } as unknown as CupTie) : undefined;
    }));
  });
  const final = cols.get('final')?.[0];
  const lbl = (st: CupStage) => t(`cups.stages.${st}`);
  const box = useRef<HTMLDivElement>(null);
  const { open, sheet } = useTeamSheet();
  const { openMatch, detail } = useMatchDetail();
  // en el celular, la llave arranca mostrando dónde está tu equipo
  useEffect(() => {
    const el = box.current;
    const me = el?.querySelectorAll<HTMLElement>('.br-team.me');
    const last = me?.[me.length - 1];
    if (!el || !last || el.scrollWidth <= el.clientWidth) return;
    const r = last.getBoundingClientRect();
    const c = el.getBoundingClientRect();
    el.scrollLeft += r.left + r.width / 2 - (c.left + c.width / 2);
  }, []);
  const side = (s: 'l' | 'r') => {
    const order = s === 'l' ? rounds.map((st, i) => [st, i] as const) : rounds.map((st, i) => [st, i] as const).reverse();
    return order.map(([st, i]) => {
      const all = cols.get(st) ?? [];
      const n = size(i);
      return <Column key={`${s}${st}`} g={g} ties={s === 'l' ? all.slice(0, n) : all.slice(n, n * 2)} n={n} label={lbl(st)} side={s} onOpen={open} onMatch={openMatch} />;
    });
  };
  const wide = rounds.length === 4;
  return (
    <div className="card bracket-card">
      <div className="bracket-scroll" ref={box}>
        <div className={`bracket ${wide ? 'r32' : ''}`}>
          {side('l')}
          <div className="br-center">
            <div className="br-trophy">🏆</div>
            <div className="br-label">{lbl('final')}</div>
            <TieBox g={g} tie={final} onOpen={open} onMatch={openMatch} />
            {cup.champion && (
              <div className="br-champ">
                <span className="tiny muted">{t('cups.championShort')}</span>
                <b>{clubInfo(g, cup.champion).name}</b>
              </div>
            )}
            {by('third')[0] && (
              <>
                <div className="br-label" style={{ marginTop: 10 }}>{lbl('third')}</div>
                <TieBox g={g} tie={by('third')[0]} onOpen={open} onMatch={openMatch} />
              </>
            )}
          </div>
          {side('r')}
        </div>
      </div>
      <div className="tiny muted" style={{ marginTop: 6 }}>{t('cups.bracketHint')}</div>
      {sheet}
      {detail}
    </div>
  );
}
