/**
 * LA CIUDAD DEPORTIVA DEL CLUB: las instalaciones dibujadas como un pueblo que, a medida que se
 * mejoran, se va convirtiendo en ciudad. Cada instalación es un edificio que crece con su nivel
 * (el estadio suma tribunas, luces y techo; el centro médico, pisos y helipuerto...) y el fondo
 * pasa de casitas a rascacielos según el promedio. Tocar un edificio lleva a su tarjeta.
 */
import type { ReactNode } from 'react';
import { humanClub, now, type GameState } from '../engine/career';
import { kitsOf } from '../engine/design';
import { FACILITY_KINDS, MAX_FACILITY_LEVEL } from '../engine/facilities';
import type { FacilityKind } from '../engine/types';
import { t } from '../i18n';

const ICON: Record<FacilityKind, string> = { stadium: '🏟️', training: '🏋️', medical: '🏥', youth: '🌱', scouting: '🔭', shop: '🛍️' };

const W = 900;
const H = 330;
/** línea del piso */
const G = 262;

/** etapas de la ciudad según el promedio de niveles */
export function townStage(avg: number): 0 | 1 | 2 | 3 {
  return avg < 2.5 ? 0 : avg < 4.5 ? 1 : avg < 6.5 ? 2 : 3;
}

// número pseudoaleatorio estable
const rnd = (i: number) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

function Windows({ x, y, w, h, cols, rows, lit = 0.35, seed = 0 }: { x: number; y: number; w: number; h: number; cols: number; rows: number; lit?: number; seed?: number }) {
  const out: ReactNode[] = [];
  const cw = w / cols;
  const rh = h / rows;
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      out.push(<rect key={`${r}-${c}`} x={x + c * cw + cw * 0.22} y={y + r * rh + rh * 0.22} width={cw * 0.56} height={rh * 0.5} rx={1} fill={rnd(seed + r * 31 + c) < lit ? '#fde68a' : '#93c5fd'} opacity={0.9} />);
  return <>{out}</>;
}

// ------------------------------------------------------------------ fondo: de pueblo a metrópolis

function Skyline({ stage }: { stage: 0 | 1 | 2 | 3 }) {
  const out: ReactNode[] = [];
  let x = 0;
  let i = 0;
  while (x < W) {
    const r = rnd(i + 7);
    if (stage === 0) {
      // casitas con techo a dos aguas
      const w = 34 + r * 18;
      const h = 18 + r * 12;
      out.push(
        <g key={i} opacity={0.75}>
          <rect x={x} y={G - 40 - h} width={w} height={h} fill="#cbd5e1" />
          <path d={`M${x - 3} ${G - 40 - h} L${x + w / 2} ${G - 58 - h} L${x + w + 3} ${G - 40 - h} Z`} fill="#b45309" />
          <rect x={x + w * 0.4} y={G - 40 - h * 0.55} width={w * 0.2} height={h * 0.55} fill="#78350f" />
        </g>,
      );
      x += w + 14 + r * 20;
    } else {
      const maxH = [0, 60, 110, 175][stage];
      const w = stage === 3 ? 30 + r * 26 : 34 + r * 24;
      const h = maxH * (0.45 + r * 0.55);
      const top = G - 36 - h;
      out.push(
        <g key={i} opacity={0.8}>
          <rect x={x} y={top} width={w} height={h} fill={['#94a3b8', '#7c8ea8', '#64748b'][i % 3]} />
          <Windows x={x + 2} y={top + 4} w={w - 4} h={h - 8} cols={Math.max(2, Math.round(w / 11))} rows={Math.max(2, Math.round(h / 14))} lit={stage === 3 ? 0.5 : 0.25} seed={i * 13} />
          {stage === 3 && r > 0.6 && <line x1={x + w / 2} y1={top} x2={x + w / 2} y2={top - 18} stroke="#475569" strokeWidth={2} />}
          {stage === 3 && r > 0.6 && <circle cx={x + w / 2} cy={top - 19} r={2.2} fill="#ef4444" />}
        </g>,
      );
      x += w + 4 + r * 10;
    }
    i++;
  }
  return <>{out}</>;
}

