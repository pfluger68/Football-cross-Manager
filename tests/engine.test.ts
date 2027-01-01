import { describe, expect, it } from 'vitest';
import { advanceDay, applyResult, createMatch, newGame, nextHumanFixture, roundRobin, simulateRound, table } from '../src/engine/career';
import { MatchSim, type MatchTeamInput } from '../src/engine/match';
import { generatePlayer, overall } from '../src/engine/player';
import { Rng } from '../src/engine/rng';
import { autoLineup, defaultTactics } from '../src/engine/tactics';
import type { Position, Tactics } from '../src/engine/types';

const SQUAD: Position[] = ['GK', 'GK', 'DC', 'DC', 'DC', 'DL', 'DR', 'DL', 'DR', 'DM', 'MC', 'MC', 'MC', 'ML', 'MR', 'AMC', 'AML', 'AMR', 'ST', 'ST', 'ST'];

function team(rng: Rng, q: number, id: string, tactics: Partial<Tactics> = {}): MatchTeamInput {
  const squad = SQUAD.map((pos) => generatePlayer(rng, { position: pos, quality: q + rng.gauss() * 3 }));
  const t = { ...defaultTactics(tactics.formation ?? '4-4-2'), ...tactics };
  return { clubId: id, name: id, short: id, colors: { primary: '#f00', secondary: '#fff' }, squad, lineup: autoLineup(squad, t), aiControlled: true };
}

function series(n: number, qa: number, qb: number, ta: Partial<Tactics> = {}, tb: Partial<Tactics> = {}) {
  const rng = new Rng(123);
  let w = 0, d = 0, l = 0, goals = 0;
  for (let i = 0; i < n; i++) {
    const swap = i % 2 === 1;
    const A = team(rng, qa, 'A', ta);
    const B = team(rng, qb, 'B', tb);
    const sim = new MatchSim(swap ? B : A, swap ? A : B, rng.int(1, 1e9));
    sim.runToEnd();
    const [h, a] = sim.score;
    const ga = swap ? a : h, gb = swap ? h : a;
    goals += h + a;
    if (ga > gb) w++; else if (ga === gb) d++; else l++;
  }
  return { w, d, l, goalsPerMatch: goals / n };
}

describe('rng', () => {
  it('es determinista', () => {
    const a = new Rng(42), b = new Rng(42);
    for (let i = 0; i < 100; i++) expect(a.next()).toBe(b.next());
  });
});

describe('jugadores', () => {
  it('la media generada se acerca a la pedida', () => {
    const rng = new Rng(1);
    for (const pos of SQUAD) {
      const p = generatePlayer(rng, { position: pos, quality: 60 });
      expect(Math.abs(overall(p) - 60)).toBeLessThanOrEqual(3);
    }
  });
});

describe('motor de partido', () => {
  it('misma semilla y mismas decisiones = mismo partido', () => {
    const r1 = new Rng(7), r2 = new Rng(7);
    const s1 = new MatchSim(team(r1, 60, 'A'), team(r1, 60, 'B'), 999);
    const s2 = new MatchSim(team(r2, 60, 'A'), team(r2, 60, 'B'), 999);
    s1.runToEnd();
    s2.runToEnd();
    expect(s1.score).toEqual(s2.score);
    expect(s1.events.length).toBe(s2.events.length);
  });

  it('cantidad de goles realista', () => {
    const r = series(60, 60, 60);
    expect(r.goalsPerMatch).toBeGreaterThan(1.8);
    expect(r.goalsPerMatch).toBeLessThan(5);
  });

  it('el mejor equipo gana más, pero no siempre', () => {
    const r = series(80, 70, 60);
    expect(r.w).toBeGreaterThan(r.l * 2);
    expect(r.w).toBeLessThan(80); // hay sorpresas
  });

  it('mandar a presionar a los centrales tiene un costo', () => {
    const press = ['normal', 'normal', 'press', 'press', 'normal', 'normal', 'normal', 'normal', 'normal', 'normal', 'normal'] as Tactics['instructions'];
    const r = series(120, 60, 60, { instructions: press });
    expect(r.l).toBeGreaterThan(r.w);
  });
});

describe('carrera', () => {
  it('calendario: cada club juega 26 partidos, uno por fecha', () => {
    const ids = Array.from({ length: 14 }, (_, i) => `c${i}`);
    const rounds = roundRobin(ids, new Rng(3));
    expect(rounds.length).toBe(26);
    for (const r of rounds) {
      const seen = new Set(r.flat());
      expect(seen.size).toBe(14);
    }
  });

  it('se puede jugar una temporada completa', () => {
    const s = newGame({ managerName: 'T', clubName: 'Test FC', colors: ['#000', '#fff'], lang: 'es', scheduleMode: 'free', seed: 5 });
    for (let d = 0; d < 28; d++) {
      const f = nextHumanFixture(s);
      if (f && f.round === s.day) {
        const sim = createMatch(s, f, false);
        sim.runToEnd();
        applyResult(s, f, sim.result());
        simulateRound(s, s.day);
      }
      if (d === 25) {
        const tbl = table(s);
        expect(tbl.every((r) => r.played === 26)).toBe(true);
      }
      advanceDay(s);
    }
    expect(s.season).toBe(2);
    expect(s.history.length).toBe(1);
  }, 60_000);
});

describe('ciclo táctico y cualidades', () => {
  it('la presión alta le gana a la salida en corto', async () => {
    const { duel, STYLES } = await import('../scripts/matrix');
    const r = duel(200, STYLES.presion, STYLES.corto, 77);
    expect(r.w).toBeGreaterThan(r.l);
  }, 60_000);

  it('el pelotazo depende de la altura de los delanteros', async () => {
    const { duel, STYLES } = await import('../scripts/matrix');
    const short = (p: string) => (['ST', 'AML', 'AMR', 'AMC'].includes(p) ? 165 : undefined);
    const tall = (p: string) => (['DC', 'DL', 'DR'].includes(p) ? 190 : undefined);
    const tallSt = (p: string) => (p === 'ST' ? 192 : undefined);
    const bad = duel(150, STYLES.largo, STYLES.presion, 5, 60, 60, short as never, tall as never);
    const good = duel(150, STYLES.largo, STYLES.presion, 5, 60, 60, tallSt as never);
    expect(good.pct).toBeGreaterThan(bad.pct + 15);
  }, 60_000);
});

describe('identidad y horarios', () => {
  it('el visitante usa la camiseta suplente si se confunde con la del local', async () => {
    const { defaultKits, matchKits } = await import('../src/engine/design');
    const red = defaultKits({ primary: '#e63946', secondary: '#ffffff' });
    const red2 = defaultKits({ primary: '#dc2626', secondary: '#1f2937' });
    const blue = defaultKits({ primary: '#1d4ed8', secondary: '#ffffff' });
    expect(matchKits(red, red2).away).toBe(red2.away);
    expect(matchKits(red, blue).away).toBe(blue.home);
  });

  it('la temporada empieza mañana si ya pasó la hora del partido', async () => {
    const { seasonStartFor, DAY } = await import('../src/engine/career');
    const morning = new Date(2026, 10, 12, 9, 0).getTime();
    const night = new Date(2026, 10, 12, 23, 0).getTime();
    const today = new Date(2026, 10, 12).getTime();
    expect(seasonStartFor(morning, 20)).toBe(today);
    expect(seasonStartFor(night, 20)).toBe(today + DAY);
  });

  it('una partida nueva tiene hora de liga al azar y horario fijo', () => {
    const s = newGame({ managerName: 'T', clubName: 'Test FC', colors: ['#000', '#fff'], lang: 'es', seed: 11 });
    expect(s.scheduleMode).toBe('fixed');
    expect(s.matchHour).toBeGreaterThanOrEqual(12);
    expect(s.matchHour).toBeLessThanOrEqual(22);
    expect(Object.values(s.clubs).filter((c) => !c.isHuman).every((c) => c.crest && c.kits)).toBe(true);
  });
});

describe('copas', () => {
  it('las tres copas se juegan completas con el formato pedido', async () => {
    const { createCups } = await import('../src/engine/cups');
    const s = newGame({ managerName: 'T', clubName: 'Test FC', colors: ['#000', '#fff'], lang: 'es', scheduleMode: 'free', seed: 3 });
    s.leagueLevel = 2;
    s.qualified = { elite: true, continental: false, national: true };
    s.fixtures = s.fixtures.filter((f) => f.comp === 'league');
    createCups(s);
    expect(s.cups!.elite!.groups.length).toBe(8);
    expect(s.cups!.elite!.groups.every((g) => g.clubIds.length === 4)).toBe(true);
    for (let d = 0; d < 27; d++) advanceDay(s);
    const { elite, continental, national } = s.cups!;
    expect(elite!.stage).toBe('done');
    expect(continental!.stage).toBe('done');
    expect(national!.stage).toBe('done');
    // Élite: 8 octavos + 4 cuartos + 2 semis + final + 3er puesto
    expect(elite!.ties.length).toBe(16);
    // Continental: 8 repechajes + 8 octavos + 4 + 2 + final
    expect(continental!.ties.length).toBe(23);
    // Nacional: 16 + 8 + 4 + 2 + final
    expect(national!.ties.length).toBe(31);
    // nadie juega más de 2 partidos por día
    const perDay: Record<number, number> = {};
    for (const f of s.fixtures) if (f.homeId === 'human' || f.awayId === 'human') perDay[f.day!] = (perDay[f.day!] ?? 0) + 1;
    expect(Math.max(...Object.values(perDay))).toBeLessThanOrEqual(2);
    // (la Supercopa de Campeones se juega el último día)
    expect(s.fixtures.filter((f) => f.comp !== 'super').every((f) => f.result)).toBe(true);
  }, 120_000);

  it('clasificación: 1-3 Élite, 4-6 Continental, 1-6 Nacional', async () => {
    const { qualificationFor } = await import('../src/engine/cups');
    expect(qualificationFor(2)).toEqual({ elite: true, continental: false, national: true });
    expect(qualificationFor(4)).toEqual({ elite: false, continental: true, national: true });
    expect(qualificationFor(7)).toEqual({ elite: false, continental: false, national: false });
  });

  it('ascensos: 6 desde la División 1 y 4 desde la División 2', async () => {
    const { promotionSpots } = await import('../src/engine/career');
    expect(promotionSpots(1)).toBe(6);
    expect(promotionSpots(2)).toBe(4);
    expect(promotionSpots(5)).toBe(4);
  });

  it('en la División 1 sólo se juega la Copa de Ascenso', () => {
    const s = newGame({ managerName: 'T', clubName: 'Test FC', colors: ['#000', '#fff'], lang: 'es', seed: 4 });
    expect(s.leagueLevel).toBe(1);
    expect(Object.keys(s.cups ?? {})).toEqual(['promo']);
  });
});

