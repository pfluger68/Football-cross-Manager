import { create } from 'zustand';
import {
  applyResult, createMatch, ensureValidLineup, newGame, nextHumanFixture, SAVE_VERSION, simulateRound, sync,
  type GameState, type NewGameOptions,
} from '../engine/career';
import type { MatchSim } from '../engine/match';
import { legacyHeight } from '../engine/player';
import type { Player } from '../engine/types';
import { setLang } from '../i18n';

const SAVE_KEY = 'fcm-save-v1';

export type Screen = 'home' | 'squad' | 'tactics' | 'training' | 'league' | 'market' | 'club' | 'settings' | 'match' | 'report';

export interface Toast {
  id: number;
  text: string;
  kind: 'info' | 'good' | 'bad';
}

interface Store {
  game: GameState | null;
  rev: number;
  screen: Screen;
  live: MatchSim | null;
  liveFixtureId: string | null;
  toasts: Toast[];
  load: () => void;
  start: (o: NewGameOptions) => void;
  /** Modifica el estado del juego y guarda. */
  mutate: (fn: (g: GameState) => void) => void;
  go: (s: Screen) => void;
  startLive: () => void;
  finishLive: () => void;
  quickSim: () => void;
  toast: (text: string, kind?: Toast['kind']) => void;
  reset: () => void;
  importSave: (json: string) => boolean;
}

let saveTimer: number | undefined;
function persist(g: GameState) {
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(g));
    } catch (e) {
      console.error('No se pudo guardar', e);
    }
  }, 150);
}

/** Completa datos que no existían en partidas guardadas con versiones anteriores. */
function migrate(g: GameState) {
  const fix = (p: Player) => {
    if (!p.height) p.height = legacyHeight(p);
  };
  Object.values(g.players).forEach(fix);
  g.auctions.forEach((a) => fix(a.player));
  g.freeAgents.forEach((f) => fix(f.player));
  for (const c of Object.values(g.clubs)) if (c.lineup.tactics.defWidth === undefined) c.lineup.tactics.defWidth = 1;
}

let toastId = 0;

export const useGame = create<Store>((set, get) => ({
  game: null,
  rev: 0,
  screen: 'home',
  live: null,
  liveFixtureId: null,
  toasts: [],

  load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return;
      const g = JSON.parse(raw) as GameState;
      if (g.version !== SAVE_VERSION) return;
      g.liveFixtureId = undefined;
      migrate(g);
      setLang(g.lang);
      sync(g);
      ensureValidLineup(g);
      persist(g);
      set({ game: g, rev: get().rev + 1 });
    } catch (e) {
      console.error('Partida dañada', e);
    }
  },

  start(o) {
    const g = newGame(o);
    setLang(g.lang);
    persist(g);
    set({ game: g, rev: get().rev + 1, screen: 'home' });
  },

  mutate(fn) {
    const g = get().game;
    if (!g) return;
    fn(g);
    persist(g);
    set({ rev: get().rev + 1 });
  },

  go(screen) {
    set({ screen });
    window.scrollTo({ top: 0 });
  },

  startLive() {
    const g = get().game;
    if (!g) return;
    const f = nextHumanFixture(g);
    if (!f) return;
    ensureValidLineup(g);
    const sim = createMatch(g, f, true);
    g.liveFixtureId = f.id;
    set({ live: sim, liveFixtureId: f.id, screen: 'match' });
  },

  finishLive() {
    const { game: g, live, liveFixtureId } = get();
    if (!g || !live || !liveFixtureId) return;
    live.runToEnd();
    const f = g.fixtures.find((x) => x.id === liveFixtureId);
    g.liveFixtureId = undefined;
    if (f && !f.result) {
      applyResult(g, f, live.result());
      simulateRound(g, f.round);
    }
    persist(g);
    set({ rev: get().rev + 1, live: null, liveFixtureId: null, screen: 'report' });
  },

  quickSim() {
    const g = get().game;
    if (!g) return;
    const f = nextHumanFixture(g);
    if (!f) return;
    ensureValidLineup(g);
    const sim = createMatch(g, f, false);
    sim.runToEnd();
    applyResult(g, f, sim.result());
    simulateRound(g, f.round);
    persist(g);
    set({ rev: get().rev + 1, screen: 'report' });
  },

  toast(text, kind = 'info') {
    const id = ++toastId;
    set({ toasts: [...get().toasts, { id, text, kind }] });
    window.setTimeout(() => set({ toasts: get().toasts.filter((x) => x.id !== id) }), 3500);
  },

  reset() {
    try {
      localStorage.removeItem(SAVE_KEY);
    } catch {
      /* almacenamiento bloqueado: no hay nada que borrar */
    }
    set({ game: null, screen: 'home', live: null, liveFixtureId: null, rev: get().rev + 1 });
  },

  importSave(json) {
    try {
      const g = JSON.parse(json) as GameState;
      if (g.version !== SAVE_VERSION || !g.clubs || !g.humanClubId) return false;
      migrate(g);
      setLang(g.lang);
      sync(g);
      persist(g);
      set({ game: g, rev: get().rev + 1, screen: 'home' });
      return true;
    } catch {
      return false;
    }
  },
}));

/** Hook que fuerza re-render cuando cambia el estado del juego. */
export function useGameState(): GameState {
  useGame((s) => s.rev);
  return useGame.getState().game!;
}
