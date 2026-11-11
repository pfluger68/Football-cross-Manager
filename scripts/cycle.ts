// Mide un cruce: npx tsx scripts/cycle.ts presion corto 400
import { duel, STYLES } from './matrix';
const [a, b, n] = [process.argv[2], process.argv[3], Number(process.argv[4] ?? 400)];
const r = duel(n, STYLES[a], STYLES[b], 77);
console.log(`${a} vs ${b}: ${r.w}-${r.d}-${r.l} (${r.pct}% pts, ${r.gpm} g/p)`);