describe('cantera', () => {
  it('llegan candidatos cada 7 días, se pueden promover y los que no se deciden se van', async () => {
    const { promoteYouth, YOUTH_INTERVAL } = await import('../src/engine/youth');
    const s = newGame({ managerName: 'T', clubName: 'Test FC', colors: ['#000', '#fff'], lang: 'es', scheduleMode: 'free', seed: 9 });
    expect(s.youth!.candidates.length).toBe(2); // primera camada (Cantera nivel 1)
    const first = s.youth!.candidates[0].player;
    const before = s.clubs.human.playerIds.length;
    expect(promoteYouth(s, first.id)).toBeNull();
    expect(s.clubs.human.playerIds.length).toBe(before + 1);
    expect(s.youth!.candidates.length).toBe(1);
    // pasan 4 días sin decidir: el otro candidato se va
    for (let d = 0; d < 4; d++) advanceDay(s);
    expect(s.youth!.candidates.length).toBe(0);
    // a los 7 días llega una nueva camada (a la hora en que se creó la partida: según la hora en que
    // corre la prueba, el reloj del juego —que salta a las 08:00— la ve el día 7 u 8)
    for (let d = 0; d < 4; d++) advanceDay(s);
    expect(s.youth!.candidates.length).toBe(2);
    expect(s.youth!.nextAt).toBeGreaterThan(Date.now() + s.timeOffset + YOUTH_INTERVAL - 2 * 24 * 3600_000);
  }, 60_000);
});

describe('recuperación y mercado', () => {
  it('se recupera 1 punto de condición cada 20 minutos (Centro médico nivel 1)', async () => {
    const { applyRecovery, humanClub, squadOf } = await import('../src/engine/career');
    const s = newGame({ managerName: 'T', clubName: 'Test FC', colors: ['#000', '#fff'], lang: 'es', seed: 21 });
    const p = squadOf(s, humanClub(s).id)[0];
    p.condition = 50;
    s.recoveryAnchor = Date.now() + s.timeOffset - 61 * 60_000; // hace 61 minutos
    expect(applyRecovery(s)).toBe(3);
    expect(p.condition).toBe(53);
  });

  it('siempre hay al menos 10 subastas activas', async () => {
    const { MIN_AUCTIONS, refreshMarket } = await import('../src/engine/career');
    const s = newGame({ managerName: 'T', clubName: 'Test FC', colors: ['#000', '#fff'], lang: 'es', seed: 22 });
    s.auctions = [];
    refreshMarket(s);
    expect(s.auctions.length).toBeGreaterThanOrEqual(MIN_AUCTIONS);
  });
});

describe('selecciones', () => {
  it('Copa del Mundo en temporadas pares desde la Div. 4; continentales en impares desde la Div. 6', async () => {
    const { intlKindFor } = await import('../src/engine/national');
    expect(intlKindFor(2, 3)).toBeNull();
    expect(intlKindFor(2, 4)).toBe('world');
    expect(intlKindFor(3, 4)).toBeNull();
    expect(intlKindFor(3, 5)).toBeNull();
    expect(intlKindFor(3, 6)).toBe('continental');
    expect(intlKindFor(4, 6)).toBe('world');
  });

  it('la Copa del Mundo se juega completa y convoca a tus mejores jugadores', async () => {
    const { createIntl } = await import('../src/engine/national');
    const { humanClub, squadOf } = await import('../src/engine/career');
    const s = newGame({ managerName: 'T', clubName: 'Test FC', colors: ['#000', '#fff'], lang: 'es', scheduleMode: 'free', seed: 31 });
    s.season = 2;
    s.leagueLevel = 4;
    const star = squadOf(s, humanClub(s).id).find((p) => p.position === 'ST')!;
    star.nationality = 'AR';
    for (const k in star.skills) (star.skills as Record<string, number>)[k] = 95;
    s.fixtures = s.fixtures.filter((f) => f.comp === 'league');
    s.cups = {};
    createIntl(s);
    expect(s.intl!.tournaments[0].teams.length).toBe(32);
    // que una lesión al azar no lo deje afuera (ni antes ni durante el día de la convocatoria)
    const { CALLUP_DAY } = await import('../src/engine/national');
    for (let d = 0; d < 27; d++) {
      star.injuryDays = 0;
      star.suspensionMatches = 0;
      // el día de la convocatoria tu club no juega (ni la reserva): así no se lesiona justo ese día
      const me = humanClub(s).id;
      if (s.day === CALLUP_DAY - 1 || s.day === CALLUP_DAY) s.fixtures = s.fixtures.filter((f) => (f.homeId !== me && f.awayId !== me) || !!f.result);
      advanceDay(s);
    }
    // el día 27 (final) se juega al pasar al día siguiente: lo simulamos directo para no cerrar la temporada
    const { simulateDay } = await import('../src/engine/career');
    simulateDay(s, 27);
    expect(s.intl!.called.AR).toContain(star.id);
    expect(s.intl!.tournaments[0].stage).toBe('done');
    expect(s.intl!.fixtures.every((f) => f.result)).toBe(true);
    expect(star.intl?.caps ?? 0).toBeGreaterThanOrEqual(1);
  }, 120_000);
});

describe('entrenamiento', () => {
  it('reporta el progreso y entrenar agotado puede lesionar', async () => {
    const { train, DRILLS, EXHAUSTED } = await import('../src/engine/training');
    const rng = new Rng(5);
    const drill = DRILLS.find((d) => d.id === 'attack')!;
    let injuries = 0;
    for (let i = 0; i < 200; i++) {
      const p = generatePlayer(rng, { position: 'ST', quality: 50, age: 19 });
      p.condition = EXHAUSTED - 10;
      const reports: import('../src/engine/training').TrainingReport[] = [];
      train(rng, [p], drill, 1, reports);
      expect(reports[0].trained).toBe(true);
      expect(reports[0].progress.length).toBe(2);
      if (reports[0].injuredDays) injuries++;
    }
    expect(injuries).toBeGreaterThan(20);
    // descansado: nunca se lesiona entrenando
    const fresh = generatePlayer(rng, { position: 'ST', quality: 50 });
    const reps: import('../src/engine/training').TrainingReport[] = [];
    for (let i = 0; i < 3; i++) train(rng, [fresh], drill, 1, reps);
    expect(reps.every((r) => !r.injuredDays)).toBe(true);
  });
});

describe('cansancio en partidos', () => {
  it('el agotado rinde mucho menos y se lesiona más', async () => {
    const { conditionFactor, injuryRiskPerMinute } = await import('../src/engine/match');
    expect(conditionFactor(100)).toBeCloseTo(1, 5);
    expect(conditionFactor(30)).toBeCloseTo(0.685, 3);
    expect(conditionFactor(10)).toBeLessThan(0.5);
    expect(injuryRiskPerMinute(15)).toBeGreaterThan(injuryRiskPerMinute(80) * 3);
  });

  it('un equipo agotado pierde contra uno descansado de igual calidad', () => {
    const rng = new Rng(77);
    let w = 0, l = 0;
    for (let i = 0; i < 80; i++) {
      const A = team(rng, 60, 'A');
      const B = team(rng, 60, 'B');
      A.squad.forEach((p) => (p.condition = 25));
      const sim = new MatchSim(i % 2 ? B : A, i % 2 ? A : B, rng.int(1, 1e9));
      sim.runToEnd();
      const [h, a] = sim.score;
      const ga = i % 2 ? a : h, gb = i % 2 ? h : a;
      if (ga > gb) w++; else if (ga < gb) l++;
    }
    expect(l).toBeGreaterThan(w * 2);
  }, 60_000);
});

describe('finanzas e hinchada', () => {
  it('registra ingresos y gastos, y los sponsors pagan por día', async () => {
    const { finance, signSponsor, seasonTotals } = await import('../src/engine/finance');
    const s = newGame({ managerName: 'T', clubName: 'Test FC', colors: ['#000', '#fff'], lang: 'es', scheduleMode: 'free', seed: 41 });
    const fin = finance(s);
    expect(fin.offers.length).toBe(9);
    const safe = fin.offers.find((o) => o.slot === 'main' && o.style === 'safe')!;
    expect(signSponsor(s, safe.id)).toBe(true);
    for (let d = 0; d < 3; d++) advanceDay(s);
    const tot = seasonTotals(s);
    expect(tot.sponsor).toBeGreaterThanOrEqual(safe.perDay * 3);
    expect(tot.wages).toBeLessThan(0);
  }, 60_000);

  it('una hinchada contenta llena más el estadio y empuja más de local', async () => {
    const { homeSupport, moodAttendance } = await import('../src/engine/finance');
    expect(moodAttendance(90)).toBeGreaterThan(moodAttendance(15));
    expect(homeSupport(1, 90)).toBeGreaterThan(homeSupport(0.4, 15));
  });
});

describe('amistosos y desafíos', () => {
  it('el link de desafío codifica y decodifica el equipo', async () => {
    const { encodeChallenge, decodeChallenge } = await import('../src/engine/friendly');
    const s = newGame({ managerName: 'Pablo', clubName: 'Atlético Cañón', colors: ['#000', '#fff'], lang: 'es', scheduleMode: 'free', seed: 51 });
    const code = encodeChallenge(s);
    expect(code).toMatch(/^[A-Za-z0-9_-]+$/);
    const ct = decodeChallenge(code)!;
    expect(ct.name).toBe('Atlético Cañón');
    expect(ct.players.length).toBeGreaterThanOrEqual(11);
    expect(decodeChallenge('basura')).toBeNull();
  });

  it('un amistoso cansa pero no suma puntos ni premios', async () => {
    const { createFriendly, applyFriendly } = await import('../src/engine/friendly');
    const { humanClub, table } = await import('../src/engine/career');
    const s = newGame({ managerName: 'T', clubName: 'Test FC', colors: ['#000', '#fff'], lang: 'es', scheduleMode: 'free', seed: 52 });
    const money = humanClub(s).money;
    const items = { ...s.items };
    const sim = createFriendly(s, { kind: 'surprise' }, false);
    sim.runToEnd();
    applyFriendly(s, sim, sim.result());
    expect(humanClub(s).money).toBe(money);
    expect(s.items).toEqual(items);
    expect(table(s).every((r) => r.played === 0)).toBe(true);
    const starters = humanClub(s).lineup.starters.map((id) => s.players[id]);
    expect(starters.some((p) => p.condition < 100)).toBe(true);
  });
});

