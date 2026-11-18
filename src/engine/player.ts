import { randomName, randomNation } from './names';
import type { Rng } from './rng';
import { SKILLS, type Player, type Position, type Rarity, type Skill, type Skills } from './types';

/** Peso de cada habilidad para calcular la media según el puesto. */
export const POSITION_WEIGHTS: Record<Position, Partial<Record<Skill, number>>> = {
  GK: { reflexes: 0.4, handling: 0.33, positioning: 0.15, strength: 0.06, pace: 0.06 },
  DC: { tackling: 0.25, marking: 0.25, positioning: 0.2, heading: 0.15, strength: 0.1, pace: 0.05 },
  DL: { tackling: 0.2, marking: 0.18, positioning: 0.12, pace: 0.2, crossing: 0.12, stamina: 0.18 },
  DR: { tackling: 0.2, marking: 0.18, positioning: 0.12, pace: 0.2, crossing: 0.12, stamina: 0.18 },
  DM: { tackling: 0.25, marking: 0.15, positioning: 0.15, passing: 0.25, stamina: 0.1, strength: 0.1 },
  MC: { passing: 0.3, positioning: 0.1, tackling: 0.1, dribbling: 0.15, stamina: 0.15, finishing: 0.1, strength: 0.1 },
  ML: { crossing: 0.25, pace: 0.2, dribbling: 0.2, passing: 0.15, stamina: 0.15, tackling: 0.05 },
  MR: { crossing: 0.25, pace: 0.2, dribbling: 0.2, passing: 0.15, stamina: 0.15, tackling: 0.05 },
  AMC: { passing: 0.3, dribbling: 0.25, finishing: 0.25, pace: 0.1, stamina: 0.1 },
  AML: { dribbling: 0.25, pace: 0.25, crossing: 0.2, finishing: 0.2, passing: 0.1 },
  AMR: { dribbling: 0.25, pace: 0.25, crossing: 0.2, finishing: 0.2, passing: 0.1 },
  ST: { finishing: 0.35, heading: 0.15, dribbling: 0.15, pace: 0.15, strength: 0.15, positioning: 0.05 },
};

export const POSITION_ORDER: Position[] = ['GK', 'DL', 'DC', 'DR', 'DM', 'ML', 'MC', 'MR', 'AML', 'AMC', 'AMR', 'ST'];

export type PosLine = 'GK' | 'DEF' | 'MID' | 'ATT';
export function positionLine(p: Position): PosLine {
  if (p === 'GK') return 'GK';
  if (p === 'DL' || p === 'DC' || p === 'DR') return 'DEF';
  if (p === 'ST' || p === 'AML' || p === 'AMR') return 'ATT';
  return 'MID';
}

/** Grupos de puestos "parecidos": jugar dentro del grupo penaliza poco. */
const NEIGHBOURS: Record<Position, Position[]> = {
  GK: [],
  DC: ['DL', 'DR', 'DM'],
  DL: ['DC', 'ML'],
  DR: ['DC', 'MR'],
  DM: ['MC', 'DC'],
  MC: ['DM', 'AMC'],
  ML: ['AML', 'DL', 'MC'],
  MR: ['AMR', 'DR', 'MC'],
  AMC: ['MC', 'ST'],
  AML: ['ML', 'ST', 'AMR'],
  AMR: ['MR', 'ST', 'AML'],
  ST: ['AMC', 'AML', 'AMR'],
};

/** Factor (0-1) de rendimiento de un jugador en un puesto. */
export function positionFamiliarity(p: Player, slot: Position): number {
  if (p.position === slot || p.altPositions.includes(slot)) return 1;
  if (slot === 'GK' || p.position === 'GK') return 0.35;
  if (NEIGHBOURS[p.position].includes(slot)) return 0.9;
  return 0.72;
}

export function ratingFor(skills: Skills, pos: Position): number {
  const w = POSITION_WEIGHTS[pos];
  let sum = 0;
  let total = 0;
  for (const k in w) {
    const weight = w[k as Skill]!;
    sum += skills[k as Skill] * weight;
    total += weight;
  }
  return sum / total;
}

