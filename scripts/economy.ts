/**
 * Economía con contratos: juega varias temporadas seguidas con un mánager que renueva TODOS los
 * contratos que vencen pagando lo que piden (el caso más caro) y mira si el club se funde.
 * Uso: npm run economy
 */
import { advanceDay, humanClub, newGame, squadOf, table } from '../src/engine/career';
import { expiringPlayers, maxContractYears, renewalDemand, renewContract, offersOf, acceptOffer } from '../src/engine/contracts';
import { seasonTotals, INCOME_KINDS, finance, generateOffers, signSponsor } from '../src/engine/finance';
import { overall } from '../src/engine/player';

const k = (n: number) => `${Math.round(n / 1000)}K`;
function run(seed: number, sellSome: boolean) {
  const s = newGame({ managerName: 'T', clubName: 'Test FC', colors: ['#000', '#fff'], lang: 'es', scheduleMode: 'free', seed });
  const club = humanClub(s);
  console.log(`\n== semilla ${seed} · ${sellSome ? 'acepta 1 de cada 3 ofertas' : 'rechaza todas las ofertas'} · caja inicial ${k(club.money)}`);
  for (let season = 0; season < 4; season++) {
    const f = finance(s);
    if (!Object.keys(f.sponsors).length) {
      if (!f.offers.length) f.offers = generateOffers(s);
      for (const sl of ['main', 'stadium', 'kit']) { const o = f.offers.find((x) => x.slot === sl && x.style === 'balanced'); if (o) signSponsor(s, o.id); }
    }
    const sn = s.season;
    let n = 0;
    for (let d = 0; d < 28; d++) {
      // renueva a todos los del último año (pagando lo que piden)
      for (const p of expiringPlayers(s)) { const y = Math.min(2, maxContractYears(p)); renewContract(s, p.id, y, renewalDemand(s, p, y)); }
      for (const o of offersOf(s)) { if (sellSome && n++ % 3 === 0) acceptOffer(s, o.id); }
      if (d === 27) var pos = table(s).findIndex((r) => r.clubId === s.humanClubId) + 1;
      advanceDay(s);
    }
    const tot = seasonTotals(s, sn);
    const income = INCOME_KINDS.reduce((a, x) => a + tot[x], 0);
    const sq = squadOf(s, club.id);
    const wageWeek = sq.reduce((a, p) => a + p.wage, 0);
    const xi = club.lineup.starters.map((id) => s.players[id]).filter(Boolean);
    console.log(`  T${sn} Div ${s.leagueLevel} puesto ${pos!}: ingresos ${k(income)} (ventas ${k(tot.sales)}) · sueldos ${k(tot.wages)} · caja ${k(club.money)} · plantel ${sq.length} · sueldos/sem ${k(wageWeek)} · XI ${(xi.reduce((a, p) => a + overall(p), 0) / xi.length).toFixed(1)}`);
  }
}
for (const seed of [21, 22]) {
  run(seed, false);
  run(seed, true);
}