describe('evento con la hinchada', () => {
  it('se puede hacer una sola vez antes de cada partido oficial', async () => {
    const { invest, fanEventAvailable } = await import('../src/engine/finance');
    const { createMatch, applyResult, nextHumanFixture } = await import('../src/engine/career');
    const s = newGame({ managerName: 'T', clubName: 'Test FC', colors: ['#000', '#fff'], lang: 'es', scheduleMode: 'free', seed: 61 });
    expect(invest(s, 'fanEvent')).toBeNull();
    expect(fanEventAvailable(s)).toBe(false);
    expect(invest(s, 'fanEvent')).toBe('used');
    const f = nextHumanFixture(s)!;
    const sim = createMatch(s, f, false);
    sim.runToEnd();
    applyResult(s, f, sim.result());
    expect(fanEventAvailable(s)).toBe(true);
  });
});

describe('Copa de Ascenso, logros y compensaciones', () => {
  it('la Copa de Ascenso se juega completa en la División 1', () => {
    const s = newGame({ managerName: 'T', clubName: 'Test FC', colors: ['#000', '#fff'], lang: 'es', scheduleMode: 'free', seed: 71 });
    const cup = s.cups!.promo!;
    expect(cup.ties.length).toBe(8);
    for (let d = 0; d < 27; d++) advanceDay(s);
    expect(cup.stage).toBe('done');
    expect(cup.ties.length).toBe(15);
  }, 120_000);

  it('los logros se desbloquean y dan un recurso', async () => {
    const { checkAchievements, progress } = await import('../src/engine/achievements');
    const s = newGame({ managerName: 'T', clubName: 'Test FC', colors: ['#000', '#fff'], lang: 'es', scheduleMode: 'free', seed: 72 });
    const before = s.items.rest + s.items.morale + s.items.medic;
    progress(s).wins = 1;
    const fresh = checkAchievements(s);
    expect(fresh.map((a) => a.id)).toContain('firstWin');
    expect(s.items.rest + s.items.morale + s.items.medic).toBe(before + fresh.length);
    expect(checkAchievements(s).length).toBe(0);
  });

  it('el club cobra por sus jugadores convocados', async () => {
    const { createIntl, announceCallUps } = await import('../src/engine/national');
    const { humanClub, squadOf } = await import('../src/engine/career');
    const { seasonTotals } = await import('../src/engine/finance');
    const s = newGame({ managerName: 'T', clubName: 'Test FC', colors: ['#000', '#fff'], lang: 'es', scheduleMode: 'free', seed: 73 });
    s.season = 2;
    s.leagueLevel = 4;
    const star = squadOf(s, humanClub(s).id).find((p) => p.position === 'ST')!;
    star.nationality = 'AR';
    for (const k in star.skills) (star.skills as Record<string, number>)[k] = 95;
    createIntl(s);
    announceCallUps(s);
    expect(seasonTotals(s).intl).toBeGreaterThanOrEqual(30_000 * 4);
  });
});

describe('goleadores y vitrina', () => {
  it('las copas registran goleadores y premian al goleador al terminar', async () => {
    const { createCups } = await import('../src/engine/cups');
    const s = newGame({ managerName: 'T', clubName: 'Test FC', colors: ['#000', '#fff'], lang: 'es', scheduleMode: 'free', seed: 81 });
    s.leagueLevel = 2;
    s.qualified = { elite: true, continental: false, national: true };
    s.fixtures = s.fixtures.filter((f) => f.comp === 'league');
    createCups(s);
    for (let d = 0; d < 27; d++) advanceDay(s);
    for (const f of s.fixtures.filter((x) => x.comp && x.comp !== 'league' && x.comp !== 'super')) {
      expect(f.result!.scorers.length).toBe(f.result!.homeGoals + f.result!.awayGoals);
    }
    const comps = (s.seasonAwards ?? []).map((a) => a.comp);
    expect(comps).toEqual(expect.arrayContaining(['elite', 'continental', 'national']));
  }, 120_000);

  it('la Copa del Mundo premia a su goleador', async () => {
    const { createIntl } = await import('../src/engine/national');
    const { simulateDay } = await import('../src/engine/career');
    const s = newGame({ managerName: 'T', clubName: 'Test FC', colors: ['#000', '#fff'], lang: 'es', scheduleMode: 'free', seed: 82 });
    s.season = 2;
    s.leagueLevel = 4;
    s.fixtures = s.fixtures.filter((f) => f.comp === 'league');
    s.cups = {};
    createIntl(s);
    for (let d = 0; d < 27; d++) advanceDay(s);
    simulateDay(s, 27);
    expect((s.seasonAwards ?? []).some((a) => a.comp === 'world')).toBe(true);
  }, 120_000);

  it('si el goleador es tuyo: trofeo, +1 Definición, moral al máximo y premio', async () => {
    const { awardTopScorer } = await import('../src/engine/scorers');
    const { humanClub, squadOf } = await import('../src/engine/career');
    const { playerValue } = await import('../src/engine/player');
    const s = newGame({ managerName: 'T', clubName: 'Test FC', colors: ['#000', '#fff'], lang: 'es', scheduleMode: 'free', seed: 83 });
    const p = squadOf(s, humanClub(s).id).find((x) => x.position === 'ST')!;
    const fin = p.skills.finishing;
    const value = playerValue(p);
    const money = humanClub(s).money;
    p.morale = 50;
    const e = { team: humanClub(s).id, playerId: p.id, name: 'X', key: p.id };
    awardTopScorer(s, 'league', [e, e, e, { team: 'x', playerId: 'z', name: 'Z', key: 'x|Z' }]);
    expect(p.awards).toEqual(['league:1']);
    expect(p.skills.finishing).toBe(Math.min(99, fin + 1));
    expect(p.morale).toBe(100);
    expect(humanClub(s).money).toBe(money + 60_000);
    expect(playerValue(p)).toBeGreaterThan(value);
    expect(s.progress?.topScorers).toBe(1);
  });

  it('al terminar la temporada queda en la vitrina con el goleador de la liga', () => {
    const s = newGame({ managerName: 'T', clubName: 'Test FC', colors: ['#000', '#fff'], lang: 'es', scheduleMode: 'free', seed: 84 });
    for (let d = 0; d < 28; d++) {
      const f = nextHumanFixture(s);
      if (f && f.round === s.day) {
        const sim = createMatch(s, f, false);
        sim.runToEnd();
        applyResult(s, f, sim.result());
        simulateRound(s, s.day);
      }
      advanceDay(s);
    }
    expect(s.cabinet?.length).toBe(1);
    expect(s.cabinet![0].season).toBe(1);
    expect(s.seasonAwards).toEqual([]);
    expect(s.news.some((n) => n.type === 'topScorer' || n.type === 'topScorerMine')).toBe(true);
  }, 120_000);
});

describe('estrellas relativas', () => {
  it('al ascender las estrellas bajan pero las habilidades no', async () => {
    const { stars } = await import('../src/engine/player');
    expect(stars(44, 1)).toBe(2.5);
    expect(stars(56, 1)).toBe(5);
    expect(stars(56, 2)).toBeLessThan(stars(56, 1));
    expect(stars(64, 5)).toBe(2.5);
  });
});

describe('transmisión del partido', () => {
  async function watch(pace: 'hl' | 'tv', fps = 60) {
    const { Broadcast } = await import('../src/ui/broadcast');
    const rng = new Rng(77);
    const sim = new MatchSim(team(rng, 60, 'A'), team(rng, 60, 'B'), 4242);
    const b = new Broadcast(sim);
    let ms = 0;
    let ff = 0;
    for (let i = 0; i < 60 * 600 && !b.shown().done; i++) {
      ms += 1000 / fps;
      if (b.update(1 / fps, pace, ms) === 'half') b.resumeHalf();
      if (b.fastForward > 0.5) ff += 1000 / fps;
      // el marcador mostrado nunca adelanta al real
      const sh = b.shown();
      expect(sh.score[0]).toBeLessThanOrEqual(sim.score[0]);
      b.view();
    }
    expect(b.shown().done).toBe(true);
    expect(b.shown().score).toEqual(sim.score);
    return { seconds: ms / 1000, ff: ff / 1000 };
  }

  it('modo TV: el partido completo en 5 minutos como máximo', async () => {
    const r = await watch('tv');
    expect(r.seconds).toBeLessThanOrEqual(300);
    expect(r.seconds).toBeGreaterThan(200);
  }, 60_000);

  it('modo TV con pantalla lenta (20 cuadros por segundo) también entra en 5 minutos', async () => {
    const r = await watch('tv', 20);
    expect(r.seconds).toBeLessThanOrEqual(300);
  }, 60_000);

  it('modo Jugadas: sólo las de peligro, a velocidad real (en ~6 minutos y medio)', async () => {
    const r = await watch('hl');
    expect(r.seconds).toBeLessThanOrEqual(420);
    // entre jugadas, avance rápido (sin cortes)
    expect(r.ff).toBeGreaterThan(20);
    console.log('jugadas', r);
  }, 60_000);
});

describe('alargue y penales', () => {
  function tiedKnockout() {
    for (let seed = 1; seed < 400; seed++) {
      const rng = new Rng(seed);
      const A = team(rng, 60, 'A');
      const B = team(rng, 60, 'B');
      const probe = new MatchSim(A, B, seed);
      while (probe.tick < 2700) probe.step();
      if (probe.score[0] === probe.score[1]) return { A, B, seed };
    }
    throw new Error('sin empate');
  }

  it('si la llave termina empatada hay alargue (120 minutos) y, si sigue igual, penales', () => {
    const { A, B, seed } = tiedKnockout();
    const sim = new MatchSim(A, B, seed, { carry: [0, 0] });
    sim.runToEnd();
    expect(sim.extra).toBe(true);
    expect(sim.events.some((e) => e.type === 'extraTime')).toBe(true);
    const r = sim.result();
    expect(r.extraTime).toBe(true);
    expect(Math.max(...r.players.map((p) => p.minutes))).toBe(120);
    if (sim.score[0] === sim.score[1]) {
      expect(r.pens).toBeDefined();
      expect(r.pens![0]).not.toBe(r.pens![1]);
    } else expect(r.pens).toBeUndefined();
  });

  it('sin llave (liga) el empate queda empatado', () => {
    const { A, B, seed } = tiedKnockout();
    const sim = new MatchSim(A, B, seed);
    sim.runToEnd();
    expect(sim.extra).toBe(false);
    expect(sim.score[0]).toBe(sim.score[1]);
  });

  it('la transmisión con alargue y penales dura 6 minutos como máximo', async () => {
    const { Broadcast } = await import('../src/ui/broadcast');
    // buscar un partido que llegue a penales
    for (let seed = 1; seed < 400; seed++) {
      const rng = new Rng(seed);
      const A = team(rng, 60, 'A');
      const B = team(rng, 60, 'B');
      const probe = new MatchSim(A, B, seed, { carry: [0, 0] });
      probe.runToEnd();
      if (!probe.pens) continue;
      const sim = new MatchSim(A, B, seed, { carry: [0, 0] });
      const b = new Broadcast(sim);
      let ms = 0;
      for (let i = 0; i < 60 * 900 && !b.shown().done; i++) {
        ms += 1000 / 60;
        if (b.update(1 / 60, 'tv', ms) === 'half') b.resumeHalf();
        b.view();
      }
      const sh = b.shown();
      expect(sh.done).toBe(true);
      expect(sh.pens).toEqual(sim.pens);
      expect(ms / 1000).toBeLessThanOrEqual(360);
      return;
    }
    throw new Error('ningún partido llegó a penales');
  }, 60_000);
});

