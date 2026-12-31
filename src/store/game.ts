import { create } from 'zustand';
import {
  applyResult, createMatch, ensureCups, now, matchInProgress, matchInput, squadOverall, ensureValidLineup, setScheduleMode, newGame, nextHumanFixture, matchAvailability, annulEarlyResults, spreadCupHours, SAVE_VERSION, simNames, simulateSiblings, kickoffSiblings, sync,
  type GameState, type NewGameOptions,
} from '../engine/career';
import { legacyHeight } from '../engine/player';
import type { CrestDesign, Player, Tactics } from '../engine/types';
import { addFriend, friendId as friendIdOf, officialBusy } from '../engine/friends';
import type { OnlineMatch } from '../net/onlineMatch';
import { ACADEMY, createAcademyMatch, recordAcademy, type AcademyOutcome } from '../engine/academy';
import { money, setLang, t } from '../i18n';
import { MatchSim, rebuildMatch, type MatchCommand } from '../engine/match';
import { applyIntlResult, createIntlMatch } from '../engine/national';
import { checkAchievements } from '../engine/achievements';
import { applyFriendly, createFriendly, practiceEffects, type ChallengeTeam, type FriendlyOpponent } from '../engine/friendly';
import { countryName } from '../ui/common';
import { Rng } from '../engine/rng';
import { track } from '../engine/eventsTrack';
import { applyCupResult, createCupMatch, cupStatus } from '../engine/flashCup';
import { generateSquad } from '../engine/squad';
import { autoLineup, defaultTactics } from '../engine/tactics';
import { defaultCrest, defaultKits } from '../engine/design';
import { cloudEnabled, supabase } from '../cloud/client';
import { deleteCloudSave, fetchCloudSave, fetchCloudStamp, uploadSave, type CloudSave } from '../cloud/saves';

/** Perfil de pruebas (?perfil=b): permite tener dos partidas en el mismo navegador para probar desafíos en vivo. */
export function devProfile(): string {
  try {
    const p = new URLSearchParams(window.location.search).get('perfil');
    return p && /^[a-z0-9]{1,8}$/i.test(p) && new URLSearchParams(window.location.search).get('modo') === 'pruebas' ? p : '';
  } catch {
    return '';
  }
}
/** El modo pruebas usa su propia partida: nunca toca la partida real (ni la de la nube). */
const DEV_SUFFIX = (() => {
  try {
    return import.meta.env.DEV && new URLSearchParams(window.location.search).get('modo') === 'pruebas' ? `-pruebas${devProfile() ? `-${devProfile()}` : ''}` : '';
  } catch {
    return '';
  }
})();
const SAVE_KEY = `fcm-save-v1${DEV_SUFFIX}`;
/** Partido en curso (para seguirlo si se recarga la página). */
const LIVE_KEY = `fcm-live-v1${DEV_SUFFIX}`;
/** Ritmo de la transmisión (ticks de partido por segundo real): con la página cerrada el partido sigue. */
const RESUME_TICKS_PER_SEC = 9;

export interface LiveFinal {
  names: [string, string];
  crests: [CrestDesign | undefined, CrestDesign | undefined];
  score: [number, number];
  pens?: [number, number];
  /** pantalla con el resumen */
  report: Screen;
}

interface LiveSnapshot {
  recipe: MatchSim['recipe'];
  commands: MatchCommand[];
  tick: number;
  at: number;
  liveFixtureId: string | null;
  intlLiveId: string | null;
  practice: boolean;
  friendly: { challenge?: ChallengeTeam } | null;
  academyRun: { rivalId: string } | null;
  cupRun?: boolean;
  online: boolean;
  humanSide: 0 | 1;
  /** se estaba jugando sin mirar (el partido sigue en el recuadro) */
  away?: boolean;
}

/** De qué lado juega tu equipo (en las selecciones: el lado con más jugadores tuyos). */
export function humanSideOf(sim: MatchSim, g: GameState): 0 | 1 {
  if (sim.teams[0].input.clubId === g.humanClubId) return 0;
  if (sim.teams[1].input.clubId === g.humanClubId) return 1;
  const mine = new Set(g.clubs[g.humanClubId]?.playerIds ?? []);
  const n = (side: 0 | 1) => sim.teams[side].all.filter((sp) => mine.has(sp.p.id)).length;
  return n(0) >= n(1) ? 0 : 1;
}

/** Guarda el partido en curso (se llama seguido mientras se mira). */
export function saveLiveSnapshot(shownTick: number) {
  const st = useGame.getState();
  const sim = st.live;
  if (!sim || !st.game) return;
  const snap: LiveSnapshot = {
    recipe: sim.recipe,
    commands: sim.commands,
    tick: shownTick,
    at: Date.now(),
    liveFixtureId: st.liveFixtureId,
    intlLiveId: st.intlLiveId,
    practice: st.practice,
    friendly: st.friendly,
    academyRun: st.academyRun,
    cupRun: st.cupRun,
    online: !!st.online,
    humanSide: humanSideOf(sim, st.game),
    away: st.liveAway,
  };
  try {
    localStorage.setItem(LIVE_KEY, JSON.stringify(snap));
  } catch {
    /* sin almacenamiento */
  }
}