function Tree({ x, s = 1 }: { x: number; s?: number }) {
  return (
    <g>
      <rect x={x - 2 * s} y={G - 14 * s} width={4 * s} height={14 * s} fill="#78350f" />
      <circle cx={x} cy={G - 20 * s} r={10 * s} fill="#15803d" />
      <circle cx={x - 6 * s} cy={G - 15 * s} r={7 * s} fill="#16a34a" />
    </g>
  );
}

// ------------------------------------------------------------------ edificios

function Stadium({ lv, c1, c2 }: { lv: number; c1: string; c2: string }) {
  const cx = 365;
  const w = 170 + lv * 15;
  const h = 34 + lv * 8;
  const tiers = Math.min(4, Math.ceil(lv / 2));
  const top = G - h;
  const l = cx - w / 2;
  const r = cx + w / 2;
  return (
    <g>
      {/* torres de luz (nivel 3+) */}
      {lv >= 3 &&
        [l + 8, r - 8].map((x) => (
          <g key={x}>
            <line x1={x} y1={G} x2={x} y2={top - 34} stroke="#475569" strokeWidth={3} />
            <rect x={x - 9} y={top - 44} width={18} height={10} rx={2} fill="#fef3c7" stroke="#475569" />
          </g>
        ))}
      {/* tribunas */}
      <path d={`M${l} ${G} L${l + 14} ${top} L${r - 14} ${top} L${r} ${G} Z`} fill={c1} />
      {Array.from({ length: tiers }, (_, i) => {
        const y = top + ((i + 1) * h) / (tiers + 1);
        const k = ((i + 1) / (tiers + 1)) * 14;
        return <line key={i} x1={l + 14 - k} y1={y} x2={r - 14 + k} y2={y} stroke={c2} strokeWidth={3} opacity={0.85} />;
      })}
      {/* hinchada (puntitos) */}
      {Array.from({ length: 10 + lv * 6 }, (_, i) => (
        <circle key={i} cx={l + 20 + rnd(i) * (w - 40)} cy={top + 6 + rnd(i + 99) * (h - 14)} r={1.6} fill={i % 2 ? '#f8fafc' : c2} opacity={0.8} />
      ))}
      {/* techo (nivel 6+) */}
      {lv >= 6 && <path d={`M${l + 4} ${top + 4} Q${cx} ${top - 26 - lv * 2} ${r - 4} ${top + 4}`} fill="none" stroke="#e2e8f0" strokeWidth={6} />}
      {/* entrada y cartel */}
      <rect x={cx - 22} y={G - 22} width={44} height={22} rx={3} fill="#1e293b" />
      <rect x={cx - 40} y={top - 14} width={80} height={13} rx={3} fill={c2} />
      {lv >= 8 && <rect x={cx - 34} y={top - 40} width={68} height={22} rx={3} fill="#0f172a" stroke="#38bdf8" />}
    </g>
  );
}

function Training({ lv }: { lv: number }) {
  const x0 = 535;
  const fw = 80 + lv * 4;
  const gh = 18 + lv * 9;
  return (
    <g>
      {/* gimnasio */}
      <rect x={x0} y={G - gh} width={46} height={gh} fill="#e2e8f0" />
      <rect x={x0} y={G - gh} width={46} height={6} fill="#475569" />
      <Windows x={x0 + 3} y={G - gh + 8} w={40} h={gh - 12} cols={3} rows={Math.max(1, Math.round(gh / 16))} seed={5} />
      {/* cancha de práctica */}
      <rect x={x0 + 50} y={G - 12} width={fw} height={12} fill="#22c55e" stroke="#f8fafc" strokeWidth={1} />
      <line x1={x0 + 50 + fw / 2} y1={G - 12} x2={x0 + 50 + fw / 2} y2={G} stroke="#f8fafc" />
      <rect x={x0 + 50 + fw - 6} y={G - 22} width={6} height={10} fill="none" stroke="#f8fafc" strokeWidth={1.5} />
      {/* domo (nivel 5+) */}
      {lv >= 5 && <path d={`M${x0 + 52} ${G - 12} Q${x0 + 50 + fw / 2} ${G - 46 - lv * 2} ${x0 + 48 + fw} ${G - 12}`} fill="#bfdbfe" opacity={0.55} stroke="#93c5fd" />}
    </g>
  );
}

