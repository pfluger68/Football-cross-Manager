import type { GameState } from '../engine/career';
import { supabase } from './client';

/** Una partida por usuario, guardada como JSON en la tabla `saves`. */
export async function fetchCloudSave(userId: string): Promise<GameState | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.from('saves').select('data').eq('user_id', userId).maybeSingle();
  if (error) throw error;
  return (data?.data as GameState) ?? null;
}

export async function uploadSave(userId: string, g: GameState): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase
    .from('saves')
    .upsert({ user_id: userId, data: g, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
  if (error) throw error;
}

export async function deleteCloudSave(userId: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('saves').delete().eq('user_id', userId);
  if (error) throw error;
}
