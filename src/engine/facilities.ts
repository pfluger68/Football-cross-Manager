import type { Club, FacilityKind } from './types';

export const FACILITY_KINDS: FacilityKind[] = ['stadium', 'training', 'medical', 'youth', 'scouting', 'shop'];
export const MAX_FACILITY_LEVEL = 8;

const HOUR = 3600_000;

/** Capacidad del estadio por nivel. */
export const STADIUM_CAPACITY = [0, 5000, 9000, 14000, 21000, 30000, 42000, 56000, 75000];

/** Horas que tarda en completarse la mejora AL nivel indicado. */
const UPGRADE_HOURS = [0, 0, 24, 36, 48, 72, 96, 120, 168];

const BASE_COST: Record<FacilityKind, number> = {
  stadium: 400_000,
  training: 300_000,
  medical: 220_000,
  youth: 250_000,
  scouting: 200_000,
  shop: 180_000,
};

export function upgradeCost(kind: FacilityKind, toLevel: number): number {
  return Math.round((BASE_COST[kind] * Math.pow(toLevel - 1, 1.75)) / 10_000) * 10_000;
}

export function upgradeDurationMs(toLevel: number): number {
  return (UPGRADE_HOURS[toLevel] ?? 168) * HOUR;
}

export type UpgradeError = 'maxLevel' | 'inProgress' | 'noMoney';

export function canUpgrade(club: Club, kind: FacilityKind): UpgradeError | null {
  const f = club.facilities[kind];
  if (f.level >= MAX_FACILITY_LEVEL) return 'maxLevel';
  if (f.upgradeEndsAt) return 'inProgress';
  if (club.money < upgradeCost(kind, f.level + 1)) return 'noMoney';
  return null;
}

export function startUpgrade(club: Club, kind: FacilityKind, now: number): UpgradeError | null {
  const err = canUpgrade(club, kind);
  if (err) return err;
  const f = club.facilities[kind];
  club.money -= upgradeCost(kind, f.level + 1);
  f.upgradeEndsAt = now + upgradeDurationMs(f.level + 1);
  return null;
}

/** Completa las mejoras cuyo tiempo ya pasó. Devuelve las instalaciones terminadas. */
export function processUpgrades(club: Club, now: number): FacilityKind[] {
  const done: FacilityKind[] = [];
  for (const k of FACILITY_KINDS) {
    const f = club.facilities[k];
    if (f.upgradeEndsAt && f.upgradeEndsAt <= now) {
      f.level++;
      f.upgradeEndsAt = undefined;
      done.push(k);
    }
  }
  return done;
}

export function defaultFacilities(level = 1): Club['facilities'] {
  const f = {} as Club['facilities'];
  for (const k of FACILITY_KINDS) f[k] = { level };
  return f;
}

/** Bonus de entrenamiento: +8% por nivel sobre el 1. */
export function trainingBonus(club: Club) {
  return 1 + 0.08 * (club.facilities.training.level - 1);
}

/** Minutos base para recuperar 1 punto de condición. */
export const RECOVERY_BASE_MINUTES = 20;

/**
 * Cada cuánto (ms) un jugador recupera 1 punto de condición.
 * El Centro médico lo acelera un 10% por nivel (nivel 1: 20 min; nivel 8: ~12 min).
 */
export function recoveryIntervalMs(club: Club) {
  return (RECOVERY_BASE_MINUTES * 60_000) / (1 + 0.1 * (club.facilities.medical.level - 1));
}

/** Recuperación de condición por hora (puntos). */
export function recoveryPerHour(club: Club) {
  return 3_600_000 / recoveryIntervalMs(club);
}
