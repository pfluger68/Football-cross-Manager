import { advanceDay, createMatch, applyResult, newGame, nextHumanFixture, table, humanClub, simulateRound } from '../src/engine/career';
const t0 = Date.now();
const s = newGame({ managerName: 'Test', clubName: 'Mi Club', colors: ['#f00', '#fff'], lang: 'es', scheduleMode: 'free', seed: 42 });
for (let season = 0; season < 2; season++) {
  for (let d = 0; d < 28; d++) {
    const f = nextHumanFixture(s);
    if (f && f.round === s.day) {
      const sim = createMatch(s, f, false); sim.runToEnd(); applyResult(s, f, sim.result());
      simulateRound(s, s.day);
    }
    advanceDay(s);
  }
  console.log('season', s.season, 'level', s.leagueLevel, 'history', JSON.stringify(s.history.at(-1)), 'money', humanClub(s).money, 'players', humanClub(s).playerIds.length);
}
const tb = table(s);
console.log('played rows', tb.length, 'ms', Date.now() - t0);
console.log(s.news.slice(0, 8).map(n => n.type + JSON.stringify(n.params)).join('\n'));
