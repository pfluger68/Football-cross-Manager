import { useEffect, useState } from 'react';

/** Re-renderiza cada `ms` milisegundos (para cuentas regresivas). */
export function useTicker(ms = 1000) {
  const [, set] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => set((x) => x + 1), ms);
    return () => window.clearInterval(id);
  }, [ms]);
}
