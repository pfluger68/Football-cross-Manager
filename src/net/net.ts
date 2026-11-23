/**
 * RED EN TIEMPO REAL (desafíos en vivo entre amigos)
 * - Con Supabase configurado: cada jugador tiene SU canal (ahí recibe los mensajes y avisa que está
 *   conectado) y mira sólo los canales de SUS amigos (para saber si están conectados). Así escala:
 *   nadie recibe la presencia ni los mensajes de toda la gente. No usa tablas.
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

type Channel = ReturnType<NonNullable<typeof supabase>['channel']>;
/** canal propio de un jugador */
const chName = (id: string) => `fcm-u-${id}`;
/** máximo de amigos a los que se mira la conexión */
const MAX_WATCH = 90;

class Net {
  id = '';
  online = new Set<string>();
  private listeners = new Set<Listener>();
  private presence = new Set<() => void>();
  private bc: BroadcastChannel | null = null;
  private ch: Channel | null = null;
  /** canales de los amigos (sólo para ver si están conectados y mandarles mensajes) */
  private friends = new Map<string, { ch: Channel; ready: boolean }>();
  private seen = new Map<string, number>();
  private hb = 0;

  start(id: string) {
    if (this.id === id) return;
    this.stop();
    this.id = id;
    const useSupabase = supabase && !devProfile();
    if (useSupabase && supabase) {
      const ch = supabase.channel(chName(id), { config: { broadcast: { self: false }, presence: { key: id } } });
      ch.on('broadcast', { event: 'msg' }, ({ payload }) => this.deliver(payload as NetMsg));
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

  /** Mira la conexión de estos amigos (sus canales). Se llama cuando cambia la lista. */
  watch(ids: string[]) {
    if (!supabase || devProfile() || !this.id) return;
    const want = new Set(ids.filter((x) => x && x !== this.id).slice(0, MAX_WATCH));
    for (const [uid, f] of this.friends) {
      if (want.has(uid)) continue;
      void f.ch.unsubscribe();
      this.friends.delete(uid);
      if (this.online.delete(uid)) this.presence.forEach((fn) => fn());
    }
    for (const uid of want) {
      if (this.friends.has(uid)) continue;
      const ch = supabase.channel(chName(uid), { config: { broadcast: { self: false } } });
      const entry = { ch, ready: false };
      ch.on('presence', { event: 'sync' }, () => {
        const on = uid in ch.presenceState();
        const was = this.online.has(uid);
        if (on) this.online.add(uid);
        else this.online.delete(uid);
        if (on !== was) this.presence.forEach((fn) => fn());
      });
      ch.subscribe((status) => {
        if (status === 'SUBSCRIBED') entry.ready = true;
      });
      this.friends.set(uid, entry);
    }
  }

  stop() {
    window.clearInterval(this.hb);
    this.bc?.close();
    this.bc = null;
    if (this.ch) void this.ch.unsubscribe();
    this.ch = null;
    for (const f of this.friends.values()) void f.ch.unsubscribe();
    this.friends.clear();
    this.online.clear();
    this.id = '';
  }

  private deliver(m: NetMsg) {
    if (!m || m.to !== this.id) return;
    this.listeners.forEach((f) => f(m));
  }

  /** Manda un mensaje al canal del destinatario. */
  send(m: Omit<NetMsg, 'from'>) {
    const msg = { ...m, from: this.id } as NetMsg;
    if (!this.ch || !supabase) {
      this.bc?.postMessage(msg);
      return;
    }
    const f = this.friends.get(msg.to);
    if (f?.ready) {
      void f.ch.send({ type: 'broadcast', event: 'msg', payload: msg });
      return;
    }
    // todavía no es amigo (o su canal no terminó de conectar): canal de un solo uso
    const tmp = supabase.channel(chName(msg.to), { config: { broadcast: { self: false } } });
    tmp.subscribe((status) => {
      if (status !== 'SUBSCRIBED') return;
      void tmp.send({ type: 'broadcast', event: 'msg', payload: msg }).finally(() => window.setTimeout(() => void tmp.unsubscribe(), 3000));
    });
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
