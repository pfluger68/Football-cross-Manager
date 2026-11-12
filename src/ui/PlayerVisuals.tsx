import { overallAt, positionFamiliarity } from '../engine/player';
import type { Player, Position, Skill } from '../engine/types';
import { t } from '../i18n';
import { ovrColor } from './common';

type Axis = { key: string; skills: Skill[]; height?: boolean };

const OUTFIELD_AXES: Axis[] = [
  { key: 'attack', skills: ['finishing', 'dribbling'] },
  { key: 'creation', skills: ['passing', 'crossing'] },
  { key: 'defense', skills: ['tackling', 'marking', 'positioning'] },
  { key: 'aerial', skills: ['heading', 'strength'], height: true },
  { key: 'physical', skills: ['pace', 'stamina'] },
];
const GK_AXES: Axis[] = [
  { key: 'reflexes', skills: ['reflexes'] },
  { key: 'handling', skills: ['handling'] },
  { key: 'placement', skills: ['positioning'] },
  { key: 'aerial', skills: ['heading', 'strength'], height: true },
  { key: 'physical', skills: ['pace', 'stamina'] },
];

/** Gráfico radar de cinco áreas (distintas para arqueros y jugadores de campo). */
export function SkillRadar({ p }: { p: Player }) {
  const axes = p.position === 'GK' ? GK_AXES : OUTFIELD_AXES;
  const values = axes.map((a) => {
    let v = a.skills.reduce((acc, k) => acc + p.skills[k], 0) / a.skills.length;
    if (a.height) v += (p.height - 180) * 0.6; // la altura también cuenta en el juego aéreo
    return Math.max(1, Math.min(99, Math.round(v)));
  });
  const labels = axes.map((a) => t(`player.axes.${a.key}`));
  const cx = 150;
  const cy = 105;
  const R = 70;
  const pt = (i: number, v: number) => {
    const ang = -Math.PI / 2 + (i * 2 * Math.PI) / axes.length;
    return [cx + (Math.cos(ang) * R * v) / 100, cy + (Math.sin(ang) * R * v) / 100] as const;
  };
  return (
    <svg viewBox="0 0 300 210" width="100%" style={{ maxWidth: 300 }} role="img" aria-label={labels.map((l, i) => `${l} ${values[i]}`).join(', ')}>
      {[25, 50, 75, 100].map((r) => (
        <polygon key={r} points={axes.map((_, i) => pt(i, r).join(',')).join(' ')} fill="none" stroke="var(--line)" strokeWidth="1" />
      ))}
      {axes.map((_, i) => {
        const [x, y] = pt(i, 100);
        return <line key={i} x1={cx} y1={cy} x2={x} y2={y} stroke="var(--line)" strokeWidth="1" />;
      })}
      <polygon points={values.map((v, i) => pt(i, v).join(',')).join(' ')} fill="rgba(34, 211, 166, 0.28)" stroke="var(--accent)" strokeWidth="2" />
      {values.map((v, i) => {
        const [x, y] = pt(i, v);
        return <circle key={i} cx={x} cy={y} r="3.5" fill="var(--accent)" />;
      })}
      {labels.map((l, i) => {
        const [x, y] = pt(i, 122);
        const anchor = Math.abs(x - cx) < 10 ? 'middle' : x > cx ? 'start' : 'end';
        return (
          <text key={l} x={x} y={y + 4} textAnchor={anchor} fontSize="11" fill="var(--muted)" fontFamily="Inter, sans-serif">
            {l} <tspan fill="var(--text)" fontWeight="700">{values[i]}</tspan>
          </text>
        );
      })}
    </svg>
  );
}

const MAP: { pos: Position; x: number; y: number }[] = [
  { pos: 'GK', x: 50, y: 92 },
  { pos: 'DL', x: 14, y: 72 }, { pos: 'DC', x: 50, y: 74 }, { pos: 'DR', x: 86, y: 72 },
  { pos: 'DM', x: 50, y: 58 },
  { pos: 'ML', x: 14, y: 46 }, { pos: 'MC', x: 50, y: 44 }, { pos: 'MR', x: 86, y: 46 },
  { pos: 'AML', x: 14, y: 24 }, { pos: 'AMC', x: 50, y: 28 }, { pos: 'AMR', x: 86, y: 24 },
  { pos: 'ST', x: 50, y: 10 },
];

/** Mini cancha: cuánto rinde el jugador en cada puesto. */
export function PositionMap({ p }: { p: Player }) {
  return (
    <div className="pos-map">
      {MAP.map((m) => {
        const fam = positionFamiliarity(p, m.pos);
        const v = overallAt(p, m.pos);
        const natural = m.pos === p.position;
        return (
          <div
            key={m.pos}
            className={`pos-dot ${natural ? 'nat' : fam >= 1 ? 'alt' : fam >= 0.85 ? 'ok' : 'bad'}`}
            style={{ left: `${m.x}%`, top: `${m.y}%` }}
            title={`${t(`positions.${m.pos}`)}: ${v}`}
          >
            <span className="pos-lbl">{t(`positions.${m.pos}`)}</span>
            <span className="pos-v" style={{ color: fam >= 0.85 ? ovrColor(v) : undefined }}>{v}</span>
          </div>
        );
      })}
    </div>
  );
}

/** Últimas calificaciones, de la más vieja a la más nueva. */
export function RecentForm({ p }: { p: Player }) {
  const r = p.recent ?? [];
  if (!r.length) return <span className="tiny muted">{t('player.noMatches')}</span>;
  return (
    <div className="row" style={{ gap: 6 }}>
      {r.map((v, i) => (
        <span key={i} className="rating-pill" style={{ background: v >= 7.5 ? 'var(--good)' : v >= 6.5 ? '#a3e635' : v >= 6 ? 'var(--warn)' : 'var(--danger)' }}>
          {v.toFixed(1)}
        </span>
      ))}
    </div>
  );
}