function Medical({ lv }: { lv: number }) {
  const x0 = 680;
  const floors = 1 + Math.floor(lv / 1.4);
  const fh = 15;
  const h = floors * fh + 6;
  return (
    <g>
      <rect x={x0} y={G - h} width={66} height={h} fill="#f8fafc" />
      <Windows x={x0 + 3} y={G - h + 4} w={60} h={h - 12} cols={4} rows={floors} lit={0.15} seed={21} />
      <rect x={x0 + 24} y={G - 12} width={18} height={12} fill="#38bdf8" />
      {/* cruz */}
      <rect x={x0 + 28} y={G - h - 18} width={10} height={18} fill="#ef4444" />
      <rect x={x0 + 24} y={G - h - 13} width={18} height={8} fill="#ef4444" />
      {/* helipuerto (nivel 7+) */}
      {lv >= 7 && (
        <g>
          <ellipse cx={x0 + 50} cy={G - h - 2} rx={13} ry={3} fill="#334155" />
          <text x={x0 + 50} y={G - h} fontSize={6} textAnchor="middle" fill="#facc15" fontWeight={800}>H</text>
        </g>
      )}
    </g>
  );
}

function Youth({ lv }: { lv: number }) {
  const x0 = 112;
  const floors = 1 + Math.floor(lv / 2);
  const h = floors * 16 + 6;
  const w = 74;
  return (
    <g>
      <rect x={x0} y={G - h} width={w} height={h} fill="#fde68a" />
      {lv < 4 ? <path d={`M${x0 - 4} ${G - h} L${x0 + w / 2} ${G - h - 22} L${x0 + w + 4} ${G - h} Z`} fill="#b91c1c" /> : <rect x={x0 - 2} y={G - h - 5} width={w + 4} height={5} fill="#92400e" />}
      <Windows x={x0 + 3} y={G - h + 4} w={w - 6} h={h - 14} cols={4} rows={floors} seed={41} />
      <rect x={x0 + w / 2 - 7} y={G - 12} width={14} height={12} fill="#92400e" />
      {/* canchita */}
      <rect x={x0 + w + 4} y={G - 7} width={18 + lv * 2} height={7} fill="#4ade80" stroke="#f8fafc" strokeWidth={0.8} />
      {/* bandera */}
      <line x1={x0 + 6} y1={G - h - (lv < 4 ? 8 : 5)} x2={x0 + 6} y2={G - h - 28} stroke="#475569" strokeWidth={1.5} />
      <path d={`M${x0 + 6} ${G - h - 28} l12 4 l-12 4 Z`} fill="#22c55e" />
    </g>
  );
}

function Scouting({ lv }: { lv: number }) {
  const cx = 52;
  const h = 46 + lv * 15;
  return (
    <g>
      <path d={`M${cx - 12} ${G} L${cx - 4} ${G - h} L${cx + 4} ${G - h} L${cx + 12} ${G} Z`} fill="#94a3b8" />
      {Array.from({ length: Math.floor(h / 22) }, (_, i) => (
        <line key={i} x1={cx - 11 + (i * 22 * 8) / h} y1={G - i * 22} x2={cx + 11 - (i * 22 * 8) / h} y2={G - (i + 1) * 22} stroke="#64748b" strokeWidth={1} />
      ))}
      {/* cabina con telescopio */}
      <rect x={cx - 14} y={G - h - 16} width={28} height={16} rx={3} fill="#334155" />
      <rect x={cx - 10} y={G - h - 12} width={20} height={6} fill="#93c5fd" />
      <line x1={cx + 8} y1={G - h - 16} x2={cx + 22} y2={G - h - 26} stroke="#e2e8f0" strokeWidth={4} strokeLinecap="round" />
      {/* antena parabólica (nivel 5+) y luz (nivel 8) */}
      {lv >= 5 && <path d={`M${cx - 16} ${G - h - 22} a9 9 0 0 1 14 -8`} fill="none" stroke="#e2e8f0" strokeWidth={3} />}
      {lv >= 8 && <circle cx={cx} cy={G - h - 22} r={2.5} fill="#ef4444" />}
    </g>
  );
}

