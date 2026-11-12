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