function clearLiveSnapshot() {
  try {
    localStorage.removeItem(LIVE_KEY);
  } catch {
    /* sin almacenamiento */
  }
}
const OFFLINE_KEY = 'fcm-offline';
const DEV_KEY = 'fcm-dev';

/**
 * Modo pruebas (oculto): se activa abriendo el juego con ?modo=pruebas y se
 * desactiva con ?modo=normal. Permite avanzar los días con un botón.
 */
export function isDevMode(): boolean {
  // el modo pruebas NO existe en el juego publicado: sólo en la computadora de desarrollo
  if (!import.meta.env.DEV) return false;
  try {
    return new URLSearchParams(window.location.search).get('modo') === 'pruebas';
  } catch {
    return false;
  }
}

/** Borra todo lo que haya dejado el modo pruebas en el dispositivo (versiones anteriores). */
function cleanTestLeftovers() {
  try {
    localStorage.removeItem(DEV_KEY);
    if (import.meta.env.DEV) return;
    for (const k of Object.keys(localStorage)) {
      if (k.startsWith('fcm-save-v1-pruebas') || k.startsWith('fcm-live-v1-pruebas')) localStorage.removeItem(k);
    }
  } catch {
    /* sin almacenamiento */
  }
}
cleanTestLeftovers();

export interface Account {
  id: string;
  email: string;
  name: string;
  avatar?: string;
}

export type CloudStatus = 'off' | 'syncing' | 'synced' | 'error';

function lsGet(k: string): string | null {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
}
function lsSet(k: string, v: string | null) {
  try {
    if (v === null) localStorage.removeItem(k);
    else localStorage.setItem(k, v);
  } catch {
    /* almacenamiento bloqueado */
  }
}

export type Screen = 'events' | 'academy' | 'home' | 'squad' | 'tactics' | 'training' | 'league' | 'market' | 'club' | 'finance' | 'settings' | 'match' | 'report';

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
  /** el partido sigue jugándose sin que lo mires (recuadro en vivo arriba) */
  liveAway: boolean;
  /** terminó mientras no mirabas: el resultado queda en el recuadro */
  liveFinal: LiveFinal | null;
  /** dejar de mirar el partido (sigue jugándose; tu equipo lo dirige la computadora) */
  leaveLive: () => void;
  /** volver a mirarlo (retomás el mando de tu equipo) */
  watchLive: () => void;
  /** avanza el partido que se juega sin mirar (lo llama un reloj) */
  awayTick: (seconds: number) => void;
  toasts: Toast[];
  load: () => void;
  /** Retoma el partido que se estaba jugando antes de recargar la página. */
  resumeLive: () => void;
  start: (o: NewGameOptions) => void;
  /** Modifica el estado del juego y guarda. */
  /** passive: lo hace el reloj del juego (no se sube a la nube). */
  mutate: (fn: (g: GameState) => void, passive?: boolean) => void;
  go: (s: Screen) => void;
  startLive: () => void;
  /** Amistoso de práctica con tutorial: no cuenta para nada. */
  startPractice: () => void;
  practice: boolean;
  /** paso del recorrido guiado (null: no se está mostrando) */
  tour: number | null;
  /** pestaña de Liga a abrir (por ejemplo 'calendar') */
  leagueComp: string | null;
  /** jugador a abrir en el Plantel (por ejemplo, desde una oferta) */
  openPlayer: string | null;
  /** Partido de selecciones que se mira en vivo (sólo se puede alentar). */
  intlLiveId: string | null;
  /** Amistoso o desafío en curso. */
  friendly: { challenge?: ChallengeTeam } | null;
  /** desafíos en vivo entre amigos */
  invite: { from: string; mid: string; team: ChallengeTeam; seed: number } | null;
  outgoing: { to: string; mid: string; friendId: string; mine: ChallengeTeam; seed: number } | null;
  /** propuesta de horario (por un partido oficial) o rival que no respondió */
  proposal: { friendId: string; at: number; reason: 'me' | 'them' | 'noAnswer'; fixtureAt?: number } | null;
  online: OnlineMatch | null;
  /** partido de la Academia en curso y su resultado (para el informe) */
  academyRun: { rivalId: string } | null;
  academyResult: (AcademyOutcome & { rivalId: string }) | null;
  startAcademy: (rivalId: string, plan: Tactics, rivalName: string, live: boolean) => void;
  /** Copa Relámpago: jugar la ronda que sigue */
  cupRun: boolean;
  startCup: (live: boolean) => void;
  startFriendly: (opp: FriendlyOpponent, live: boolean) => void;
  /** Desafío recibido por link, a la espera de que el jugador lo acepte. */
  pendingChallenge: ChallengeTeam | null;
  setPendingChallenge: (c: ChallengeTeam | null) => void;
  startIntlLive: (fixtureId: string) => void;
  finishLive: () => void;
  quickSim: () => void;
  toast: (text: string, kind?: Toast['kind']) => void;
  reset: () => void;
  importSave: (json: string) => boolean;
  /** vuelve a una copia de seguridad */
  restoreGame: (g: GameState) => boolean;
  // ---- cuentas
  user: Account | null;
  authReady: boolean;
  offline: boolean;
  cloudStatus: CloudStatus;
  lastCloudSync: number | null;
  /** Hay dos partidas distintas (este dispositivo y la nube): hay que elegir una. */
  cloudConflict: CloudSave | null;
  resolveConflict: (keep: 'local' | 'cloud') => void;
  initAuth: () => void;
  signInGoogle: () => Promise<string | null>;
  signInEmail: (email: string, password: string) => Promise<string | null>;
  signUpEmail: (email: string, password: string) => Promise<string | null>;
  signOut: () => Promise<void>;
  playOffline: () => void;
  goOnline: () => void;
}

