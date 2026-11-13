/**
 * ESTRATEGIA EN VIVO
 * Un mánager se adapta al partido: estrategias rápidas de un toque y un asistente que lee
 * el partido (resultado, minuto, dominio, estilo del rival, cansancio) y propone cambios.
 * Todo lo que propone es una táctica normal: el rival (IA) también puede adaptarse.
 */
import type { MatchSim } from '../engine/match';
import type { Tactics } from '../engine/types';
import { t, tl } from '../i18n';
import { useGame } from '../store/game';
import { controlOf } from '../net/onlineMatch';

type Patch = Partial<Omit<Tactics, 'instructions' | 'formation'>>;

export interface Preset {
  id: string;
  icon: string;
  patch: Patch;
}

/** Estrategias de un toque. */
export const PRESETS: Preset[] = [
  { id: 'allOut', icon: '⚔️', patch: { mentality: 2, pressing: 2, defensiveLine: 2, counterAttack: false } },
  { id: 'attack', icon: '📈', patch: { mentality: 1, defensiveLine: 1, counterAttack: false } },
  { id: 'balanced', icon: '⚖️', patch: { mentality: 0, pressing: 1, defensiveLine: 1, tackling: 1, counterAttack: false } },
  { id: 'counter', icon: '⚡', patch: { mentality: -1, defensiveLine: 0, counterAttack: true } },
  { id: 'close', icon: '🛡️', patch: { mentality: -2, pressing: 0, defensiveLine: 0, tackling: 1, defWidth: 1, counterAttack: true } },
  { id: 'press', icon: '🔥', patch: { pressing: 2, defensiveLine: 2 } },
  { id: 'wings', icon: '↔️', patch: { focus: 'wings' } },
  { id: 'center', icon: '🎯', patch: { focus: 'center' } },
  { id: 'long', icon: '🚀', patch: { passing: 'long' } },
  { id: 'short', icon: '🔁', patch: { passing: 'short' } },
];

const matches = (tc: Tactics, p: Patch) => (Object.keys(p) as (keyof Patch)[]).every((k) => (tc[k] ?? 1) === p[k]);

export interface Suggestion {
  id: string;
  icon: string;
  /** clave i18n del motivo y sus datos */
  why: string;
  params?: Record<string, string | number>;
  /** estrategia a aplicar (o abrir los cambios de jugadores) */
  patch?: Patch;
  subs?: boolean;
}