describe('estrategia en vivo', () => {
  it('el asistente propone arriesgar si vas perdiendo al final y cerrar si ganás por uno', async () => {
    const { suggest } = await import('../src/ui/Strategy');
    const rng = new Rng(5);
    const sim = new MatchSim(team(rng, 60, 'A'), team(rng, 60, 'B'), 9);
    expect(suggest(sim, 0, 75, [0, 1]).map((s) => s.id)).toContain('allOut');
    expect(suggest(sim, 0, 80, [2, 1]).map((s) => s.id)).toContain('close');
    // aplicada la estrategia, ya no la vuelve a sugerir
    const p = suggest(sim, 0, 75, [0, 1]).find((s) => s.id === 'allOut')!;
    sim.setTactics(0, { ...sim.teams[0].tactics, ...p.patch });
    expect(suggest(sim, 0, 75, [0, 1]).map((s) => s.id)).not.toContain('allOut');
    // lee el estilo del rival: si presiona arriba y salís en corto, pelotazos
    sim.setTactics(1, { ...sim.teams[1].tactics, pressing: 2 });
    sim.setTactics(0, { ...sim.teams[0].tactics, passing: 'short', mentality: 0 });
    expect(suggest(sim, 0, 30, [0, 0]).map((s) => s.id)).toContain('long');
  });
});

describe('la fecha en vivo', () => {
  it('a la hora del partido se juegan los de los demás y se ven en vivo; el tuyo espera', async () => {
    const { sync, now: nowOf, table: tableOf, LIVE_SHOW_MS } = await import('../src/engine/career');
    const { roundMatches } = await import('../src/engine/round');
    const s = newGame({ managerName: 'T', clubName: 'Test FC', colors: ['#000', '#fff'], lang: 'es', scheduleMode: 'fixed', seed: 91 });
    // la partida se suma a la temporada en curso: usamos la fecha de mañana
    const r = Math.min(s.day + 1, 25);
    const first = s.fixtures.filter((f) => f.comp === 'league' && f.round === r)[0];
    // adelantar el reloj del juego a 1 minuto y medio después del comienzo de esa fecha
    s.timeOffset += first.scheduledAt + 90_000 - nowOf(s);
    sync(s);
    // partidos de fechas anteriores ya jugados (cuentan en la tabla)
    const playedBefore = 2 * s.fixtures.filter((f) => f.comp === 'league' && f.round < r && f.result).length;
    const round = roundMatches(s);
    const others = round.filter((m) => !m.mine);
    const mine = round.find((m) => m.mine)!;
    expect(others.every((m) => m.f.result)).toBe(true);
    expect(others.every((m) => m.status === 'live' && m.minute > 20 && m.minute < 35)).toBe(true);
    expect(mine.status).toBe('waiting');
    // los goles que se ven son sólo los que ya pasaron
    for (const m of others) expect(m.score[0] + m.score[1]).toBeLessThanOrEqual(m.f.result!.homeGoals + m.f.result!.awayGoals);
    // la tabla no adelanta resultados de partidos en juego
    expect(tableOf(s, nowOf(s)).reduce((x, row) => x + row.played, 0)).toBe(playedBefore);
    // terminado el "vivo", se ven los resultados finales
    s.timeOffset += LIVE_SHOW_MS;
    const after = roundMatches(s).filter((m) => !m.mine);
    expect(after.every((m) => m.status === 'final')).toBe(true);
    expect(tableOf(s, nowOf(s)).reduce((x, row) => x + row.played, 0)).toBe(playedBefore + 12);
  });
});

describe('mercado fluido', () => {
  it('10 subastas escalonadas (2, 3 y 5 min), se reponen al terminar y con puestos variados', async () => {
    const { refreshMarket, tickAuctions, now: nowOf } = await import('../src/engine/career');
    const s = newGame({ managerName: 'T', clubName: 'Test FC', colors: ['#000', '#fff'], lang: 'es', scheduleMode: 'free', seed: 61 });
    s.auctions = [];
    refreshMarket(s);
    const t0 = nowOf(s);
    const mins = s.auctions.map((a) => Math.round((a.endsAt - t0) / 60_000)).sort((a, b) => a - b);
    expect(mins).toEqual([2, 2, 2, 3, 3, 3, 5, 5, 5, 5]);
    expect(new Set(s.auctions.map((a) => a.player.position)).size).toBeGreaterThanOrEqual(6);
    // pasan 2 minutos y medio: terminan las 3 primeras y aparecen 3 nuevas de 5 minutos
    s.timeOffset += 150_000;
    tickAuctions(s);
    const open = s.auctions.filter((a) => !a.sellerIsHuman && a.endsAt > nowOf(s));
    expect(open.length).toBe(10);
    const fresh = open.filter((a) => a.endsAt - nowOf(s) > 4 * 60_000);
    expect(fresh.length).toBeGreaterThanOrEqual(3);
  });
});

describe('academia de estrategas', () => {
  it('estrellas, desbloqueo en orden, copa y título; no cansa ni cambia la táctica oficial', async () => {
    const { ACADEMY, academyUnlocked, createAcademyMatch, recordAcademy, starsFor, suggestedPlan, totalStars } = await import('../src/engine/academy');
    const { humanClub, squadOf } = await import('../src/engine/career');
    const { checkAchievements } = await import('../src/engine/achievements');
    expect([starsFor(1, 1), starsFor(2, 1), starsFor(3, 1), starsFor(2, 0)]).toEqual([0, 1, 2, 3]);
    const s = newGame({ managerName: 'T', clubName: 'Test FC', colors: ['#000', '#fff'], lang: 'es', scheduleMode: 'free', seed: 81 });
    expect(academyUnlocked(s, 1)).toBe(false);
    // un partido real: no cambia la condición ni la táctica oficial
    const before = squadOf(s, s.humanClubId).map((p) => p.condition);
    const official = JSON.stringify(humanClub(s).lineup.tactics);
    const r = ACADEMY[0];
    const sim = createAcademyMatch(s, r, suggestedPlan(humanClub(s).lineup.tactics, r), 'La Muralla', false);
    expect(sim.teams[0].tactics.formation).toBe(r.counter.formation);
    sim.runToEnd();
    expect(squadOf(s, s.humanClubId).map((p) => p.condition)).toEqual(before);
    expect(JSON.stringify(humanClub(s).lineup.tactics)).toBe(official);
    // vencer a los 8 con 3 estrellas: copa y gran maestro
    for (const x of ACADEMY) recordAcademy(s, x, 3, 0);
    expect(academyUnlocked(s, 7)).toBe(true);
    expect(totalStars(s)).toBe(24);
    expect(s.academy?.cup).toBeTruthy();
    expect(s.academy?.master).toBeTruthy();
    const got = checkAchievements(s).map((a) => a.id);
    expect(got).toEqual(expect.arrayContaining(['academyFirst', 'strategist', 'grandmaster']));
  });
});

describe('amigos', () => {
  it('se agregan por link, se actualizan, guardan el historial y el partido sólo afecta a tu equipo', async () => {
    const { encodeChallenge, decodeChallenge, createFriendly, applyFriendly } = await import('../src/engine/friendly');
    const { addFriend, codeFromText, friendsOf } = await import('../src/engine/friends');
    const { humanClub, squadOf } = await import('../src/engine/career');
    const friend = newGame({ managerName: 'Ana', clubName: 'Ana FC', colors: ['#00f', '#fff'], lang: 'es', scheduleMode: 'free', seed: 91 });
    const me = newGame({ managerName: 'Yo', clubName: 'Yo FC', colors: ['#f00', '#fff'], lang: 'es', scheduleMode: 'free', seed: 92 });
    const link = `https://x.app/#desafio=${encodeChallenge(friend)}`;
    const ct = decodeChallenge(codeFromText(`Mirá: ${link}`))!;
    expect(addFriend(me, ct)).toBe('added');
    expect(addFriend(me, ct)).toBe('updated');
    expect(addFriend(friend, ct)).toBe('self');
    expect(friendsOf(me).length).toBe(1);
    const sim = createFriendly(me, { kind: 'challenge', team: ct }, false);
    sim.runToEnd();
    const r = sim.result();
    applyFriendly(me, sim, r, ct);
    const f = friendsOf(me)[0];
    expect(f.w + f.d + f.l).toBe(1);
    // mi equipo se cansa; el equipo del amigo (su partida) no cambia
    expect(squadOf(me, humanClub(me).id).some((p) => p.condition < 100)).toBe(true);
    expect(squadOf(friend, humanClub(friend).id).every((p) => p.condition === 100)).toBe(true);
  });
});

