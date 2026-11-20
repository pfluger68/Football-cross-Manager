/**
 * SONIDOS DEL PARTIDO, generados con Web Audio (sin archivos):
 * - silbato del árbitro: inicio, faltas, tarjetas, offside, penal, entretiempo y final (3 pitazos);
 * - hinchada: un murmullo de fondo suave, "uhh" en las chances y festejo en los goles
 *   (más fuerte si el gol es del local). Todo pasa por un filtro y un compresor para
 *   que nunca sea estridente.
 */
import type { MatchEvent } from '../engine/match';

const PREF_KEY = 'fcm-sfx';

interface Prefs {
  on: boolean;
  volume: number;
}

function readPrefs(): Prefs {
  try {
    const p = JSON.parse(localStorage.getItem(PREF_KEY) ?? 'null') as Prefs | null;
    if (p && typeof p.on === 'boolean' && typeof p.volume === 'number') return p;
  } catch {
    /* sin preferencias */
  }
  return { on: true, volume: 0.5 };
}

const CHANCES = new Set(['save', 'bigChanceMiss', 'woodwork', 'penaltyMiss', 'miss']);

class Sfx {
  private ctx: BaseAudioContext | null = null;
  private out: GainNode | null = null;
  private crowdGain: GainNode | null = null;
  private crowdFilter: BiquadFilterNode | null = null;
  private crowdSrc: AudioBufferSourceNode | null = null;
  private noise: AudioBuffer | null = null;
  private wander: number | undefined;
  prefs = readPrefs();
  private listeners = new Set<() => void>();
  private inMatch = false;
  /** (para grabar una muestra: hora a la que suena el próximo sonido) */
  private at = 0;

  onChange(fn: () => void) {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  }
  private emit() {
    this.listeners.forEach((f) => f());
  }

  setOn(on: boolean) {
    this.prefs = { ...this.prefs, on };
    this.save();
    if (!on) this.crowdOff();
    else if (this.inMatch) this.crowdOn();
    this.emit();
  }

  setVolume(v: number) {
    this.prefs = { ...this.prefs, volume: Math.max(0, Math.min(1, v)) };
    this.save();
    if (this.out && this.ctx) this.out.gain.setTargetAtTime(this.prefs.volume * 0.6, this.ctx.currentTime, 0.2);
    this.emit();
  }

  private save() {
    try {
      localStorage.setItem(PREF_KEY, JSON.stringify(this.prefs));
    } catch {
      /* sin almacenamiento */
    }
  }

  private ensure(): BaseAudioContext | null {
    if (this.ctx) {
      if (this.ctx.state === 'suspended' && this.ctx instanceof AudioContext) void this.ctx.resume();
      return this.ctx;
    }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    return this.setup(new AC());
  }