/** El asistente lee el partido tal como lo está viendo el mánager (minuto y marcador mostrados). */
export function suggest(sim: MatchSim, side: 0 | 1, minute: number, score: [number, number]): Suggestion[] {
  const me = sim.teams[side];
  const rival = sim.teams[1 - side];
  const mine = me.tactics;
  const vs = rival.tactics;
  const st = sim.stats;
  const opp = (1 - side) as 0 | 1;
  const diff = score[side] - score[opp];
  const left = Math.max(0, (sim.extra ? 120 : 90) - minute);
  const out: Suggestion[] = [];
  const add = (s: Suggestion) => {
    if (s.patch && matches(mine, s.patch)) return; // ya está aplicada
    if (!out.some((x) => x.id === s.id)) out.push(s);
  };

  // resultado y reloj
  if (diff < 0 && minute >= 60) add({ id: 'allOut', icon: '⚔️', why: 'strategy.why.losingLate', params: { n: left }, patch: PRESETS[0].patch });
  else if (diff < 0 && minute >= 30) add({ id: 'attack', icon: '📈', why: 'strategy.why.losing', patch: PRESETS[1].patch });
  if (diff === 1 && minute >= 70) add({ id: 'close', icon: '🛡️', why: 'strategy.why.protect', params: { n: left }, patch: PRESETS[4].patch });
  if (diff >= 2 && minute >= 60) add({ id: 'counter', icon: '⚡', why: 'strategy.why.comfortable', patch: PRESETS[3].patch });

  // dominio
  const pos = st.possession[0] + st.possession[1] || 1;
  const myPos = st.possession[side] / pos;
  if (minute >= 20 && myPos < 0.4 && st.shots[opp] >= st.shots[side] + 3) {
    add({ id: 'counter', icon: '⚡', why: 'strategy.why.dominated', params: { p: Math.round(myPos * 100) }, patch: PRESETS[3].patch });
  }
  if (minute >= 25 && myPos > 0.6 && st.shots[side] <= st.shots[opp] && diff <= 0) {
    add({ id: vs.focus === 'center' || (vs.defWidth ?? 1) === 0 ? 'wings' : 'center', icon: '🧩', why: 'strategy.why.sterile', params: { p: Math.round(myPos * 100) }, patch: (vs.defWidth ?? 1) === 0 ? { focus: 'wings' } : { focus: 'center' } });
  }

  // leer el estilo del rival (el ciclo táctico)
  if (vs.pressing === 2 && mine.passing === 'short') add({ id: 'long', icon: '🚀', why: 'strategy.why.theyPress', patch: { passing: 'long' } });
  if (vs.passing === 'short' && mine.pressing < 2) add({ id: 'press', icon: '🔥', why: 'strategy.why.theyShort', patch: { pressing: 2 } });
  if ((vs.mentality >= 1 || vs.defensiveLine === 2) && !mine.counterAttack) add({ id: 'counterVs', icon: '⚡', why: 'strategy.why.theyHigh', patch: { counterAttack: true } });
  if (vs.focus === 'wings' && (mine.defWidth ?? 1) !== 2) add({ id: 'coverWings', icon: '🧱', why: 'strategy.why.theyWings', patch: { defWidth: 2 } });
  if (vs.focus === 'center' && (mine.defWidth ?? 1) !== 0) add({ id: 'closeCenter', icon: '🧱', why: 'strategy.why.theyCenter', patch: { defWidth: 0 } });

  // cansancio
  const tired = me.slots.filter((sp) => sp?.onPitch && sp.cond < 45).length;
  const subsLeft = 5 - me.subsUsed;
  if (tired >= 2 && subsLeft > 0) add({ id: 'subs', icon: '🔄', why: 'strategy.why.tired', params: { n: tired }, subs: true });
  // tarjetas: bajar la intensidad
  const booked = me.slots.filter((sp) => sp?.onPitch && sp.yellow > 0).length;
  if (booked >= 3 && mine.tackling === 2) add({ id: 'calm', icon: '🟨', why: 'strategy.why.booked', params: { n: booked }, patch: { tackling: 1 } });

  return out.slice(0, 3);
}

/** Panel de estrategia: el asistente arriba y las estrategias de un toque abajo. */
export function StrategyPanel({ sim, side, minute, score, onChange, onSubs }: {
  sim: MatchSim;
  side: 0 | 1;
  minute: number;
  score: [number, number];
  onChange: () => void;
  onSubs: () => void;
}) {
  const toast = useGame((s) => s.toast);
  const mine = sim.teams[side].tactics;
  const apply = (p: Patch, name: string) => {
    if (sim.finished) return;
    controlOf(sim).setTactics(side, { ...mine, ...p, instructions: [...mine.instructions] });
    toast(t('strategy.applied', { name }), 'good');
    onChange();
  };
  const tips = sim.finished ? [] : suggest(sim, side, minute, score);
  return (
    <div className="card flat strategy">
      <div className="row between wrap" style={{ gap: 6 }}>
        <b>🧠 {t('strategy.title')}</b>
        <span className="tiny muted">{t('strategy.current', { m: tl('tactics.mentalities')[mine.mentality + 2] ?? '' })}</span>
      </div>
      {tips.length > 0 && (
        <div className="col" style={{ gap: 6, marginTop: 8 }}>
          {tips.map((s) => (
            <div key={s.id} className="tip row between" style={{ gap: 8 }}>
              <span className="small">
                {s.icon} {t(s.why, s.params)}
              </span>
              <button
                className="btn sm primary"
                onClick={() => (s.subs ? onSubs() : s.patch && apply(s.patch, t(`strategy.names.${s.id}`)))}
              >
                {s.subs ? t('strategy.doSubs') : t('strategy.apply')}
              </button>
            </div>
          ))}
        </div>
      )}
      <div className="row wrap" style={{ gap: 6, marginTop: 10 }}>
        {PRESETS.map((p) => (
          <button
            key={p.id}
            className={`btn sm ${matches(mine, p.patch) ? 'accent' : ''}`}
            disabled={sim.finished}
            title={t(`strategy.desc.${p.id}`)}
            onClick={() => apply(p.patch, t(`strategy.names.${p.id}`))}
          >
            {p.icon} {t(`strategy.names.${p.id}`)}
          </button>
        ))}
      </div>
    </div>
  );
}
