/**
 * LOGROS E INSIGNIAS
 * Metas a largo plazo. Cada logro desbloqueado queda como insignia en el perfil del club
 * y da un recurso de regalo (descanso, charla o médico).
 */
import { addNews, humanClub, type GameState, type ItemKind } from './career';

/** Contadores de la carrera (lo que no se puede deducir del estado actual). */
export interface Progress {
  wins: number;
  goals: number;
  unbeaten: number;
  bestUnbeaten: number;
  bigWins: number;
  trainings: number;
  friendlyWins: number;
  challenges: number;
  promotions: number;
  leagueTitles: number;
  cupsWon: number;
  eliteWon: number;
  phenoms: number;
  youthPromoted: number;
  calledUp: number;
  worldChampions: number;
  fullHouses: number;
  maxLevel: number;
  /** premios de goleador ganados por jugadores tuyos */
  topScorers?: number;
  /** victorias en la Academia de estrategas */
  academyWins?: number;
  /** copas ganadas, una por una */
  continentalWon?: number;
  nationalWon?: number;
  promoWon?: number;
  superWon?: number;
  /** temporadas con 2 o más títulos, con 3 o más, y "perfectas" (la liga y todas las copas que jugaste) */
  doubles?: number;
  trebles?: number;
  perfectSeasons?: number;
}

export function progress(s: GameState): Progress {
  if (!s.progress) {
    s.progress = {
      wins: 0, goals: 0, unbeaten: 0, bestUnbeaten: 0, bigWins: 0, trainings: 0, friendlyWins: 0, challenges: 0, promotions: 0,
      leagueTitles: 0, cupsWon: 0, eliteWon: 0, phenoms: 0, youthPromoted: 0, calledUp: 0, worldChampions: 0, fullHouses: 0, maxLevel: 1,
    };
  }
  return s.progress;
}

export function bump(s: GameState, key: keyof Progress, n = 1) {
  const p = progress(s);
  p[key] = (p[key] ?? 0) + n;
}

export type Tier = 'bronze' | 'silver' | 'gold';

export interface Achievement {
  id: string;
  icon: string;
  tier: Tier;
  /** valor actual y meta (para la barra de progreso) */
  check: (s: GameState, p: Progress) => [number, number];
}

