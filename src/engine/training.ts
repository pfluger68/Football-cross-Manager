import { overall, POSITION_WEIGHTS } from './player';
import type { Rng } from './rng';
import type { Player, Skill } from './types';

export interface Drill {
  id: string;
  skills: Skill[];
  /** condición que consume (antes del ajuste por resistencia) */
  cost: number;
  /** puntos de progreso base */
  gain: number;
  moraleDelta?: number;
}

export const DRILLS: Drill[] = [
  { id: 'attack', skills: ['finishing', 'dribbling'], cost: 12, gain: 26 },
  { id: 'passing', skills: ['passing', 'crossing'], cost: 10, gain: 26 },
  { id: 'defense', skills: ['tackling', 'marking'], cost: 12, gain: 26 },
  { id: 'positional', skills: ['positioning', 'heading'], cost: 9, gain: 24 },
  { id: 'physical', skills: ['pace', 'stamina', 'strength'], cost: 16, gain: 20 },
  { id: 'goalkeeping', skills: ['reflexes', 'handling'], cost: 10, gain: 30 },
  { id: 'recovery', skills: [], cost: -6, gain: 0, moraleDelta: 2 },
];

export interface TrainingGain {
  playerId: string;
  skill: Skill;
  newValue: number;
}

/** Por debajo de esta condición el jugador está agotado: entrenarlo puede lesionarlo. */
export const EXHAUSTED = 30;

/** Resultado por jugador: para mostrar qué cambió en cada entrenamiento. */
export interface TrainingReport {
  playerId: string;
  trained: boolean;
  /** motivo si no entrenó */
  skipped?: 'injured' | 'tooTired';
  ovrBefore: number;
  ovrAfter: number;
  condBefore: number;
  condAfter: number;
  /** progreso hacia el próximo punto, en % (antes y después), por habilidad del ejercicio */
  progress: { skill: Skill; before: number; after: number; value: number; up: number }[];
  injuredDays?: number;
}

/** Puntos de progreso necesarios para subir una habilidad desde `value`. */
export function progressNeeded(value: number) {
  return 100 + Math.max(0, value - 60) * 4;
}

/**
 * Entrena a los jugadores indicados. Devuelve las habilidades que subieron.
 * El progreso depende de la edad, de cuánto le falta para su potencial y del
 * nivel del centro de entrenamiento. Entrenar con poca condición rinde menos.
 */
export function train(rng: Rng, players: Player[], drill: Drill, facilityBonus: number, reports: TrainingReport[] = []): TrainingGain[] {
  const gains: TrainingGain[] = [];
  for (const p of players) {
    const ovrBefore = overall(p);
    const condBefore = p.condition;
    const rep: TrainingReport = { playerId: p.id, trained: false, ovrBefore, ovrAfter: ovrBefore, condBefore, condAfter: condBefore, progress: [] };
    reports.push(rep);
    if (p.injuryDays > 0) {
      rep.skipped = 'injured';
      continue;
    }
    if (drill.id === 'recovery') {
      p.condition = Math.min(100, p.condition + 6);
      p.morale = Math.min(100, p.morale + (drill.moraleDelta ?? 0));
      rep.trained = true;
      rep.condAfter = p.condition;
      continue;
    }
    const cost = drill.cost * (1.25 - p.skills.stamina / 200);
    if (p.condition < Math.min(cost + 5, EXHAUSTED)) {
      rep.skipped = 'tooTired';
      continue;
    }
    const condFactor = 0.5 + 0.5 * (p.condition / 100);
    // entrenar agotado puede lesionar
    const exhausted = p.condition < EXHAUSTED;
    p.condition = Math.max(0, p.condition - cost);
    rep.trained = true;
    if (exhausted && rng.chance(0.15 + (EXHAUSTED - condBefore) * 0.012)) {
      p.injuryDays = rng.int(1, 6);
      rep.injuredDays = p.injuryDays;
    }

    const ovr = overall(p);
    const gap = Math.max(0, p.potential - ovr);
    const ageF = p.age <= 20 ? 1.5 : p.age <= 23 ? 1.25 : p.age <= 27 ? 1 : p.age <= 30 ? 0.7 : 0.45;
    const gapF = gap <= 0 ? 0.08 : Math.min(1.4, 0.35 + gap / 12);
    const rarityF = p.rarity === 'legend' ? 1.6 : p.rarity === 'talent' ? 1.2 : 1;
    const moraleF = 0.85 + 0.3 * (p.morale / 100);

    for (const s of drill.skills) {
      // los arqueros sólo mejoran de verdad en ejercicios de arquero (y viceversa)
      const gkSkill = s === 'reflexes' || s === 'handling';
      if (gkSkill !== (p.position === 'GK') && !['positioning', 'pace', 'strength', 'stamina'].includes(s)) continue;
      const pts = drill.gain * ageF * gapF * rarityF * moraleF * condFactor * facilityBonus * (0.7 + rng.next() * 0.6);
      const before = p.trainingProgress[s] ?? 0;
      const startVal = p.skills[s];
      const beforePct = (before / progressNeeded(startVal)) * 100;
      let val = startVal;
      let progress = before + pts;
      // cuanto más alta la habilidad, más cuesta subirla
      while (progress >= progressNeeded(val) && val < 99) {
        progress -= progressNeeded(val);
        val++;
      }
      if (val !== p.skills[s]) {
        p.skills[s] = val;
        gains.push({ playerId: p.id, skill: s, newValue: val });
      }
      p.trainingProgress[s] = progress;
      rep.progress.push({ skill: s, before: beforePct, after: (progress / progressNeeded(val)) * 100, value: val, up: val - startVal });
    }
    rep.ovrAfter = overall(p);
    rep.condAfter = p.condition;
  }
  return gains;
}

/**
 * Crecer jugando: los jóvenes (hasta 23) suman progreso en una habilidad clave de su
 * puesto por cada partido oficial, según los minutos y cómo jugaron. Es más lento que
 * entrenar (un partido completo ≈ medio entrenamiento) y respeta el potencial.
 * Devuelve la habilidad que subió de número, si alguna.
 */
export function matchGrowth(p: Player, minutes: number, rating: number, rng: Rng, mult = 1): Skill | null {
  if (p.age > 23 || minutes <= 0) return null;
  const ovr = overall(p);
  const gap = p.potential - ovr;
  if (gap <= 0) return null;
  const ageF = p.age <= 20 ? 1.5 : 1;
  const gapF = Math.min(1.4, 0.35 + gap / 12);
  const formF = rating >= 7.5 ? 1.3 : rating < 6 ? 0.7 : 1;
  const pts = 36 * mult * ageF * gapF * formF * Math.min(1, minutes / 90);
  // una habilidad de su puesto, más probable cuanto más pesa en la media
  const w = POSITION_WEIGHTS[p.position];
  let r = rng.next() * Object.values(w).reduce((a, b) => a + b!, 0);
  let skill = Object.keys(w)[0] as Skill;
  for (const [k, v] of Object.entries(w)) { r -= v!; if (r <= 0) { skill = k as Skill; break; } }
  let val = p.skills[skill];
  let progress = (p.trainingProgress[skill] ?? 0) + pts;
  while (progress >= progressNeeded(val) && val < 99) { progress -= progressNeeded(val); val++; }
  p.trainingProgress[skill] = progress;
  if (val === p.skills[skill]) return null;
  p.skills[skill] = val;
  return skill;
}
