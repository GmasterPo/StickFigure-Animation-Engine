import type { GameEvent } from '../engine/types';
import type { WeaponId } from '../data/weapons';

/**
 * Procedural Web Audio SFX engine (zero dependencies) + persisted audio settings.
 *
 * The AudioContext is created lazily on the first user tap/key (mobile browser
 * and Android WebView autoplay policy). Every hit sound applies a small random
 * pitch variation (±8%). The engine never imports this file; gameplay events
 * arrive through `sfx.play(event)` via `GameEngine.onGameEvent()`.
 */

export interface AudioSettingsState {
  /** 0..1 */
  sfxVolume: number;
  /** 0..1 */
  musicVolume: number;
  /** Mutes both SFX and music. */
  muted: boolean;
}

/** localStorage key for the persisted audio settings. */
export const AUDIO_SETTINGS_KEY = 'shadow-stick.audio.v1';
/** Previous audio settings key (Stick Idle era); migrated once on first load. */
const LEGACY_AUDIO_SETTINGS_KEY = 'stick-idle-clicker.audio.v1';

const DEFAULT_SETTINGS: AudioSettingsState = { sfxVolume: 0.7, musicVolume: 0.5, muted: false };

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

class AudioSettings {
  private state: AudioSettingsState = { ...DEFAULT_SETTINGS };
  private listeners = new Set<() => void>();

  constructor() {
    try {
      if (typeof localStorage === 'undefined') return;
      let raw = localStorage.getItem(AUDIO_SETTINGS_KEY);
      if (raw === null) {
        const legacyRaw = localStorage.getItem(LEGACY_AUDIO_SETTINGS_KEY);
        if (legacyRaw !== null) {
          raw = legacyRaw;
          localStorage.setItem(AUDIO_SETTINGS_KEY, legacyRaw);
          localStorage.removeItem(LEGACY_AUDIO_SETTINGS_KEY);
        }
      }
      if (raw) {
        const data = JSON.parse(raw) as Partial<AudioSettingsState> | null;
        if (data && typeof data === 'object') {
          this.state = {
            sfxVolume: clamp01(Number(data.sfxVolume ?? DEFAULT_SETTINGS.sfxVolume)),
            musicVolume: clamp01(Number(data.musicVolume ?? DEFAULT_SETTINGS.musicVolume)),
            muted: data.muted === true,
          };
        }
      }
    } catch {
      this.state = { ...DEFAULT_SETTINGS };
    }
  }

  private persist(): void {
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(AUDIO_SETTINGS_KEY, JSON.stringify(this.state));
    } catch {
      // Storage can be blocked or full; audio settings then live for this session only.
    }
  }

  private set(patch: Partial<AudioSettingsState>): void {
    this.state = { ...this.state, ...patch };
    this.persist();
    for (const listener of [...this.listeners]) listener();
  }

  /** Stable snapshot for React's useSyncExternalStore. */
  getState = (): AudioSettingsState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  setSfxVolume(value: number): void {
    this.set({ sfxVolume: clamp01(value) });
  }

  setMusicVolume(value: number): void {
    this.set({ musicVolume: clamp01(value) });
  }

  setMuted(muted: boolean): void {
    this.set({ muted });
  }

  toggleMuted(): void {
    this.set({ muted: !this.state.muted });
  }
}

/** Persisted SFX / Music volumes and the shared mute flag. */
export const audioSettings = new AudioSettings();

/** Weapons with a metallic blade slice. */
const BLADED_WEAPONS = new Set<WeaponId>(['katana', 'takoba', 'karambit', 'urumi']);
/** Weapons with a heavy wooden crack. */
const WOOD_WEAPONS = new Set<WeaponId>(['bo', 'pudao']);
/** Unarmed styles that read as kicks (heavier whoosh) instead of punches. */
const KICK_STYLES = new Set(['taekwondo', 'kickboxing', 'savate', 'ditangquan', 'kalaripayattu', 'karate']);

class SfxEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private unlocked = false;
  private suspendedForVisibility = false;
  private listenersBound = false;

  constructor() {
    audioSettings.subscribe(() => this.applyVolume());
  }

  /** Attach one-time global gesture listeners: the first tap or key creates the AudioContext. */
  installUnlockListeners(): void {
    if (this.listenersBound || typeof window === 'undefined') return;
    this.listenersBound = true;
    const unlock = () => {
      void this.unlock();
    };
    window.addEventListener('pointerdown', unlock, { capture: true, passive: true });
    window.addEventListener('touchstart', unlock, { capture: true, passive: true });
    window.addEventListener('keydown', unlock, { capture: true });
  }

  isUnlocked(): boolean {
    return this.unlocked;
  }

  /** Create (or resume) the AudioContext. Call from a user gesture handler. */
  async unlock(): Promise<boolean> {
    try {
      if (!this.ctx) {
        const Ctor =
          window.AudioContext ??
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) return false;
        this.ctx = new Ctor();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.masterGainValue();
        this.master.connect(this.ctx.destination);
        this.buildNoise();
      }
      if (this.ctx.state === 'suspended' && !this.suspendedForVisibility) await this.ctx.resume();
      this.unlocked = true;
      this.applyVolume();
      return true;
    } catch {
      return false;
    }
  }

  /** Pause all SFX while the app is in the background; resume when it returns. */
  setSuspended(hidden: boolean): void {
    this.suspendedForVisibility = hidden;
    const ctx = this.ctx;
    if (!ctx) return;
    try {
      if (hidden) {
        if (ctx.state === 'running') void ctx.suspend().catch(() => {});
      } else if (ctx.state === 'suspended' && this.unlocked) {
        void ctx.resume().catch(() => {});
      }
    } catch {
      // Ignore suspend/resume errors from strict WebViews.
    }
  }

  // ------------------------------------------------------------ synth core

  private effectiveSfxVolume(): number {
    const s = audioSettings.getState();
    return s.muted ? 0 : clamp01(s.sfxVolume);
  }

  private masterGainValue(): number {
    return this.effectiveSfxVolume() * 0.9;
  }

  private applyVolume(): void {
    if (!this.master || !this.ctx) return;
    try {
      this.master.gain.setTargetAtTime(this.masterGainValue(), this.ctx.currentTime, 0.02);
    } catch {
      this.master.gain.value = this.masterGainValue();
    }
  }

  private buildNoise(): void {
    if (!this.ctx) return;
    const rate = Math.min(44100, this.ctx.sampleRate);
    const buffer = this.ctx.createBuffer(1, rate, rate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buffer;
  }

  private canPlay(): boolean {
    return this.ctx !== null && this.master !== null && this.unlocked && !this.suspendedForVisibility && this.ctx.state === 'running';
  }

  /** Subtle per-hit pitch variation: ±8%. */
  private pitchVar(): number {
    return 1 + (Math.random() * 2 - 1) * 0.08;
  }

  /** Percussive attack/decay envelope routed to the SFX master bus. */
  private envGain(peak: number, attack: number, decay: number, start: number): GainNode | null {
    if (!this.ctx || !this.master) return null;
    const g = this.ctx.createGain();
    const t0 = this.ctx.currentTime + start;
    const p = Math.max(0.0002, peak);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(p, t0 + Math.max(0.001, attack));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + Math.max(0.001, attack) + Math.max(0.01, decay));
    g.connect(this.master);
    return g;
  }

  private tone(
    type: OscillatorType,
    f0: number,
    f1: number,
    peak: number,
    attack: number,
    decay: number,
    start = 0,
  ): void {
    if (!this.ctx) return;
    const g = this.envGain(peak, attack, decay, start);
    if (!g) return;
    const osc = this.ctx.createOscillator();
    const t0 = this.ctx.currentTime + start;
    const a = Math.max(0.001, attack);
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(1, f0), t0);
    if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t0 + a + decay);
    osc.connect(g);
    osc.start(t0);
    osc.stop(t0 + a + decay + 0.05);
  }

  private noiseBurst(
    peak: number,
    attack: number,
    decay: number,
    filterType: BiquadFilterType,
    f0: number,
    f1: number,
    q = 1,
    start = 0,
  ): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const g = this.envGain(peak, attack, decay, start);
    if (!g) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.value = q;
    const t0 = this.ctx.currentTime + start;
    const a = Math.max(0.001, attack);
    filter.frequency.setValueAtTime(Math.max(20, f0), t0);
    if (f1 !== f0) filter.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + a + decay);
    src.connect(filter);
    filter.connect(g);
    src.start(t0);
    src.stop(t0 + a + decay + 0.05);
  }

  // -------------------------------------------------------------- sounds

  /** Unarmed punch / kick: crisp noise-burst whoosh + low sine thump (90Hz -> 30Hz). */
  punch(kick = false): void {
    if (!this.canPlay()) return;
    const p = this.pitchVar();
    // Crisp whoosh through a band-pass noise burst.
    this.noiseBurst(0.34, 0.006, kick ? 0.13 : 0.085, 'bandpass', (kick ? 900 : 1600) * p, (kick ? 380 : 600) * p, 0.9);
    // Low-end thump: 90Hz -> 30Hz.
    this.tone('sine', 90 * p, 30 * p, 0.52, 0.005, 0.17);
    if (kick) this.tone('triangle', 130 * p, 45 * p, 0.2, 0.005, 0.12);
  }

  /** Bladed weapon (Katana, Takoba, Karambit, Urumi): high-frequency metallic slice 2200–3600 Hz. */
  bladeSlice(): void {
    if (!this.canPlay()) return;
    const p = this.pitchVar();
    const lo = 2200 * p;
    const hi = 3600 * p;
    this.noiseBurst(0.28, 0.004, 0.11, 'bandpass', lo, hi, 2.2);
    this.tone('sawtooth', hi, lo * 0.9, 0.1, 0.004, 0.12);
    this.tone('sine', hi * 1.02, hi * 0.98, 0.13, 0.004, 0.2);
    this.tone('sine', lo * 1.41, lo * 1.39, 0.07, 0.004, 0.16);
  }

  /** Heavy wood weapon (Bo Staff, Pudao): heavy wood crack. */
  woodCrack(): void {
    if (!this.canPlay()) return;
    const p = this.pitchVar();
    this.noiseBurst(0.42, 0.003, 0.07, 'bandpass', 820 * p, 520 * p, 1.4);
    this.noiseBurst(0.24, 0.002, 0.16, 'lowpass', 700 * p, 250 * p, 0.8);
    this.tone('triangle', 150 * p, 58 * p, 0.46, 0.004, 0.16);
    this.tone('square', 320 * p, 140 * p, 0.08, 0.003, 0.05);
  }

  /** Dull metallic clank when a hit bounces off a Riot Shielder's guard. */
  shieldClank(): void {
    if (!this.canPlay()) return;
    const p = this.pitchVar();
    this.noiseBurst(0.2, 0.003, 0.06, 'bandpass', 1800 * p, 1100 * p, 3);
    this.tone('triangle', 520 * p, 470 * p, 0.24, 0.003, 0.16);
    this.tone('square', 790 * p, 760 * p, 0.09, 0.003, 0.12);
    this.tone('sine', 1040 * p, 990 * p, 0.08, 0.003, 0.1);
  }

  /** Resonant shatter crunch when a hit pierces or breaks armor. */
  armorBreak(): void {
    if (!this.canPlay()) return;
    const p = this.pitchVar();
    this.noiseBurst(0.5, 0.004, 0.3, 'lowpass', 2400 * p, 300 * p, 0.9);
    this.noiseBurst(0.26, 0.003, 0.07, 'highpass', 1600 * p, 2600 * p, 0.7);
    this.tone('sine', 110 * p, 42 * p, 0.55, 0.005, 0.3);
    this.tone('triangle', 460 * p, 300 * p, 0.17, 0.004, 0.22);
    this.tone('square', 920 * p, 610 * p, 0.08, 0.004, 0.14, 0.01);
  }

  /** Parry: sharp steel deflection ring. */
  parry(): void {
    if (!this.canPlay()) return;
    const p = this.pitchVar();
    this.noiseBurst(0.24, 0.002, 0.05, 'highpass', 3000 * p, 5000 * p, 0.8);
    this.tone('sine', 2640 * p, 2600 * p, 0.26, 0.002, 0.42);
    this.tone('sine', 3960 * p, 3900 * p, 0.14, 0.002, 0.34);
    this.tone('triangle', 1320 * p, 1290 * p, 0.12, 0.002, 0.3);
  }

  /** PERFECT COUNTER: steel deflection ring + dramatic sub-bass impact chime. */
  perfectCounter(): void {
    if (!this.canPlay()) return;
    const p = this.pitchVar();
    // Steel deflection ring.
    this.tone('sine', 2700 * p, 2650 * p, 0.24, 0.002, 0.5);
    this.tone('sine', 4050 * p, 3980 * p, 0.12, 0.002, 0.4);
    this.noiseBurst(0.25, 0.002, 0.09, 'highpass', 3200 * p, 5200 * p, 0.8);
    // Dramatic sub-bass impact: 110Hz -> 35Hz.
    this.tone('sine', 110, 35, 0.85, 0.008, 0.6, 0.02);
    this.tone('triangle', 220, 70, 0.3, 0.008, 0.4, 0.02);
    // Bright chime layers (G6 / D7 / G7).
    this.tone('triangle', 1568 * p, 1568 * p, 0.26, 0.004, 0.7, 0.03);
    this.tone('sine', 2349 * p, 2349 * p, 0.2, 0.004, 0.65, 0.05);
    this.tone('sine', 3136 * p, 3136 * p, 0.1, 0.004, 0.5, 0.07);
    this.noiseBurst(0.18, 0.004, 0.35, 'bandpass', 6000, 2500, 2, 0.02);
  }

  /** Tactile UI click for exponential level-up buttons. */
  click(): void {
    if (!this.canPlay()) return;
    const p = this.pitchVar();
    this.tone('triangle', 560 * p, 430 * p, 0.22, 0.002, 0.035);
    this.noiseBurst(0.12, 0.001, 0.025, 'highpass', 2400 * p, 2400 * p, 0.7);
  }

  /** Rising pentatonic chime for a Belt Rank-up (C5 D5 E5 G5 A5 -> D6). */
  beltChime(): void {
    if (!this.canPlay()) return;
    const notes = [523.25, 587.33, 659.25, 783.99, 880.0];
    notes.forEach((freq, i) => {
      const start = i * 0.085;
      this.tone('triangle', freq, freq, 0.24, 0.006, 0.32, start);
      this.tone('sine', freq * 2, freq * 2, 0.09, 0.006, 0.26, start);
    });
    this.tone('sine', 1174.66, 1174.66, 0.18, 0.01, 0.6, notes.length * 0.085);
  }

  /** Bright ascending chime for a Daily Quest completion or an Achievement tier unlock. */
  progressionChime(): void {
    if (!this.canPlay()) return;
    const p = this.pitchVar();
    const notes = [659.25, 830.61, 987.77, 1318.51]; // E5 G#5 B5 E6
    notes.forEach((freq, i) => {
      const start = i * 0.07;
      this.tone('triangle', freq * p, freq * p, 0.2, 0.004, 0.3, start);
      this.tone('sine', freq * 2 * p, freq * 2 * p, 0.07, 0.004, 0.24, start);
    });
    const tail = notes.length * 0.07;
    this.tone('sine', 2637.02 * p, 2637.02 * p, 0.1, 0.008, 0.55, tail);
    this.noiseBurst(0.06, 0.004, 0.3, 'bandpass', 5200, 2800, 2, tail);
  }

  /** Alert horn when a 10-wave Stage Boss appears. */
  bossHorn(): void {
    if (!this.canPlay() || !this.ctx || !this.master) return;
    const playHorn = (freq: number, start: number, dur: number, peak: number): void => {
      const g = this.envGain(peak, 0.05, dur, start);
      if (!g || !this.ctx) return;
      const t0 = this.ctx.currentTime + start;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 900;
      lp.Q.value = 0.7;
      lp.connect(g);
      // Sawtooth body + square octave below, both with a small vibrato.
      for (const [type, mult, level] of [
        ['sawtooth', 1, 0.75],
        ['square', 0.5, 0.35],
      ] as const) {
        const osc = this.ctx.createOscillator();
        osc.type = type;
        osc.frequency.setValueAtTime(freq * mult, t0);
        const voiceGain = this.ctx.createGain();
        voiceGain.gain.value = level;
        const lfo = this.ctx.createOscillator();
        const lfoGain = this.ctx.createGain();
        lfo.frequency.value = 6;
        lfoGain.gain.value = freq * mult * 0.012;
        lfo.connect(lfoGain);
        lfoGain.connect(osc.frequency);
        osc.connect(voiceGain);
        voiceGain.connect(lp);
        osc.start(t0);
        osc.stop(t0 + dur + 0.12);
        lfo.start(t0);
        lfo.stop(t0 + dur + 0.12);
      }
    };
    playHorn(146.83, 0, 0.42, 0.34); // D3
    playHorn(174.61, 0.34, 0.5, 0.34); // F3
    playHorn(110.0, 0.72, 0.85, 0.4); // A2 low
    this.noiseBurst(0.16, 0.05, 0.5, 'lowpass', 500, 180, 0.7, 0.72);
  }

  // ------------------------------------------------------- event routing

  /** Route a gameplay event from the engine to a procedural sound. */
  play(event: GameEvent): void {
    if (!this.unlocked) return;
    switch (event.type) {
      case 'hit':
        if (BLADED_WEAPONS.has(event.weapon)) this.bladeSlice();
        else if (WOOD_WEAPONS.has(event.weapon)) this.woodCrack();
        else this.punch(KICK_STYLES.has(event.style));
        break;
      case 'shieldBlock':
        this.shieldClank();
        break;
      case 'armorBreak':
        this.armorBreak();
        break;
      case 'parry':
        this.parry();
        break;
      case 'perfectCounter':
        this.perfectCounter();
        break;
      case 'beltUp':
        this.beltChime();
        break;
      case 'bossAppear':
        this.bossHorn();
        break;
      case 'bossEnd':
        break;
      case 'progression':
        this.progressionChime();
        break;
    }
  }
}

/** Single SFX engine shared by the app. */
export const sfx = new SfxEngine();