describe('desafíos en vivo y horarios', () => {
  it('los partidos oficiales tienen prioridad: se propone jugar después', async () => {
    const { officialBusy, planChallenge, plansOf, dropPlan, AFTER_OFFICIAL_MS } = await import('../src/engine/friends');
    const { nextHumanFixture } = await import('../src/engine/career');
    const s = newGame({ managerName: 'T', clubName: 'Test FC', colors: ['#000', '#fff'], lang: 'es', seed: 93 });
    const fx = nextHumanFixture(s)!;
    // a una hora del partido: libre
    expect(officialBusy(s, fx.scheduledAt - 60 * 60_000)).toBeNull();
    // a 10 minutos: ocupado, se propone después del partido (redondeado a 5 minutos)
    const b = officialBusy(s, fx.scheduledAt - 10 * 60_000)!;
    expect(b.fixture.id).toBe(fx.id);
    expect(b.from).toBeGreaterThanOrEqual(fx.scheduledAt + AFTER_OFFICIAL_MS);
    expect(b.from % (5 * 60_000)).toBe(0);
    // el modo libre no tiene horarios
    expect(officialBusy({ ...s, scheduleMode: 'free' }, fx.scheduledAt)).toBeNull();
    planChallenge(s, 'amigo', b.from);
    planChallenge(s, 'amigo', b.from + 1);
    expect(plansOf(s).length).toBe(1);
    dropPlan(s, 'amigo');
    expect(plansOf(s).length).toBe(0);
  });

  it('el partido en vivo es el mismo en los dos dispositivos', async () => {
    const { challengeTeam, challengeInput } = await import('../src/engine/friendly');
    const a = newGame({ managerName: 'Ana', clubName: 'Ana FC', colors: ['#00f', '#fff'], lang: 'es', scheduleMode: 'free', seed: 94 });
    const b = newGame({ managerName: 'Beto', clubName: 'Beto FC', colors: ['#f00', '#fff'], lang: 'es', scheduleMode: 'free', seed: 95 });
    const ta = challengeTeam(a, 'ua');
    const tb = challengeTeam(b, 'ub');
    // cada uno arma el partido desde su partida: él es el local en un lado y el visitante en el otro
    const simA = new MatchSim(challengeInput(a, ta, false, true), challengeInput(a, tb, false), 777);
    const simB = new MatchSim(challengeInput(b, ta, false), challengeInput(b, tb, false, true), 777);
    // el mismo cambio táctico, aplicado en el mismo tick en los dos
    while (!simA.finished) {
      if (simA.tick === 900) {
        for (const sim of [simA, simB]) sim.setTactics(1, { ...sim.teams[1].tactics, mentality: 2 });
      }
      simA.step();
      simB.step();
    }
    expect(simB.finished).toBe(true);
    expect(simA.result().homeGoals).toBe(simB.result().homeGoals);
    expect(simA.result().awayGoals).toBe(simB.result().awayGoals);
    expect(simA.stats).toEqual(simB.stats);
  });
});

describe('límite de entrenamientos', () => {
  it('se puede entrenar 3 veces por día (también Recuperación) y al día siguiente se renueva', async () => {
    const { trainSquad, trainingsLeft, humanClub, MAX_TRAININGS_PER_DAY, DAY } = await import('../src/engine/career');
    const s = newGame({ managerName: 'T', clubName: 'Test FC', colors: ['#000', '#fff'], lang: 'es', scheduleMode: 'free', seed: 96 });
    const ids = humanClub(s).playerIds.slice(0, 5);
    expect(trainingsLeft(s)).toBe(MAX_TRAININGS_PER_DAY);
    trainSquad(s, 'attack', ids);
    trainSquad(s, 'recovery', ids);
    trainSquad(s, 'passing', ids);
    expect(trainingsLeft(s)).toBe(0);
    const before = JSON.stringify(ids.map((id) => s.players[id].skills));
    expect(trainSquad(s, 'attack', ids)).toEqual([]);
    expect(JSON.stringify(ids.map((id) => s.players[id].skills))).toBe(before);
    s.timeOffset += DAY;
    expect(trainingsLeft(s)).toBe(MAX_TRAININGS_PER_DAY);
  });
});

describe('límite de descansos', () => {
  it('se pueden usar 5 descansos por día aunque tengas más guardados', async () => {
    const { applyItem, restsLeft, humanClub, DAY } = await import('../src/engine/career');
    const s = newGame({ managerName: 'T', clubName: 'Test FC', colors: ['#000', '#fff'], lang: 'es', scheduleMode: 'free', seed: 97 });
    s.items.rest = 10;
    const ps = humanClub(s).playerIds.map((id) => s.players[id]);
    for (const p of ps) p.condition = 20;
    let used = 0;
    for (const p of ps.slice(0, 7)) if (applyItem(s, 'rest', p.id)) used++;
    expect(used).toBe(5);
    expect(s.items.rest).toBe(5);
    expect(restsLeft(s)).toBe(0);
    s.timeOffset += DAY;
    expect(restsLeft(s)).toBe(5);
    expect(applyItem(s, 'rest', ps[8].id)).toBe(true);
  });
});

describe('planteles rivales sanos', () => {
  it('al unirse a mitad de temporada los rivales no acumulan lesiones y siempre salen 11', async () => {
    const { joinMidSeason, DAY } = await import('../src/engine/career');
    const s = newGame({ managerName: 'T', clubName: 'Test FC', colors: ['#000', '#fff'], lang: 'es', scheduleMode: 'free', seed: 98 });
    s.scheduleMode = 'fixed';
    joinMidSeason(s, s.seasonStart + 14 * DAY + 12 * 3600_000);
    const ai = Object.values(s.clubs).filter((c) => !c.isHuman);
    const out = ai.map((c) => c.playerIds.filter((id) => s.players[id].injuryDays > 0 || s.players[id].suspensionMatches > 0).length);
    expect(Math.max(...out)).toBeLessThanOrEqual(7);
    expect(out.reduce((a, b) => a + b, 0) / out.length).toBeLessThan(4);
    const sq = ai[0].playerIds.map((id) => s.players[id]);
    for (const p of sq) p.injuryDays = 5; // todos lesionados: igual salen 11
    expect(autoLineup(sq, defaultTactics()).starters.length).toBe(11);
  });
});

describe('pendientes', () => {
  it('recuerda sponsors, entrenamientos y descansos, y desaparecen al hacerlos', async () => {
    const { pendingTasks } = await import('../src/engine/pending');
    const { trainSquad, humanClub, applyItem } = await import('../src/engine/career');
    const { finance, generateOffers, signSponsor } = await import('../src/engine/finance');
    const s = newGame({ managerName: 'T', clubName: 'Test FC', colors: ['#000', '#fff'], lang: 'es', scheduleMode: 'free', seed: 99 });
    const f = finance(s);
    if (!f.offers.length) f.offers = generateOffers(s);
    const ids = () => pendingTasks(s).map((p) => p.id);
    expect(ids()).toEqual(expect.arrayContaining(['sponsors', 'train']));
    for (const sl of ['main', 'stadium', 'kit']) signSponsor(s, f.offers.find((o) => o.slot === sl)!.id);
    for (let i = 0; i < 3; i++) trainSquad(s, 'recovery', humanClub(s).playerIds.slice(0, 3));
    expect(ids()).not.toContain('sponsors');
    expect(ids()).not.toContain('train');
    const starter = s.players[humanClub(s).lineup.starters[0]];
    starter.condition = 40;
    expect(ids()).toContain('rest');
    for (let i = 0; i < 3; i++) applyItem(s, 'rest', starter.id);
    expect(ids()).not.toContain('rest');
  });
});

describe('retomar un partido', () => {
  it('se rearma igual, con los cambios y la táctica que hizo el mánager', async () => {
    const { rebuildMatch } = await import('../src/engine/match');
    const { createFriendly } = await import('../src/engine/friendly');
    const s = newGame({ managerName: 'T', clubName: 'Test FC', colors: ['#000', '#fff'], lang: 'es', scheduleMode: 'free', seed: 100 });
    const sim = createFriendly(s, { kind: 'surprise' }, true);
    const me = sim.teams[0];
    while (sim.tick < 1500) {
      if (sim.tick === 600) sim.setTactics(0, { ...me.tactics, mentality: 2, pressing: 2 });
      if (sim.tick === 1400) {
        const out = me.slots.find((x) => x && x.slot > 0)!;
        const inn = me.bench.find((b) => !b.onPitch)!;
        sim.substitute(0, out.p.id, inn.p.id);
      }
      sim.step();
    }
    const copy = rebuildMatch(JSON.parse(JSON.stringify(sim.recipe)), JSON.parse(JSON.stringify(sim.commands)), 1500);
    expect(copy.tick).toBe(sim.tick);
    expect(copy.stats).toEqual(sim.stats);
    expect(copy.events.length).toBe(sim.events.length);
    sim.runToEnd();
    copy.runToEnd();
    expect(copy.result().homeGoals).toBe(sim.result().homeGoals);
    expect(copy.result().awayGoals).toBe(sim.result().awayGoals);
  });
});

describe('pujas al final de la subasta', () => {
  it('con menos de 20 s, una puja deja la subasta en 12 s (no suma de más)', async () => {
    const { placeHumanBid, minIncrement, ANTI_SNIPE_MS } = await import('../src/engine/market');
    const s = newGame({ managerName: 'T', clubName: 'Test FC', colors: ['#000', '#fff'], lang: 'es', scheduleMode: 'free', seed: 101 });
    const a = s.auctions.find((x) => !x.sellerIsHuman)!;
    const t0 = a.endsAt - 5_000;
    expect(placeHumanBid(a, a.startPrice, 1e9, 20, t0)).toBeNull();
    expect(a.endsAt).toBe(t0 + ANTI_SNIPE_MS);
    // con 40 s por delante no cambia el reloj
    const b = s.auctions.filter((x) => !x.sellerIsHuman)[1];
    const end = b.endsAt;
    placeHumanBid(b, b.startPrice, 1e9, 20, end - 40_000);
    expect(b.endsAt).toBe(end);
    // con 15 s por delante, la puja no acorta el reloj
    const c = s.auctions.filter((x) => !x.sellerIsHuman)[2];
    const endC = c.endsAt;
    placeHumanBid(c, c.startPrice, 1e9, 20, endC - 15_000);
    expect(c.endsAt).toBe(endC);
    void minIncrement;
  });
});

describe('detalle de partidos jugados', () => {
  it('guarda goles, tarjetas, cambios, lesiones y la figura', async () => {
    const { nextHumanFixture, createMatch, applyResult } = await import('../src/engine/career');
    const s = newGame({ managerName: 'T', clubName: 'Test FC', colors: ['#000', '#fff'], lang: 'es', scheduleMode: 'free', seed: 102 });
    const f = nextHumanFixture(s)!;
    const sim = createMatch(s, f, false);
    sim.runToEnd();
    applyResult(s, f, sim.result());
    const r = f.result!;
    expect(r.log).toBeDefined();
    const goals = r.log!.filter((x) => x[1] === 'G' || x[1] === 'P').length;
    expect(goals).toBe(r.homeGoals + r.awayGoals);
    // los cambios del partido quedan registrados igual que en el motor
    expect(r.log!.filter((x) => x[1] === 'S').length).toBe(sim.events.filter((e) => e.type === 'sub').length);
    expect(r.mvp?.name).toBeTruthy();
    expect(JSON.stringify(r).length).toBeLessThan(4000);
  });
});

