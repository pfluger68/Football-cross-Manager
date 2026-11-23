/**
 * Filtro de nombres ofensivos (club y mánager), en español (también rioplatense) e inglés.
 * Reconoce los disfraces comunes: números por letras (put4), separadores (p.u.t.o), letras
 * repetidas (puuuto) y tildes. Compara el COMIENZO de cada palabra para no marcar nombres
 * inocentes que contienen esas letras en el medio (Computadora, Diputados, Sussex).
 */

/** raíces: una palabra que empieza así se considera ofensiva */
const ROOTS = [
  // español
  'puta', 'puto', 'putit', 'puton', 'mierd', 'choto', 'chota', 'conchud', 'conchatu', 'conchetu', 'conchesu',
  'culiad', 'culead', 'pelotud', 'boludo', 'boluda', 'forro', 'trolo', 'trola', 'mogolic', 'maricon', 'cagon', 'cagona',
  'hdp', 'hijodeput', 'hijueput', 'gilipoll', 'cabron', 'zorra', 'ramera', 'prostitut', 'pajer', 'pajin', 'cojud', 'chupal',
  'chupame', 'ojete', 'garcha', 'poronga', 'sorete', 'hitler', 'violad', 'pedofil', 'negrodemierd',
  // inglés
  'fuck', 'fuk', 'shit', 'bitch', 'cunt', 'pussy', 'nigg', 'faggot', 'fagot', 'whore', 'slut', 'rapist', 'porn',
  'asshole', 'bastard', 'retard', 'kkk',
];

/** palabras que sólo cuentan si son la palabra entera (son el comienzo de palabras comunes) */
// (Vergara, Dickson, Nazionale, Fagundes, Ortopedia, Pijao... son nombres reales)
const EXACT = new Set(['culo', 'culos', 'pete', 'sex', 'anal', 'ass', 'tit', 'tits', 'verga', 'vergas', 'pija', 'pijas', 'dick', 'dicks', 'cock', 'cocks', 'fag', 'fags', 'nazi', 'nazis', 'orto', 'teta', 'tetas', 'marica']);

const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '@': 'a', '$': 's', '!': 'i', '|': 'i' };

function normWord(w: string): string {
  const base = w
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .split('')
    .map((c) => LEET[c] ?? c)
    .join('')
    .replace(/[^a-zñ]/g, '');
  // letras repetidas: puuuto -> puto
  return base.replace(/(.)\1+/g, '$1');
}

/** palabras normalizadas (las letras sueltas separadas, como "p u t o", se juntan) */
function words(name: string): string[] {
  const raw = name.split(/[\s._\-*·,;:/\\]+/).filter(Boolean);
  const out: string[] = [];
  let run = '';
  for (const w of raw) {
    const n = normWord(w);
    if (n.length === 1) {
      run += n;
      continue;
    }
    if (run) out.push(run);
    run = '';
    if (n) out.push(n);
  }
  if (run) out.push(run);
  return out;
}

const bad = (w: string) => EXACT.has(w) || ROOTS.some((r) => w.startsWith(r)) || (w.length > 6 && ROOTS.some((r) => r.length >= 6 && w.includes(r)));

/** ¿El nombre tiene alguna palabra ofensiva? */
export function isOffensive(name: string): boolean {
  if (!name) return false;
  if (words(name).some(bad)) return true;
  // todo pegado ("puto-club" ya se separa; esto atrapa "putoclub")
  const glued = normWord(name);
  return ROOTS.some((r) => r.length >= 4 && glued.startsWith(r));
}

/** Tapa con asteriscos las palabras ofensivas (para nombres que llegan de otros jugadores). */
export function cleanName(name: string): string {
  if (!isOffensive(name)) return name;
  const masked = name
    .split(/(\s+)/)
    .map((w) => (w.trim() && (words(w).some(bad) || isOffensive(w)) ? '*'.repeat(Math.max(3, w.length)) : w))
    .join('');
  return isOffensive(masked) ? '***' : masked;
}
