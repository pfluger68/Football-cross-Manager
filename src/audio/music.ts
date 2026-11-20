/**
 * MÚSICA: electrónica original generada en el momento con Web Audio (sin archivos ni derechos
 * de terceros). Bombo en negras, hi-hats, palmas, bajo, arpegio y pad, sobre progresiones que
 * van cambiando: tres "temas" que se turnan cada 32 compases, con secciones que entran y salen.
 *
 * Los navegadores no dejan sonar nada hasta que el usuario toca la página: arranca en el
 * primer toque si está activada. Se apaga sola con la pestaña oculta.
 */

const PREF_KEY = 'fcm-music';

interface Prefs {
  on: boolean;
  volume: number; // 0-1
}

function readPrefs(): Prefs {
  try {
    const p = JSON.parse(localStorage.getItem(PREF_KEY) ?? 'null') as Prefs | null;
    if (p && typeof p.on === 'boolean' && typeof p.volume === 'number') return p;
  } catch {
    /* sin preferencias */
  }
  return { on: true, volume: 0.35 };
}

function savePrefs(p: Prefs) {
  try {
    localStorage.setItem(PREF_KEY, JSON.stringify(p));
  } catch {
    /* sin almacenamiento */
  }
}

// ------------------------------------------------------------------ temas

interface Theme {
  bpm: number;
  /** acordes (notas MIDI de la fundamental) de a un compás */
  chords: number[];
  /** menor (true) o mayor */
  minor: boolean;
  /** patrón de bajo en semicorcheas: offset en semitonos o null (silencio) */
  bass: (number | null)[];
  /** patrón del arpegio: índice dentro del acorde (0-3) o null */
  arp: (number | null)[];
}

const THEMES: Theme[] = [
  {
    // enérgico, en La menor (Am - F - C - G)
    bpm: 124,
    chords: [45, 41, 48, 43],
    minor: true,
    bass: [0, null, 0, 12, null, 0, null, 12, 0, null, 0, 12, null, 0, 7, null],
    arp: [0, 1, 2, 3, 2, 1, 0, 1, 2, 3, 2, 1, 0, 2, 1, 3],
  },
  {
    // luminoso, en Do mayor (C - G - Am - F)
    bpm: 126,
    chords: [48, 43, 45, 41],
    minor: false,
    bass: [0, null, null, 0, null, null, 0, null, 12, null, null, 0, null, 7, null, null],
    arp: [0, null, 2, null, 1, null, 3, null, 0, null, 2, 3, 1, null, 2, null],
  },
  {
    // intenso, en Re menor (Dm - Bb - F - C)
    bpm: 128,
    chords: [50, 46, 41, 48],
    minor: true,
    bass: [0, 0, null, 0, 12, null, 0, null, 0, 0, null, 0, 7, null, 12, null],
    arp: [3, 2, 1, 0, 3, 2, 1, 0, 1, 2, 3, 2, 1, 0, 1, 2],
  },
];

const midiHz = (m: number) => 440 * 2 ** ((m - 69) / 12);
const chordNotes = (root: number, minor: boolean) => [root, root + (minor ? 3 : 4), root + 7, root + 12];

// ------------------------------------------------------------------ motor

class Music {
  private ctx: BaseAudioContext | null = null;
  private master: GainNode | null = null;
  private duck: GainNode | null = null;
  private delay: DelayNode | null = null;
  private noise: AudioBuffer | null = null;
  private timer: number | undefined;
  private nextTime = 0;
  private step = 0; // semicorchea global
  private themeIdx = Math.floor(Math.random() * THEMES.length);
  prefs = readPrefs();
  private listeners = new Set<() => void>();
  private quiet = false;

  onChange(fn: () => void) {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  }
  private emit() {
    this.listeners.forEach((f) => f());
  }

  get playing() {
    return !!this.timer;
  }

