import type { GameEvent } from '../engine/types';
import type { WeaponId } from '../data/weapons';

/**
 * Zero-asset Procedural Web Audio SFX engine (singleton `soundEngine` / `sfx`).
 *
 * Android WebView safe:
 * - Lazily creates `window.AudioContext || window.webkitAudioContext` on the
 *   first pointerdown / touchstart / keydown gesture and resumes it there.
 * - Suspends on `visibilitychange` (hidden) and resumes on foreground.
 * - Routes every voice through a shared DynamicsCompressorNode so stacked hits
 *   never clip mobile speakers.
 * - Caps concurrent synth voices (MAX_SYNTH_VOICES) and reuses pre-generated
 *   white-noise / transient-snap buffers to avoid GC spikes in rapid combos.
 * - Every public entry point fails silently: audio can never break combat or UI.
 * - Mute + volumes persist in localStorage via `audioSettings`.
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

/** Shared SFX master bus settings. */
export const SFX_MASTER = {
  trim: 0.9,
  compressorThreshold: -18,
  compressorKnee: 20,
  compressorRatio: 8,
  compressorAttack: 0.003,
  compressorRelease: 0.2,
} as const;

/** Maximum concurrent oscillator / buffer-source voices across all cues. */
export const MAX_SYNTH_VOICES = 6;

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

