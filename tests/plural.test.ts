import { describe, expect, it } from 'vitest';
import { plural } from '../src/i18n';

describe('plurales de los textos', () => {
  it('resuelve (s) y (es) según la cantidad', () => {
    const s = 'Tenés {n} cosa(s) importante(s) pendiente(s): mirala(s) en Inicio.';
    expect(plural(s, 1)).toBe('Tenés {n} cosa importante pendiente: mirala en Inicio.');
    expect(plural(s, 3)).toBe('Tenés {n} cosas importantes pendientes: miralas en Inicio.');
    expect(plural('{n} expedición(es) y {n} jugador(es) AGOTADO(S)', 2)).toBe('{n} expediciones y {n} jugadores AGOTADOS');
    expect(plural('{n} expedición(es)', 1)).toBe('{n} expedición');
  });
});
