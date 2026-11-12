/**
 * Chequeo de balance: compara lo que gana en una temporada un club que gana TODO en la
 * División 1, 4 y 6 contra un club que termina ~7º en la división siguiente.
 * Uso: npm run balance -- <división 1|4|6> [7 = sólo el 7º]
 */
import { advanceDay, baseQualityForLevel, buildFixtures, humanClub, newGame, populateLeague, table, type GameState } from '../src/engine/career';
import { createCups } from '../src/engine/cups';
import { createIntl } from '../src/engine/national';
import { seasonTotals, INCOME_KINDS, finance, generateOffers, signSponsor } from '../src/engine/finance';
import { generateSquad, assignShirts } from '../src/engine/squad';
import { autoLineup } from '../src/engine/tactics';
import { overall } from '../src/engine/player';
import { Rng } from '../src/engine/rng';

function setup(level: number, season: number, q: number, qual: { elite: boolean; continental: boolean; national: boolean }, seed: number): GameState {
  const s = newGame({ managerName: 'T', clubName: 'Test FC', colors: ['#000', '#fff'], lang: 'es', scheduleMode: 'free', seed });
  const rng = new Rng(seed * 7 + 1);
  s.season = season;
  s.leagueLevel = level;
  populateLeague(s, rng, true);
  const club = humanClub(s);
  for (const id of club.playerIds) delete s.players[id];
  const nats = ['AR', 'BR', 'ES', 'FR', 'DE', 'IT', 'EN', 'PT', 'NL', 'UY', 'MX', 'CO'];
  const ps = generateSquad(rng, q);
  ps.forEach((p, i) => { p.nationality = nats[i % nats.length]; s.players[p.id] = p; });
  assignShirts(ps);
  club.playerIds = ps.map((p) => p.id);
  club.lineup = { ...autoLineup(ps, club.lineup.tactics), tactics: club.lineup.tactics };
  buildFixtures(s, rng);
  s.qualified = qual;
  s.cups = {};
  createCups(s);
  createIntl(s);
  // firma el sponsor "equilibrado" de cada rubro
  const f = finance(s);
  f.offers = generateOffers(s);
  const slots = [...new Set(f.offers.map((o) => o.slot))];
  for (const sl of slots) { const os = f.offers.filter((o) => o.slot === sl); signSponsor(s, os[Math.min(1, os.length - 1)].id); }
  return s;
}

function avgXI(s: GameState) {
  const c = humanClub(s);
  const ps = c.lineup.starters.map((id) => s.players[id]).filter(Boolean);
  return ps.reduce((a, p) => a + overall(p), 0) / ps.length;
}

function run(label: string, level: number, season: number, qDelta: number, qual: any, seed: number) {
  const s = setup(level, season, baseQualityForLevel(level) + qDelta, qual, seed);
  const club = humanClub(s);
  const money0 = club.money;
  const xi0 = avgXI(s);
  let pos = 0;
  const cupsInfo: string[] = [];
  for (let d = 0; d < 28; d++) {
    if (d === 27) {
      pos = table(s).findIndex((r) => r.clubId === s.humanClubId) + 1;
      for (const [id, cup] of Object.entries(s.cups ?? {})) if (cup?.humanIn) cupsInfo.push(`${id}:${cup.champion === 'human' ? 'CAMPEÓN' : cup.humanOut ?? cup.stage}`);
    }
    advanceDay(s);
  }
  const tot = seasonTotals(s, season);
  const income = INCOME_KINDS.reduce((a, k) => a + tot[k], 0);
  const awards = (s.cabinet?.at(-1)?.awards ?? []).map((a) => a.comp);
  const called = s.cabinet?.at(-1)?.calledUp ?? 0;
  const k = (n: number) => `${Math.round(n / 1000)}K`;
  console.log(`\n== ${label}  (Div ${level}, temporada ${season}, XI ${xi0.toFixed(1)} vs base ${baseQualityForLevel(level)})`);
  console.log(`  puesto ${pos} · copas ${cupsInfo.join(', ') || '—'} · goleadores ${awards.join(',') || '—'} · convocados ${called} · ahora Div ${s.leagueLevel}`);
  console.log(`  ingresos ${k(income)} = ` + INCOME_KINDS.filter((x) => tot[x]).map((x) => `${x} ${k(tot[x])}`).join(' · '));
  console.log(`  sueldos ${k(tot.wages)} · neto ${k(income + tot.wages)} · caja ${k(money0)} → ${k(club.money)} · XI ${xi0.toFixed(1)} → ${avgXI(s).toFixed(1)} · hinchas ${club.fans}`);
  return { income, net: income + tot.wages, money: club.money, xi: avgXI(s), level: s.leagueLevel };
}

const all = { elite: true, continental: false, national: true };
const none = { elite: false, continental: false, national: false };
const which = process.argv[2] ?? 'all';
const seeds = [11, 12, 13];
for (const [L, season] of [[1, 2], [4, 2], [6, 2], [6, 3]] as const) {
  if (which !== 'all' && which !== String(L)) continue;
  for (const seed of seeds) { if (process.argv[3] === "7") { run(`7º (semilla ${seed})`, L + 1, season, +1.5, none, seed); continue; }
    run(`CAMPEÓN de todo (semilla ${seed})`, L, season, 22, L === 1 ? none : all, seed);
    run(`7º que mantiene (semilla ${seed})`, L + 1, season, -1.5, none, seed);
  }
}