describe('contratos, retiros y ofertas', () => {
  it('renovar, vencer, retirarse, vender con permiso y comprar a otro club', async () => {
    const { renewContract, renewalDemand, acceptOffer, maybeTransferOffer, offersOf, offerForPlayer, askingPrice, expiringPlayers } = await import('../src/engine/contracts');
    const { humanClub, endSeason } = await import('../src/engine/career');
    const { Rng: R } = await import('../src/engine/rng');
    const s = newGame({ managerName: 'T', clubName: 'Test FC', colors: ['#000', '#fff'], lang: 'es', scheduleMode: 'free', seed: 103 });
    const club = humanClub(s);
    const ps = club.playerIds.map((id) => s.players[id]);
    // renovación pagando lo que pide
    const a = ps.find((p) => p.age < 29)!;
    a.contractYears = 1;
    expect(expiringPlayers(s).some((p) => p.id === a.id)).toBe(true);
    expect(renewContract(s, a.id, 2, renewalDemand(s, a, 2))).toBe('accepted');
    expect(a.contractYears).toBe(3);
    // otro sin renovar: se va libre al terminar la temporada; y un veterano que anunció su retiro
    const b = ps.find((p) => p.id !== a.id && !club.lineup.starters.includes(p.id))!;
    b.contractYears = 1;
    const c = ps.find((p) => p.id !== a.id && p.id !== b.id)!;
    c.retiring = true;
    c.contractYears = 3;
    endSeason(s);
    expect(humanClub(s).playerIds).not.toContain(b.id);
    expect(humanClub(s).playerIds).not.toContain(c.id);
    expect(humanClub(s).playerIds).toContain(a.id);
    // ofertas por tus jugadores: autorizás y cobrás
    const rng = new R(5);
    for (let i = 0; i < 40 && !offersOf(s).length; i++) maybeTransferOffer(s, rng);
    const o = offersOf(s)[0];
    expect(o).toBeTruthy();
    const money = humanClub(s).money;
    expect(acceptOffer(s, o.id)).toBe(true);
    expect(humanClub(s).money).toBe(money + o.fee);
    expect(humanClub(s).playerIds).not.toContain(o.playerId);
    // comprar a otro club de la liga pagando lo que piden
    const rival = Object.values(s.clubs).find((x) => !x.isHuman && x.playerIds.length > 18)!;
    const target = s.players[rival.playerIds[0]];
    humanClub(s).money = 1e9;
    expect(offerForPlayer(s, rival.id, target.id, askingPrice(s, rival.id, target))).toBe('accepted');
    expect(humanClub(s).playerIds).toContain(target.id);
    expect(rival.playerIds).not.toContain(target.id);
  });
});

describe('despedidas y leyendas', () => {
  it('el que se retira queda como leyenda, con su historial y el rol que elegís', async () => {
    const { activeRole, chooseLegendRole } = await import('../src/engine/contracts');
    const { humanClub, endSeason } = await import('../src/engine/career');
    const { finance } = await import('../src/engine/finance');
    const s = newGame({ managerName: 'T', clubName: 'Test FC', colors: ['#000', '#fff'], lang: 'es', scheduleMode: 'free', seed: 104 });
    const p = s.players[humanClub(s).playerIds[5]];
    p.career = { seasons: 3, apps: 80, goals: 20, assists: 9 };
    p.stats.apps = 20;
    p.stats.goals = 4;
    p.retiring = true;
    endSeason(s);
    const l = s.legends!.find((x) => x.id === p.id)!;
    expect(l.seasons).toBe(4);
    expect(l.apps).toBe(100);
    expect(l.goals).toBe(24);
    expect(s.farewells).toContain(p.id);
    const mood = finance(s).mood;
    chooseLegendRole(s, p.id, 'ambassador');
    expect(s.farewells).not.toContain(p.id);
    expect(finance(s).mood).toBeGreaterThan(mood);
    expect(activeRole(s, 'ambassador')?.id).toBe(p.id);
  });
});

describe('muchas leyendas', () => {
  it('un lugar por rol cada temporada; el homenaje en el estadio siempre está', async () => {
    const { chooseLegendRole, retirePlayer, roleTakenBy } = await import('../src/engine/contracts');
    const { humanClub } = await import('../src/engine/career');
    const s = newGame({ managerName: 'T', clubName: 'Test FC', colors: ['#000', '#fff'], lang: 'es', scheduleMode: 'free', seed: 105 });
    const ids = humanClub(s).playerIds.slice(0, 5);
    for (const id of ids) retirePlayer(s, s.players[id]);
    expect(chooseLegendRole(s, ids[0], 'coach')).toBe(true);
    expect(chooseLegendRole(s, ids[1], 'coach')).toBe(false); // ya está ocupado este año
    expect(roleTakenBy(s, s.legends![1], 'coach')?.id).toBe(ids[0]);
    expect(chooseLegendRole(s, ids[1], 'youth')).toBe(true);
    expect(chooseLegendRole(s, ids[2], 'ambassador')).toBe(true);
    expect(chooseLegendRole(s, ids[3], 'tribute')).toBe(true);
    expect(chooseLegendRole(s, ids[4], 'tribute')).toBe(true);
    expect(s.farewells).toEqual([]);
    // la temporada siguiente los lugares se liberan
    s.season++;
    const p = s.players[humanClub(s).playerIds[6]];
    retirePlayer(s, p);
    expect(chooseLegendRole(s, p.id, 'coach')).toBe(true);
  });
});

describe('partidos jugados antes de hora', () => {
  it('al volver a la hora fija se anulan y la fecha se juega hoy a las 19', async () => {
    const { vi } = await import('vitest');
    const { simulateDay, setScheduleMode, annulEarlyResults, humanClub, table, nextHumanFixture, advanceDay } = await import('../src/engine/career');
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 10, 16, 21, 0));
    const s = newGame({ managerName: 'T', clubName: 'Test FC', colors: ['#000', '#fff'], lang: 'es', scheduleMode: 'free', seed: 106 });
    s.matchHour = 19;
    // se juegan las fechas 1 a 4 normal y la fecha 5 (día 4) "antes de hora", en el modo pruebas
    for (let d = 0; d < 4; d++) advanceDay(s);
    const money = humanClub(s).money;
    simulateDay(s, 4);
    expect(table(s).every((r) => r.played === 5)).toBe(true);
    // al otro día a la mañana vuelve al juego normal
    vi.setSystemTime(new Date(2026, 10, 17, 10, 0));
    setScheduleMode(s, 'fixed');
    const n = annulEarlyResults(s);
    const left = s.fixtures.filter((x) => x.result && x.scheduledAt > Date.now());
    // 7 de liga (14 equipos) y los de la Copa de Ascenso de ese día
    expect(left.length).toBe(0);
    expect(n).toBeGreaterThanOrEqual(7);
    const promo = s.cups?.promo;
    if (promo) expect(promo.ties.filter((x) => x.stage === 'r16').every((x) => !x.winner)).toBe(true);
    expect(table(s).every((r) => r.played === 4)).toBe(true);
    expect(humanClub(s).money).toBeLessThanOrEqual(money);
    // la liga de ese día, a las 19 (la copa del mismo día va 6 horas antes, a las 13)
    void nextHumanFixture;
    const f = s.fixtures.find((x) => (x.comp ?? 'league') === 'league' && !x.result && (x.homeId === s.humanClubId || x.awayId === s.humanClubId))!;
    expect(new Date(f.scheduledAt).getHours()).toBe(19);
    expect(new Date(f.scheduledAt).getDate()).toBe(17);
    vi.useRealTimers();
  });
});

describe('el partido arranca a la hora en punto', () => {
  it('entrás tarde y seguís desde el minuto que va; si no entrás, se termina solo con el mismo arranque', async () => {
    const { vi } = await import('vitest');
    const { nextHumanFixture, matchInProgress, sync, ensureKickoff, MATCH_REAL_MS } = await import('../src/engine/career');
    const { rebuildMatch } = await import('../src/engine/match');
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 10, 17, 10, 0));
    const s = newGame({ managerName: 'T', clubName: 'Test FC', colors: ['#000', '#fff'], lang: 'es', seed: 107 });
    const f = nextHumanFixture(s)!;
    // 2 minutos después de la hora: el partido ya va por el minuto ~33
    vi.setSystemTime(new Date(f.scheduledAt + 2 * 60_000));
    sync(s);
    expect(s.kickoff?.fixtureId).toBe(f.id);
    const live = matchInProgress(s, f);
    expect(live.minute).toBeGreaterThan(25);
    expect(live.minute).toBeLessThan(40);
    // lo que habría pasado sin entrar (mismo arranque)
    const expected = rebuildMatch(structuredClone(ensureKickoff(s, f).recipe), [], Infinity);
    // no entra: a los 5 minutos y medio se termina solo, con el mismo resultado
    vi.setSystemTime(new Date(f.scheduledAt + MATCH_REAL_MS + 60_000));
    sync(s);
    expect(f.result).toBeDefined();
    expect([f.result!.homeGoals, f.result!.awayGoals]).toEqual(expected.result().score);
    expect(s.kickoff).toBeUndefined();
    vi.useRealTimers();
  });
});

describe('horarios de copa repartidos', () => {
  it('la copa del mismo día se juega a 6 horas de tu partido de liga', async () => {
    const { cupHour } = await import('../src/engine/schedule');
    const { fixtureDay } = await import('../src/engine/cups');
    expect(cupHour('promo', 19)).toBe(13);
    expect(cupHour('national', 12)).toBe(18);
    for (const seed of [108, 109, 110]) {
      const s = newGame({ managerName: 'T', clubName: 'Test FC', colors: ['#000', '#fff'], lang: 'es', scheduleMode: 'free', seed });
      const mine = s.fixtures.filter((f) => f.homeId === s.humanClubId || f.awayId === s.humanClubId);
      const byDay = new Map<number, number[]>();
      for (const f of mine) byDay.set(fixtureDay(f), [...(byDay.get(fixtureDay(f)) ?? []), f.scheduledAt]);
      for (const times of byDay.values()) {
        if (times.length < 2) continue;
        times.sort((a, b) => a - b);
        expect(times[1] - times[0]).toBeGreaterThanOrEqual(6 * 3600_000);
      }
    }
  });
});

describe('selecciones lejos de tu liga y tu copa', () => {
  it('con todo desbloqueado, ningún día hay dos partidos a menos de 4 horas', async () => {
    const { cupHour, intlHour } = await import('../src/engine/schedule');
    for (let L = 12; L <= 19; L++) {
      const C = cupHour('elite', L);
      const I = intlHour(L);
      expect(Math.abs(L - C)).toBe(6);
      expect(Math.min(Math.abs(I - L), Math.abs(I - C))).toBeGreaterThanOrEqual(4);
      expect(I).toBeGreaterThanOrEqual(10);
      expect(I).toBeLessThanOrEqual(23);
    }
  });
});

