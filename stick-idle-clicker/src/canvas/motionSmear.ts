import type { Rig, Vec } from './rig';

/**
 * Velocity-driven motion smear crescents (impact arcs) for striking limbs and
 * weapon tips. Positions are sampled from the final post-FK/IK rig each frame
 * into fixed-size ring buffers. No arrays or point objects are allocated during
 * updates or draws, so mobile frames stay free of trail GC spikes.
 */

export const SMEAR_SAMPLES = 4;

/** Minimum tip speed (rig units per second, ~px/s at H = 100) to draw a smear. */
export const SMEAR_THRESHOLDS = {
  hand: 260,
  foot: 300,
  weapon: 320,
} as const;

/** Leading-edge opacity range for an active smear. */
export const SMEAR_LEAD_ALPHA_MIN = 0.45;
export const SMEAR_LEAD_ALPHA_MAX = 0.65;

/** Smears persist only through the first ~2 frames (60 fps) of recovery. */
export const SMEAR_RECOVERY_SECONDS = 0.033;
/** Samples older than this are dropped when building the crescent. */
export const SMEAR_MAX_AGE = 0.14;
/** Maximum crescent thickness at the leading edge, in rig units. */
export const SMEAR_MAX_WIDTH = {
  hand: 7,
  foot: 9,
  weapon: 11,
} as const;

const SPEED_ALPHA_SPAN = 0.6;
const TELEPORT_STEP = 80;
const INNER_TAPER_POWER = 0.75;

const CH_LEAD_HAND = 0;
const CH_REAR_HAND = 1;
const CH_LEAD_FOOT = 2;
const CH_REAR_FOOT = 3;
const CH_WEAPON = 4;
const CHANNEL_COUNT = 5;

const CHANNEL_THRESHOLD = [
  SMEAR_THRESHOLDS.hand,
  SMEAR_THRESHOLDS.hand,
  SMEAR_THRESHOLDS.foot,
  SMEAR_THRESHOLDS.foot,
  SMEAR_THRESHOLDS.weapon,
];
const CHANNEL_MAX_WIDTH = [
  SMEAR_MAX_WIDTH.hand,
  SMEAR_MAX_WIDTH.hand,
  SMEAR_MAX_WIDTH.foot,
  SMEAR_MAX_WIDTH.foot,
  SMEAR_MAX_WIDTH.weapon,
];

export interface SmearSample {
  x: number;
  y: number;
  /** Pivot joint (elbow, knee, or wrist) for the partial anchor inward. */
  px: number;
  py: number;
  t: number;
}

export interface SmearTrack {
  samples: SmearSample[];
  /** Valid sample count, 0..SMEAR_SAMPLES. */
  count: number;
  /** Next write slot in the ring. */
  head: number;
  /** Latest tip speed in rig units per second. */
  speed: number;
  lastX: number;
  lastY: number;
  hasLast: boolean;
}

function resetTrack(track: SmearTrack): void {
  track.count = 0;
  track.head = 0;
  track.speed = 0;
  track.hasLast = false;
}

/** Fixed-capacity ring buffer set for one fighter's five tracked extremities. */
export class MotionSmearTracker {
  readonly tracks: SmearTrack[] = [];
  private lastTime = 0;
  private initialized = false;

  constructor() {
    for (let c = 0; c < CHANNEL_COUNT; c += 1) {
      const samples: SmearSample[] = [];
      for (let i = 0; i < SMEAR_SAMPLES; i += 1) {
        samples.push({ x: 0, y: 0, px: 0, py: 0, t: 0 });
      }
      this.tracks.push({ samples, count: 0, head: 0, speed: 0, lastX: 0, lastY: 0, hasLast: false });
    }
  }

  /** Drop all history (spawn, teleport, wave/phase reset, style or weapon swap). */
  clear(): void {
    for (const track of this.tracks) resetTrack(track);
    this.initialized = false;
  }