const club = (s: GameState) => humanClub(s);

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'firstWin', icon: '⚽', tier: 'bronze', check: (_s, p) => [p.wins, 1] },
  { id: 'wins10', icon: '🔟', tier: 'bronze', check: (_s, p) => [p.wins, 10] },
  { id: 'wins50', icon: '💪', tier: 'silver', check: (_s, p) => [p.wins, 50] },
  { id: 'wins150', icon: '🦁', tier: 'gold', check: (_s, p) => [p.wins, 150] },
  { id: 'goals100', icon: '🥅', tier: 'silver', check: (_s, p) => [p.goals, 100] },
  { id: 'bigWin', icon: '💥', tier: 'bronze', check: (_s, p) => [p.bigWins, 1] },
  { id: 'unbeaten10', icon: '🧱', tier: 'silver', check: (_s, p) => [p.bestUnbeaten, 10] },
  { id: 'firstPromotion', icon: '🚀', tier: 'bronze', check: (_s, p) => [p.promotions, 1] },
  { id: 'leagueTitle', icon: '👑', tier: 'silver', check: (_s, p) => [p.leagueTitles, 1] },
  { id: 'cupWinner', icon: '🏆', tier: 'silver', check: (_s, p) => [p.cupsWon, 1] },
  { id: 'eliteWinner', icon: '🌟', tier: 'gold', check: (_s, p) => [p.eliteWon, 1] },
  { id: 'continentalWinner', icon: '🥈', tier: 'silver', check: (_s, p) => [p.continentalWon ?? 0, 1] },
  { id: 'nationalWinner', icon: '🛡️', tier: 'silver', check: (_s, p) => [p.nationalWon ?? 0, 1] },
  { id: 'promoWinner', icon: '🚀', tier: 'bronze', check: (_s, p) => [p.promoWon ?? 0, 1] },
  { id: 'superWinner', icon: '👑', tier: 'gold', check: (_s, p) => [p.superWon ?? 0, 1] },
  { id: 'double', icon: '✌️', tier: 'silver', check: (_s, p) => [p.doubles ?? 0, 1] },
  { id: 'treble', icon: '🔱', tier: 'gold', check: (_s, p) => [p.trebles ?? 0, 1] },
  { id: 'perfectSeason', icon: '💎', tier: 'gold', check: (_s, p) => [p.perfectSeasons ?? 0, 1] },
  { id: 'division4', icon: '🌍', tier: 'silver', check: (_s, p) => [p.maxLevel, 4] },
  { id: 'division6', icon: '🌎', tier: 'gold', check: (_s, p) => [p.maxLevel, 6] },
  { id: 'trainer', icon: '🏋️', tier: 'bronze', check: (_s, p) => [p.trainings, 50] },
  { id: 'academy', icon: '🌱', tier: 'bronze', check: (_s, p) => [p.youthPromoted, 5] },
  { id: 'phenom', icon: '💎', tier: 'gold', check: (_s, p) => [p.phenoms, 1] },
  { id: 'calledUp', icon: '🎽', tier: 'silver', check: (_s, p) => [p.calledUp, 1] },
  { id: 'nationsFormer', icon: '🎖️', tier: 'gold', check: (_s, p) => [p.calledUp, 10] },
  { id: 'topScorer', icon: '👟', tier: 'silver', check: (_s, p) => [p.topScorers ?? 0, 1] },
  { id: 'topScorer5', icon: '🥾', tier: 'gold', check: (_s, p) => [p.topScorers ?? 0, 5] },
  { id: 'worldChampion', icon: '🥇', tier: 'gold', check: (_s, p) => [p.worldChampions, 1] },
  { id: 'fullHouse', icon: '🏟️', tier: 'bronze', check: (_s, p) => [p.fullHouses, 1] },
  { id: 'stadium5', icon: '🏗️', tier: 'silver', check: (s) => [club(s).facilities.stadium.level, 5] },
  { id: 'fans20k', icon: '📣', tier: 'silver', check: (s) => [club(s).fans, 20_000] },
  { id: 'millionaire', icon: '💰', tier: 'silver', check: (s) => [club(s).money, 10_000_000] },
  { id: 'friendly', icon: '🤝', tier: 'bronze', check: (_s, p) => [p.friendlyWins, 1] },
  { id: 'academyFirst', icon: '🎓', tier: 'bronze', check: (_s, p) => [p.academyWins ?? 0, 1] },
  { id: 'strategist', icon: '🏆', tier: 'gold', check: (s) => [s.academy?.cup ? 1 : 0, 1] },
  { id: 'grandmaster', icon: '🧠', tier: 'gold', check: (s) => [s.academy?.master ? 1 : 0, 1] },
  { id: 'challenger', icon: '⚔️', tier: 'bronze', check: (_s, p) => [p.challenges, 1] },
];

const REWARDS: ItemKind[] = ['rest', 'morale', 'medic'];

/** Revisa los logros; devuelve los recién desbloqueados (y da el premio). */
export function checkAchievements(s: GameState): Achievement[] {
  const p = progress(s);
  p.maxLevel = Math.max(p.maxLevel, s.leagueLevel);
  // estadio lleno en el último partido de local
  const g = s.finance?.lastGate;
  if (g && g.attendance >= g.capacity && p.fullHouses === 0) p.fullHouses = 1;
  if (!s.achievements) s.achievements = {};
  const fresh: Achievement[] = [];
  for (const a of ACHIEVEMENTS) {
    if (s.achievements[a.id]) continue;
    const [v, goal] = a.check(s, p);
    if (v >= goal) {
      s.achievements[a.id] = Date.now();
      const item = REWARDS[Object.keys(s.achievements).length % REWARDS.length];
      s.items[item]++;
      addNews(s, 'achievement', { id: a.id, item });
      fresh.push(a);
    }
  }
  return fresh;
}

