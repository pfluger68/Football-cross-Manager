import type { GameState } from '../engine/career';
import { supabase } from './client';

export interface CloudSave {
  game: GameState;
  /** versión en la nube (cambia cada vez que algún dispositivo sube la partida) */
  stamp: string;
}

/** Una partida por usuario, guardada como JSON en la tabla `saves`. */
export async function fetchCloudSave(userId: string): Promise<CloudSave | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.from('saves').select('data, updated_at').eq('user_id', userId).maybeSingle();
  if (error) throw error;
  if (!data?.data) return null;
  return { game: data.data as GameState, stamp: String(data.updated_at) };
}

/** Sólo la versión (liviano: para saber si otro dispositivo subió algo). */
export async function fetchCloudStamp(userId: string): Promise<string | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.from('saves').select('updated_at').eq('user_id', userId).maybeSingle();
  if (error) throw error;
  return data ? String(data.updated_at) : null;
}

/** Sube la partida y devuelve la nueva versión. */
export async function uploadSave(userId: string, g: GameState): Promise<string> {
  if (!supabase) return '';
  const updated = new Date().toISOString();
  const { error } = await supabase
    .from('saves')
    .upsert({ user_id: userId, data: g, updated_at: updated }, { onConflict: 'user_id' });
  if (error) throw error;
  return (await fetchCloudStamp(userId)) ?? updated;
}

export async function deleteCloudSave(userId: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('saves').delete().eq('user_id', userId);
  if (error) throw error;
}