  /**
   * Push one post-FK sample set. `time` must be the fighter's pose clock so
   * hitstop frames (dt <= 0) hold history and speed without new samples.
   */
  update(
    time: number,
    rig: Rig,
    weaponTipX: number,
    weaponTipY: number,
    hasWeaponTip: boolean,
  ): void {
    if (!this.initialized) {
      this.initialized = true;
      this.lastTime = time;
      this.pushAll(rig, weaponTipX, weaponTipY, hasWeaponTip, time, 0, false);
      return;
    }
    const dt = time - this.lastTime;
    if (dt <= 0) {
      // Frozen pose clock (hitstop) or duplicate frame: hold the current arc.
      if (dt < -1e-4) {
        // Clock jumped backwards (reset/teleport): start fresh.
        for (const track of this.tracks) resetTrack(track);
        this.lastTime = time;
        this.pushAll(rig, weaponTipX, weaponTipY, hasWeaponTip, time, 0, false);
      }
      return;
    }
    if (dt > 0.1) {
      // Long gap (teleport/restart): never stretch a streak across the canvas.
      for (const track of this.tracks) resetTrack(track);
      this.lastTime = time;
      this.pushAll(rig, weaponTipX, weaponTipY, hasWeaponTip, time, 0, false);
      return;
    }
    this.lastTime = time;
    this.pushAll(rig, weaponTipX, weaponTipY, hasWeaponTip, time, dt, true);
  }

  private pushAll(
    rig: Rig,
    weaponTipX: number,
    weaponTipY: number,
    hasWeaponTip: boolean,
    time: number,
    dt: number,
    measure: boolean,
  ): void {
    this.pushSample(this.tracks[CH_LEAD_HAND], rig.handTipFront, rig.elbowFront, time, dt, measure);
    this.pushSample(this.tracks[CH_REAR_HAND], rig.handTipBack, rig.elbowBack, time, dt, measure);
    this.pushSample(this.tracks[CH_LEAD_FOOT], rig.toeFront, rig.kneeFront, time, dt, measure);
    this.pushSample(this.tracks[CH_REAR_FOOT], rig.toeBack, rig.kneeBack, time, dt, measure);
    const weaponTrack = this.tracks[CH_WEAPON];
    if (hasWeaponTip) {
      this.pushTip(weaponTrack, weaponTipX, weaponTipY, rig.handFront, time, dt, measure);
    } else {
      resetTrack(weaponTrack);
    }
  }

  private pushSample(
    track: SmearTrack,
    tip: Vec,
    pivot: Vec,
    time: number,
    dt: number,
    measure: boolean,
  ): void {
    this.pushTip(track, tip.x, tip.y, pivot, time, dt, measure);
  }

  private pushTip(
    track: SmearTrack,
    x: number,
    y: number,
    pivot: Vec,
    time: number,
    dt: number,
    measure: boolean,
  ): void {
    if (measure && track.hasLast) {
      const step = Math.hypot(x - track.lastX, y - track.lastY);
      if (step > TELEPORT_STEP) {
        // Teleport guard: clear stale positions instead of drawing a huge arc.
        track.count = 0;
        track.head = 0;
        track.speed = 0;
      } else {
        track.speed = step / dt;
      }
    } else if (!track.hasLast) {
      track.speed = 0;
    }
    const sample = track.samples[track.head];
    sample.x = x;
    sample.y = y;
    sample.px = pivot.x;
    sample.py = pivot.y;
    sample.t = time;
    track.head = (track.head + 1) % SMEAR_SAMPLES;
    if (track.count < SMEAR_SAMPLES) track.count += 1;
    track.lastX = x;
    track.lastY = y;
    track.hasLast = true;
  }
}

/**
 * Window for smear drawing: full during impact, then fading over the first
 * 1-2 recovery frames. Returns 0 outside the active window.
 */
