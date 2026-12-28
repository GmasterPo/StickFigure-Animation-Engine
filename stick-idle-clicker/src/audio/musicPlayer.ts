import { audioSettings, sfx } from './sfx';

/**
 * Manifest-driven indie music player.
 *
 * - Fetches ./music/tracks.json at startup (see public/music/tracks.json).
 * - Preloads and smoothly crossfades tracks with two HTML5 <audio> elements.
 * - Cycles tracks automatically; switches to 'boss' tracks during 10-wave
 *   Stage Boss fights when any boss tracks are defined.
 * - Missing or empty playlists never throw: the game keeps running silently.
 * - Pauses/resumes with visibilitychange / pagehide so sound stops when the
 *   app is minimised (mobile browsers and the Capacitor Android WebView).
 */

export type MusicIntensity = 'normal' | 'boss';

export interface MusicTrack {
  id: string;
  title: string;
  artist: string;
  /** Path relative to public/music/ (subfolders allowed), or an absolute URL. */
  file: string;
  intensity: MusicIntensity;
  /** Optional artist credit link shown on the Now Playing strip. */
  artistLink?: string;
}

export interface MusicState {
  /** True once the manifest fetch finished (successfully or not). */
  ready: boolean;
  tracks: MusicTrack[];
  nowPlaying: MusicTrack | null;
  intensity: MusicIntensity;
  playing: boolean;
  /** True after the first user gesture unlocked audio. */
  unlocked: boolean;
  /** True when tracks exist in the manifest but none could be loaded. */
  unavailable: boolean;
  muted: boolean;
  sfxVolume: number;
  musicVolume: number;
}

const MANIFEST_URL = './music/tracks.json';
const CROSSFADE_MS = 1200;
const SKIP_FADE_MS = 250;

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

/** Parse the manifest. Keys that start with "_" are comments and are ignored. */
export function parseMusicManifest(data: unknown): MusicTrack[] {
  const list: unknown[] = Array.isArray(data)
    ? data
    : data && typeof data === 'object' && Array.isArray((data as { tracks?: unknown }).tracks)
      ? ((data as { tracks: unknown[] }).tracks)
      : [];
  const tracks: MusicTrack[] = [];
  const seen = new Set<string>();
  for (const raw of list) {
    if (!raw || typeof raw !== 'object') continue;
    const entry = raw as Record<string, unknown>;
    const id = typeof entry.id === 'string' ? entry.id.trim() : '';
    const title = typeof entry.title === 'string' ? entry.title.trim() : '';
    const artist = typeof entry.artist === 'string' ? entry.artist.trim() : '';
    const file = typeof entry.file === 'string' ? entry.file.trim() : '';
    if (!id || !title || !artist || !file || seen.has(id)) continue;
    seen.add(id);
    const track: MusicTrack = { id, title, artist, file, intensity: entry.intensity === 'boss' ? 'boss' : 'normal' };
    if (typeof entry.artistLink === 'string' && entry.artistLink.trim()) track.artistLink = entry.artistLink.trim();
    tracks.push(track);
  }
  return tracks;
}

function resolveTrackUrl(file: string): string {
  try {
    if (/^(https?:|data:|blob:)/i.test(file)) return file;
    if (file.startsWith('/') || file.startsWith('./') || file.startsWith('../')) {
      return new URL(file, document.baseURI).href;
    }
    // Plain paths are relative to public/music/.
    return new URL(`music/${file}`, document.baseURI).href;
  } catch {
    return `./music/${file}`;
  }
}

interface ActiveSlot {
  el: HTMLAudioElement;
  track: MusicTrack;
}

export class MusicPlayer {
  private tracks: MusicTrack[] = [];
  private ready = false;
  private unlocked = false;
  private intensity: MusicIntensity = 'normal';
  private unavailable = false;
  private playing = false;
  private pausedByVisibility = false;
  private active: ActiveSlot | null = null;
  private fadingOut: HTMLAudioElement | null = null;
  private fadeInTimer: ReturnType<typeof setInterval> | null = null;
  private fadeOutTimer: ReturnType<typeof setInterval> | null = null;
  private normalIndex = 0;
  private bossIndex = 0;
  private lastNormalTrack: MusicTrack | null = null;
  private failedIds = new Set<string>();
  private initialized = false;
  private visibilityBound = false;
  private unlockBound = false;
  private snapshot: MusicState = this.buildSnapshot();
  private listeners = new Set<() => void>();

