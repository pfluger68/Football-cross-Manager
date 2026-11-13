/**
 * RED EN TIEMPO REAL (desafíos en vivo entre amigos)
 * - Con Supabase configurado: un canal de tiempo real (broadcast + presencia). No usa tablas.
 * - Sin Supabase (o en pruebas): BroadcastChannel entre pestañas del mismo navegador.
 * Los mensajes van dirigidos (`to`); cada cliente ignora lo que no es para él.
 */
import { supabase } from '../cloud/client';
import { devProfile } from '../store/game';

export type NetKind = 'invite' | 'accept' | 'decline' | 'busy' | 'auto' | 'cancel' | 'cmd' | 'tick';

export interface NetMsg {
  kind: NetKind;
  from: string;
  to: string;
  /** id del partido / invitación */
  mid: string;
  [k: string]: unknown;
}

type Listener = (m: NetMsg) => void;

const DEVICE_KEY = 'fcm-device-id';

/** Tu identificador: el de tu cuenta si iniciaste sesión; si no, uno de este dispositivo. */
export function myNetId(userId?: string | null): string {
  if (userId) return userId;
  try {
    const key = `${DEVICE_KEY}${devProfile() ? `-${devProfile()}` : ''}`;
    let id = localStorage.getItem(key);
    if (!id) {
      id = `d-${Math.random().toString(36).slice(2, 12)}`;
      localStorage.setItem(key, id);
    }
    return id;
  } catch {
    return 'd-anon';
  }
}

class Net {
  id = '';
  online = new Set<string>();
  private listeners = new Set<Listener>();
  private presence = new Set<() => void>();
  private bc: BroadcastChannel | null = null;
  private ch: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;
  private seen = new Map<string, number>();
  private hb = 0;

  start(id: string) {
    if (this.id === id) return;
    this.stop();
    this.id = id;
    const useSupabase = supabase && !devProfile();
    if (useSupabase && supabase) {
      const ch = supabase.channel('fcm-net', { config: { broadcast: { self: false }, presence: { key: id } } });
      ch.on('broadcast', { event: 'msg' }, ({ payload }) => this.deliver(payload as NetMsg));
      ch.on('presence', { event: 'sync' }, () => {
        this.online = new Set(Object.keys(ch.presenceState()));
        this.online.delete(this.id);
        this.presence.forEach((f) => f());
      });
      ch.subscribe((status) => {
        if (status === 'SUBSCRIBED') void ch.track({ id });
      });
      this.ch = ch;
      return;
    }
    if (typeof BroadcastChannel === 'undefined') return;
    const bc = new BroadcastChannel('fcm-net');
    bc.onmessage = (e) => {
      const m = e.data as NetMsg | { kind: 'here'; from: string };
      if (m.kind === 'here') {
        if (m.from !== this.id) {
          const was = this.online.has(m.from);
          this.seen.set(m.from, Date.now());
          this.online.add(m.from);
          if (!was) this.presence.forEach((f) => f());
        }
        return;
      }
      this.deliver(m as NetMsg);
    };
    this.bc = bc;
    // presencia: "estoy acá" cada 2 s; se considera desconectado a los 6 s sin señales
    const beat = () => {
      bc.postMessage({ kind: 'here', from: this.id });
      let changed = false;
      for (const [k, t] of this.seen) {
        if (Date.now() - t > 6000) {
          this.seen.delete(k);
          this.online.delete(k);
          changed = true;
        }
      }
      if (changed) this.presence.forEach((f) => f());
    };
    beat();
    this.hb = window.setInterval(beat, 2000);
  }

  stop() {
    window.clearInterval(this.hb);
    this.bc?.close();
    this.bc = null;
    if (this.ch) void this.ch.unsubscribe();
    this.ch = null;
    this.online.clear();
    this.id = '';
  }

  private deliver(m: NetMsg) {
    if (!m || m.to !== this.id) return;
    this.listeners.forEach((f) => f(m));
  }

  send(m: Omit<NetMsg, 'from'>) {
    const msg = { ...m, from: this.id } as NetMsg;
    if (this.ch) void this.ch.send({ type: 'broadcast', event: 'msg', payload: msg });
    else this.bc?.postMessage(msg);
  }

  on(f: Listener) {
    this.listeners.add(f);
    return () => void this.listeners.delete(f);
  }

  onPresence(f: () => void) {
    this.presence.add(f);
    return () => void this.presence.delete(f);
  }
}

export const net = new Net();