export function smearWindowIntensity(
  progress: number,
  strike: { windupEnd: number; impactEnd: number },
  durationSeconds: number,
): number {
  if (!Number.isFinite(progress)) return 0;
  if (progress < strike.windupEnd) return 0;
  if (progress <= strike.impactEnd) return 1;
  const elapsed = (progress - strike.impactEnd) * Math.max(0.05, durationSeconds);
  if (elapsed >= SMEAR_RECOVERY_SECONDS) return 0;
  return 1 - elapsed / SMEAR_RECOVERY_SECONDS;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function parseColor(color: string): [number, number, number] {
  if (color.startsWith('rgb')) {
    const parts = color.match(/-?\d+(?:\.\d+)?/g);
    if (parts && parts.length >= 3) {
      return [Number(parts[0]), Number(parts[1]), Number(parts[2])];
    }
  }
  const clean = color.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  return [
    parseInt(full.slice(0, 2), 16) || 0,
    parseInt(full.slice(2, 4), 16) || 0,
    parseInt(full.slice(4, 6), 16) || 0,
  ];
}

function sampleIndex(head: number, count: number, k: number): number {
  return (head - count + k + SMEAR_SAMPLES) % SMEAR_SAMPLES;
}

const innerScratch = { x: 0, y: 0 };

/** Write the inner-edge point for a sample, pulled partially toward its pivot. */
function innerPoint(sample: SmearSample, width: number): void {
  const dx = sample.px - sample.x;
  const dy = sample.py - sample.y;
  const d = Math.hypot(dx, dy);
  if (d > 1e-4 && width > 0) {
    const f = Math.min(1, width / d);
    innerScratch.x = sample.x + dx * f;
    innerScratch.y = sample.y + dy * f;
  } else {
    innerScratch.x = sample.x;
    innerScratch.y = sample.y;
  }
}

function drawCrescent(
  ctx: CanvasRenderingContext2D,
  track: SmearTrack,
  channel: number,
  r: number,
  g: number,
  b: number,
  alpha: number,
  speedNorm: number,
): void {
  const n = track.count;
  if (n < 2) return;
  const head = track.head;
  const newest = track.samples[sampleIndex(head, n, n - 1)];
  const newestTime = newest.t;
  let start = 0;
  while (start < n - 1 && newestTime - track.samples[sampleIndex(head, n, start)].t > SMEAR_MAX_AGE) {
    start += 1;
  }
  const count = n - start;
  if (count < 2) return;

  const first = track.samples[sampleIndex(head, n, start)];
  const last = track.samples[sampleIndex(head, n, start + count - 1)];
  const maxWidth = CHANNEL_MAX_WIDTH[channel] * (0.8 + 0.2 * speedNorm);
  const denom = count - 1;

  ctx.beginPath();
  ctx.moveTo(first.x, first.y);
  if (count === 2) {
    ctx.lineTo(last.x, last.y);
  } else {
    for (let k = 1; k < count - 1; k += 1) {
      const cur = track.samples[sampleIndex(head, n, start + k)];
      const next = track.samples[sampleIndex(head, n, start + k + 1)];
      ctx.quadraticCurveTo(cur.x, cur.y, (cur.x + next.x) * 0.5, (cur.y + next.y) * 0.5);
    }
    ctx.lineTo(last.x, last.y);
  }
  // Leading edge thickness, then the tapered inner boundary back to the tail.
  innerPoint(last, maxWidth);
  ctx.lineTo(innerScratch.x, innerScratch.y);
  for (let k = count - 2; k >= 0; k -= 1) {
    const s = track.samples[sampleIndex(head, n, start + k)];
    const taper = k <= 0 ? 0 : Math.pow(k / denom, INNER_TAPER_POWER);
    innerPoint(s, maxWidth * taper);
    ctx.lineTo(innerScratch.x, innerScratch.y);
  }
  ctx.closePath();

  const grad = ctx.createLinearGradient(first.x, first.y, last.x, last.y);
  grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0)`);
  grad.addColorStop(0.55, `rgba(${r}, ${g}, ${b}, ${(alpha * 0.35).toFixed(3)})`);
  grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`);
  ctx.fillStyle = grad;
  ctx.fill();
}

/**
 * Draw every extremity whose tip speed is above its threshold as a tapered
 * crescent arc. Call before drawing the figure so the stick silhouette stays
 * crisp on top of the smears.
 */
export function drawMotionSmears(
  ctx: CanvasRenderingContext2D,
  tracker: MotionSmearTracker,
  color: string,
  windowIntensity: number,
): void {
  if (windowIntensity <= 0.001) return;
  const [r, g, b] = parseColor(color);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let c = 0; c < CHANNEL_COUNT; c += 1) {
    const track = tracker.tracks[c];
    if (track.count < 2) continue;
    const threshold = CHANNEL_THRESHOLD[c];
    if (track.speed <= threshold) continue;
    const speedNorm = clamp01((track.speed - threshold) / (threshold * SPEED_ALPHA_SPAN));
    const leadingAlpha = Math.min(
      SMEAR_LEAD_ALPHA_MAX,
      SMEAR_LEAD_ALPHA_MIN + (SMEAR_LEAD_ALPHA_MAX - SMEAR_LEAD_ALPHA_MIN) * speedNorm,
    );
    const alpha = leadingAlpha * windowIntensity;
    if (alpha <= 0.01) continue;
    drawCrescent(ctx, track, c, r, g, b, alpha, speedNorm);
  }
  ctx.restore();
}
