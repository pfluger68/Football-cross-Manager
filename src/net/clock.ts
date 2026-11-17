/**
 * HORA REAL: se compara el reloj del dispositivo con la hora del servidor (encabezado "Date" de la
 * propia página). Si el celular está adelantado o atrasado, el juego usa la hora real: así nadie
 * puede jugar un partido antes de la hora pactada cambiando el reloj.
 */
import { setClockReady, setClockSkew } from '../engine/career';

const KEY = 'fcm-clock-skew';

/** Arranca con la última diferencia conocida y no deja jugar partidos hasta confirmar la hora. */
export function bootClock() {
  try {
    setClockSkew(Number(localStorage.getItem(KEY) ?? 0) || 0);
  } catch {
    /* sin almacenamiento */
  }
  setClockReady(false);
}

/** Pide la hora al servidor. Si no hay conexión, se usa el reloj del dispositivo. */
export async function syncClock(timeoutMs = 4000): Promise<void> {
  try {
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), timeoutMs);
    const t0 = Date.now();
    const res = await fetch(`${window.location.origin}/?hora=${t0}`, { method: 'HEAD', cache: 'no-store', signal: ctrl.signal });
    const t1 = Date.now();
    window.clearTimeout(timer);
    const date = res.headers.get('date');
    if (date) {
      // el encabezado tiene precisión de segundos: medio segundo de margen
      const skew = Date.parse(date) + 500 - (t0 + t1) / 2;
      // diferencias chicas (menos de 1 minuto) no importan
      const use = Math.abs(skew) > 60_000 ? skew : 0;
      setClockSkew(use);
      try {
        localStorage.setItem(KEY, String(use));
      } catch {
        /* sin almacenamiento */
      }
    }
  } catch {
    /* sin conexión: queda el reloj del dispositivo (o la última diferencia conocida) */
  }
  setClockReady(true);
}
