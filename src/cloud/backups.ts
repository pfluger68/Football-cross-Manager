/**
 * COPIAS DE SEGURIDAD de la partida: una por día, se guardan las últimas 3.
 * - En el dispositivo (siempre, aunque no haya cuenta).
 * - En la nube (tabla `save_backups`, si existe), comprimidas para ocupar poco.
 * Se pueden restaurar desde Ajustes.
 */
import type { GameState } from '../engine/career';
import { supabase } from './client';

export const KEEP_BACKUPS = 3;
const LOCAL_KEY = 'fcm-backups-v1';

export interface BackupMeta {
  day: string;
  at: number;
  season: number;
  gameDay: number;
  club: string;
  money: number;
}
export interface Backup extends BackupMeta {
  where: 'local' | 'cloud';
}

/** fecha local AAAA-MM-DD */
export function today(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// ---- compresión (gzip + base64); sin soporte, JSON tal cual
async function pack(g: GameState): Promise<string> {
  const json = JSON.stringify(g);
  if (typeof CompressionStream === 'undefined') return `j:${json}`;
  const stream = new Blob([json]).stream().pipeThrough(new CompressionStream('gzip'));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `g:${btoa(bin)}`;
}
async function unpack(s: string): Promise<GameState> {
  if (s.startsWith('j:')) return JSON.parse(s.slice(2)) as GameState;
  const bin = atob(s.slice(2));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return JSON.parse(await new Response(stream).text()) as GameState;
}

function metaOf(g: GameState, day: string): BackupMeta {
  const club = g.clubs[g.humanClubId];
  return { day, at: Date.now(), season: g.season, gameDay: g.day + 1, club: club?.name ?? '', money: club?.money ?? 0 };
}

// ---- dispositivo
type LocalEntry = BackupMeta & { data: string };
function readLocal(): LocalEntry[] {
  try {
    return JSON.parse(localStorage.getItem(LOCAL_KEY) ?? '[]') as LocalEntry[];
  } catch {
    return [];
  }
}
function writeLocal(list: LocalEntry[]) {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(list));
  } catch {
    // sin lugar: se queda sólo con la más nueva
    try {
      localStorage.setItem(LOCAL_KEY, JSON.stringify(list.slice(0, 1)));
    } catch {
      /* sin almacenamiento */
    }
  }
}

/**
 * Hace la copia del día si todavía no está (en el dispositivo y, con cuenta, en la nube).
 * Devuelve true si hizo una copia nueva.
 */
export async function backupIfNeeded(g: GameState, userId?: string | null): Promise<boolean> {
  const day = today();
  const local = readLocal();
  if (local.some((b) => b.day === day)) return false;
  const data = await pack(g);
  const meta = metaOf(g, day);
  writeLocal([{ ...meta, data }, ...local].sort((a, b) => b.at - a.at).slice(0, KEEP_BACKUPS));
  if (userId && supabase) {
    try {
      const { error } = await supabase.from('save_backups').upsert({ user_id: userId, day, meta, data }, { onConflict: 'user_id,day' });
      if (!error) {
        // se quedan las últimas 3
        const { data: rows } = await supabase.from('save_backups').select('day').eq('user_id', userId).order('day', { ascending: false });
        const old = (rows ?? []).slice(KEEP_BACKUPS).map((r) => r.day as string);
        if (old.length) await supabase.from('save_backups').delete().eq('user_id', userId).in('day', old);
      }
    } catch {
      /* la tabla todavía no existe: quedan las del dispositivo */
    }
  }
  return true;
}

/** Copia en el dispositivo de cómo estás ahora (antes de restaurar otra). */
export async function backupBeforeRestore(g: GameState) {
  const meta = metaOf(g, `${today()} ⟲`);
  const rest = readLocal().filter((b) => !b.day.endsWith('⟲'));
  writeLocal([{ ...meta, data: await pack(g) }, ...rest].slice(0, KEEP_BACKUPS + 1));
}

/** Copias disponibles (dispositivo y nube), de la más nueva a la más vieja. */
export async function listBackups(userId?: string | null): Promise<Backup[]> {
  const out: Backup[] = readLocal().map((e) => ({ day: e.day, at: e.at, season: e.season, gameDay: e.gameDay, club: e.club, money: e.money, where: 'local' as const }));
  if (userId && supabase) {
    try {
      const { data, error } = await supabase.from('save_backups').select('day, meta, created_at').eq('user_id', userId).order('day', { ascending: false });
      if (!error)
        for (const r of data ?? []) {
          const m = (r.meta ?? {}) as Partial<BackupMeta>;
          out.push({ day: r.day as string, at: new Date(r.created_at as string).getTime(), season: m.season ?? 0, gameDay: m.gameDay ?? 0, club: m.club ?? '', money: m.money ?? 0, where: 'cloud' });
        }
    } catch {
      /* sin tabla */
    }
  }
  return out.sort((a, b) => b.at - a.at);
}

/** La partida guardada en esa copia. */
export async function loadBackup(b: Backup, userId?: string | null): Promise<GameState | null> {
  if (b.where === 'local') {
    const e = readLocal().find((x) => x.day === b.day);
    return e ? unpack(e.data) : null;
  }
  if (!userId || !supabase) return null;
  const { data, error } = await supabase.from('save_backups').select('data').eq('user_id', userId).eq('day', b.day).maybeSingle();
  if (error || !data) return null;
  return unpack(data.data as string);
}
