import { es } from './es';
import { en } from './en';
import type { Lang } from '../engine/career';

export type Dict = typeof es;
const dicts: Record<Lang, Dict> = { es, en };

let current: Lang = 'es';

export function setLang(l: Lang) {
  current = l;
  document.documentElement.lang = l;
}
export function getLang(): Lang {
  return current;
}

/** Traduce una clave con formato "seccion.clave" e interpola {param}. */
export function t(key: string, params?: Record<string, string | number>): string {
  const parts = key.split('.');
  let v: unknown = dicts[current];
  for (const p of parts) v = (v as Record<string, unknown>)?.[p];
  if (v === undefined) {
    v = dicts.es as unknown;
    for (const p of parts) v = (v as Record<string, unknown>)?.[p];
  }
  let str: string;
  if (Array.isArray(v)) {
    // variantes: se elige una de forma estable según los parámetros
    const seed = params ? JSON.stringify(params).length + Object.values(params).join('').length : 0;
    str = v[seed % v.length];
  } else str = typeof v === 'string' ? v : key;
  if (params) for (const k in params) str = str.split(`{${k}}`).join(String(params[k]));
  return str;
}

export function money(n: number): string {
  const sign = n < 0 ? '-' : '';
  const a = Math.abs(n);
  if (a >= 1_000_000) return `${sign}${(a / 1_000_000).toFixed(a >= 10_000_000 ? 1 : 2)}M`;
  if (a >= 1_000) return `${sign}${Math.round(a / 1_000)}K`;
  return `${sign}${a}`;
}

export function duration(ms: number): string {
  if (ms <= 0) return '0s';
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${sec.toString().padStart(2, '0')}s`;
  return `${sec}s`;
}

/** Devuelve una lista del diccionario (por ejemplo, las opciones de un selector). */
export function tl(key: string): string[] {
  const parts = key.split('.');
  let v: unknown = dicts[current];
  for (const p of parts) v = (v as Record<string, unknown>)?.[p];
  return Array.isArray(v) ? (v as string[]) : [];
}