/** Si había un partido jugándose sin mirar, se juega hasta el final (queda su resultado). */
function settleAway() {
  const st = useGame.getState();
  if (!st.liveAway || !st.live) return;
  st.live.runToEnd();
  st.awayTick(0);
}

/** fracción de tick pendiente del partido que se juega sin mirar */
let awayCarry = 0;
let saveTimer: number | undefined;
let cloudTimer: number | undefined;
/**
 * Guarda la partida. `passive`: lo hizo el reloj del juego (no una jugada tuya), así que
 * no se sube a la nube: si no, un dispositivo con una copia vieja abierta pisaría la buena.
 */
function persist(g: GameState, passive = false) {
  if (!passive) {
    g.savedAt = Date.now();
    g.dirty = true;
    g.lastAction = Date.now();
  }
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => lsSet(SAVE_KEY, JSON.stringify(g)), 150);
  // con sesión iniciada, tus jugadas se suben a la nube unos segundos después
  const user = useGame.getState().user;
  if (user && !isDevMode() && g.dirty) {
    g.ownerId = user.id;
    window.clearTimeout(cloudTimer);
    cloudTimer = window.setTimeout(() => void pushCloud(), 3000);
  }
}

let cloudBusy = false;

/** Sube tus jugadas, pero sólo si nadie subió otra versión mientras tanto (si no, pregunta). */
async function pushCloud() {
  const { user, game } = useGame.getState();
  if (!user || !game || !game.dirty || isDevMode() || cloudBusy || useGame.getState().cloudConflict) return;
  cloudBusy = true;
  useGame.setState({ cloudStatus: 'syncing' });
  try {
    const stamp = await fetchCloudStamp(user.id);
    if (stamp && stamp !== game.cloudBase) {
      // otro dispositivo subió algo desde que cargaste esta copia: no se pisa
      const cloud = await fetchCloudSave(user.id);
      if (cloud) {
        useGame.setState({ cloudConflict: cloud, cloudStatus: 'error' });
        return;
      }
    }
    game.ownerId = user.id;
    game.dirty = false;
    const base = await uploadSave(user.id, game);
    game.cloudBase = base;
    lsSet(SAVE_KEY, JSON.stringify(game));
    useGame.setState({ cloudStatus: 'synced', lastCloudSync: Date.now() });
  } catch (e) {
    if (useGame.getState().game === game) game.dirty = true;
    console.error('Error al sincronizar', e);
    useGame.setState({ cloudStatus: 'error' });
  } finally {
    cloudBusy = false;
  }
}

/** Usa la copia de la nube en este dispositivo. */
function adoptCloud(cloud: CloudSave, userId: string) {
  const g = cloud.game;
  prepare(g);
  g.ownerId = userId;
  g.cloudBase = cloud.stamp;
  g.dirty = false;
  lsSet(SAVE_KEY, JSON.stringify(g));
  useGame.setState({ game: g, rev: useGame.getState().rev + 1, cloudStatus: 'synced', lastCloudSync: Date.now(), cloudConflict: null });
}

/**
 * Mira si otro dispositivo subió una versión más nueva. Si en este no hiciste nada desde
 * la última vez, la carga sola; si los dos tienen jugadas, te pregunta con cuál seguir.
 */
export async function pullCloud() {
  const { user, live, cloudConflict } = useGame.getState();
  if (!user || isDevMode() || cloudBusy || cloudConflict || live) return;
  cloudBusy = true;
  try {
    const stamp = await fetchCloudStamp(user.id);
    const g = useGame.getState().game;
    if (!stamp) {
      // nada en la nube todavía: se sube la de este dispositivo
      if (g) g.dirty = true;
      cloudBusy = false;
      if (g) await pushCloud();
      return;
    }
    if (g && stamp === g.cloudBase) {
      useGame.setState({ cloudStatus: 'synced', lastCloudSync: Date.now() });
      cloudBusy = false;
      if (g.dirty) await pushCloud();
      return;
    }
    const cloud = await fetchCloudSave(user.id);
    if (!cloud || cloud.game.version !== SAVE_VERSION) return;
    const local = g && (!g.ownerId || g.ownerId === user.id) ? g : null;
    if (!local) adoptCloud(cloud, user.id);
    // es la misma partida (la última que subió este dispositivo): nada que elegir
    else if (local.savedAt && local.savedAt === cloud.game.savedAt) adoptCloud(cloud, user.id);
    // ya sincronizada antes y sin jugadas nuevas acá: se carga la de la nube
    else if (local.cloudBase && !local.dirty) {
      adoptCloud(cloud, user.id);
      useGame.getState().toast(t('auth.pulled'), 'info');
    } else useGame.setState({ cloudConflict: cloud, cloudStatus: 'error' });
  } catch (e) {
    console.error('No se pudo leer la partida de la nube', e);
    useGame.setState({ cloudStatus: 'error' });
  } finally {
    cloudBusy = false;
  }
}