/** Weapons that add a high-Q metallic ring on contact. */
const BLADED_WEAPONS = new Set<WeaponId>(['katana', 'takoba', 'karambit', 'urumi', 'pudao']);
/** Hero styles that read as kicks for the sharper 900Hz mid-snap. */
const KICK_STYLES = new Set([
  'taekwondo',
  'kickboxing',
  'savate',
  'ditangquan',
  'kalaripayattu',
  'karate',
  'muaythai',
  'lethwei',
  'jeetkunedo',
]);

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private snapBuffer: AudioBuffer | null = null;
  /** Scheduled voice end times for the MAX_SYNTH_VOICES cap. */
  private voiceEnds = new Map<AudioScheduledSourceNode, number>();
  private unlocked = false;
  private suspendedForVisibility = false;
  private listenersBound = false;
  private visibilityBound = false;

  constructor() {
    audioSettings.subscribe(() => this.applyVolume());
  }

  /** Attach one-time gesture + visibility listeners. Safe to call more than once. */
  installUnlockListeners(): void {
    if (typeof window === 'undefined') return;
    this.installVisibilityListeners();
    if (this.listenersBound) return;
    this.listenersBound = true;
    const unlock = () => {
      void this.unlock();
    };
    window.addEventListener('pointerdown', unlock, { capture: true, passive: true });
    window.addEventListener('touchstart', unlock, { capture: true, passive: true });
    window.addEventListener('keydown', unlock, { capture: true });
  }

  /** Suspend the AudioContext in the background and resume on foreground. */
  private installVisibilityListeners(): void {
    if (this.visibilityBound || typeof document === 'undefined') return;
    this.visibilityBound = true;
    document.addEventListener('visibilitychange', () => {
      const hidden = document.visibilityState === 'hidden';
      this.setSuspended(hidden);
      if (!hidden && this.unlocked && this.ctx?.state === 'suspended') {
        this.suspendedForVisibility = false;
        void this.ctx.resume().catch(() => {});
      }
    });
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
        // Shared compressor prevents speaker clipping when combo voices stack.
        this.compressor = this.ctx.createDynamicsCompressor();
        this.compressor.threshold.value = SFX_MASTER.compressorThreshold;
        this.compressor.knee.value = SFX_MASTER.compressorKnee;
        this.compressor.ratio.value = SFX_MASTER.compressorRatio;
        this.compressor.attack.value = SFX_MASTER.compressorAttack;
        this.compressor.release.value = SFX_MASTER.compressorRelease;
        this.master.connect(this.compressor);
        this.compressor.connect(this.ctx.destination);
        this.buildNoise();
      }
      if (this.ctx.state === 'suspended') {
        const hidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';
        if (hidden) return false;
        this.suspendedForVisibility = false;
        await this.ctx.resume();
      }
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
        this.voiceEnds.clear();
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

  /** Master gain = sfxVolume * 0.9 trim, muted = 0, feeding the compressor bus. */
  private masterGainValue(): number {
    return this.effectiveSfxVolume() * SFX_MASTER.trim;
  }

  private applyVolume(): void {
    if (!this.master || !this.ctx) return;
    try {
      this.master.gain.setTargetAtTime(this.masterGainValue(), this.ctx.currentTime, 0.02);
    } catch {
      try {
        this.master.gain.value = this.masterGainValue();
      } catch {
        // Ignore closed-context errors.
      }
    }
  }

  /** Pre-generate reusable noise buffers once per AudioContext. */
  private buildNoise(): void {
    if (!this.ctx) return;
    const rate = Math.min(44100, this.ctx.sampleRate);
    const white = this.ctx.createBuffer(1, rate, rate);
    const w = white.getChannelData(0);
    for (let i = 0; i < w.length; i += 1) w[i] = Math.random() * 2 - 1;
    this.noiseBuffer = white;

    const snapLen = Math.max(1, Math.floor(rate * 0.25));
    const snap = this.ctx.createBuffer(1, snapLen, rate);
    const s = snap.getChannelData(0);
    let prev = 0;
    for (let i = 0; i < s.length; i += 1) {
      const n = Math.random() * 2 - 1;
      s[i] = (n - prev * 0.75) * 0.5;
      prev = n;
    }
    this.snapBuffer = snap;
  }

  private canPlay(): boolean {
    return (
      this.ctx !== null &&
      this.master !== null &&
      this.compressor !== null &&
      this.unlocked &&
      !this.suspendedForVisibility &&
      this.ctx.state === 'running'
    );
  }

  /** Prune finished scheduled voices and report whether a slot is free. */
  private hasVoiceCapacity(): boolean {
    if (!this.ctx) return false;
    const now = this.ctx.currentTime;
    for (const [node, end] of this.voiceEnds) {
      if (end <= now + 0.001) this.voiceEnds.delete(node);
    }
    return this.voiceEnds.size < MAX_SYNTH_VOICES;
  }

  private trackVoice(node: AudioScheduledSourceNode, stopAt: number): void {
    this.voiceEnds.set(node, stopAt);
    node.onended = () => {
      this.voiceEnds.delete(node);
    };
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
    if (!this.ctx || !this.hasVoiceCapacity()) return;
    const g = this.envGain(peak, attack, decay, start);
    if (!g) return;
    const osc = this.ctx.createOscillator();
    const t0 = this.ctx.currentTime + start;
    const a = Math.max(0.001, attack);
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(1, f0), t0);
    if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t0 + a + decay);
    osc.connect(g);
    const stopAt = t0 + a + decay + 0.04;
    this.trackVoice(osc, stopAt);
    osc.start(t0);
    osc.stop(stopAt);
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
    if (!this.ctx || !this.noiseBuffer || !this.hasVoiceCapacity()) return;
    const g = this.envGain(peak, attack, decay, start);
    if (!g) return;
    const src = this.ctx.createBufferSource();
    src.buffer =
      filterType === 'highpass' && f0 >= 1500 && this.snapBuffer ? this.snapBuffer : this.noiseBuffer;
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
    const stopAt = t0 + a + decay + 0.04;
    this.trackVoice(src, stopAt);
    src.start(t0, Math.random() * 0.35);
    src.stop(stopAt);
  }

  // -------------------------------------------------------------- sounds

  /** Strike whoosh: 300Hz -> 1150Hz bandpass sweep over ~0.09s, scaled by velocity. */
  strikeWhoosh(speed = 0.6, heavy = false): void {
    if (!this.canPlay()) return;
    const s = clamp01(speed);
    const pitch = this.pitchVar() * (0.94 + 0.14 * s);
    const peak = (heavy ? 0.3 : 0.24) * (0.75 + 0.35 * s);
    this.noiseBurst(peak, 0.012, 0.08, 'bandpass', 300 * pitch, 1150 * pitch, 1.15);
  }

  /**
   * Hit impact: sub-bass sine drop + high-pass transient snap + style resonance
   * (900Hz kick snap / 450Hz boxing thud) + optional metallic ring for blades.
   * Heavy attacks and Challenge Master strikes deepen the sub and boost punch.
   */
  impact(
    opts: {
      heavy?: boolean;
      master?: boolean;
      crit?: boolean;
      kick?: boolean;
      weapon?: WeaponId | null;
    } = {},
  ): void {
    if (!this.canPlay()) return;
    const p = this.pitchVar();
    const deep = Boolean(opts.heavy || opts.master);
    const subFrom = (deep ? 110 : 140) * p;
    const subTo = (deep ? 32 : 42) * p;
    this.tone('sine', subFrom, subTo, deep ? 0.78 : 0.56, 0.003, deep ? 0.12 : 0.085);

    const snapPeak = (deep ? 0.46 : 0.3) * (opts.crit ? 1.12 : 1);
    this.noiseBurst(snapPeak, 0.0015, deep ? 0.055 : 0.038, 'highpass', 2200 * p, 4200 * p, 0.9);

    const kick = Boolean(opts.kick);
    this.noiseBurst(
      deep ? 0.34 : 0.27,
      0.002,
      kick ? 0.055 : 0.085,
      'bandpass',
      (kick ? 900 : 450) * p,
      (kick ? 760 : 340) * p,
      kick ? 2.2 : 1.2,
    );

    if (opts.weapon && BLADED_WEAPONS.has(opts.weapon)) {
      // High-Q metallic ring: 1850Hz + 2780Hz, decaying over 0.14s.
      this.tone('sine', 1850 * p, 1830 * p, 0.16, 0.002, 0.14, 0.01);
      this.tone('sine', 2780 * p, 2750 * p, 0.1, 0.002, 0.14, 0.014);
    }
  }

  /** Legacy unarmed wrapper. */
  punch(kick = false): void {
    try {
      this.impact({ kick });
    } catch {
      // Ignore audio failures.
    }
  }

  /** Legacy bladed-weapon wrapper. */
  bladeSlice(): void {
    try {
      this.impact({ weapon: 'katana' });
    } catch {
      // Ignore audio failures.
    }
  }

  /** Legacy wooden-weapon wrapper. */
  woodCrack(): void {
    try {
      this.impact({ weapon: 'bo' });
    } catch {
      // Ignore audio failures.
    }
  }

  /** Dull metallic clank when a hit bounces off a Riot Shielder's guard. */
  shieldClank(): void {
    if (!this.canPlay()) return;
    const p = this.pitchVar();
    this.noiseBurst(0.2, 0.003, 0.06, 'bandpass', 1800 * p, 1100 * p, 3);
    this.tone('triangle', 520 * p, 470 * p, 0.24, 0.003, 0.16);
  }

  /** Resonant shatter crunch when a hit pierces or breaks armor. */
  armorBreak(): void {
    if (!this.canPlay()) return;
    const p = this.pitchVar();
    this.noiseBurst(0.5, 0.004, 0.24, 'lowpass', 2400 * p, 300 * p, 0.9);
    this.noiseBurst(0.26, 0.003, 0.07, 'highpass', 1600 * p, 2600 * p, 0.7);
    this.tone('sine', 110 * p, 42 * p, 0.55, 0.005, 0.26);
  }

  /** Parry: sharp steel deflection ring. */
  parry(): void {
    if (!this.canPlay()) return;
    const p = this.pitchVar();
    this.noiseBurst(0.24, 0.002, 0.05, 'highpass', 3000 * p, 5000 * p, 0.8);
    this.tone('sine', 2640 * p, 2600 * p, 0.26, 0.002, 0.4);
    this.tone('sine', 3960 * p, 3900 * p, 0.14, 0.002, 0.32);
  }

  /** PERFECT COUNTER: crisp dual-tone chime + heavy bass impact. */
  perfectCounter(): void {
    if (!this.canPlay()) return;
    const p = this.pitchVar();
    this.tone('sine', 110, 35, 0.86, 0.005, 0.48);
    this.tone('triangle', 220, 70, 0.26, 0.005, 0.3, 0.004);
    this.tone('triangle', 1568 * p, 1568 * p, 0.24, 0.003, 0.4, 0.012);
    this.tone('sine', 2349 * p, 2349 * p, 0.2, 0.003, 0.46, 0.036);
    this.noiseBurst(0.28, 0.0015, 0.05, 'highpass', 3000 * p, 5200 * p, 0.8);
  }

  /** Tactile UI click for exponential level-up buttons. */
  click(): void {
    try {
      if (!this.canPlay()) return;
      const p = this.pitchVar();
      this.tone('triangle', 560 * p, 430 * p, 0.22, 0.002, 0.035);
      this.noiseBurst(0.12, 0.001, 0.025, 'highpass', 2400 * p, 2400 * p, 0.7);
    } catch {
      // Ignore audio failures.
    }
  }

  /** Short ascending harmonic triad on wave clear or Challenge Master victory. */
  victoryChime(kind: 'wave' | 'master' = 'wave'): void {
    if (!this.canPlay()) return;
    const notes = kind === 'master' ? [659.25, 830.61, 987.77] : [523.25, 659.25, 783.99];
    notes.forEach((freq, i) => {
      const start = i * 0.07;
      this.tone('triangle', freq, freq, 0.24, 0.005, 0.3, start);
      this.tone('sine', freq * 2, freq * 2, 0.08, 0.005, 0.24, start);
    });
  }

  /** Rising pentatonic chime for a Belt Rank-up (C5 D5 E5 G5 A5 -> D6). */
  beltChime(): void {
    if (!this.canPlay()) return;
    const notes = [523.25, 587.33, 659.25, 783.99, 880.0];
    notes.forEach((freq, i) => {
      const start = i * 0.085;
      this.tone('triangle', freq, freq, 0.24, 0.006, 0.3, start);
    });
    this.tone('sine', 1174.66, 1174.66, 0.18, 0.01, 0.5, notes.length * 0.085);
  }

  /** Bright ascending chime for a Daily Quest completion or an Achievement tier unlock. */
  progressionChime(): void {
    if (!this.canPlay()) return;
    const p = this.pitchVar();
    const notes = [659.25, 830.61, 987.77, 1318.51]; // E5 G#5 B5 E6
    notes.forEach((freq, i) => {
      const start = i * 0.07;
      this.tone('triangle', freq * p, freq * p, 0.2, 0.004, 0.28, start);
    });
    this.tone('sine', 2637.02 * p, 2637.02 * p, 0.1, 0.008, 0.45, notes.length * 0.07);
  }

  /** Alert horn when a 10-wave Stage Boss appears. */
  bossHorn(): void {
    if (!this.canPlay()) return;
    this.tone('sawtooth', 146.83, 146.83, 0.32, 0.05, 0.4, 0);
    this.tone('sawtooth', 174.61, 174.61, 0.32, 0.05, 0.45, 0.34);
    this.tone('sawtooth', 110, 110, 0.36, 0.06, 0.8, 0.72);
    this.noiseBurst(0.16, 0.05, 0.5, 'lowpass', 500, 180, 0.7, 0.72);
  }

  // ------------------------------------------------------- event routing

  /** Route a gameplay event from the engine to a procedural sound. Never throws. */
  play(event: GameEvent): void {
    if (!this.unlocked) return;
    try {
      switch (event.type) {
        case 'whoosh':
          this.strikeWhoosh(event.speed, event.heavy);
          break;
        case 'hit':
          this.impact({
            heavy: event.heavy,
            master: event.master,
            crit: event.crit,
            kick: event.kick ?? KICK_STYLES.has(event.style),
            weapon: event.weapon,
          });
          break;
        case 'enemyHit':
          this.impact({ heavy: event.heavy, master: event.master, kick: event.kick, weapon: null });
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
        case 'victory':
          this.victoryChime(event.kind);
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
    } catch {
      // Fail silently: audio errors must never reach combat logic.
    }
  }
}

/** Single procedural sound engine shared by the app. */
export const soundEngine = new SoundEngine();
/** Existing app-wide SFX alias (same singleton). */
export const sfx = soundEngine;
