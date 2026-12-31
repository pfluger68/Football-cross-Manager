/**
 * ESTRATEGIA EN VIVO
 * Un mánager se adapta al partido: estrategias rápidas de un toque y un asistente que lee
 * el partido (resultado, minuto, dominio, estilo del rival, cansancio) y propone cambios.
 * Todo lo que propone es una táctica normal: el rival (IA) también puede adaptarse.
 */
import type { MatchSim } from '../engine/match';
import type { Tactics } from '../engine/types';
import { t } from '../i18n';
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

/**
 * Grupos de la estrategia rápida: siempre hay una opción elegida en cada uno (actitud, por dónde
 * atacar, tipo de pase) y la presión alta es un interruptor aparte que no cambia la actitud.
 */
const ATTITUDES: { id: string; icon: string; m: Tactics['mentality']; patch: Patch }[] = [
  { id: 'allOut', icon: '⚔️', m: 2, patch: { mentality: 2, defensiveLine: 2, counterAttack: false } },
  { id: 'attack', icon: '📈', m: 1, patch: { mentality: 1, defensiveLine: 1, counterAttack: false } },
  { id: 'balanced', icon: '⚖️', m: 0, patch: { mentality: 0, defensiveLine: 1, tackling: 1, counterAttack: false } },
  { id: 'counter', icon: '⚡', m: -1, patch: { mentality: -1, defensiveLine: 0, counterAttack: true } },
  { id: 'close', icon: '🛡️', m: -2, patch: { mentality: -2, defensiveLine: 0, tackling: 1, defWidth: 1, counterAttack: true } },
];
const FOCUS: Tactics['focus'][] = ['center', 'mixed', 'wings'];
const PASSES: Tactics['passing'][] = ['short', 'mixed', 'long'];

/** Panel de estrategia: el asistente arriba y la estrategia por grupos abajo. */
export function StrategyPanel({ sim, side, minute, score, onChange, onSubs }: {
  sim: MatchSim;
  side: 0 | 1;
  minute: number;
  score: [number, number];
  onChange: () => void;
  onSubs: () => void;
}) {
  const mine = sim.teams[side].tactics;
  // (sin aviso: la opción elegida queda iluminada)
  const apply = (p: Patch) => {
    if (sim.finished) return;
    controlOf(sim).setTactics(side, { ...mine, ...p, instructions: [...mine.instructions] });
    onChange();
  };
  const tips = sim.finished ? [] : suggest(sim, side, minute, score);
  const att = ATTITUDES.find((a) => a.m === mine.mentality) ?? ATTITUDES[2];
  const press = mine.pressing === 2;
  const off = sim.finished;
  return (
    <div className="card flat strategy">
      <b>🧠 {t('strategy.title')}</b>
      {tips.length > 0 && (
        <div className="col" style={{ gap: 6, marginTop: 8 }}>
          {tips.map((s) => (
            <div key={s.id} className="tip row between" style={{ gap: 8 }}>
              <span className="small">
                {s.icon} {t(s.why, s.params)}
              </span>
              <button className="btn sm primary" onClick={() => (s.subs ? onSubs() : s.patch && apply(s.patch))}>
                {s.subs ? t('strategy.doSubs') : t('strategy.apply')}
              </button>
            </div>
          ))}
        </div>
      )}
      <div className="strat-group">
        <span className="strat-label">{t('strategy.groups.attitude')}</span>
        <div className="strat-seg five" role="radiogroup" aria-label={t('strategy.groups.attitude')}>
          {ATTITUDES.map((a) => (
            <button key={a.id} role="radio" aria-checked={a === att} className={a === att ? 'on' : ''} disabled={off} onClick={() => apply(a.patch)}>
              <span aria-hidden>{a.icon}</span>
              <span>{t(`strategy.short.${a.id}`)}</span>
            </button>
          ))}
        </div>
        <span className="tiny muted strat-desc">{t(`strategy.desc.${att.id}`)}</span>
      </div>
      <div className="strat-group">
        <span className="strat-label">{t('strategy.groups.focus')}</span>
        <div className="strat-seg" role="radiogroup" aria-label={t('strategy.groups.focus')}>
          {FOCUS.map((f) => (
            <button key={f} role="radio" aria-checked={mine.focus === f} className={mine.focus === f ? 'on' : ''} disabled={off} onClick={() => apply({ focus: f })}>
              {t(`strategy.focus.${f}`)}
            </button>
          ))}
        </div>
      </div>
      <div className="strat-group">
        <span className="strat-label">{t('strategy.groups.passing')}</span>
        <div className="strat-seg" role="radiogroup" aria-label={t('strategy.groups.passing')}>
          {PASSES.map((f) => (
            <button key={f} role="radio" aria-checked={mine.passing === f} className={mine.passing === f ? 'on' : ''} disabled={off} onClick={() => apply({ passing: f })}>
              {t(`strategy.passing.${f}`)}
            </button>
          ))}
        </div>
      </div>
      <div className="row between" style={{ gap: 10, marginTop: 12 }}>
        <span>
          <b className="small">🔥 {t('strategy.names.press')}</b>
          <span className="tiny muted" style={{ display: 'block' }}>{t('strategy.pressHint')}</span>
        </span>
        <button
          className={`toggle ${press ? 'on' : ''}`}
          role="switch"
          aria-checked={press}
          aria-label={t('strategy.names.press')}
          disabled={off}
          onClick={() => apply({ pressing: press ? 1 : 2 })}
        />
      </div>
    </div>
  );
}
