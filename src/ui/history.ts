import { useEffect, useRef } from 'react';
import { useGame } from '../store/game';

/**
 * El botón Atrás del celular (y del navegador) dentro del juego:
 *  - cada pantalla queda en el historial: Atrás vuelve a la anterior;
 *  - si hay una ventana abierta (ficha de un jugador, ayuda...), Atrás primero la cierra;
 *  - en un partido en vivo, Atrás es "seguir sin mirar" (el partido sigue).
 */
interface Entry {
  close: () => void;
}

const stack: Entry[] = [];
let skip = 0;
let fromPop = false;
let ready = false;

export function initHistory() {
  if (ready || typeof window === 'undefined') return;
  ready = true;
  history.replaceState({ screen: useGame.getState().screen }, '');
  useGame.subscribe((s, p) => {
    if (s.screen === p.screen || fromPop) return;
    const st = { screen: s.screen };
    // al salir del partido o del informe se reemplaza (Atrás no vuelve a un partido terminado)
    if (p.screen === 'match' || p.screen === 'report') history.replaceState(st, '');
    else history.pushState(st, '');
  });
  window.addEventListener('popstate', (e) => {
    if (skip > 0) {
      skip--;
      return;
    }
    const top = stack[stack.length - 1];
    if (top) {
      stack.pop();
      top.close();
      // quedan otras ventanas abiertas: Atrás sigue cerrándolas
      if (stack.length) guard();
      return;
    }
    const g = useGame.getState();
    if (g.screen === 'match') {
      // partido en vivo: seguir sin mirar; si no se puede dejar (práctica, online), se queda
      if (g.live && !g.live.finished) {
        g.leaveLive();
        if (useGame.getState().screen === 'match') history.pushState({ screen: 'match' }, '');
        return;
      }
    }
    const want = (e.state as { screen?: typeof g.screen } | null)?.screen;
    if (want && want !== g.screen && want !== 'match' && want !== 'report') {
      fromPop = true;
      g.go(want);
      fromPop = false;
    }
  });
}

/** un paso en el historial mientras haya alguna ventana abierta (Atrás la cierra) */
const onGuard = () => !!(history.state as { guard?: boolean } | null)?.guard;
function guard() {
  if (ready && !onGuard()) history.pushState({ ...(history.state ?? {}), guard: true }, '');
}

/** Ventana abierta: Atrás (o Escape) la cierra en lugar de salir de la pantalla. */
export function useBackClose(onClose: () => void) {
  const ref = useRef(onClose);
  ref.current = onClose;
  useEffect(() => {
    const entry: Entry = { close: () => ref.current() };
    stack.push(entry);
    guard();
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && stack[stack.length - 1] === entry) ref.current();
    };
    window.addEventListener('keydown', esc);
    return () => {
      window.removeEventListener('keydown', esc);
      const i = stack.indexOf(entry);
      if (i >= 0) stack.splice(i, 1);
      // se cerró con su botón: se saca el paso del historial (un instante después, por si se
      // vuelve a abrir enseguida otra ventana)
      window.setTimeout(() => {
        if (ready && !stack.length && onGuard()) {
          skip++;
          history.back();
        }
      }, 0);
    };
  }, []);
}
