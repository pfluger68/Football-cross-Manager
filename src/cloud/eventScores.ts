/**
 * Rankings de los eventos: cada jugador con cuenta sube su puntaje de la semana a la tabla
 * `event_scores` (ver supabase/migrations/004_event_scores.sql). Con eso se arman el ranking
 * de amigos y el global (que se muestra recién cuando hay suficientes participantes).
 */
import { supabase } from './client';

export interface ScoreRow {
  user_id: string;
  points: number;
  club: string;
  manager: string;
}

/** el ranking global se muestra desde esta cantidad de participantes en la semana */
export const GLOBAL_MIN = 30;

let last = '';
export async function pushScore(userId: string, season: number, week: number, event: string, points: number, club: string, manager: string) {
  if (!supabase) return;
  const key = `${userId}|${season}|${week}|${points}|${club}|${manager}`;
  if (key === last) return;
  const { error } = await supabase.from('event_scores').upsert(
    { user_id: userId, season, week, event, points: Math.max(0, Math.min(1500, Math.round(points))), club: club.slice(0, 40), manager: manager.slice(0, 30), updated_at: new Date().toISOString() },
    { onConflict: 'user_id,season,week' },
  );
  if (!error) last = key;
}

/** los mejores de la semana, cuántos participan y los puntajes de tus amigos */
export async function fetchScores(season: number, week: number, friendIds: string[]): Promise<{ top: ScoreRow[]; count: number; friends: ScoreRow[] } | null> {
  if (!supabase) return null;
  const base = () => supabase!.from('event_scores').select('user_id, points, club, manager', { count: 'exact' }).eq('season', season).eq('week', week);
  const [top, fr] = await Promise.all([
    base().order('points', { ascending: false }).limit(100),
    friendIds.length ? base().in('user_id', friendIds.slice(0, 100)) : Promise.resolve({ data: [], error: null, count: 0 }),
  ]);
  if (top.error) return null;
  return { top: (top.data ?? []) as ScoreRow[], count: top.count ?? 0, friends: (fr.data ?? []) as ScoreRow[] };
}

/** tu posición en el global (cuántos tienen más puntos que vos) */
export async function globalPosition(season: number, week: number, points: number): Promise<number | null> {
  if (!supabase) return null;
  const { count, error } = await supabase.from('event_scores').select('user_id', { count: 'exact', head: true }).eq('season', season).eq('week', week).gt('points', points);
  return error ? null : (count ?? 0) + 1;
}
