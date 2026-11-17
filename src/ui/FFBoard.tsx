import { FORMATIONS } from '../engine/formations';
import { EXHAUSTED_COND, type MatchSim, type SimPlayer } from '../engine/match';
import { overall, shortPlayerName } from '../engine/player';
import { t } from '../i18n';

/**
 * TABLERO DEL AVANCE RÁPIDO
 * Mientras el reloj corre rápido (no pasa nada), en vez de jugadores acelerados se muestra
 * el estado del partido: cancha en miniatura con la valoración y el cansancio de cada jugador,
 * la media de cada equipo, el dominio de los últimos minutos y una ficha destacada que rota.
 */
export function FFBoard({ sim, minute, momentum, humanSide, opacity, events }: {
  sim: MatchSim;
  minute: number;
  momentum: number;
  humanSide: 0 | 1;
  opacity: number;
  /** eventos ya mostrados (para no adelantar nada) */
  events: number;
}) {
  const [home, away] = sim.teams;
  const onPitch = (side: 0 | 1) => sim.teams[side].slots.filter((x): x is SimPlayer => !!x && x.onPitch);
  const media = (side: 0 | 1) => {
    const ps = onPitch(side);
    return ps.length ? Math.round(ps.reduce((a, sp) => a + overall(sp.p), 0) / ps.length) : 0;
  };
  const avgRating = (side: 0 | 1) => {
    const ps = onPitch(side);
    return ps.length ? ps.reduce((a, sp) => a + sp.rating, 0) / ps.length : 6;
  };
  const card = spotlight(sim, humanSide, events, Math.floor(Date.now() / 5000));
  return (
    <div className="ffboard" style={{ opacity }}>
      <div className="ff-head">
        <span className="ff-clock">⏩ {minute}'</span>
      </div>
      <div className="ff-teams">
        <TeamTag name={home.input.name} media={media(0)} rating={avgRating(0)} />
        <TeamTag name={away.input.name} media={media(1)} rating={avgRating(1)} right />
      </div>
      <div className="ff-pitch">
        <div className="ff-mid" />
        <div className="ff-circle" />
        {([0, 1] as const).map((side) =>
          onPitch(side).map((sp) => {
            const slot = FORMATIONS[sim.teams[side].tactics.formation]?.[sp.slot];
            if (!slot) return null;
            const x = side === 0 ? 4 + slot.x * 44 : 96 - slot.x * 44;
            const y = side === 0 ? 8 + slot.y * 84 : 92 - slot.y * 84;
            return (
              <div key={sp.p.id} className={`ff-dot ${side === 0 ? 'home' : 'away'} ${side === humanSide ? 'mine' : ''}`} style={{ left: `${x}%`, top: `${y}%` }} title={shortPlayerName(sp.p)}>
                <span className={`ff-rate ${sp.rating >= 7.5 ? 'hi' : sp.rating < 6 ? 'lo' : ''}`}>{sp.rating.toFixed(1)}</span>
                <i className="ff-cond" style={{ width: `${Math.max(8, sp.cond)}%`, background: sp.cond < EXHAUSTED_COND ? 'var(--danger)' : sp.cond < 55 ? 'var(--warn)' : 'var(--good)' }} />
              </div>
            );
          }),
        )}
      </div>
      <div className="ff-foot">
        <div className="ff-momentum">
          <span className="tiny">{t('ff.momentum')}</span>
          <div className="ff-bar">
            <i style={{ width: `${Math.round(momentum * 100)}%` }} />
          </div>
        </div>
        {card && (
          <div className="ff-card">
            <span className="ff-card-kind">{card.icon} <span className="ff-card-label">{t(`ff.cards.${card.kind}`)}</span></span>
            <b className="ellipsis ff-card-name">{card.name} <span className="tiny muted ff-card-team">· {card.team}</span></b>
            <span className="ff-card-stat ellipsis">{card.stat}</span>
          </div>
        )}
      </div>
    </div>
  );
}

function TeamTag({ name, media, rating, right }: { name: string; media: number; rating: number; right?: boolean }) {
  return (
    <div className="ff-team" style={{ textAlign: right ? 'right' : 'left' }}>
      <b className="ellipsis">{name}</b>
      <span className="tiny muted">{t('ff.media', { n: media })} · {t('ff.rating', { n: rating.toFixed(1) })}</span>
    </div>
  );
}

/** Ficha destacada que va rotando: la figura, el arquero, tu jugador más cansado. */
function spotlight(sim: MatchSim, humanSide: 0 | 1, events: number, turn: number) {
  const all = sim.teams.flatMap((tm) => tm.slots.filter((x): x is SimPlayer => !!x && x.onPitch));
  const evs = sim.events.slice(0, events);
  const cards: { kind: string; icon: string; name: string; team: string; stat: string }[] = [];
  const best = [...all].sort((a, b) => b.rating - a.rating)[0];
  if (best) {
    const g = best.goals ? ` · ⚽ ${best.goals}` : '';
    const a = best.assists ? ` · 🅰️ ${best.assists}` : '';
    cards.push({ kind: 'star', icon: '⭐', name: shortPlayerName(best.p), team: sim.teams[best.side].input.name, stat: `${best.rating.toFixed(1)}${g}${a}` });
  }
  // arqueros: atajadas hasta ahora
  for (const side of [0, 1] as const) {
    const gk = sim.teams[side].slots.find((x) => x?.onPitch && FORMATIONS[sim.teams[side].tactics.formation]?.[x.slot]?.pos === 'GK');
    if (!gk) continue;
    const saves = evs.filter((e) => e.type === 'save' && e.otherId === gk.p.id).length;
    const against = evs.filter((e) => e.side !== side && (e.type === 'save' || e.type === 'goal')).length;
    if (against > 0) cards.push({ kind: 'keeper', icon: '🧤', name: shortPlayerName(gk.p), team: sim.teams[side].input.name, stat: t('ff.saves', { s: saves, n: against }) });
  }
  // tu jugador más cansado (para decidir un cambio)
  const tired = all.filter((x) => x.side === humanSide).sort((a, b) => a.cond - b.cond)[0];
  if (tired && tired.cond < 60) cards.push({ kind: 'tired', icon: '😮‍💨', name: shortPlayerName(tired.p), team: sim.teams[humanSide].input.name, stat: t('ff.cond', { n: Math.round(tired.cond) }) });
  return cards.length ? cards[turn % cards.length] : null;
}
