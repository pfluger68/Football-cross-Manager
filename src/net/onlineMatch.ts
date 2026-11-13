/**
 * PARTIDO EN VIVO ENTRE DOS MÁNAGERS
 * Los dos celulares simulan el MISMO partido (misma semilla y mismos equipos). Sólo se envían las
 * decisiones de cada mánager (táctica y cambios), programadas para un instante futuro del partido
 * (`tick`), así los dos las aplican en el mismo momento y el partido no se separa.
 * Ninguno avanza más de MAX_AHEAD instantes por delante del otro. Si el rival se desconecta,
 * su equipo pasa a dirigirlo la computadora.
 */
import type { MatchSim } from '../engine/match';
import type { Tactics } from '../engine/types';
import { net, type NetMsg } from './net';

const MAX_AHEAD = 10;
const LEAD = 20;
const TIMEOUT_MS = 15_000;

type Cmd = { tick: number; side: 0 | 1; op: 'tac'; t: Tactics } | { tick: number; side: 0 | 1; op: 'sub'; out: string; in: string };

/** Lo que la pantalla del partido usa para cambiar táctica o jugadores. */
export interface MatchControl {
  setTactics(side: 0 | 1, t: Tactics): void;
  substitute(side: 0 | 1, outId: string, inId: string): boolean;
}

export const controls = new WeakMap<MatchSim, MatchControl>();

/** Controlador de un partido: el online si hay, si no el propio partido. */
export function controlOf(sim: MatchSim): MatchControl {
  return controls.get(sim) ?? { setTactics: (side, t) => sim.setTactics(side, t), substitute: (side, o, i) => sim.substitute(side, o, i) };
}

export class OnlineMatch implements MatchControl {
  peerTick = 0;
  lastSeen = Date.now();
  aiFallback = false;
  private queue: Cmd[] = [];
  private off: () => void;
  private hb: number;
  onPeerLost?: () => void;

  readonly sim: MatchSim;
  readonly mySide: 0 | 1;
  readonly peer: string;
  readonly mid: string;

  constructor(sim: MatchSim, mySide: 0 | 1, peer: string, mid: string) {
    this.sim = sim;
    this.mySide = mySide;
    this.peer = peer;
    this.mid = mid;
    this.off = net.on((m) => this.onMsg(m));
    this.hb = window.setInterval(() => this.heartbeat(), 400);
    controls.set(sim, this);
  }

  /** Hasta qué instante puede avanzar la simulación (no adelantarse demasiado al rival). */
  gate(): number {
    return this.aiFallback ? Infinity : this.peerTick + MAX_AHEAD;
  }

  /** Antes de simular cada instante: aplica las decisiones programadas para ese momento. */
  before(tick: number) {
    const due = this.queue.filter((c) => c.tick <= tick);
    if (!due.length) return;
    this.queue = this.queue.filter((c) => c.tick > tick);
    for (const c of due) {
      if (c.op === 'tac') this.sim.setTactics(c.side, c.t);
      else this.sim.substitute(c.side, c.out, c.in);
    }
  }

  private schedule(c: Cmd) {
    this.queue.push(c);
    this.queue.sort((a, b) => a.tick - b.tick);
    if (!this.aiFallback) net.send({ kind: 'cmd', to: this.peer, mid: this.mid, cmd: c });
  }

  setTactics(side: 0 | 1, t: Tactics) {
    if (side !== this.mySide) return;
    this.schedule({ tick: this.sim.tick + LEAD, side, op: 'tac', t: { ...t, instructions: [...t.instructions] } });
  }

  substitute(side: 0 | 1, outId: string, inId: string): boolean {
    if (side !== this.mySide) return false;
    const team = this.sim.teams[side];
    if (team.subsUsed + this.queue.filter((c) => c.op === 'sub' && c.side === side).length >= 5) return false;
    this.schedule({ tick: this.sim.tick + LEAD, side, op: 'sub', out: outId, in: inId });
    return true;
  }

  private onMsg(m: NetMsg) {
    if (m.mid !== this.mid || m.from !== this.peer) return;
    this.lastSeen = Date.now();
    if (m.kind === 'tick') this.peerTick = Math.max(this.peerTick, Number(m.tick) || 0);
    if (m.kind === 'cmd' && m.cmd) {
      this.queue.push(m.cmd as Cmd);
      this.queue.sort((a, b) => a.tick - b.tick);
    }
    if (m.kind === 'cancel') this.lose();
  }

  private heartbeat() {
    if (this.aiFallback) return;
    net.send({ kind: 'tick', to: this.peer, mid: this.mid, tick: this.sim.finished ? 1e9 : this.sim.tick });
    if (Date.now() - this.lastSeen > TIMEOUT_MS && !this.sim.finished) this.lose();
  }

  /** El rival se fue: su equipo lo dirige la computadora desde ahora. */
  private lose() {
    if (this.aiFallback) return;
    this.aiFallback = true;
    this.sim.teams[(1 - this.mySide) as 0 | 1].input.aiControlled = true;
    this.onPeerLost?.();
  }

  dispose() {
    if (!this.sim.finished && !this.aiFallback) net.send({ kind: 'cancel', to: this.peer, mid: this.mid });
    this.off();
    window.clearInterval(this.hb);
  }
}