describe('Supercopa de Campeones', () => {
  it('el campeón de la Élite contra el de la Continental, el último día de la temporada', async () => {
    const { advanceDay, simulateDay, populateLeague, buildFixtures } = await import('../src/engine/career');
    const { createCups, fixtureDay } = await import('../src/engine/cups');
    const { Rng: R } = await import('../src/engine/rng');
    const s = newGame({ managerName: 'T', clubName: 'Test FC', colors: ['#000', '#fff'], lang: 'es', scheduleMode: 'free', seed: 111 });
    s.leagueLevel = 2;
    const rng = new R(5);
    populateLeague(s, rng, true);
    buildFixtures(s, rng);
    s.qualified = { elite: true, continental: false, national: true };
    s.cups = {};
    createCups(s);
    while (s.day < 27) advanceDay(s);
    const sup = s.cups!.super!;
    expect(sup).toBeDefined();
    expect(sup.ties[0].a).toBe(s.cups!.elite!.champion);
    expect(sup.ties[0].b).toBe(s.cups!.continental!.champion);
    const f = s.fixtures.find((x) => x.comp === 'super')!;
    expect(fixtureDay(f)).toBe(27);
    simulateDay(s, 27);
    expect(s.cups!.super!.champion).toBeTruthy();
  }, 60_000);
});

describe('palmarés y logros de copas', () => {
  it('doblete, triplete y temporada perfecta al cerrar la temporada', async () => {
    const { closeCabinetSeason } = await import('../src/engine/scorers');
    const { checkAchievements } = await import('../src/engine/achievements');
    const s = newGame({ managerName: 'T', clubName: 'Test FC', colors: ['#000', '#fff'], lang: 'es', scheduleMode: 'free', seed: 112 });
    s.cups = {
      elite: { id: 'elite', season: 1, level: 2, groups: [], ties: [], stage: 'done', champion: s.humanClubId, humanIn: true },
      national: { id: 'national', season: 1, level: 2, groups: [], ties: [], stage: 'done', champion: s.humanClubId, humanIn: true },
    };
    closeCabinetSeason(s, 2, 1, 'champion');
    expect(s.progress!.doubles).toBe(1);
    expect(s.progress!.trebles).toBe(1);
    expect(s.progress!.perfectSeasons).toBe(1);
    const got = checkAchievements(s).map((a) => a.id);
    expect(got).toEqual(expect.arrayContaining(['double', 'treble', 'perfectSeason']));
  });
});

describe('partidos de práctica', () => {
  it('el once alternativo deja descansar a los titulares y la experiencia tiene tope diario', async () => {
    const { rotationLineup, practiceEffects, PRACTICE_XP_PER_DAY } = await import('../src/engine/friendly');
    const { humanClub } = await import('../src/engine/career');
    const { Rng } = await import('../src/engine/rng');
    const s = newGame({ managerName: 'T', clubName: 'Test FC', colors: ['#000', '#fff'], lang: 'es', scheduleMode: 'free', seed: 5 });
    const club = humanClub(s);
    const xi = rotationLineup(s, club.lineup.tactics);
    expect(xi.starters.length).toBe(11);
    const reused = xi.starters.filter((id) => club.lineup.starters.includes(id)).length;
    // sólo se repiten titulares si no alcanzan los suplentes (y quizás el arquero)
    expect(reused).toBeLessThanOrEqual(Math.max(1, 11 - (club.playerIds.length - 11)));
    const p = s.players[club.playerIds[0]];
    const fake = { players: [{ id: p.id, side: 0, rating: 7, goals: 0, assists: 0, condition: 60, yellow: 0, red: false, injured: false, minutes: 90 }] } as never;
    for (let i = 0; i < 4; i++) practiceEffects(s, fake, 'W', new Rng(i));
    expect(p.practiceN).toBe(PRACTICE_XP_PER_DAY);
    expect(p.condition).toBe(60);
  });
});

describe('reserva y minutos', () => {
  it('después de un partido oficial juega la reserva y los que nunca juegan piden minutos', async () => {
    const { playFixture, humanClub, WANTS_MINUTES } = await import('../src/engine/career');
    const s = newGame({ managerName: 'T', clubName: 'Test FC', colors: ['#000', '#fff'], lang: 'es', scheduleMode: 'free', seed: 12 });
    const club = humanClub(s);
    const mine = s.fixtures.filter((f) => f.homeId === club.id || f.awayId === club.id).slice(0, WANTS_MINUTES);
    for (const f of mine) {
      for (const id of club.playerIds) { s.players[id].condition = 100; s.players[id].injuryDays = 0; }
      playFixture(s, f);
    }
    expect(s.news.some((n) => n.type === 'reserveResult')).toBe(true);
    const benched = club.playerIds.map((id) => s.players[id]).filter((p) => p.position !== 'GK' && p.stats.apps === 0);
    if (benched.length) expect(benched.every((p) => (p.benchStreak ?? 0) >= WANTS_MINUTES)).toBe(true);
  });
});

describe('filtro de nombres', () => {
  it('marca los insultos (aunque estén disfrazados) y deja pasar nombres reales', async () => {
    const { isOffensive, cleanName } = await import('../src/engine/profanity');
    for (const n of ['Puto FC', 'Los Put4s', 'p u t o s', 'Club Mierda', 'Pelotudos United', 'puuuuto', 'Conchudos', 'Real Fuck', 'Shit City', 'Hijodeputa FC', 'Atlético Verga'])
      expect(isOffensive(n), n).toBe(true);
    for (const n of ['Atlético Cross', 'Puerto Madryn', 'Club Vergara', 'Dickson FC', 'Nazionale', 'Fagundes', 'Computadora FC', 'Diputados', 'Cono Sur', 'Sussex', 'Ortopedia', 'Real Pijao', 'Racing Club', 'Boca Juniors', 'Talleres', 'Huracán', 'Estudiantes', 'Gimnasia y Esgrima', 'Pablo'])
      expect(isOffensive(n), n).toBe(false);
    expect(cleanName('Puto FC')).toBe('**** FC');
    expect(cleanName('Racing Club')).toBe('Racing Club');
  });
});

describe('por qué salió así', () => {
  it('explica el resultado con hasta 3 razones coherentes', async () => {
    const { matchVerdict } = await import('../src/engine/verdict');
    const { createMatch, humanClub } = await import('../src/engine/career');
    const s = newGame({ managerName: 'T', clubName: 'Test FC', colors: ['#000', '#fff'], lang: 'es', scheduleMode: 'free', seed: 8 });
    const fx = s.fixtures.filter((x) => x.homeId === humanClub(s).id || x.awayId === humanClub(s).id);
    for (let i = 0; i < 40; i++) {
      const f = fx[i % fx.length];
      s.rngState = (s.rngState + 7919 * (i + 1)) >>> 0;
      const sim = createMatch(s, f, false);
      sim.runToEnd();
      const r = sim.result();
      const me = (f.homeId === humanClub(s).id ? 0 : 1) as 0 | 1;
      const v = matchVerdict(r, me);
      expect(v.length).toBeGreaterThan(0);
      expect(v.length).toBeLessThanOrEqual(3);
      const won = r.score[me] > r.score[1 - me];
      // nada de "mala suerte" en una victoria ni de "merecida" en una derrota
      if (won) expect(v.some((x) => ['unlucky', 'outplayed', 'keeper', 'lateLoss', 'lateDraw', 'red', 'loss'].includes(x.key))).toBe(false);
      else expect(v.some((x) => ['dominant', 'clinical', 'lateWin', 'oppRed', 'win', 'counter'].includes(x.key))).toBe(false);
    }
  }, 60_000);
});

describe('premios de bienvenida', () => {
  it('uno por día, en orden, y sólo en partidas nuevas', async () => {
    const { claimWelcome, canClaimWelcome, WELCOME } = await import('../src/engine/welcome');
    const { humanClub, DAY } = await import('../src/engine/career');
    const s = newGame({ managerName: 'T', clubName: 'Test FC', colors: ['#000', '#fff'], lang: 'es', scheduleMode: 'free', seed: 41 });
    const money0 = humanClub(s).money;
    const rest0 = s.items.rest;
    expect(claimWelcome(s)?.index).toBe(0);
    expect(s.items.rest).toBe(rest0 + 2);
    // el mismo día, no se puede otra vez
    expect(canClaimWelcome(s)).toBe(false);
    expect(claimWelcome(s)).toBeNull();
    // al día siguiente, el segundo (plata, una sola vez)
    s.timeOffset += DAY;
    expect(claimWelcome(s)?.index).toBe(1);
    expect(humanClub(s).money).toBe(money0 + 50_000 * s.leagueLevel);
    for (let i = 2; i < WELCOME.length; i++) {
      s.timeOffset += DAY;
      expect(claimWelcome(s)?.index).toBe(i);
    }
    s.timeOffset += DAY;
    expect(canClaimWelcome(s)).toBe(false);
    // una partida de antes (sin premios) no los recibe
    const old = newGame({ managerName: 'T', clubName: 'Test FC', colors: ['#000', '#fff'], lang: 'es', scheduleMode: 'free', seed: 42 });
    old.welcome = undefined;
    expect(canClaimWelcome(old)).toBe(false);
  });
});

describe('eventos y pase de temporada', () => {
  it('arrancan el 28/12, misiones iguales para todos, experiencia una vez y escalones con premio', async () => {
    const E = await import('../src/engine/events');
    const { track, evState } = await import('../src/engine/eventsTrack');
    const { now, DAY } = await import('../src/engine/career');
    const s = newGame({ managerName: 'T', clubName: 'Test FC', colors: ['#000', '#fff'], lang: 'es', scheduleMode: 'free', seed: 51 });
    // antes de la fecha: nada
    s.timeOffset = E.EVENTS_START - Date.now() - DAY;
    expect(E.eventsActive(now(s))).toBe(false);
    track(s, now(s), 'win');
    expect(s.ev).toBeUndefined();
    // el día que arrancan: semana 1 = Copa Relámpago
    s.timeOffset = E.EVENTS_START - Date.now() + 10 * 3600_000;
    const t = now(s);
    expect(E.eventsActive(t)).toBe(true);
    expect(E.weekEvent(t)).toBe('cup');
    const ms = E.missionsFor(t);
    expect(ms.length).toBe(3);
    expect(new Set(ms.map((m) => m.kind)).size).toBe(3);
    expect(E.missionsFor(t + 3600_000).map((m) => m.id)).toEqual(ms.map((m) => m.id));
    // cumplir las 3: 300 de experiencia, una sola vez
    for (const m of ms) track(s, t, m.kind, m.goal);
    for (const m of ms) track(s, t, m.kind, m.goal);
    expect(evState(s, t).xp).toBe(3 * E.MISSION_XP);
    expect(E.unclaimedTiers(s, t)).toEqual([1]);
    const rest0 = s.items.rest;
    expect(E.claimTier(s, t, 1)?.items?.rest).toBe(1);
    expect(s.items.rest).toBe(rest0 + 1);
    expect(E.claimTier(s, t, 1)).toBeNull();
    // escalón 10: insignia de bronce
    evState(s, t).xp = 10 * E.TIER_XP;
    expect(E.claimTier(s, t, 10)?.badge).toBe('bronze');
    expect(evState(s, t).badges.length).toBe(1);
    // al día siguiente se renuevan las misiones (la experiencia queda)
    expect(evState(s, t + DAY).counts).toEqual({});
    // semana 4: Semana del Gol; y la temporada siguiente empieza de cero (las insignias quedan)
    expect(E.weekEvent(t + 21 * DAY)).toBe('goals');
    const next = evState(s, t + 28 * DAY);
    expect(next.xp).toBe(0);
    expect(next.badges.length).toBe(1);
  });
});