function Shop({ lv, c1, c2 }: { lv: number; c1: string; c2: string }) {
  const x0 = 776;
  const floors = lv < 3 ? 1 : lv < 5 ? 2 : lv < 7 ? 3 : 4;
  const h = floors * 18 + 4;
  const w = 58 + lv * 4;
  return (
    <g>
      <rect x={x0} y={G - h} width={w} height={h} fill={lv >= 7 ? '#7dd3fc' : '#f1f5f9'} opacity={lv >= 7 ? 0.9 : 1} />
      {lv >= 7 ? (
        Array.from({ length: Math.floor(w / 10) }, (_, i) => <line key={i} x1={x0 + i * 10} y1={G - h} x2={x0 + i * 10} y2={G} stroke="#0ea5e9" strokeWidth={1} />)
      ) : (
        <Windows x={x0 + 3} y={G - h + 4} w={w - 6} h={Math.max(4, h - 26)} cols={4} rows={Math.max(1, floors - 1)} seed={61} />
      )}
      {/* toldo a rayas con los colores del club */}
      {Array.from({ length: 6 }, (_, i) => (
        <rect key={i} x={x0 - 3 + (i * (w + 6)) / 6} y={G - 22} width={(w + 6) / 6} height={7} fill={i % 2 ? c2 : c1} />
      ))}
      <rect x={x0 + 6} y={G - 15} width={w - 12} height={15} fill="#1e293b" opacity={0.8} />
      {lv >= 5 && <rect x={x0 + 8} y={G - h - 12} width={w - 16} height={11} rx={2} fill={c1} />}
    </g>
  );
}

/** grúa trabajando (mejora en curso) */
function Crane({ x, top }: { x: number; top: number }) {
  return (
    <g>
      <line x1={x} y1={G} x2={x} y2={top} stroke="#f59e0b" strokeWidth={3} />
      <line x1={x - 14} y1={top} x2={x + 44} y2={top} stroke="#f59e0b" strokeWidth={3} />
      <line x1={x + 38} y1={top} x2={x + 38} y2={top + 26} stroke="#334155" strokeWidth={1} />
      <rect x={x + 33} y={top + 26} width={10} height={6} fill="#64748b" />
      <rect x={x - 6} y={top + 2} width={12} height={8} fill="#334155" />
    </g>
  );
}

/** lugar de cada instalación (para tocarla y para la grúa) */
const PLOT: Record<FacilityKind, { x0: number; x1: number; crane: number; top: (lv: number) => number }> = {
  scouting: { x0: 18, x1: 92, crane: 70, top: (lv) => G - 80 - lv * 15 },
  youth: { x0: 104, x1: 212, crane: 168, top: (lv) => G - 60 - lv * 8 },
  stadium: { x0: 222, x1: 508, crane: 470, top: (lv) => G - 95 - lv * 8 },
  training: { x0: 524, x1: 668, crane: 600, top: (lv) => G - 60 - lv * 9 },
  medical: { x0: 672, x1: 760, crane: 735, top: (lv) => G - 60 - lv * 11 },
  shop: { x0: 768, x1: 892, crane: 850, top: (lv) => G - 60 - lv * 7 },
};