  /** Hay que llamarlo desde un toque del usuario (regla de los navegadores). */
  start() {
    if (!this.prefs.on || this.timer) return;
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.build();
    }
    void (this.ctx as AudioContext).resume();
    this.nextTime = this.ctx.currentTime + 0.1;
    this.timer = window.setInterval(() => this.schedule(), 25);
    this.emit();
  }

  stop() {
    window.clearInterval(this.timer);
    this.timer = undefined;
    void (this.ctx as AudioContext | null)?.suspend?.();
    this.emit();
  }

  /** Graba unos segundos de un tema (sin sonar): para escucharlo como archivo. */
  async renderPreview(seconds: number, theme = 0, fromBar = 8): Promise<AudioBuffer> {
    const sr = 44100;
    const off = new OfflineAudioContext(2, sr * seconds, sr);
    const prev = { ctx: this.ctx, master: this.master, duck: this.duck, delay: this.delay, noise: this.noise };
    this.ctx = off;
    this.build();
    const th = THEMES[theme];
    const six = 60 / th.bpm / 4;
    for (let i = 0; i * six < seconds; i++) this.playStep(fromBar * 16 + i, i * six, th, six);
    const buf = await off.startRendering();
    Object.assign(this, prev);
    return buf;
  }

  setOn(on: boolean) {
    this.prefs = { ...this.prefs, on };
    savePrefs(this.prefs);
    if (on) this.start();
    else this.stop();
    this.emit();
  }

  setVolume(v: number) {
    this.prefs = { ...this.prefs, volume: Math.max(0, Math.min(1, v)) };
    savePrefs(this.prefs);
    this.applyVolume();
    this.emit();
  }

  /** Más bajito durante los partidos (para escuchar el relato visual sin agobiar). */
  setQuiet(q: boolean) {
    this.quiet = q;
    this.applyVolume();
  }

  /** Pasa al tema siguiente. */
  next() {
    this.themeIdx = (this.themeIdx + 1) % THEMES.length;
    this.step = 0;
    this.emit();
  }

  private applyVolume() {
    if (!this.master || !this.ctx) return;
    const v = this.prefs.volume * (this.quiet ? 0.45 : 1) * 0.5;
    this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.3);
  }

  private build() {
    const ctx = this.ctx!;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    comp.connect(ctx.destination);
    this.master = ctx.createGain();
    this.master.connect(comp);
    this.applyVolume();
    // "sidechain": todo menos el bombo baja un toque en cada golpe (el bombeo típico)
    this.duck = ctx.createGain();
    this.duck.connect(this.master);
    // eco para el arpegio
    this.delay = ctx.createDelay(1);
    const fb = ctx.createGain();
    fb.gain.value = 0.32;
    const dl = ctx.createBiquadFilter();
    dl.type = 'lowpass';
    dl.frequency.value = 2400;
    this.delay.connect(dl);
    dl.connect(fb);
    fb.connect(this.delay);
    dl.connect(this.duck);
    // ruido blanco para hats y palmas
    const len = ctx.sampleRate;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  private schedule() {
    const ctx = this.ctx;
    if (!ctx) return;
    // con la pestaña oculta no suena (y no se acumula atraso)
    if (document.visibilityState === 'hidden') {
      this.nextTime = ctx.currentTime + 0.1;
      return;
    }
    const theme = THEMES[this.themeIdx];
    const sixteenth = 60 / theme.bpm / 4;
    while (this.nextTime < ctx.currentTime + 0.12) {
      this.playStep(this.step, this.nextTime, theme, sixteenth);
      this.nextTime += sixteenth;
      this.step++;
      // cada 32 compases, otro tema
      if (this.step >= 16 * 32) {
        this.step = 0;
        this.themeIdx = (this.themeIdx + 1) % THEMES.length;
        this.emit();
      }
    }
  }

  private playStep(step: number, t: number, th: Theme, sixteenth: number) {
    const bar = Math.floor(step / 16);
    const s = step % 16;
    const phrase = Math.floor(bar / 8) % 4; // secciones de 8 compases
    const root = th.chords[bar % th.chords.length];
    const notes = chordNotes(root, th.minor);
    // intro: sólo pad y arpegio; después entra todo; el 4º bloque es un "break" sin bombo
    const drums = phrase !== 0 && phrase !== 3;
    const fullBreak = phrase === 3;

    if (drums && s % 4 === 0) this.kick(t);
    if (drums && s % 4 === 2) this.hat(t, 0.16, 0.05);
    if (drums && phrase === 2 && s % 2 === 1) this.hat(t, 0.06, 0.03);
    if (drums && (s === 4 || s === 12)) this.clap(t);
    if (!fullBreak) {
      const b = th.bass[s];
      if (b !== null && (drums || s % 8 === 0)) this.bass(t, midiHz(root - 12 + b), sixteenth * 0.9);
    }
    const a = th.arp[s];
    if (a !== null && phrase !== 0) this.arp(t, midiHz(notes[a] + 24), sixteenth, phrase === 3);
    if (s === 0) this.pad(t, notes.map((n) => midiHz(n + 12)), sixteenth * 16);
    // redoble de palmas al final de cada bloque de 8
    if (bar % 8 === 7 && s >= 12 && drums) this.clap(t, 0.5);
  }

  // ---- instrumentos

  private kick(t: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    g.gain.setValueAtTime(1, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
    o.connect(g).connect(this.master!);
    o.start(t);
    o.stop(t + 0.36);
    // bombeo
    const d = this.duck!.gain;
    d.cancelScheduledValues(t);
    d.setValueAtTime(0.35, t);
    d.linearRampToValueAtTime(1, t + 0.22);
  }

  private noiseHit(t: number, type: BiquadFilterType, freq: number, vol: number, dur: number) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f).connect(g).connect(this.duck!);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.01);
  }

  private hat(t: number, vol: number, dur: number) {
    this.noiseHit(t, 'highpass', 8000, vol, dur);
  }

  private clap(t: number, k = 1) {
    this.noiseHit(t, 'bandpass', 1500, 0.35 * k, 0.12);
    this.noiseHit(t + 0.012, 'bandpass', 1300, 0.25 * k, 0.1);
  }

  private bass(t: number, hz: number, dur: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = hz;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.Q.value = 6;
    f.frequency.setValueAtTime(900, t);
    f.frequency.exponentialRampToValueAtTime(160, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.32, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(f).connect(g).connect(this.duck!);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private arp(t: number, hz: number, sixteenth: number, open: boolean) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = 'square';
    o.frequency.value = hz;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = open ? 4200 : 2200;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.07, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + sixteenth * 1.6);
    o.connect(f).connect(g);
    g.connect(this.duck!);
    g.connect(this.delay!);
    this.delay!.delayTime.setValueAtTime(sixteenth * 3, t);
    o.start(t);
    o.stop(t + sixteenth * 1.7);
  }

  private pad(t: number, freqs: number[], dur: number) {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.05, t + dur * 0.3);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 1400;
    f.connect(g).connect(this.duck!);
    for (const hz of freqs.slice(0, 3)) {
      for (const det of [-7, 7]) {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = hz;
        o.detune.value = det;
        o.connect(f);
        o.start(t);
        o.stop(t + dur + 0.05);
      }
    }
  }
}

export const music = new Music();

/** Arranca con el primer toque del usuario (si la música está activada). */
export function bootMusic() {
  const go = () => {
    music.start();
    window.removeEventListener('pointerdown', go);
    window.removeEventListener('keydown', go);
  };
  window.addEventListener('pointerdown', go);
  window.addEventListener('keydown', go);
}
