import { overall } from './player';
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

/**
 * Entrena a los jugadores indicados. Devuelve las habilidades que subieron.
 * El progreso depende de la edad, de cuánto le falta para su potencial y del
 * nivel del centro de entrenamiento. Entrenar con poca condición rinde menos.
 */
export function train(rng: Rng, players: Player[], drill: Drill, facilityBonus: number): TrainingGain[] {
  const gains: TrainingGain[] = [];
  for (const p of players) {
    if (p.injuryDays > 0) continue;
    if (drill.id === 'recovery') {
      p.condition = Math.min(100, p.condition + 6);
      p.morale = Math.min(100, p.morale + (drill.moraleDelta ?? 0));
      continue;
    }
    const cost = drill.cost * (1.25 - p.skills.stamina / 200);
    if (p.condition < cost + 5) continue;
    const condFactor = 0.5 + 0.5 * (p.condition / 100);
    p.condition = Math.max(0, p.condition - cost);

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
      const cur = (p.trainingProgress[s] ?? 0) + pts;
      let val = p.skills[s];
      let progress = cur;
      // cuanto más alta la habilidad, más cuesta subirla
      const needed = 100 + Math.max(0, val - 60) * 4;
      while (progress >= needed && val < 99) {
        progress -= needed;
        val++;
      }
      if (val !== p.skills[s]) {
        p.skills[s] = val;
        gains.push({ playerId: p.id, skill: s, newValue: val });
      }
      p.trainingProgress[s] = progress;
    }
  }
  return gains;
}