function prepare(g: GameState) {
  g.liveFixtureId = undefined;
  // si se estaba mirando tu partido (y se recargó la página), se retoma: no se termina solo
  try {
    const snap = JSON.parse(lsGet(LIVE_KEY) ?? 'null') as { liveFixtureId?: string; at?: number } | null;
    if (snap?.liveFixtureId && Date.now() - (snap.at ?? 0) < 3 * 3600_000) g.liveFixtureId = snap.liveFixtureId;
  } catch {
    /* sin datos */
  }
  if (g.intl) g.intl.liveId = undefined;
  migrate(g);
  ensureCups(g);
  // el horario lo define el juego: hora fija, salvo en modo pruebas
  setScheduleMode(g, isDevMode() ? 'free' : 'fixed');
  // en el juego real el reloj es el real, sin adelantos que hayan quedado de pruebas
  if (g.scheduleMode === 'fixed') g.timeOffset = 0;
  // partidos que se jugaron antes de hora por el error del modo pruebas: se anulan
  annulEarlyResults(g);
  // copas a 6 horas de tu liga (para hacer cambios y recuperar)
  if (g.scheduleMode === 'fixed') spreadCupHours(g);
  setLang(g.lang);
  sync(g);
  ensureValidLineup(g);
}

function accountFrom(u: { id: string; email?: string; user_metadata?: Record<string, unknown> }): Account {
  const m = u.user_metadata ?? {};
  return {
    id: u.id,
    email: u.email ?? '',
    name: String(m.full_name ?? m.name ?? (u.email ?? '').split('@')[0]),
    avatar: (m.avatar_url as string) ?? undefined,
  };
}

/** Al iniciar sesión: compara con la nube (y pregunta si hay dos partidas distintas). */
async function onSignedIn(user: Account) {
  // en modo pruebas no se baja ni se pisa la partida de la nube
  if (isDevMode()) return;
  useGame.setState({ cloudStatus: 'syncing' });
  const g = useGame.getState().game;
  if (g?.ownerId && g.ownerId !== user.id) {
    // la partida de este dispositivo es de otra cuenta: no se mezcla
    useGame.setState({ game: null });
  }
  await pullCloud();
  const st = useGame.getState();
  if (!st.game && !st.cloudConflict) useGame.setState({ cloudStatus: 'synced', lastCloudSync: Date.now() });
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
  // al unirse a una liga empezada, los rivales acumulaban lesiones sin curarse: se reparan una vez
  if (!g.fixes?.includes('aiInjuries')) {
    for (const c of Object.values(g.clubs)) {
      if (c.isHuman) continue;
      const hurt = c.playerIds.map((id) => g.players[id]).filter((p) => p && p.injuryDays > 0).sort((a, b) => b.injuryDays - a.injuryDays);
      if (hurt.length > 3) hurt.slice(2).forEach((p) => (p.injuryDays = 0));
      c.lineup = autoLineup(c.playerIds.map((id) => g.players[id]).filter(Boolean), c.lineup.tactics);
    }
    g.fixes = [...(g.fixes ?? []), 'aiInjuries'];
  }
  // los contratos ahora vencen: a los que ya estaban en 0 (antes no pasaba nada) se les dan 2 temporadas
  if (!g.fixes?.includes('contracts')) {
    for (const id of g.clubs[g.humanClubId]?.playerIds ?? []) {
      const p = g.players[id];
      // (al menos una temporada entera de aviso antes de que se venza)
      if (p && p.contractYears <= 1) p.contractYears = 2;
    }
    g.fixes = [...(g.fixes ?? []), 'contracts'];
  }
}

let toastId = 0;

/** Revisa logros y los festeja con un aviso. */
function celebrate(g: GameState) {
  for (const a of checkAchievements(g)) useGame.getState().toast(`🏅 ${t('achievements.unlocked')}: ${t(`achievements.list.${a.id}.name`)}`, 'good');
}