export function overall(p: Player): number {
  return Math.round(ratingFor(p.skills, p.position));
}

/** Media efectiva para un puesto teniendo en cuenta familiaridad (sin condición). */
export function overallAt(p: Player, pos: Position): number {
  return Math.round(ratingFor(p.skills, pos) * positionFamiliarity(p, pos));
}

/**
 * Estrellas (0.5 a 5) RELATIVAS a la división: comparan al jugador con el nivel de la liga.
 * Un titular típico de la división tiene 2.5★; 12 puntos por encima ya es 5★.
 * Al ascender las estrellas bajan (los rivales son mejores), pero las habilidades NO cambian.
 */
export function stars(ovr: number, level = 1): number {
  const base = Math.min(88, 44 + (level - 1) * 5); // = baseQualityForLevel
  const s = 2.5 + (ovr - base) / 5;
  return Math.max(0.5, Math.min(5, Math.round(s * 2) / 2));
}

export function playerValue(p: Player): number {
  const ovr = overall(p);
  let v = 50000 * Math.exp(0.105 * (ovr - 30));
  if (p.age <= 23) v *= 1 + Math.max(0, p.potential - ovr) / 35;
  if (p.age >= 30) v *= Math.pow(0.85, p.age - 29);
  if (p.rarity === 'legend') v *= 1.6;
  // los títulos con la selección cotizan
  const titles = p.intl?.honors.length ?? 0;
  if (titles) v *= 1 + 0.15 * titles;
  // y los premios de goleador también
  const awards = p.awards?.length ?? 0;
  if (awards) v *= 1 + 0.1 * awards;
  return Math.round(v / 1000) * 1000;
}

export function fairWage(p: Player): number {
  return Math.max(2000, Math.round((playerValue(p) * 0.0035) / 500) * 500);
}

export function fullName(p: Player): string {
  return `${p.firstName} ${p.lastName}`;
}

export function shortPlayerName(p: Player): string {
  return `${p.firstName[0]}. ${p.lastName}`;
}

function clampSkill(v: number): number {
  return Math.max(1, Math.min(99, Math.round(v)));
}

export interface GenerateOptions {
  position: Position;
  quality: number; // media objetivo
  age?: number;
  nation?: string;
  rarity?: Rarity;
  idPrefix?: string;
}

let genCounter = 0;

export function generatePlayer(rng: Rng, opt: GenerateOptions): Player {
  const pos = opt.position;
  const nation = randomNation(rng, opt.nation);
  const { firstName, lastName } = randomName(rng, nation);
  const age = opt.age ?? rng.int(18, 33);
  const rarity: Rarity = opt.rarity ?? 'normal';
  const w = POSITION_WEIGHTS[pos];
  const q = opt.quality;

  const skills = {} as Skills;
  for (const s of SKILLS) {
    const weight = w[s] ?? 0;
    let base: number;
    if (pos === 'GK') {
      base = weight > 0 ? q + rng.gauss() * 5 : (s === 'pace' || s === 'strength' ? q * 0.7 : q * 0.35) + rng.gauss() * 6;
    } else if (s === 'reflexes' || s === 'handling') {
      base = 5 + rng.int(0, 12);
    } else {
      base = weight > 0 ? q + rng.gauss() * 6 : q * 0.72 + rng.gauss() * 8;
    }
    skills[s] = clampSkill(base);
  }
  // Ajuste fino para que la media coincida con lo pedido
  const diff = q - ratingFor(skills, pos);
  for (const k in w) skills[k as Skill] = clampSkill(skills[k as Skill] + diff);

  // Potencial: cuanto más joven, más margen
  const ovr = Math.round(ratingFor(skills, pos));
  let potential = ovr;
  // no todos son cracks: la mayoría crece algo, pocos mucho y algunos se estancan
  if (age < 29) {
    const r = rng.next();
    const f = r < 0.35 ? rng.range(0.2, 0.7) // se estanca
      : r < 0.8 ? rng.range(0.7, 1.5) // normal
      : r < 0.97 ? rng.range(1.5, 2.2) // buen proyecto
      : rng.range(2.2, 2.8); // crack
    potential = ovr + Math.max(0, Math.round((29 - age) * f));
  }
  if (rarity === 'talent') potential = Math.max(potential, rng.int(84, 91));
  if (rarity === 'legend') potential = rng.int(95, 99);
  potential = Math.min(99, potential);

  const alt: Position[] = [];
  if (pos !== 'GK' && rng.chance(0.45)) alt.push(rng.pick(NEIGHBOURS[pos]));

  genCounter++;
  const height = randomHeight(rng, pos);
  const p: Player = {
    id: `${opt.idPrefix ?? 'p'}${rng.int(0, 1e9).toString(36)}${genCounter.toString(36)}`,
    firstName,
    lastName,
    nationality: nation,
    age,
    height,
    position: pos,
    altPositions: alt,
    skills,
    potential,
    rarity,
    condition: 100,
    morale: 75,
    trainingProgress: {},
    injuryDays: 0,
    suspensionMatches: 0,
    yellowCards: 0,
    wage: 0,
    contractYears: rng.int(1, 4),
    stats: emptyStats(),
    shirt: 0,
  };
  p.wage = fairWage(p);
  return p;
}