  constructor() {
    audioSettings.subscribe(() => {
      this.applySettings();
      this.emit();
    });
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /** Stable snapshot for React's useSyncExternalStore. */
  getState = (): MusicState => this.snapshot;

  private buildSnapshot(): MusicState {
    const settings = audioSettings.getState();
    return {
      ready: this.ready,
      tracks: this.tracks,
      nowPlaying: this.active ? this.active.track : null,
      intensity: this.intensity,
      playing: this.playing,
      unlocked: this.unlocked,
      unavailable: this.unavailable,
      muted: settings.muted,
      sfxVolume: settings.sfxVolume,
      musicVolume: settings.musicVolume,
    };
  }

  private emit(): void {
    this.snapshot = this.buildSnapshot();
    for (const listener of [...this.listeners]) listener();
  }

  /** Load the manifest and wire the unlock + visibility listeners. Safe to call more than once. */
  async init(): Promise<void> {
    this.installVisibilityListeners();
    this.installUnlockListeners();
    if (this.initialized) return;
    this.initialized = true;
    await this.loadManifest();
  }

  private async loadManifest(): Promise<void> {
    let parsed: MusicTrack[] = [];
    try {
      const res = await fetch(MANIFEST_URL, { cache: 'no-store' });
      if (!res.ok) throw new Error('manifest missing');
      const data: unknown = await res.json();
      parsed = parseMusicManifest(data);
    } catch {
      // No manifest or bad JSON: run without music.
      parsed = [];
    }
    // Skip entries whose audio file is missing before creating <audio> elements:
    // a failed media load logs a browser console error, a quiet HEAD probe does not.
    this.tracks = await this.filterExistingTracks(parsed);
    this.ready = true;
    this.unavailable = parsed.length > 0 && this.tracks.length === 0;
    this.emit();
    if (this.tracks.length === 0) return;
    // Preload the first track for the current intensity; playback starts on the first user gesture.
    const first = this.pickInitialTrack();
    if (first) this.startSlot(first, 0);
  }

  /** Drop manifest entries whose file answers 404/403/410 (or an HTML SPA fallback) so no media error reaches the console. */
  private async filterExistingTracks(tracks: MusicTrack[]): Promise<MusicTrack[]> {
    if (tracks.length === 0 || typeof fetch !== 'function' || typeof window === 'undefined') return tracks;
    const protocol = window.location?.protocol ?? '';
    // Only HTTP(S) origins can answer a HEAD probe (Capacitor Android serves the app from https://localhost).
    if (protocol !== 'http:' && protocol !== 'https:') return tracks;
    const checks = await Promise.all(
      tracks.map(async (track): Promise<MusicTrack | null> => {
        try {
          const res = await fetch(resolveTrackUrl(track.file), { method: 'HEAD', cache: 'no-store' });
          if (res.status === 404 || res.status === 403 || res.status === 410) return null;
          const type = (res.headers.get('content-type') ?? '').toLowerCase();
          // Dev servers can answer a missing asset with index.html (SPA fallback).
          if (res.ok && type.startsWith('text/html') && !/\.(html?|txt)$/i.test(track.file)) return null;
          return track;
        } catch {
          // Network errors / opaque responses: keep the track and let the <audio> error handler decide.
          return track;
        }
      }),
    );
    return checks.filter((track): track is MusicTrack => track !== null);
  }

  // ------------------------------------------------------------- listeners

  /** First tap / key unlocks audio (autoplay policy on mobile browsers and WebViews). */
  installUnlockListeners(): void {
    if (this.unlockBound || typeof window === 'undefined') return;
    this.unlockBound = true;
    const onGesture = () => this.unlock();
    window.addEventListener('pointerdown', onGesture, { capture: true, passive: true });
    window.addEventListener('touchstart', onGesture, { capture: true, passive: true });
    window.addEventListener('keydown', onGesture, { capture: true });
  }

  /** Pause music + SFX when the app goes to the background; resume when it comes back. */
  installVisibilityListeners(): void {
    if (this.visibilityBound || typeof document === 'undefined') return;
    this.visibilityBound = true;
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') this.pauseForBackground();
      else this.resumeFromBackground();
    });
    window.addEventListener('pagehide', () => this.pauseForBackground());
    window.addEventListener('pageshow', () => this.resumeFromBackground());
  }

  pauseForBackground(): void {
    this.pausedByVisibility = true;
    if (this.active) this.active.el.pause();
    if (this.fadingOut) this.fadingOut.pause();
    this.playing = false;
    sfx.setSuspended(true);
    this.emit();
  }

  resumeFromBackground(): void {
    if (!this.pausedByVisibility) return;
    this.pausedByVisibility = false;
    sfx.setSuspended(false);
    if (this.unlocked && this.active) void this.tryPlay(this.active.el);
    this.emit();
  }

  /** Call from the first user gesture: starts the preloaded track and resumes the AudioContext. */
  unlock(): void {
    const slot = this.active;
    if (this.unlocked) {
      // Retry on a later gesture if the first play() was blocked or a track finished loading later.
      if (slot && !this.pausedByVisibility && !this.playing) {
        void this.tryPlay(slot.el);
        this.fadeIn(slot.el, CROSSFADE_MS);
      }
      return;
    }
    this.unlocked = true;
    this.emit();
    if (!slot || this.pausedByVisibility) return;
    void this.tryPlay(slot.el);
    this.fadeIn(slot.el, CROSSFADE_MS);
  }

  // --------------------------------------------------------------- pools

  private normalPool(): MusicTrack[] {
    const normal = this.tracks.filter((t) => t.intensity === 'normal');
    // Boss-only manifests fall back to every track so normal waves still have music.
    return normal.length > 0 ? normal : this.tracks;
  }

  private bossPool(): MusicTrack[] {
    return this.tracks.filter((t) => t.intensity === 'boss');
  }

  private currentPool(): MusicTrack[] {
    return this.intensity === 'boss' ? this.bossPool() : this.normalPool();
  }

  private pickInitialTrack(): MusicTrack | null {
    const pool = this.currentPool();
    if (this.intensity === 'boss') {
      this.bossIndex = 0;
      return pool[0] ?? null;
    }
    this.normalIndex = 0;
    return pool[0] ?? null;
  }

  // -------------------------------------------------------------- playback

  private effectiveVolume(): number {
    const settings = audioSettings.getState();
    return settings.muted ? 0 : clamp01(settings.musicVolume);
  }

  private applySettings(): void {
    if (this.fadeInTimer !== null) {
      clearInterval(this.fadeInTimer);
      this.fadeInTimer = null;
    }
    if (this.active) this.active.el.volume = this.effectiveVolume();
  }

  private async tryPlay(el: HTMLAudioElement): Promise<void> {
    try {
      await el.play();
      if (this.active?.el === el) {
        this.playing = true;
        this.emit();
      }
    } catch {
      // Autoplay blocked or file missing: stay silent, never throw.
      if (this.active?.el === el) {
        this.playing = false;
        this.emit();
      }
    }
  }

  private fadeIn(el: HTMLAudioElement, durationMs: number): void {
    if (this.fadeInTimer !== null) clearInterval(this.fadeInTimer);
    const from = el.volume;
    const start = Date.now();
    const dur = Math.max(1, durationMs);
    this.fadeInTimer = setInterval(() => {
      if (this.active?.el !== el) {
        if (this.fadeInTimer !== null) clearInterval(this.fadeInTimer);
        this.fadeInTimer = null;
        return;
      }
      const k = Math.min(1, (Date.now() - start) / dur);
      el.volume = clamp01(from + (this.effectiveVolume() - from) * k);
      if (k >= 1) {
        if (this.fadeInTimer !== null) clearInterval(this.fadeInTimer);
        this.fadeInTimer = null;
      }
    }, 40);
  }

  private fadeOut(el: HTMLAudioElement, durationMs: number): void {
    if (this.fadeOutTimer !== null) clearInterval(this.fadeOutTimer);
    if (this.fadingOut && this.fadingOut !== el) this.fadingOut.pause();
    this.fadingOut = el;
    const from = el.volume;
    const start = Date.now();
    const dur = Math.max(1, durationMs);
    this.fadeOutTimer = setInterval(() => {
      const k = Math.min(1, (Date.now() - start) / dur);
      if (this.fadingOut === el) el.volume = clamp01(from * (1 - k));
      if (k >= 1) {
        if (this.fadeOutTimer !== null) clearInterval(this.fadeOutTimer);
        this.fadeOutTimer = null;
        if (this.fadingOut === el) {
          el.pause();
          this.fadingOut = null;
        }
      }
    }, 40);
  }

  private detachActive(): void {
    if (this.fadeInTimer !== null) {
      clearInterval(this.fadeInTimer);
      this.fadeInTimer = null;
    }
    if (this.fadeOutTimer !== null) {
      clearInterval(this.fadeOutTimer);
      this.fadeOutTimer = null;
    }
    if (this.fadingOut) {
      this.fadingOut.pause();
      this.fadingOut = null;
    }
    if (this.active) {
      const old = this.active.el;
      const track = this.active.track;
      this.active = null;
      this.playing = false;
      if (track.intensity === 'normal') this.fadeOut(old, SKIP_FADE_MS);
      else old.pause();
    }
  }

  private startSlot(track: MusicTrack, fadeMs: number): void {
    const el = new Audio();
    el.preload = 'auto';
    el.volume = 0;
    el.src = resolveTrackUrl(track.file);
    el.addEventListener('ended', () => {
      if (this.active?.el === el) this.advance();
    });
    el.addEventListener('error', () => {
      if (this.active?.el === el) this.handleError(track);
    });
    const prev = this.active?.el ?? null;
    this.active = { el, track };
    if (track.intensity === 'normal') this.lastNormalTrack = track;
    this.playing = false;
    if (prev) this.fadeOut(prev, Math.max(SKIP_FADE_MS, fadeMs));
    this.emit();
    if (this.unlocked && !this.pausedByVisibility) {
      void this.tryPlay(el);
      this.fadeIn(el, Math.max(SKIP_FADE_MS, fadeMs));
    }
  }

  /** Current track failed to load (missing .mp3/.ogg). Move on, or report the playlist as unavailable. */
  private handleError(track: MusicTrack): void {
    this.failedIds.add(track.id);
    this.detachActive();
    const pool = this.currentPool().filter((t) => !this.failedIds.has(t.id));
    const next = pool[0] ?? this.tracks.find((t) => !this.failedIds.has(t.id)) ?? null;
    if (next) {
      if (next.intensity === 'boss') this.bossIndex = this.bossPool().indexOf(next);
      else this.normalIndex = Math.max(0, this.normalPool().indexOf(next));
      this.startSlot(next, SKIP_FADE_MS);
      this.emit();
      return;
    }
    this.unavailable = this.tracks.length > 0;
    this.emit();
  }

  /** Next track in the current pool (on 'ended' or Skip Track). */
  private advance(): void {
    const pool = this.currentPool();
    const playable = pool.some((t) => !this.failedIds.has(t.id)) ? pool.filter((t) => !this.failedIds.has(t.id)) : pool;
    if (playable.length === 0) return;
    if (this.intensity === 'boss') {
      this.bossIndex = (this.bossIndex + 1) % playable.length;
      this.startSlot(playable[this.bossIndex], CROSSFADE_MS);
    } else {
      this.normalIndex = (this.normalIndex + 1) % playable.length;
      this.startSlot(playable[this.normalIndex], CROSSFADE_MS);
    }
    this.emit();
  }

  /** Skip Track button: quickly crossfade to the next track in the current pool. */
  skip(): void {
    if (!this.ready || this.readyTracks().length === 0) return;
    if (!this.active) {
      const first = this.currentPool().find((t) => !this.failedIds.has(t.id)) ?? null;
      if (first) {
        this.startSlot(first, SKIP_FADE_MS);
        this.emit();
      }
      return;
    }
    const pool = this.currentPool().filter((t) => !this.failedIds.has(t.id));
    const usable = pool.length > 0 ? pool : this.currentPool();
    if (usable.length === 0) return;
    if (usable.length === 1) {
      // Single track: restart it.
      const el = this.active.el;
      try {
        el.currentTime = 0;
      } catch {
        // Some WebViews disallow seeking before metadata loads.
      }
      if (this.unlocked && !this.pausedByVisibility) void this.tryPlay(el);
      this.emit();
      return;
    }
    if (this.intensity === 'boss') {
      this.bossIndex = (usable.findIndex((t) => t.id === this.active?.track.id) + 1 + usable.length) % usable.length;
      this.startSlot(usable[this.bossIndex], SKIP_FADE_MS);
    } else {
      this.normalIndex = (usable.findIndex((t) => t.id === this.active?.track.id) + 1 + usable.length) % usable.length;
      this.startSlot(usable[this.normalIndex], SKIP_FADE_MS);
    }
    this.emit();
  }

  private readyTracks(): MusicTrack[] {
    return this.tracks.filter((t) => !this.failedIds.has(t.id));
  }

  /**
   * Boss mode: while a 10-wave Stage Boss is on the lane, crossfade to a 'boss'
   * track (if the manifest defines one) and return to the previous normal track
   * when the fight ends.
   */
  setBossMode(active: boolean): void {
    const wantBoss = active && this.bossPool().length > 0;
    const next: MusicIntensity = wantBoss ? 'boss' : 'normal';
    if (next === this.intensity) return;
    this.intensity = next;
    if (!this.ready) {
      this.emit();
      return;
    }
    const pool = this.currentPool().filter((t) => !this.failedIds.has(t.id));
    if (pool.length === 0) {
      this.emit();
      return;
    }
    let track: MusicTrack;
    if (next === 'boss') {
      this.bossIndex = Math.min(this.bossIndex, pool.length - 1);
      track = pool[this.bossIndex];
    } else {
      const back = this.lastNormalTrack && pool.includes(this.lastNormalTrack) ? this.lastNormalTrack : pool[0];
      track = back;
      this.normalIndex = Math.max(0, pool.indexOf(track));
    }
    if (this.active?.track.id === track.id) {
      this.emit();
      return;
    }
    this.startSlot(track, CROSSFADE_MS);
    this.emit();
  }
}

/** Single music player shared by the app. */
export const musicPlayer = new MusicPlayer();