/** Fin de una ronda de la Copa Relámpago: efectos, premio, avance y el informe. */
function finishCup(g: GameState, sim: MatchSim) {
  const res = sim.result();
  const out = applyCupResult(g, res);
  const names: Record<string, string> = {};
  for (const tm of sim.teams) for (const sp of tm.all) names[sp.p.id] = `${sp.p.firstName[0]}. ${sp.p.lastName}`;
  g.lastMatch = { fixtureId: 'flash', result: res, homeId: g.humanClubId, awayId: sim.teams[1].input.clubId, names, ...(res.pens ? { pens: res.pens } : {}) };
  const toast = useGame.getState().toast;
  if (out.champion) toast(`⚡ ${t('flash.champion', { money: money(out.money) })}`, 'good');
  else if (out.win) toast(`⚡ ${t('flash.won', { n: out.round + 1, money: money(out.money) })}`, 'good');
  else toast(t('flash.lost'), 'bad');
  celebrate(g);
  persist(g);
}

/** Fin de un partido de la Academia: como uno normal (cansancio, lesiones, experiencia); estrellas y premios. */
function finishAcademy(g: GameState, sim: MatchSim, rivalId: string) {
  const r = ACADEMY.find((x) => x.id === rivalId)!;
  const res = sim.result();
  // misiones del día
  const tt = now(g);
  track(g, tt, 'academy');
  if (res.score[0] > res.score[1]) track(g, tt, 'win');
  track(g, tt, 'goals', res.score[0]);
  if (res.score[1] === 0) track(g, tt, 'clean');
  const rng = new Rng(g.rngState ^ 0xacad);
  practiceEffects(g, res, res.score[0] > res.score[1] ? 'W' : res.score[0] < res.score[1] ? 'L' : 'D', rng);
  g.rngState = rng.getState() ^ 0xacad;
  const names: Record<string, string> = {};
  for (const tm of sim.teams) for (const sp of tm.all) names[sp.p.id] = `${sp.p.firstName[0]}. ${sp.p.lastName}`;
  g.lastMatch = { fixtureId: 'academy', result: res, homeId: g.humanClubId, awayId: sim.teams[1].input.clubId, names };
  const outcome = recordAcademy(g, r, res.score[0], res.score[1]);
  useGame.setState({ academyResult: { ...outcome, rivalId } });
  celebrate(g);
  persist(g);
}

/** Errores de la cuenta en el idioma del juego (Supabase los da en inglés, p. ej. "Failed to fetch"). */
function authError(error: { message?: string } | null): string | null {
  if (!error) return null;
  const m = (error.message ?? '').toLowerCase();
  if (m.includes('fetch') || m.includes('network')) return t('auth.errors.network');
  if (m.includes('invalid login') || m.includes('invalid credentials')) return t('auth.errors.credentials');
  if (m.includes('already registered') || m.includes('already exists')) return t('auth.errors.exists');
  if (m.includes('password')) return t('auth.errors.password');
  if (m.includes('email')) return t('auth.errors.email');
  if (m.includes('rate') || m.includes('too many')) return t('auth.errors.rate');
  return error.message ?? t('auth.errors.network');
}

