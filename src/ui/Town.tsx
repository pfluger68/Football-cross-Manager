/**
 * LA CIUDAD DEPORTIVA DEL CLUB, en vista isométrica (desde arriba, en diagonal a 45°):
 * el terreno del club en el centro con sus 6 instalaciones (el estadio en el medio) y la ciudad
 * alrededor. Cada instalación es un volumen que crece con su nivel (el estadio suma tribunas,
 * luces y techo; entrenamiento, más canchas; el médico, pisos y helipuerto...) y la ciudad de
 * alrededor pasa de casitas con árboles a rascacielos según el promedio de niveles.
 * Tocar un edificio lleva a su tarjeta para mejorarlo.
 */
import type { ReactNode } from 'react';
import { humanClub, now, type GameState } from '../engine/career';
import { kitsOf } from '../engine/design';
import { FACILITY_KINDS, MAX_FACILITY_LEVEL } from '../engine/facilities';
import type { FacilityKind } from '../engine/types';
import { t } from '../i18n';

const ICON: Record<FacilityKind, string> = { stadium: '🏟️', training: '🏋️', medical: '🏥', youth: '🌱', scouting: '🔭', shop: '🛍️' };

/** etapas de la ciudad según el promedio de niveles */
export function townStage(avg: number): 0 | 1 | 2 | 3 {
  return avg < 2.5 ? 0 : avg < 4.5 ? 1 : avg < 6.5 ? 2 : 3;
}

// ------------------------------------------------------------------ proyección isométrica

/** mitad del ancho y del alto de una baldosa en pantalla */
const TX = 22;
const TY = 11;
/** un punto del terreno (x, y en baldosas; z en píxeles de altura) en la pantalla */
const P = (x: number, y: number, z = 0): [number, number] => [(x - y) * TX, (x + y) * TY - z];
const pts = (a: [number, number][]) => a.map(([u, v]) => `${u.toFixed(1)},${v.toFixed(1)}`).join(' ');

