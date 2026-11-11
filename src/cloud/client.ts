import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * Conexión con Supabase (cuentas y guardado en la nube).
 * Se configura con dos variables de entorno al compilar:
 *   VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY
 * La "anon key" es pública por diseño: la seguridad la dan las reglas (RLS) de la base.
 * Si no están configuradas, el juego funciona igual, guardando sólo en el dispositivo.
 */
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const supabase: SupabaseClient | null = url && key ? createClient(url, key) : null;
export const cloudEnabled = !!supabase;