  private setup(ctx: BaseAudioContext): BaseAudioContext {
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 6;
    // nada de agudos que lastimen
    const soft = ctx.createBiquadFilter();
    soft.type = 'lowpass';
    soft.frequency.value = 6000;
    this.out = ctx.createGain();
    this.out.gain.value = this.prefs.volume * 0.6;
    this.out.connect(soft).connect(comp).connect(ctx.destination);
    // ruido "rosado" (más grave y amable que el blanco) para la hinchada
    const len = ctx.sampleRate * 4;
    this.noise = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = this.noise.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99765 * b0 + w * 0.099046;
        b1 = 0.963 * b1 + w * 0.2965164;
        b2 = 0.57 * b2 + w * 1.0526913;
        d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.15;
      }
    }
    return ctx;
  }

  /** Entraste a ver un partido: arranca el murmullo de la hinchada. */
  enterMatch() {
    this.inMatch = true;
    if (this.prefs.on) this.crowdOn();
  }

  leaveMatch() {
    this.inMatch = false;
    this.crowdOff();
  }

  /** Graba una muestra (sin sonar): una secuencia de eventos con sus segundos. */
  async renderPreview(seconds: number, script: [number, MatchEvent['type'], 0 | 1][]): Promise<AudioBuffer> {
    const off = new OfflineAudioContext(2, 44100 * seconds, 44100);
    const prev = { ctx: this.ctx, out: this.out, crowdGain: this.crowdGain, crowdFilter: this.crowdFilter, crowdSrc: this.crowdSrc, noise: this.noise, wander: this.wander, prefs: this.prefs };
    this.ctx = null;
    this.crowdSrc = null;
    this.prefs = { on: true, volume: 1 };
    this.setup(off);
    this.crowdOn();
    window.clearInterval(this.wander);
    for (const [sec, type, side] of script) {
      this.at = sec;
      this.event({ tick: 0, minute: 0, type, side });
    }
    this.at = 0;
    const buf = await off.startRendering();
    Object.assign(this, prev);
    return buf;
  }

  private crowdOn() {
    const ctx = this.ensure();
    if (!ctx || this.crowdSrc) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 700;
    f.Q.value = 0.6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, ctx.currentTime);
    g.gain.linearRampToValueAtTime(0.18, ctx.currentTime + 2);
    src.connect(f).connect(g).connect(this.out!);
    src.start();
    this.crowdSrc = src;
    this.crowdGain = g;
    this.crowdFilter = f;
    // el murmullo sube y baja solo, de a poco (como una cancha de verdad)
    this.wander = window.setInterval(() => {
      if (!this.ctx || !this.crowdGain) return;
      const t = this.ctx.currentTime;
      this.crowdGain.gain.setTargetAtTime(0.13 + Math.random() * 0.09, t, 1.5);
      this.crowdFilter!.frequency.setTargetAtTime(600 + Math.random() * 250, t, 2);
    }, 2500);
  }

  private crowdOff() {
    window.clearInterval(this.wander);
    this.wander = undefined;
    if (this.crowdSrc && this.ctx && this.crowdGain) {
      const t = this.ctx.currentTime;
      this.crowdGain.gain.setTargetAtTime(0, t, 0.4);
      this.crowdSrc.stop(t + 2);
    }
    this.crowdSrc = null;
    this.crowdGain = null;
  }

  /** La hinchada reacciona: sube el murmullo (y se abre el filtro) y vuelve. */
  private swell(peak: number, dur: number, bright: number) {
    if (!this.ctx || !this.crowdGain || !this.crowdFilter) return;
    const t = Math.max(this.ctx.currentTime, this.at);
    // (sin saltos: parte del valor que tenga en ese momento)
    const g = this.crowdGain.gain;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(peak, t, 0.12);
    g.setTargetAtTime(0.16, t + dur, 1.2);
    const f = this.crowdFilter.frequency;
    f.cancelScheduledValues(t);
    f.setTargetAtTime(bright, t, 0.12);
    f.setTargetAtTime(700, t + dur, 1.2);
  }

  /** Un pitazo: tono con el "trino" de la bolita del silbato. */
  private whistle(at: number, dur: number, vol = 0.22) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = 2900;
    const trill = ctx.createOscillator();
    trill.frequency.value = 34;
    const depth = ctx.createGain();
    depth.gain.value = 140;
    trill.connect(depth).connect(o.frequency);
    // el trino también mueve el volumen un poco
    const am = ctx.createGain();
    const amDepth = ctx.createGain();
    amDepth.gain.value = 0.25;
    trill.connect(amDepth).connect(am.gain);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(vol, at + 0.03);
    g.gain.setValueAtTime(vol, at + dur - 0.05);
    g.gain.linearRampToValueAtTime(0.0001, at + dur);
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 2900;
    f.Q.value = 1.5;
    o.connect(am).connect(f).connect(g).connect(this.out!);
    o.start(at);
    trill.start(at);
    o.stop(at + dur + 0.02);
    trill.stop(at + dur + 0.02);
  }

  private whistles(pattern: number[]) {
    const ctx = this.ensure();
    if (!ctx) return;
    let t = Math.max(ctx.currentTime, this.at) + 0.02;
    for (const d of pattern) {
      this.whistle(t, d);
      t += d + 0.12;
    }
  }

  /** Suena lo que corresponde a un evento del partido. `homeSide`: el local (0). */
  event(e: MatchEvent) {
    if (!this.prefs.on || (document.visibilityState === 'hidden' && !this.at)) return;
    if (!this.ensure()) return;
    switch (e.type) {
      case 'kickoff':
        this.whistles([0.7]);
        break;
      case 'foul':
      case 'offside':
        this.whistles([0.22]);
        break;
      case 'yellow':
      case 'secondYellow':
      case 'red':
        this.whistles([0.18, 0.4]);
        this.swell(0.28, 1.2, 900);
        break;
      case 'halftime':
      case 'extraTime':
        this.whistles([0.35, 0.6]);
        break;
      case 'fulltime':
        this.whistles([0.3, 0.3, 0.9]);
        this.swell(0.32, 2.5, 1200);
        break;
      case 'goal':
      case 'penaltyGoal':
      case 'shootGoal':
        // gol del local: estalla la cancha; de visitante, se festeja menos
        this.swell(e.side === 0 ? 0.62 : 0.36, e.side === 0 ? 4.5 : 2.5, e.side === 0 ? 1700 : 1200);
        break;
      case 'corner':
        this.swell(0.24, 1.2, 900);
        break;
      default:
        if (CHANCES.has(e.type)) this.swell(e.type === 'miss' ? 0.24 : 0.36, 1.4, 1100);
    }
  }
}

export const sfx = new Sfx();