export const useGame = create<Store>((set, get) => ({
  game: null,
  rev: 0,
  screen: 'home',
  live: null,
  liveAway: false,
  liveFinal: null,

  leaveLive() {
    const { live: sim, game: g, practice, online } = get();
    if (!sim || !g || practice || online || sim.finished) return;
    sim.autoPilot(humanSideOf(sim, g));
    set({ liveAway: true, liveFinal: null, screen: 'home' });
    saveLiveSnapshot(sim.tick);
    window.scrollTo({ top: 0 });
  },

  watchLive() {
    const { live: sim, game: g } = get();
    if (!sim || !g) return;
    sim.takeControl(humanSideOf(sim, g));
    set({ liveAway: false, screen: 'match' });
  },

  awayTick(seconds) {
    const { live: sim, liveAway, game: g } = get();
    if (!sim || !liveAway || !g) return;
    awayCarry += seconds * RESUME_TICKS_PER_SEC;
    let n = Math.floor(awayCarry);
    awayCarry -= n;
    while (n-- > 0 && !sim.finished) sim.step();
    if (!sim.finished) {
      saveLiveSnapshot(sim.tick);
      set({ rev: get().rev + 1 });
      return;
    }
    // terminó sin que lo mires: queda el resultado en el recuadro (y el resumen listo)
    const final: LiveFinal = {
      names: [sim.teams[0].input.name, sim.teams[1].input.name],
      crests: [sim.teams[0].input.crest, sim.teams[1].input.crest],
      score: [sim.score[0], sim.score[1]],
      pens: sim.pens ?? undefined,
      report: 'report',
    };
    const here = get().screen;
    get().finishLive();
    final.report = get().screen;
    set({ screen: here, liveAway: false, liveFinal: final });
    get().toast(t('liveMini.ended', { home: final.names[0], away: final.names[1], score: `${final.score[0]}-${final.score[1]}` }), 'info');
  },
  liveFixtureId: null,
  practice: false,
  tour: null,
  leagueComp: null,
  openPlayer: null,
  intlLiveId: null,
  friendly: null,
  academyRun: null,
  cupRun: false,
  academyResult: null,
  invite: null,
  outgoing: null,
  proposal: null,
  online: null,
  pendingChallenge: null,
  toasts: [],
  user: null,
  authReady: !cloudEnabled,
  offline: lsGet(OFFLINE_KEY) === '1',
  cloudStatus: 'off',
  lastCloudSync: null,
  cloudConflict: null,

  resolveConflict(keep) {
    const { cloudConflict, user, game } = get();
    if (!cloudConflict || !user) return;
    if (keep === 'cloud' || !game) {
      adoptCloud(cloudConflict, user.id);
      return;
    }
    // sigue con la de este dispositivo: pisa la de la nube
    game.cloudBase = cloudConflict.stamp;
    game.dirty = true;
    set({ cloudConflict: null });
    void pushCloud();
  },

  load() {
    try {
      const raw = lsGet(SAVE_KEY);
      if (!raw) return;
      const g = JSON.parse(raw) as GameState;
      if (g.version !== SAVE_VERSION) return;
      prepare(g);
      lsSet(SAVE_KEY, JSON.stringify(g));
      set({ game: g, rev: get().rev + 1 });
      get().resumeLive();
    } catch (e) {
      console.error('Partida dañada', e);
    }
  },

  resumeLive() {
    const g = get().game;
    if (!g || get().live) return;
    let snap: LiveSnapshot | null = null;
    try {
      snap = JSON.parse(lsGet(LIVE_KEY) ?? 'null');
    } catch {
      snap = null;
    }
    if (!snap) return;
    clearLiveSnapshot();
    // si no se puede retomar, tu partido se termina solo como cualquier otro
    const giveUp = () => {
      if (g.liveFixtureId) {
        g.liveFixtureId = undefined;
        sync(g);
        persist(g, true);
        set({ rev: get().rev + 1 });
      }
    };
    // muy viejo: ya no se retoma
    const away = Math.max(0, Date.now() - snap.at);
    if (away > 3 * 3600_000) return giveUp();
    if (snap.liveFixtureId) {
      const f = g.fixtures.find((x) => x.id === snap!.liveFixtureId);
      if (!f || f.result) return giveUp();
      g.liveFixtureId = f.id;
    }
    if (snap.intlLiveId) {
      const f = g.intl?.fixtures.find((x) => x.id === snap!.intlLiveId);
      if (!f || f.result) return;
      g.intl!.liveId = f.id;
    }
    try {
      // el partido siguió corriendo mientras la página estaba cerrada
      const target = snap.tick + Math.floor((away / 1000) * RESUME_TICKS_PER_SEC);
      const sim = rebuildMatch(snap.recipe, snap.commands, target);
      // desafío en vivo: el amigo ya no está conectado a este partido, su equipo lo dirige la computadora
      if (snap.online) sim.teams[(1 - snap.humanSide) as 0 | 1].input.aiControlled = true;
      set({
        live: sim,
        liveFixtureId: snap.liveFixtureId,
        intlLiveId: snap.intlLiveId,
        practice: snap.practice,
        friendly: snap.friendly,
        academyRun: snap.academyRun,
        cupRun: !!snap.cupRun,
        // si lo estabas dejando correr sin mirar, sigue así (en el recuadro)
        ...(snap.away && !sim.finished ? { liveAway: true } : { screen: 'match' as Screen }),
      });
      // si terminó mientras no estabas, va directo al resultado
      if (sim.finished) get().finishLive();
      else if (!snap.away) get().toast(t('match.resumed'), 'info');
    } catch (e) {
      console.error('No se pudo retomar el partido', e);
      giveUp();
    }
  },

  initAuth() {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      const u = data.session?.user;
      if (u) {
        const acc = accountFrom(u);
        set({ user: acc, authReady: true });
        void onSignedIn(acc);
      } else set({ authReady: true });
    });
    supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_IN' && session?.user && get().user?.id !== session.user.id) {
        const acc = accountFrom(session.user);
        lsSet(OFFLINE_KEY, null);
        set({ user: acc, authReady: true, offline: false });
        void onSignedIn(acc);
      }
      if (event === 'SIGNED_OUT') set({ user: null, cloudStatus: 'off' });
    });
  },

  async signInGoogle() {
    if (!supabase) return 'disabled';
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin + window.location.pathname },
    });
    return authError(error);
  },

  async signInEmail(email, password) {
    if (!supabase) return 'disabled';
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return authError(error);
  },

  async signUpEmail(email, password) {
    if (!supabase) return 'disabled';
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: window.location.origin + window.location.pathname },
    });
    return authError(error);
  },

  async signOut() {
    window.clearTimeout(cloudTimer);
    await pushCloud();
    await supabase?.auth.signOut();
    // la partida queda en la nube; en este dispositivo se cierra
    lsSet(SAVE_KEY, null);
    set({ user: null, game: null, cloudStatus: 'off', screen: 'home', live: null, liveFixtureId: null, rev: get().rev + 1 });
  },

  playOffline() {
    lsSet(OFFLINE_KEY, '1');
    set({ offline: true });
  },

  goOnline() {
    lsSet(OFFLINE_KEY, null);
    set({ offline: false });
  },

  start(o) {
    const g = newGame(o);
    setLang(g.lang);
    persist(g);
    // partida nueva: arranca el recorrido por el juego
    set({ game: g, rev: get().rev + 1, screen: 'home', tour: 0 });
  },

  mutate(fn, passive = false) {
    const g = get().game;
    if (!g) return;
    fn(g);
    celebrate(g);
    persist(g, passive);
    set({ rev: get().rev + 1 });
  },

  go(screen) {
    set({ screen });
    window.scrollTo({ top: 0 });
  },

  startLive() {
    // un partido que se jugaba sin mirar se termina antes de empezar otro
    settleAway();
    const g = get().game;
    if (!g) return;
    // ponerse al día con el reloj (partidos de los demás que ya empezaron)
    if (g.scheduleMode === 'fixed') sync(g);
    const f = nextHumanFixture(g);
    if (!f) return;
    // los partidos oficiales se juegan a la hora pactada: antes, no
    if (matchAvailability(g) !== 'ready') return;
    ensureValidLineup(g);
    let sim: MatchSim;
    if (g.scheduleMode === 'fixed') {
      // arrancó a las en punto: entrás en el minuto que va (los demás partidos ya se están jugando)
      sim = matchInProgress(g, f);
    } else {
      sim = createMatch(g, f, true);
      kickoffSiblings(g, f);
    }
    g.liveFixtureId = f.id;
    set({ live: sim, liveFixtureId: f.id, practice: false, friendly: null, screen: 'match' });
  },

  startPractice() {
    // un partido que se jugaba sin mirar se termina antes de empezar otro
    settleAway();
    const g = get().game;
    if (!g) return;
    ensureValidLineup(g);
    const human = matchInput(g, g.humanClubId, false);
    const q = Math.round(squadOverall(g, g.humanClubId));
    const rng = new Rng(Date.now() >>> 0);
    const squad = generateSquad(rng, q);
    const colors = { primary: '#475569', secondary: '#f8fafc' };
    const sparring = {
      clubId: 'sparring', name: t('tutorial.sparring'), short: 'SPA', colors, squad,
      lineup: autoLineup(squad, defaultTactics('4-4-2')), aiControlled: true,
      kits: defaultKits(colors), crest: defaultCrest(colors, 'SP'),
    };
    const sim = new MatchSim(human, sparring, rng.int(1, 1e9));
    set({ live: sim, liveFixtureId: null, practice: true, friendly: null, screen: 'match' });
  },

  setPendingChallenge(c) {
    set({ pendingChallenge: c });
  },

  startFriendly(opp, live) {
    // un partido que se jugaba sin mirar se termina antes de empezar otro
    settleAway();
    const g = get().game;
    if (!g) return;
    // los partidos oficiales tienen prioridad: no se juegan amistosos ni desafíos pegados a uno
    const busy = officialBusy(g);
    if (busy) {
      const friendId = opp.kind === 'challenge' ? friendIdOf(opp.team) : '';
      set({ proposal: { friendId, at: busy.from, reason: 'me', fixtureAt: busy.fixture.scheduledAt }, pendingChallenge: null });
      return;
    }
    ensureValidLineup(g);
    const sim = createFriendly(g, opp, live);
    const friendly = { challenge: opp.kind === 'challenge' ? opp.team : undefined };
    // quien te desafía queda en tu lista de amigos (o se actualiza su equipo)
    if (opp.kind === 'challenge') addFriend(g, opp.team);
    if (live) {
      set({ live: sim, friendly, liveFixtureId: null, intlLiveId: null, practice: false, pendingChallenge: null, screen: 'match' });
      return;
    }
    sim.runToEnd();
    applyFriendly(g, sim, sim.result(), friendly.challenge);
    celebrate(g);
    persist(g);
    set({ rev: get().rev + 1, pendingChallenge: null, screen: 'report' });
  },

  startAcademy(rivalId, plan, rivalName, live) {
    // un partido que se jugaba sin mirar se termina antes de empezar otro
    settleAway();
    const g = get().game;
    const r = ACADEMY.find((x) => x.id === rivalId);
    if (!g || !r) return;
    ensureValidLineup(g);
    const sim = createAcademyMatch(g, r, plan, rivalName, live);
    if (live) {
      set({ live: sim, academyRun: { rivalId }, academyResult: null, friendly: null, liveFixtureId: null, intlLiveId: null, practice: false, screen: 'match' });
      return;
    }
    sim.runToEnd();
    finishAcademy(g, sim, rivalId);
    set({ rev: get().rev + 1, screen: 'report' });
  },

  startCup(live) {
    settleAway();
    const g = get().game;
    if (!g || cupStatus(g, now(g)) !== 'play') return;
    ensureValidLineup(g);
    const sim = createCupMatch(g, live);
    if (live) {
      set({ live: sim, cupRun: true, academyRun: null, friendly: null, liveFixtureId: null, intlLiveId: null, practice: false, screen: 'match' });
      return;
    }
    sim.runToEnd();
    finishCup(g, sim);
    set({ rev: get().rev + 1, screen: 'report' });
  },

  startIntlLive(fixtureId) {
    // un partido que se jugaba sin mirar se termina antes de empezar otro
    settleAway();
    const g = get().game;
    const f = g?.intl?.fixtures.find((x) => x.id === fixtureId);
    if (!g || !f || f.result) return;
    // también a la hora pactada
    if (g.scheduleMode === 'fixed' && now(g) < f.scheduledAt) return;
    const sim = createIntlMatch(g, f, countryName);
    g.intl!.liveId = f.id;
    set({ live: sim, intlLiveId: f.id, liveFixtureId: null, practice: false, friendly: null, screen: 'match' });
  },

  finishLive() {
    clearLiveSnapshot();
    const { game: g, live, liveFixtureId, practice, intlLiveId } = get();
    // lo miraste hasta el final (no en el recuadro): cuenta para la misión "mirá un partido"
    if (g && !practice && !get().liveAway && get().screen === 'match') track(g, now(g), 'watch');
    if (practice) {
      set({ live: null, practice: false, screen: 'home' });
      return;
    }
    if (get().cupRun && g && live) {
      live.runToEnd();
      finishCup(g, live);
      set({ rev: get().rev + 1, live: null, cupRun: false, screen: 'report' });
      return;
    }
    const ar = get().academyRun;
    if (ar && g && live) {
      live.runToEnd();
      finishAcademy(g, live, ar.rivalId);
      set({ rev: get().rev + 1, live: null, academyRun: null, screen: 'report' });
      return;
    }
    const fr = get().friendly;
    if (fr && g && live) {
      get().online?.dispose();
      if (get().online) set({ online: null });
      live.runToEnd();
      applyFriendly(g, live, live.result(), fr.challenge);
      celebrate(g);
      persist(g);
      set({ rev: get().rev + 1, live: null, friendly: null, screen: 'report' });
      return;
    }
    if (intlLiveId && g?.intl && live) {
      live.runToEnd();
      const f = g.intl.fixtures.find((x) => x.id === intlLiveId);
      g.intl.liveId = undefined;
      if (f && !f.result) {
        const names: Record<string, string> = {};
        for (const tm of live.teams) for (const sp of tm.all) names[sp.p.id] = `${sp.p.firstName[0]}. ${sp.p.lastName}`;
        applyIntlResult(g, f, live.result(), names);
      }
      persist(g);
      set({ rev: get().rev + 1, live: null, intlLiveId: null, screen: 'league' });
      return;
    }
    if (!g || !live || !liveFixtureId) return;
    live.runToEnd();
    const f = g.fixtures.find((x) => x.id === liveFixtureId);
    g.liveFixtureId = undefined;
    if (f && !f.result) {
      applyResult(g, f, live.result(), simNames(live));
      simulateSiblings(g, f);
    }
    celebrate(g);
    persist(g);
    set({ rev: get().rev + 1, live: null, liveFixtureId: null, screen: 'report' });
  },

  quickSim() {
    const g = get().game;
    if (!g) return;
    const f = nextHumanFixture(g);
    if (!f) return;
    if (matchAvailability(g) !== 'ready') return;
    ensureValidLineup(g);
    const sim = createMatch(g, f, false);
    sim.runToEnd();
    applyResult(g, f, sim.result(), simNames(sim));
    simulateSiblings(g, f);
    celebrate(g);
    persist(g);
    set({ rev: get().rev + 1, screen: 'report' });
  },

  toast(text, kind = 'info') {
    // en fila: se muestran de a uno (el que está a la vista lo maneja <Toasts />); sin repetidos
    const q = get().toasts;
    if (q.some((x) => x.text === text)) return;
    const id = ++toastId;
    set({ toasts: [...q, { id, text, kind }].slice(-4) });
  },

  reset() {
    lsSet(SAVE_KEY, null);
    clearLiveSnapshot();
    const user = get().user;
    if (user) deleteCloudSave(user.id).catch((e) => console.error(e));
    set({ game: null, screen: 'home', live: null, liveFixtureId: null, rev: get().rev + 1 });
  },

  restoreGame(g) {
    if (g.version !== SAVE_VERSION || !g.clubs || !g.humanClubId) return false;
    const cur = get().game;
    clearLiveSnapshot();
    prepare(g);
    // sigue siendo la misma partida en la nube: se sube como la versión nueva
    g.cloudBase = cur?.cloudBase;
    g.ownerId = cur?.ownerId ?? g.ownerId;
    persist(g);
    set({ game: g, rev: get().rev + 1, screen: 'home', live: null, liveAway: false, liveFinal: null, liveFixtureId: null });
    return true;
  },

  importSave(json) {
    try {
      const g = JSON.parse(json) as GameState;
      if (g.version !== SAVE_VERSION || !g.clubs || !g.humanClubId) return false;
      prepare(g);
      persist(g);
      // partida nueva: arranca el recorrido por el juego
    set({ game: g, rev: get().rev + 1, screen: 'home', tour: 0 });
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
