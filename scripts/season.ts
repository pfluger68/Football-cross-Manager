// Simula temporadas completas sin interfaz (incluye copas) para verificar el flujo.
import { advanceDay, newGame, humanClub, table } from '../src/engine/career';
import { clubInfo } from '../src/engine/clubs';
const t0 = Date.now();
const s = newGame({ managerName: 'T', clubName: 'Mi Club', colors: ['#f00', '#fff'], lang: 'es', scheduleMode: 'free', seed: 42 });
// forzar clasificación a todas para probar
s.qualified = { elite: true, continental: false, national: true };
s.cups = undefined; s.fixtures = s.fixtures.filter((f) => !f.comp || f.comp === 'league');
const { createCups } = await import('../src/engine/cups');
createCups(s);
for (let season = 0; season < 2; season++) {
  for (let d = 0; d < 28; d++) advanceDay(s);
  const last = s.history.at(-1)!;
  console.log('season', last.season, 'pos', last.position, last.outcome, 'level now', s.leagueLevel, 'money', humanClub(s).money);
}
const cupsNews = s.news.filter((n) => n.type.startsWith('cup') || n.type.startsWith('tie') || n.type === 'qualified' || n.type === 'toContinental');
console.log(cupsNews.slice(0, 12).map((n) => n.type + JSON.stringify(n.params)).join('\n'));
console.log('ms', Date.now() - t0, 'ext clubs', Object.keys(s.ext).length, 'fixtures', s.fixtures.length, 'save KB', Math.round(JSON.stringify(s).length / 1024));
console.log('table rows', table(s).length);
