// Tipos centrales del juego. Este módulo no depende de React ni del navegador:
// en el futuro se reutiliza tal cual en el servidor.

export type Position =
  | 'GK'
  | 'DL' | 'DC' | 'DR'
  | 'DM'
  | 'ML' | 'MC' | 'MR'
  | 'AML' | 'AMC' | 'AMR'
  | 'ST';

export const SKILLS = [
  // Defensa
  'tackling', 'marking', 'positioning', 'heading',
  // Ataque
  'finishing', 'passing', 'dribbling', 'crossing',
  // Físico
  'pace', 'stamina', 'strength',
  // Arquero
  'reflexes', 'handling',
] as const;
export type Skill = (typeof SKILLS)[number];
export type Skills = Record<Skill, number>;

export const SKILL_GROUPS: Record<'defense' | 'attack' | 'physical' | 'goalkeeping', Skill[]> = {
  defense: ['tackling', 'marking', 'positioning', 'heading'],
  attack: ['finishing', 'passing', 'dribbling', 'crossing'],
  physical: ['pace', 'stamina', 'strength'],
  goalkeeping: ['reflexes', 'handling'],
};

export type Rarity = 'normal' | 'talent' | 'legend';

export interface Player {
  id: string;
  firstName: string;
  lastName: string;
  nationality: string; // código de país (ISO-2)
  age: number;
  /** Altura en cm: pesa en el juego aéreo (pelotazos, centros, córners). */
  height: number;
  position: Position;
  /** Posiciones donde también rinde bien. */
  altPositions: Position[];
  skills: Skills;
  /** Techo de calidad (1-100). */
  potential: number;
  /** partidos oficiales seguidos sin jugar estando disponible (pide minutos) */
  benchStreak?: number;
  /** partidos de práctica (amistosos/Academia) que ya le dieron experiencia hoy */
  practiceDay?: number;
  practiceN?: number;
  rarity: Rarity;
  /** Condición física 0-100. */
  condition: number;
  /** Moral 0-100. */
  morale: number;
  /** Progreso de entrenamiento acumulado por habilidad (al llegar a 100 sube +1). */
  trainingProgress: Partial<Record<Skill, number>>;
  injuryDays: number;
  suspensionMatches: number;
  yellowCards: number;
  wage: number;
  /** temporadas de contrato que le quedan (contando la actual): al terminar la temporada en 1, se va libre */
  contractYears: number;
  /** anunció que se retira al final de la temporada */
  retiring?: boolean;
  /** lo que hizo en tu club en las temporadas anteriores (para su despedida) */
  career?: { seasons: number; apps: number; goals: number; assists: number };
  /** negociaciones del día (renovación y ofertas de otros clubes) */
  renewTries?: number;
  renewBlockedDay?: number;
  bidTries?: number;
  bidDay?: number;
  /** Estadísticas de temporada */
  stats: PlayerSeasonStats;
  /** Calificaciones de los últimos 5 partidos */
  recent?: number[];
  /** Selección: partidos, goles y títulos ("world:4") */
  intl?: { caps: number; goals: number; honors: string[] };
  /** Premios individuales: goleador de una competición ("league:3") */
  awards?: string[];
  shirt: number;
}

export interface PlayerSeasonStats {
  apps: number;
  goals: number;
  assists: number;
  ratingSum: number;
  yellow: number;
  red: number;
}

// ------------------------------------------------------------------ Tácticas

export type Mentality = -2 | -1 | 0 | 1 | 2;
export type Level3 = 0 | 1 | 2;
export type PassingStyle = 'short' | 'mixed' | 'long';
export type AttackFocus = 'center' | 'mixed' | 'wings';
export type PlayerInstruction = 'hold' | 'normal' | 'forward' | 'press';

export interface Tactics {
  formation: string;
  mentality: Mentality;
  passing: PassingStyle;
  focus: AttackFocus;
  /** 0 = bajo, 1 = medio, 2 = alto */
  pressing: Level3;
  /** 0 = línea baja, 1 = normal, 2 = línea alta */
  defensiveLine: Level3;
  /** 0 = prudente, 1 = normal, 2 = fuerte */
  tackling: Level3;
  /** Ancho defensivo: 0 = cerrado (tapa el centro), 1 = normal, 2 = abierto (cubre bandas) */
  defWidth: Level3;
  counterAttack: boolean;
  /** Instrucción individual por índice de puesto en la formación (0-10). */
  instructions: PlayerInstruction[];
}

export interface Lineup {
  /** 11 ids de jugadores en el orden de los puestos de la formación. */
  starters: string[];
  subs: string[];
  tactics: Tactics;
  captainId?: string;
  penaltyTakerId?: string;
}