describe('Copa Relámpago', () => {
  it('una ronda por día, dos intentos, campeón con insignia y ranking de la liga', async () => {
    const E = await import('../src/engine/events');
    const C = await import('../src/engine/flashCup');
    const { now, DAY } = await import('../src/engine/career');
    const s = newGame({ managerName: 'T', clubName: 'Test FC', colors: ['#000', '#fff'], lang: 'es', scheduleMode: 'free', seed: 61 });
    s.timeOffset = E.EVENTS_START - Date.now() + 10 * 3600_000;
    expect(C.cupStatus(s, now(s))).toBe('play');
    const fake = (hg: number, ag: number, pens?: [number, number]) => ({ score: [hg, ag], pens, events: [], players: [], stats: {} }) as never;
    // perder: queda un intento
    C.applyCupResult(s, fake(0, 1));
    expect(C.triesLeft(s, now(s))).toBe(1);
    expect(C.cupStatus(s, now(s))).toBe('play');
    // ganar por penales: pasa, y la siguiente ronda se abre mañana
    const money0 = s.clubs[s.humanClubId].money;
    const out = C.applyCupResult(s, fake(1, 1, [4, 3]));
    expect(out.win).toBe(true);
    expect(s.clubs[s.humanClubId].money).toBe(money0 + C.ROUND_MONEY[0] * s.leagueLevel);
    expect(C.cupStatus(s, now(s))).toBe('wait');
    // los días siguientes, una por día, hasta campeón
    for (let d = 1; d < 5; d++) {
      s.timeOffset += DAY;
      expect(C.cupStatus(s, now(s))).toBe('play');
      C.applyCupResult(s, fake(2, 0));
    }
    expect(C.cupStatus(s, now(s))).toBe('champion');
    expect(s.ev!.badges.some((b) => b.endsWith('-flash'))).toBe(true);
    const rank = C.cupRanking(s, now(s));
    expect(rank.length).toBe(Object.keys(s.clubs).length);
    expect(rank.find((r) => r.you)?.points).toBe(C.ROUND_POINTS.reduce((a, b) => a + b, 0));
    // la semana 2 ya no es de la Copa
    s.timeOffset += 3 * DAY;
    expect(C.cupStatus(s, now(s))).toBe('closed');
  });
});

describe('Prode de la fecha', () => {
  it('pronósticos antes del partido, 3 por exacto y 1 por ganador, metas y ranking', async () => {
    const E = await import('../src/engine/events');
    const P = await import('../src/engine/prode');
    const { now, DAY } = await import('../src/engine/career');
    const s = newGame({ managerName: 'T', clubName: 'Test FC', colors: ['#000', '#fff'], lang: 'es', scheduleMode: 'free', seed: 71 });
    // semana 2, a la mañana
    s.timeOffset = E.EVENTS_START - Date.now() + 7 * DAY + 9 * 3600_000;
    const t = now(s);
    expect(P.prodeWeek(t)).toBe(true);
    // los partidos de una fecha, hoy a la tarde (menos el tuyo)
    const me = s.humanClubId;
    const day = s.fixtures.filter((f) => f.round === 0 && (!f.comp || f.comp === 'league'));
    // (según la fecha real en que se corre, ese día puede tener otra fecha programada: se corre)
    const d0 = t - (t % DAY) - DAY;
    for (const f of s.fixtures) if (f.round !== 0 && f.scheduledAt >= d0 && f.scheduledAt < d0 + 3 * DAY) f.scheduledAt += 30 * DAY;
    for (const f of day) f.scheduledAt = t + 8 * 3600_000;
    const list = P.prodeToday(s, t);
    expect(list.length).toBe(day.filter((f) => f.homeId !== me && f.awayId !== me).length);
    expect(P.setPick(s, t, list[0].id, 2, 1)).toBe(true);
    expect(P.setPick(s, t, list[1].id, 0, 0)).toBe(true);
    expect(P.setPick(s, t, list[2].id, 1, 0)).toBe(true);
    // después de que empiezan, no se puede cambiar
    expect(P.setPick(s, t + 9 * 3600_000, list[0].id, 5, 5)).toBe(false);
    // resultados: exacto (3), ganador (1), errado (0)
    list[0].result = { homeGoals: 2, awayGoals: 1, scorers: [] } as never;
    list[1].result = { homeGoals: 2, awayGoals: 2, scorers: [] } as never;
    list[2].result = { homeGoals: 0, awayGoals: 1, scorers: [] } as never;
    expect(P.prodePoints(s, t)).toBe(4);
    expect(P.claimProde(s, t, 0)).toBe(false);
    P.prodeOf(s, t).picks[list[3].id] = [list[3].result ? 0 : 3, 3];
    list[3].result = { homeGoals: 3, awayGoals: 3, scorers: [] } as never;
    list[4].result = { homeGoals: 1, awayGoals: 0, scorers: [] } as never;
    P.prodeOf(s, t).picks[list[4].id] = [1, 0];
    expect(P.prodePoints(s, t)).toBe(10);
    expect(P.claimProde(s, t, 0)).toBe(true);
    expect(P.claimProde(s, t, 0)).toBe(false);
    expect(P.prodeRanking(s, t + 9 * 3600_000).length).toBe(Object.keys(s.clubs).length);
  });
});

describe('Expedición de ojeadores', () => {
  it('una a la vez, 3 por día, promesa de la región para fichar y joyas raras', async () => {
    const E = await import('../src/engine/events');
    const S = await import('../src/engine/scoutTrip');
    const { now, DAY } = await import('../src/engine/career');
    const { NATION_LIST } = await import('../src/engine/nations');
    const s = newGame({ managerName: 'T', clubName: 'Test FC', colors: ['#000', '#fff'], lang: 'es', scheduleMode: 'free', seed: 81 });
    s.timeOffset = E.EVENTS_START - Date.now() + 14 * DAY + 8 * 3600_000;
    let t = now(s);
    expect(S.tripStatus(s, t)).toBe('idle');
    expect(S.startTrip(s, t, 'samerica')).toBe(true);
    expect(S.startTrip(s, t, 'asia')).toBe(false);
    expect(S.tripStatus(s, t)).toBe('away');
    t += 4 * 3600_000;
    expect(S.tripStatus(s, t)).toBe('back');
    const p = S.collectTrip(s, t)!;
    expect(p.age).toBeGreaterThanOrEqual(16);
    expect(p.age).toBeLessThanOrEqual(19);
    expect(NATION_LIST.find((n) => n.code === p.nationality)?.confed).toBe('samerica');
    const before = s.clubs[s.humanClubId].playerIds.length;
    expect(S.signFound(s, t)).toBe('ok');
    expect(s.clubs[s.humanClubId].playerIds.length).toBe(before + 1);
    // 3 por día
    for (let i = 0; i < 2; i++) {
      S.startTrip(s, t, 'samerica');
      t += 4 * 3600_000;
      S.collectTrip(s, t);
      S.releaseFound(s, t);
    }
    expect(S.tripStatus(s, t)).toBe('limit');
    // equilibrio: en muchas expediciones, las joyas son raras (más en las lejanas)
    const rate = (region: 'samerica' | 'asia') => {
      let gems = 0;
      for (let i = 0; i < 600; i++) {
        const sc = S.scoutOf(s, t);
        sc.today = 0;
        sc.found = undefined;
        sc.active = { region, endsAt: t, seed: i * 7919 + 13 };
        if (S.collectTrip(s, t)?.tier === 2) gems++;
      }
      return gems / 600;
    };
    const near = rate('samerica');
    const far = rate('asia');
    expect(near).toBeLessThan(0.08);
    expect(far).toBeGreaterThan(near);
    expect(far).toBeLessThan(0.2);
  }, 60_000);
});

describe('Semana del Gol', () => {
  it('oficiales siempre, práctica con tope diario, metas y la insignia', async () => {
    const E = await import('../src/engine/events');
    const G = await import('../src/engine/goalWeek');
    const { track, PRACTICE_GOALS_PER_DAY } = await import('../src/engine/eventsTrack');
    const { now, DAY } = await import('../src/engine/career');
    const s = newGame({ managerName: 'T', clubName: 'Test FC', colors: ['#000', '#fff'], lang: 'es', scheduleMode: 'free', seed: 91 });
    // semana 3: los goles no cuentan para la Semana del Gol
    s.timeOffset = E.EVENTS_START - Date.now() + 20 * DAY + 10 * 3600_000;
    track(s, now(s), 'goals', 4, 'official');
    expect(s.ev?.goals).toBeUndefined();
    // semana 4
    s.timeOffset += DAY;
    let t = now(s);
    expect(G.goalWeek(t)).toBe(true);
    track(s, t, 'goals', 3, 'official');
    track(s, t, 'goals', 4);
    track(s, t, 'goals', 4);
    expect(G.goalsOf(s, t).practice).toBe(PRACTICE_GOALS_PER_DAY);
    expect(G.goalTotal(s, t)).toBe(3 + PRACTICE_GOALS_PER_DAY);
    // al otro día, el tope se renueva
    t += DAY;
    track(s, t, 'goals', 2);
    expect(G.goalTotal(s, t)).toBe(10);
    expect(G.goalClaimable(s, t)).toEqual([0]);
    expect(G.claimGoalTarget(s, t, 0)).toBe(true);
    expect(G.claimGoalTarget(s, t, 0)).toBe(false);
    track(s, t, 'goals', 40, 'official');
    expect(G.goalClaimable(s, t)).toEqual([1, 2, 3]);
    for (const i of [1, 2, 3]) G.claimGoalTarget(s, t, i);
    expect(s.ev!.badges.some((b) => b.endsWith('-goals'))).toBe(true);
    expect(G.goalRanking(s, t).length).toBe(Object.keys(s.clubs).length);
  });
});