export function TownView({ g, onPick }: { g: GameState; onPick?: (k: FacilityKind) => void }) {
  const club = humanClub(g);
  const kits = kitsOf(club);
  const c1 = kits.home.primary;
  const c2 = kits.home.secondary;
  const f = club.facilities;
  const total = FACILITY_KINDS.reduce((a, k) => a + f[k].level, 0);
  const avg = total / FACILITY_KINDS.length;
  const stage = townStage(avg);
  const t0 = now(g);
  const nextStageAt = [2.5, 4.5, 6.5][stage];
  // cielo según lo alta que es la ciudad (un pueblo no necesita tanto cielo)
  const top = [95, 70, 25, 0][stage];
  const toNext = nextStageAt ? Math.max(0, Math.ceil(nextStageAt * FACILITY_KINDS.length - total)) : 0;

  return (
    <div className="card town" data-tour="town">
      <div className="card-title">
        <h3>🏙️ {t('town.title')}: {t(`town.stage.${stage}`)}</h3>
        <span className="chip">{t('common.level', { n: avg.toFixed(1) })} / {MAX_FACILITY_LEVEL}</span>
      </div>
      <svg viewBox={`0 ${top} ${W} ${H - top}`} width="100%" role="img" aria-label={t(`town.stage.${stage}`)} style={{ display: 'block', borderRadius: 12 }}>
        <defs>
          <linearGradient id="town-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={stage === 3 ? '#1e3a8a' : '#38bdf8'} />
            <stop offset="1" stopColor={stage === 3 ? '#7c3aed' : '#bae6fd'} />
          </linearGradient>
        </defs>
        <rect x={0} y={0} width={W} height={H} fill="url(#town-sky)" />
        {stage < 3 ? <circle cx={830} cy={top + 34} r={20} fill="#fde047" /> : <circle cx={830} cy={top + 34} r={16} fill="#f1f5f9" />}
        <Skyline stage={stage} />
        {/* el terreno donde está la ciudad (los edificios del fondo apoyan acá) */}
        <rect x={0} y={G - 36} width={W} height={36} fill={stage === 3 ? '#3f6212' : '#65a30d'} />
        {/* pasto, vereda y calle */}
        <rect x={0} y={G} width={W} height={H - G} fill="#4d7c0f" />
        <rect x={0} y={G + 8} width={W} height={26} fill="#334155" />
        {Array.from({ length: 18 }, (_, i) => <rect key={i} x={i * 52 + 10} y={G + 20} width={26} height={3} fill="#f8fafc" opacity={0.8} />)}
        {stage <= 1 && [240, 520, 760, 98].map((x, i) => <Tree key={i} x={x} s={0.9} />)}
        <Scouting lv={f.scouting.level} />
        <Youth lv={f.youth.level} />
        <Stadium lv={f.stadium.level} c1={c1} c2={c2} />
        <Training lv={f.training.level} />
        <Medical lv={f.medical.level} />
        <Shop lv={f.shop.level} c1={c1} c2={c2} />
        {FACILITY_KINDS.map((k) => {
          const p = PLOT[k];
          const busy = !!f[k].upgradeEndsAt && f[k].upgradeEndsAt! > t0;
          return (
            <g key={k} onClick={() => onPick?.(k)} style={{ cursor: onPick ? 'pointer' : undefined }}>
              <title>{`${t(`club.names.${k}`)} · ${t('common.level', { n: f[k].level })}`}</title>
              {busy && <Crane x={p.crane} top={p.top(f[k].level)} />}
              {/* zona tocable */}
              <rect x={p.x0} y={20} width={p.x1 - p.x0} height={G - 20} fill="transparent" />
              {/* nivel */}
              <g transform={`translate(${(p.x0 + p.x1) / 2} ${G + 50})`}>
                <rect x={-30} y={-15} width={60} height={28} rx={14} fill={busy ? '#b45309' : '#0f172a'} opacity={0.9} />
                <text x={0} y={6} fontSize={17} textAnchor="middle" fill="#f8fafc" fontWeight={800}>
                  {busy ? '🏗️' : ICON[k]} {f[k].level}
                </text>
              </g>
            </g>
          );
        })}
      </svg>
      <div className="tiny muted" style={{ marginTop: 6 }}>
        {stage < 3 ? t('town.next', { n: toNext, next: t(`town.stage.${stage + 1}`) }) : t('town.max')} · {t('town.tap')}
      </div>
    </div>
  );
}
