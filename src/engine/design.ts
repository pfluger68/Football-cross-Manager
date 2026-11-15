/**
 * IDENTIDAD VISUAL: escudos y camisetas.
 * Sólo estética: no afecta el rendimiento (ver docs/JUEGO_BALANCEADO.md).
 */
import type { Rng } from './rng';
import type { Club, ClubKits, CrestDesign, CrestPattern, CrestShape, CrestSymbol, Kit, KitPattern } from './types';

export const CREST_SHAPES: CrestShape[] = ['classic', 'round', 'modern', 'diamond', 'square', 'vintage', 'hexagon', 'oval', 'octagon', 'banner', 'pennant'];
export const CREST_PATTERNS: CrestPattern[] = ['plain', 'stripes', 'halves', 'band', 'cross', 'diagonal', 'chevron', 'quarters', 'hoops', 'saltire', 'ring'];
export const CREST_SYMBOLS: CrestSymbol[] = ['none', 'star', 'ball', 'crown', 'bolt', 'tower', 'anchor', 'sun', 'mountain', 'wave', 'flame', 'trophy', 'wings', 'moon', 'tree', 'heart'];
export const KIT_PATTERNS: KitPattern[] = ['plain', 'vstripes', 'hstripes', 'sash', 'halves', 'vneck', 'pinstripes', 'quarters', 'chevron', 'band', 'sleeves', 'diagonal', 'checks'];

/** Paleta sugerida para elegir colores rápido. */
export const PALETTE = [
  '#ffffff', '#111827', '#e63946', '#b91c1c', '#f97316', '#f59e0b', '#fde047', '#65a30d',
  '#16a34a', '#0f766e', '#14b8a6', '#0ea5e9', '#1d4ed8', '#1e3a8a', '#7c3aed', '#ec4899',
  '#7f1d1d', '#475569', '#94a3b8', '#d4a017',
];

export function initialsOf(name: string): string {
  const words = name.split(/\s+/).filter((w) => w.length > 0);
  const big = words.filter((w) => w.length > 2);
  const src = big.length ? big : words;
  return src.map((w) => w[0]).join('').slice(0, 3).toUpperCase() || 'FC';
}

function hex(c: string): [number, number, number] {
  const h = c.replace('#', '');
  const v = h.length === 3 ? h.split('').map((x) => x + x).join('') : h.padEnd(6, '0');
  return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)];
}

/** Distancia entre colores (0 = iguales, ~440 = opuestos). */
export function colorDistance(a: string, b: string): number {
  const [r1, g1, b1] = hex(a);
  const [r2, g2, b2] = hex(b);
  // ponderación aproximada a la percepción humana
  return Math.sqrt(2 * (r1 - r2) ** 2 + 4 * (g1 - g2) ** 2 + 3 * (b1 - b2) ** 2) / 3;
}

export function readableOn(bg: string): string {
  const [r, g, b] = hex(bg);
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? '#111827' : '#ffffff';
}

export function defaultCrest(colors: { primary: string; secondary: string }, initials: string): CrestDesign {
  return { shape: 'classic', pattern: 'plain', symbol: 'none', primary: colors.primary, secondary: colors.secondary, initials };
}

export function defaultKits(colors: { primary: string; secondary: string }): ClubKits {
  const awayBg = colorDistance(colors.secondary, colors.primary) > 120 ? colors.secondary : colorDistance(colors.primary, '#ffffff') > 150 ? '#ffffff' : '#111827';
  return {
    home: { pattern: 'plain', primary: colors.primary, secondary: colors.secondary, number: readableOn(colors.primary) },
    away: { pattern: 'plain', primary: awayBg, secondary: colors.primary, number: readableOn(awayBg) },
    gkHome: { pattern: 'plain', primary: '#facc15', secondary: '#111827', number: '#111827' },
    gkAway: { pattern: 'plain', primary: '#16a34a', secondary: '#ffffff', number: '#ffffff' },
  };
}

export function crestOf(c: Pick<Club, 'colors' | 'short' | 'crest'>): CrestDesign {
  return c.crest ?? defaultCrest(c.colors, c.short);
}

export function kitsOf(c: Pick<Club, 'colors' | 'kits'>): ClubKits {
  return c.kits ?? defaultKits(c.colors);
}

/** Diseño aleatorio para los clubes de la IA. */
export function randomIdentity(rng: Rng, colors: [string, string], initials: string): { crest: CrestDesign; kits: ClubKits } {
  const kits = defaultKits({ primary: colors[0], secondary: colors[1] });
  kits.home.pattern = rng.pick<KitPattern>(['plain', 'plain', 'vstripes', 'hstripes', 'sash', 'halves', 'vneck']);
  kits.away.pattern = rng.pick<KitPattern>(['plain', 'plain', 'vneck', 'sash']);
  if (rng.chance(0.5)) kits.gkHome = { pattern: 'plain', primary: rng.pick(['#facc15', '#16a34a', '#f97316', '#ec4899', '#0ea5e9']), secondary: '#111827', number: '#111827' };
  kits.gkHome.number = readableOn(kits.gkHome.primary);
  return {
    crest: {
      shape: rng.pick(CREST_SHAPES),
      pattern: rng.pick(CREST_PATTERNS),
      symbol: rng.pick(CREST_SYMBOLS),
      primary: colors[0],
      secondary: colors[1],
      initials,
    },
    kits,
  };
}

const CLASH = 95;

/**
 * Elige qué camisetas usa cada equipo en un partido: el local siempre la titular;
 * el visitante usa la suplente si su titular se confunde con la del local.
 * Los arqueros se diferencian de los jugadores de campo de ambos equipos.
 */
export function matchKits(home: ClubKits, away: ClubKits): { home: Kit; away: Kit; homeGk: Kit; awayGk: Kit } {
  const h = home.home;
  const a = colorDistance(h.primary, away.home.primary) < CLASH && colorDistance(h.primary, away.away.primary) > colorDistance(h.primary, away.home.primary)
    ? away.away
    : away.home;
  const okGk = (k: Kit) => colorDistance(k.primary, h.primary) >= CLASH && colorDistance(k.primary, a.primary) >= CLASH;
  const homeGk = okGk(home.gkHome) ? home.gkHome : okGk(home.gkAway) ? home.gkAway : home.gkHome;
  let awayGk = okGk(away.gkHome) ? away.gkHome : okGk(away.gkAway) ? away.gkAway : away.gkHome;
  if (colorDistance(awayGk.primary, homeGk.primary) < CLASH) {
    const alt = awayGk === away.gkHome ? away.gkAway : away.gkHome;
    if (colorDistance(alt.primary, homeGk.primary) >= CLASH) awayGk = alt;
  }
  return { home: h, away: a, homeGk, awayGk };
}