// número pseudoaleatorio estable
const rnd = (i: number) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/** aclara (k > 1) u oscurece (k < 1) un color #rrggbb */
function shade(hex: string, k: number) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(k > 1 ? v + (255 - v) * (k - 1) : v * k)));
  return `rgb(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

/** rombo plano sobre el terreno (a la altura z) */
function Tile({ x, y, w, d, z = 0, fill, stroke }: { x: number; y: number; w: number; d: number; z?: number; fill: string; stroke?: string }) {
  return <polygon points={pts([P(x, y, z), P(x + w, y, z), P(x + w, y + d, z), P(x, y + d, z)])} fill={fill} stroke={stroke} strokeWidth={stroke ? 0.8 : 0} />;
}

/** ventanas sobre las dos caras que se ven */
function windowsOn(x: number, y: number, w: number, d: number, h: number, floors: number, seed: number, lit: number) {
  const out: ReactNode[] = [];
  const fh = h / floors;
  for (let f = 0; f < floors; f++) {
    const z0 = f * fh + fh * 0.3;
    const z1 = f * fh + fh * 0.75;
    const nl = Math.max(1, Math.round(w * 2));
    for (let i = 0; i < nl; i++) {
      const u0 = x + (i + 0.25) * (w / nl);
      const u1 = x + (i + 0.75) * (w / nl);
      out.push(<polygon key={`l${f}-${i}`} points={pts([P(u0, y + d, z0), P(u1, y + d, z0), P(u1, y + d, z1), P(u0, y + d, z1)])} fill={rnd(seed + f * 17 + i) < lit ? '#fde68a' : '#bfdbfe'} opacity={0.9} />);
    }
    const nr = Math.max(1, Math.round(d * 2));
    for (let i = 0; i < nr; i++) {
      const v0 = y + (i + 0.25) * (d / nr);
      const v1 = y + (i + 0.75) * (d / nr);
      out.push(<polygon key={`r${f}-${i}`} points={pts([P(x + w, v0, z0), P(x + w, v1, z0), P(x + w, v1, z1), P(x + w, v0, z1)])} fill={rnd(seed + f * 23 + i + 50) < lit ? '#fcd34d' : '#93c5fd'} opacity={0.85} />);
    }
  }
  return out;
}

/** volumen (caja) con techo y las dos paredes que se ven, con luz y sombra */
function Box({ x, y, w, d, h, color, roof, floors = 0, seed = 0, lit = 0.3, z = 0 }: { x: number; y: number; w: number; d: number; h: number; color: string; roof?: string; floors?: number; seed?: number; lit?: number; z?: number }) {
  return (
    <g>
      {/* pared izquierda (frente) */}
      <polygon points={pts([P(x, y + d, z), P(x + w, y + d, z), P(x + w, y + d, z + h), P(x, y + d, z + h)])} fill={shade(color, 0.82)} />
      {/* pared derecha */}
      <polygon points={pts([P(x + w, y, z), P(x + w, y + d, z), P(x + w, y + d, z + h), P(x + w, y, z + h)])} fill={shade(color, 0.62)} />
      {/* techo */}
      <polygon points={pts([P(x, y, z + h), P(x + w, y, z + h), P(x + w, y + d, z + h), P(x, y + d, z + h)])} fill={roof ?? shade(color, 1.15)} />
      {floors > 0 && <g transform={`translate(0 ${-z})`}>{windowsOn(x, y, w, d, h, floors, seed, lit)}</g>}
    </g>
  );
}

/** casita con techo a dos aguas */
function House({ x, y, w, d, h, wall, roof }: { x: number; y: number; w: number; d: number; h: number; wall: string; roof: string }) {
  const rh = h * 0.8;
  return (
    <g>
      <Box x={x} y={y} w={w} d={d} h={h} color={wall} />
      {/* techo: faldón del frente y el triángulo del costado */}
      <polygon points={pts([P(x, y + d, h), P(x + w, y + d, h), P(x + w, y + d / 2, h + rh), P(x, y + d / 2, h + rh)])} fill={roof} />
      <polygon points={pts([P(x + w, y, h), P(x + w, y + d, h), P(x + w, y + d / 2, h + rh)])} fill={shade(wall, 0.7)} />
      <polygon points={pts([P(x, y, h), P(x + w, y, h), P(x + w, y + d / 2, h + rh), P(x, y + d / 2, h + rh)])} fill={shade(roof, 0.75)} opacity={0} />
    </g>
  );
}

function Tree({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  const [u, v] = P(x, y);
  return (
    <g>
      <line x1={u} y1={v} x2={u} y2={v - 9 * s} stroke="#78350f" strokeWidth={2.2 * s} />
      <circle cx={u} cy={v - 13 * s} r={7 * s} fill="#15803d" />
      <circle cx={u - 3 * s} cy={v - 15 * s} r={4 * s} fill="#22c55e" />
    </g>
  );
}

/** cancha de fútbol plana (con franjas y líneas) */
function Pitch({ x, y, w, d, z = 0 }: { x: number; y: number; w: number; d: number; z?: number }) {
  const stripes: ReactNode[] = [];
  const n = 8;
  for (let i = 0; i < n; i++) stripes.push(<Tile key={i} x={x + (i * w) / n} y={y} w={w / n} d={d} z={z} fill={i % 2 ? '#22c55e' : '#16a34a'} />);
  const line = (a: [number, number], b: [number, number]) => <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="#f8fafc" strokeWidth={0.9} opacity={0.9} />;
  const m = 0.12;
  return (
    <g>
      {stripes}
      <polygon points={pts([P(x + m, y + m, z), P(x + w - m, y + m, z), P(x + w - m, y + d - m, z), P(x + m, y + d - m, z)])} fill="none" stroke="#f8fafc" strokeWidth={0.9} opacity={0.9} />
      {line(P(x + w / 2, y + m, z), P(x + w / 2, y + d - m, z))}
    </g>
  );
}

// ------------------------------------------------------------------ instalaciones

/** Estadio: recinto con tribunas que se ven desde adentro y la cancha en el medio. */
function Stadium({ lv, c1, c2 }: { lv: number; c1: string; c2: string }) {
  const s = 3.7 + lv * 0.22;
  const cx = 6.2;
  const cy = 6.2;
  const x0 = cx - s / 2;
  const y0 = cy - (s * 0.78) / 2;
  const w = s;
  const d = s * 0.78;
  const h = 10 + lv * 2.6;
  const m = 0.5 + lv * 0.03;
  const fan: ReactNode[] = [];
  // hinchada sobre las tribunas del fondo
  for (let i = 0; i < 26 + lv * 10; i++) {
    const back = rnd(i) < 0.5;
    const t = 0.15 + rnd(i + 3) * 0.75;
    const along = 0.08 + rnd(i + 7) * 0.84;
    const [u, v] = back ? P(x0 + m * t + along * (w - 2 * m * t), y0 + m * t, h * (1 - t)) : P(x0 + m * t, y0 + m * t + along * (d - 2 * m * t), h * (1 - t));
    fan.push(<circle key={i} cx={u} cy={v} r={1.2} fill={i % 3 ? '#f8fafc' : c2} opacity={0.85} />);
  }
  const lights = lv >= 3;
  return (
    <g>
      {/* tribunas del fondo (se ven por dentro) */}
      <polygon points={pts([P(x0, y0, h), P(x0 + w, y0, h), P(x0 + w - m, y0 + m, 0), P(x0 + m, y0 + m, 0)])} fill={shade(c1, 1.05)} />
      <polygon points={pts([P(x0, y0, h), P(x0 + m, y0 + m, 0), P(x0 + m, y0 + d - m, 0), P(x0, y0 + d, h)])} fill={shade(c1, 0.85)} />
      {/* escalones (franjas del otro color) */}
      {[0.33, 0.66].map((k) => (
        <g key={k}>
          <polyline points={pts([P(x0 + m * k, y0 + d - m * k, h * (1 - k)), P(x0 + m * k, y0 + m * k, h * (1 - k)), P(x0 + w - m * k, y0 + m * k, h * (1 - k))])} fill="none" stroke={c2} strokeWidth={1.4} opacity={0.8} />
        </g>
      ))}
      {fan}
      {/* la cancha */}
      <Pitch x={x0 + m} y={y0 + m} w={w - 2 * m} d={d - 2 * m} />
      {/* paredes de afuera del lado de la cámara */}
      <polygon points={pts([P(x0, y0 + d, 0), P(x0 + w, y0 + d, 0), P(x0 + w, y0 + d, h), P(x0, y0 + d, h)])} fill={shade(c1, 0.78)} />
      <polygon points={pts([P(x0 + w, y0, 0), P(x0 + w, y0 + d, 0), P(x0 + w, y0 + d, h), P(x0 + w, y0, h)])} fill={shade(c1, 0.6)} />
      {/* borde de arriba de las tribunas cercanas */}
      <polygon points={pts([P(x0, y0 + d, h), P(x0 + w, y0 + d, h), P(x0 + w - m, y0 + d - m, h * 0.82), P(x0 + m, y0 + d - m, h * 0.82)])} fill={shade(c1, 1.2)} />
      <polygon points={pts([P(x0 + w, y0, h), P(x0 + w, y0 + d, h), P(x0 + w - m, y0 + d - m, h * 0.82), P(x0 + w - m, y0 + m, h * 0.82)])} fill={shade(c1, 1.1)} />
      {/* franja con el otro color del club */}
      <polyline points={pts([P(x0, y0 + d, h * 0.55), P(x0 + w, y0 + d, h * 0.55), P(x0 + w, y0, h * 0.55)])} fill="none" stroke={c2} strokeWidth={2.4} />
      {/* techo (nivel 6+): un anillo sobre las tribunas */}
      {lv >= 6 && (
        <polygon points={pts([P(x0 - 0.15, y0 - 0.15, h + 10), P(x0 + w + 0.15, y0 - 0.15, h + 10), P(x0 + w + 0.15, y0 + d + 0.15, h + 10), P(x0 - 0.15, y0 + d + 0.15, h + 10)])} fill="none" stroke="#e2e8f0" strokeWidth={3.5} opacity={0.9} />
      )}
      {/* torres de luz (nivel 3+) */}
      {lights &&
        [
          [x0, y0],
          [x0 + w, y0],
          [x0 + w, y0 + d],
          [x0, y0 + d],
        ].map(([px, py], i) => {
          const [u, v] = P(px, py);
          const top = v - h - 26 - lv * 2;
          return (
            <g key={i}>
              <line x1={u} y1={v} x2={u} y2={top} stroke="#475569" strokeWidth={2} />
              <rect x={u - 5} y={top - 5} width={10} height={6} rx={1} fill="#fef9c3" stroke="#475569" strokeWidth={0.6} />
            </g>
          );
        })}
      {/* pantalla gigante (nivel 8) */}
      {lv >= 8 && <Box x={cx - 0.6} y={y0 - 0.35} w={1.2} d={0.2} h={14} z={h + 2} color="#0f172a" roof="#38bdf8" />}
    </g>
  );
}

/** Centro de entrenamiento: canchas (más con el nivel) y un gimnasio; domo desde el nivel 5. */
function Training({ lv }: { lv: number }) {
  const n = lv >= 7 ? 3 : lv >= 4 ? 2 : 1;
  const out: ReactNode[] = [];
  for (let i = 0; i < n; i++) out.push(<Pitch key={i} x={0.6} y={2.6 + i * 2.1} w={2.6} d={1.8} />);
  return (
    <g>
      {out}
      {lv >= 5 && (() => {
        const [u, v] = P(1.9, 3.5);
        return <ellipse cx={u} cy={v - 10} rx={34} ry={20} fill="#bfdbfe" opacity={0.5} stroke="#93c5fd" />;
      })()}
      <Box x={0.6} y={0.8} w={2.2} d={1.3} h={10 + lv * 4} color="#cbd5e1" floors={1 + Math.floor(lv / 3)} seed={5} />
    </g>
  );
}

/** Centro médico: más pisos con el nivel, cruz roja en el techo y helipuerto en el 7. */
function Medical({ lv }: { lv: number }) {
  const x = 9.4;
  const y = 1.0;
  const h = 14 + lv * 9;
  const [u, v] = P(x + 0.9, y + 0.9, h);
  return (
    <g>
      <Box x={x} y={y} w={1.8} d={1.8} h={h} color="#f1f5f9" floors={1 + Math.floor(lv / 1.4)} seed={21} lit={0.15} />
      {lv >= 7 ? (
        <g>
          <ellipse cx={u} cy={v} rx={13} ry={6.5} fill="#334155" />
          <text x={u} y={v + 3} fontSize={8} textAnchor="middle" fill="#facc15" fontWeight={800}>H</text>
        </g>
      ) : (
        <g>
          <rect x={u - 2.5} y={v - 6} width={5} height={12} fill="#ef4444" />
          <rect x={u - 7} y={v - 2} width={14} height={4} fill="#ef4444" />
        </g>
      )}
    </g>
  );
}

/** Cantera: escuelita con techo (después, edificio) y su canchita. */
function Youth({ lv }: { lv: number }) {
  const x = 0.8;
  const y = 9.4;
  const h = 10 + lv * 5;
  return (
    <g>
      <Pitch x={x + 2.3} y={y + 0.1} w={1.6} d={1.2} />
      {lv < 4 ? <House x={x} y={y} w={2} d={1.4} h={h} wall="#fde68a" roof="#b91c1c" /> : <Box x={x} y={y} w={2} d={1.4} h={h} color="#fcd34d" roof="#92400e" floors={1 + Math.floor(lv / 2)} seed={41} />}
    </g>
  );
}

/** Ojeadores: torre que crece, con cabina; antena parabólica desde el 5 y luz en el 8. */
function Scouting({ lv }: { lv: number }) {
  const x = 11.0;
  const y = 5.4;
  const h = 30 + lv * 11;
  const [u, v] = P(x + 0.3, y + 0.3, h + 10);
  return (
    <g>
      <Box x={x} y={y} w={0.6} d={0.6} h={h} color="#94a3b8" />
      <Box x={x - 0.25} y={y - 0.25} w={1.1} d={1.1} h={10} z={h} color="#334155" roof="#475569" />
      {lv >= 5 && <path d={`M${u - 10} ${v - 4} a8 8 0 0 1 14 -6`} fill="none" stroke="#e2e8f0" strokeWidth={2.5} />}
      {lv >= 8 && <circle cx={u} cy={v - 6} r={2.4} fill="#ef4444" />}
    </g>
  );
}

/** Tienda: kiosco con toldo de los colores del club → local → shopping vidriado. */
function Shop({ lv, c1, c2 }: { lv: number; c1: string; c2: string }) {
  const x = 9.7;
  const y = 8.9;
  const w = 1.4 + lv * 0.14;
  const d = 1.4 + lv * 0.1;
  const floors = lv < 3 ? 1 : lv < 5 ? 2 : lv < 7 ? 3 : 4;
  const h = 10 + floors * 9;
  const glass = lv >= 7;
  const aw: ReactNode[] = [];
  for (let i = 0; i < 6; i++) {
    const a = x + (i * w) / 6;
    const b = x + ((i + 1) * w) / 6;
    aw.push(<polygon key={i} points={pts([P(a, y + d, 9), P(b, y + d, 9), P(b, y + d + 0.35, 6), P(a, y + d + 0.35, 6)])} fill={i % 2 ? c2 : c1} />);
  }
  return (
    <g>
      <Box x={x} y={y} w={w} d={d} h={h} color={glass ? '#7dd3fc' : '#f1f5f9'} roof={lv >= 5 ? c1 : undefined} floors={glass ? 0 : floors} seed={61} />
      {glass && windowsOn(x, y, w, d, h, floors, 61, 0.6)}
      {aw}
    </g>
  );
}

/** grúa (mejora en curso) */
function Crane({ x, y, h }: { x: number; y: number; h: number }) {
  const [u, v] = P(x, y);
  const top = v - h;
  return (
    <g>
      <line x1={u} y1={v} x2={u} y2={top} stroke="#f59e0b" strokeWidth={2.4} />
      <line x1={u - 10} y1={top} x2={u + 34} y2={top + 4} stroke="#f59e0b" strokeWidth={2.4} />
      <line x1={u + 28} y1={top + 3} x2={u + 28} y2={top + 22} stroke="#334155" strokeWidth={0.8} />
      <rect x={u + 24} y={top + 22} width={8} height={5} fill="#64748b" />
    </g>
  );
}

/** dónde está cada instalación (centro, para tocarla, el cartel y la grúa) */
const SPOT: Record<FacilityKind, { x: number; y: number; h: (lv: number) => number }> = {
  stadium: { x: 6.2, y: 6.2, h: (lv) => 46 + lv * 4 },
  training: { x: 1.9, y: 3.8, h: (lv) => 40 + lv * 5 },
  medical: { x: 10.3, y: 1.9, h: (lv) => 40 + lv * 9 },
  youth: { x: 2.2, y: 10.1, h: (lv) => 36 + lv * 5 },
  scouting: { x: 11.3, y: 5.7, h: (lv) => 52 + lv * 11 },
  shop: { x: 10.5, y: 9.7, h: (lv) => 40 + lv * 7 },
};

// ------------------------------------------------------------------ la ciudad de alrededor

function City({ stage }: { stage: 0 | 1 | 2 | 3 }) {
  const items: { k: number; el: ReactNode }[] = [];
  let i = 0;
  // manzanas alrededor del terreno del club (12 × 12), con calles entre ellas
  for (let bx = -6; bx <= 16; bx += 2.6)
    for (let by = -6; by <= 16; by += 2.6) {
      i++;
      const inside = bx > -1.4 && bx < 12.4 && by > -1.4 && by < 12.4;
      if (inside) continue;
      // fuera de la vista (para no dibujar de más)
      const [u, v] = P(bx, by);
      if (Math.abs(u) > 330 || v < -60 || v > 300) continue;
      const r = rnd(i);
      if (stage <= 1 && r < 0.3) {
        items.push({ k: bx + by, el: <Tree key={`t${i}`} x={bx + 1} y={by + 1} s={0.9} /> });
        continue;
      }
      if (stage === 0) {
        items.push({ k: bx + by, el: <House key={i} x={bx + 0.3} y={by + 0.3} w={1.5} d={1.3} h={8 + r * 5} wall={['#e2e8f0', '#fde68a', '#fecaca'][i % 3]} roof={['#b45309', '#991b1b', '#92400e'][i % 3]} /> });
        continue;
      }
      const maxH = [0, 34, 80, 150][stage];
      // lo que queda adelante del club, bajo (no lo tapa)
      const front = bx > 12 || by > 12;
      const h = Math.min(front ? 16 + stage * 3 : 999, maxH * (0.35 + r * 0.65));
      items.push({ k: bx + by, el: <Box key={i} x={bx + 0.25} y={by + 0.25} w={1.9} d={1.9} h={h} color={['#94a3b8', '#a5b4c8', '#7c8ea8', '#cbd5e1'][i % 4]} floors={Math.max(1, Math.round(h / 12))} seed={i * 7} lit={stage === 3 ? 0.55 : 0.2} /> });
    }
  return <>{items.sort((a, b) => a.k - b.k).map((x) => x.el)}</>;
}

// ------------------------------------------------------------------ vista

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
  const toNext = nextStageAt ? Math.max(0, Math.ceil(nextStageAt * FACILITY_KINDS.length - total)) : 0;
  const night = stage === 3;

  // instalaciones, de atrás hacia adelante
  const builds: { k: number; el: ReactNode }[] = [
    { k: 4.7, el: <Training key="tr" lv={f.training.level} /> },
    { k: 11.2, el: <Medical key="me" lv={f.medical.level} /> },
    { k: 12.4, el: <Stadium key="st" lv={f.stadium.level} c1={c1} c2={c2} /> },
    { k: 12.3, el: <Youth key="yo" lv={f.youth.level} /> },
    { k: 19.6, el: <Shop key="sh" lv={f.shop.level} c1={c1} c2={c2} /> },
    { k: 16.7, el: <Scouting key="sc" lv={f.scouting.level} /> },
  ];

  return (
    <div className="card town" data-tour="town">
      <div className="card-title">
        <h3>🏙️ {t('town.title')}: {t(`town.stage.${stage}`)}</h3>
        <span className="chip">{t('common.level', { n: avg.toFixed(1) })} / {MAX_FACILITY_LEVEL}</span>
      </div>
      <svg viewBox="-330 -175 660 470" width="100%" role="img" aria-label={t(`town.stage.${stage}`)} style={{ display: 'block', borderRadius: 12 }}>
        <defs>
          <linearGradient id="town-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={night ? '#0b1736' : '#7dd3fc'} />
            <stop offset="1" stopColor={night ? '#312e81' : '#e0f2fe'} />
          </linearGradient>
        </defs>
        <rect x={-330} y={-175} width={660} height={470} fill="url(#town-sky)" />
        {/* el piso de la ciudad (verde en el pueblo, gris en la ciudad) */}
        <Tile x={-8} y={-8} w={30} d={30} fill={stage <= 1 ? '#65a30d' : night ? '#334155' : '#94a3b8'} />
        {/* calles: una retícula alrededor */}
        {Array.from({ length: 10 }, (_, i) => -6.35 + i * 2.6).map((c) => (
          <g key={c}>
            <Tile x={c} y={-8} w={0.3} d={30} fill={night ? '#1e293b' : '#475569'} />
            <Tile x={-8} y={c} w={30} d={0.3} fill={night ? '#1e293b' : '#475569'} />
          </g>
        ))}
        {/* el terreno del club, con su vereda */}
        <Tile x={-0.9} y={-0.9} w={13.8} d={13.8} fill="#cbd5e1" />
        <Tile x={-0.6} y={-0.6} w={13.2} d={13.2} fill={night ? '#3f6212' : '#4d7c0f'} />
        {/* caminos internos */}
        <Tile x={5.95} y={-0.6} w={0.5} d={13.2} fill="#d6d3d1" />
        <Tile x={-0.6} y={5.95} w={13.2} d={0.5} fill="#d6d3d1" />
        <City stage={stage} />
        {stage <= 1 && [[4, 0.2], [8, 0.4], [0.3, 8], [11.6, 7], [7.5, 11.8], [3.6, 11.6]].map(([x, y], i) => <Tree key={`ct${i}`} x={x} y={y} s={0.8} />)}
        {builds.sort((a, b) => a.k - b.k).map((b) => b.el)}
        {FACILITY_KINDS.map((k) => {
          const s = SPOT[k];
          const busy = !!f[k].upgradeEndsAt && f[k].upgradeEndsAt! > t0;
          const [u, v] = P(s.x, s.y);
          return (
            <g key={k} onClick={() => onPick?.(k)} style={{ cursor: onPick ? 'pointer' : undefined }}>
              <title>{`${t(`club.names.${k}`)} · ${t('common.level', { n: f[k].level })}`}</title>
              {busy && <Crane x={s.x + 0.9} y={s.y - 0.9} h={s.h(f[k].level) + 12} />}
              {/* zona tocable */}
              <ellipse cx={u} cy={v - 20} rx={k === 'stadium' ? 90 : 42} ry={k === 'stadium' ? 60 : 38} fill="transparent" />
              {/* cartel con el nivel */}
              <g transform={`translate(${u} ${v + 14})`}>
                <rect x={-25} y={-12} width={50} height={23} rx={11.5} fill={busy ? '#b45309' : '#0f172a'} opacity={0.88} />
                <text x={0} y={5} fontSize={14} textAnchor="middle" fill="#f8fafc" fontWeight={800}>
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