const HEIGHT_BASE: Record<Position, number> = {
  GK: 188, DC: 186, DL: 177, DR: 177, DM: 181, MC: 178, ML: 175, MR: 175, AMC: 175, AML: 173, AMR: 173, ST: 181,
};

export function randomHeight(rng: Rng, pos: Position): number {
  return Math.round(Math.max(160, Math.min(203, HEIGHT_BASE[pos] + rng.gauss() * (pos === 'ST' ? 7 : 5))));
}

/** Altura para partidas guardadas antes de que existiera el dato (estable por id). */
export function legacyHeight(p: Pick<Player, 'id' | 'position'>): number {
  let h = 0;
  for (let i = 0; i < p.id.length; i++) h = (h * 31 + p.id.charCodeAt(i)) | 0;
  return HEIGHT_BASE[p.position] + ((Math.abs(h) % 13) - 6);
}

/**
 * Juego aéreo: cabezazo, fuerza, ubicación y ALTURA.
 * Cada 10 cm de diferencia equivalen a ~15 puntos de habilidad.
 */
export function aerialRating(p: Player): number {
  const s = p.skills;
  return s.heading * 0.55 + s.strength * 0.25 + s.positioning * 0.2 + (p.height - 180) * 1.5;
}

export function emptyStats() {
  return { apps: 0, goals: 0, assists: 0, ratingSum: 0, yellow: 0, red: 0 };
}

/**
 * Rareza de un jugador nuevo (cantera, agentes libres, ojeadores).
 * Muy de vez en cuando aparece un "fenómeno" (nivel leyenda).
 */
export function rollRarity(rng: Rng, scoutingLevel = 1): Rarity {
  const r = rng.next();
  const legendChance = 0.0015 + 0.0005 * (scoutingLevel - 1);
  if (r < legendChance) return 'legend';
  if (r < legendChance + 0.03 + 0.005 * (scoutingLevel - 1)) return 'talent';
  return 'normal';
}

/** Genera una promesa juvenil (cantera). */
export function generateYouth(rng: Rng, quality: number, scoutingLevel: number, nation?: string): Player {
  const rarity = rollRarity(rng, scoutingLevel);
  const pos = rng.pick<Position>(['GK', 'DC', 'DC', 'DL', 'DR', 'DM', 'MC', 'MC', 'ML', 'MR', 'AMC', 'AML', 'AMR', 'ST', 'ST']);
  let q = quality + rng.gauss() * 4;
  if (rarity === 'talent') q += 4;
  if (rarity === 'legend') q += 10;
  return generatePlayer(rng, { position: pos, quality: q, age: rng.int(16, 18), nation, rarity, idPrefix: 'y' });
}