// ------------------------------------------------------------------ Clubes

export type FacilityKind = 'stadium' | 'training' | 'medical' | 'youth' | 'scouting' | 'shop';

export interface Facility {
  level: number;
  /** Timestamp (ms) en el que termina la mejora en curso, si hay una. */
  upgradeEndsAt?: number;
}

// ------------------------------------------------------------------ Identidad visual

export type KitPattern = 'plain' | 'vstripes' | 'hstripes' | 'sash' | 'halves' | 'vneck' | 'pinstripes' | 'quarters' | 'chevron' | 'band' | 'sleeves' | 'diagonal' | 'checks';
export interface Kit {
  pattern: KitPattern;
  primary: string;
  secondary: string;
  /** color del número */
  number: string;
}
export interface ClubKits {
  home: Kit;
  away: Kit;
  gkHome: Kit;
  gkAway: Kit;
}

export type CrestShape = 'classic' | 'round' | 'modern' | 'diamond' | 'square' | 'vintage' | 'hexagon' | 'oval' | 'octagon' | 'banner' | 'pennant';
export type CrestPattern = 'plain' | 'stripes' | 'halves' | 'band' | 'cross' | 'diagonal' | 'chevron' | 'quarters' | 'hoops' | 'saltire' | 'ring';
export type CrestSymbol = 'none' | 'star' | 'ball' | 'crown' | 'bolt' | 'tower' | 'anchor' | 'sun' | 'mountain' | 'wave' | 'flame' | 'trophy' | 'wings' | 'moon' | 'tree' | 'heart';
export interface CrestDesign {
  shape: CrestShape;
  pattern: CrestPattern;
  symbol: CrestSymbol;
  primary: string;
  secondary: string;
  initials: string;
}

export interface Club {
  id: string;
  name: string;
  short: string;
  colors: { primary: string; secondary: string };
  isHuman: boolean;
  /** Nivel de referencia del club (para equipos IA). */
  reputation: number;
  playerIds: string[];
  lineup: Lineup;
  money: number;
  facilities: Record<FacilityKind, Facility>;
  fans: number;
  /** Escudo y camisetas (si faltan, se derivan de `colors`). */
  crest?: CrestDesign;
  kits?: ClubKits;
}

// ------------------------------------------------------------------ Competición

export type CompId = 'league' | 'elite' | 'continental' | 'national' | 'promo' | 'super';
export type CupStage = 'groups' | 'playoff' | 'r32' | 'r16' | 'qf' | 'sf' | 'third' | 'final';

export interface Fixture {
  id: string;
  /** Fecha de liga (en copas, igual al día). */
  round: number;
  /** Competición (si falta, es liga). */
  comp?: CompId;
  /** Día de la temporada en que se juega (si falta, es igual a `round`). */
  day?: number;
  stage?: CupStage;
  group?: string;
  tieId?: string;
  leg?: 1 | 2;
  /** desde cuándo se muestra "en vivo" (si arrancó junto con tu partido y no a su hora) */
  shownFrom?: number;
  homeId: string;
  awayId: string;
  /** Hora programada (timestamp ms). */
  scheduledAt: number;
  result?: MatchResultSummary;
}

export interface MatchResultSummary {
  homeGoals: number;
  awayGoals: number;
  scorers: { clubId: string; playerId: string; minute: number; name?: string }[];
  stats?: MatchStats;
  /** Definición por penales (goles de cada equipo en la tanda). */
  pens?: [number, number];
  /** se jugó alargue */
  et?: boolean;
  /**
   * Lo que pasó en el partido, en orden: [minuto, tipo, lado (0 local / 1 visitante), jugador, otro]
   * tipo: G gol (otro = asistencia) · P gol de penal · Y amarilla · R roja · S cambio (jugador entra, otro sale) · I lesión
   */
  log?: [number, 'G' | 'P' | 'Y' | 'R' | 'S' | 'I', 0 | 1, string, string?][];
  /** figura del partido */
  mvp?: { name: string; side: 0 | 1; rating: number };
}

export interface TableRow {
  clubId: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  points: number;
  form: ('W' | 'D' | 'L')[];
}

export interface MatchStats {
  possession: [number, number];
  shots: [number, number];
  shotsOnTarget: [number, number];
  xg: [number, number];
  passes: [number, number];
  passAcc: [number, number];
  tackles: [number, number];
  fouls: [number, number];
  corners: [number, number];
  yellow: [number, number];
  red: [number, number];
  offsides: [number, number];
}
