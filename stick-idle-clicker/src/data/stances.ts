import type { StyleId } from './styles';

/**
 * Procedural stance targets for the hero rig.
 *
 * Units match the rig (H = 100). Coordinates are in ground space:
 *   +X = facing direction, ground plane at y = 0, negative y = above ground.
 * Feet are planted by their pitch: the lowest point of each foot (toe for a
 * raised heel, ankle for a flat or toe-up foot) sits on the ground plane.
 */
export const STANCE_KEYS = [
  'hipX',
  'hipY',
  'torsoLean',
  'head',
  'footFrontX',
  'footFrontPitch',
  'footBackX',
  'footBackPitch',
  'handFrontX',
  'handFrontY',
  'handBackX',
  'handBackY',
] as const;

export type StanceKey = (typeof STANCE_KEYS)[number];
export type StanceTargets = Record<StanceKey, number>;

export interface StanceMotion {
  /** Vertical hip bounce (rig units) and angular speed (rad/s). */
  bounceAmp: number;
  bounceSpeed: number;
  /** Side-to-side hip weight shift. */
  swayAmp: number;
  swaySpeed: number;
  /** Torso tilt (shoulder roll) and speed. */
  rollAmp: number;
  rollSpeed: number;
  /** Guard hand bob (up/down, alternating hands). */
  guardAmp: number;
  guardSpeed: number;
  /** Lead-foot heel tap (degrees of pitch roll, toe stays on the ground plane). */
  footTapAmp?: number;
  footTapSpeed?: number;
}

export interface StanceDef {
  targets: StanceTargets;
  motion: StanceMotion;
}

/** Time to blend all joint targets when the equipped style changes. */
export const STANCE_BLEND_SECONDS = 0.18;

/** Boxing: narrow linear orthodox stance with a tight high guard. */
const BOXING_STANCE: StanceTargets = {
  hipX: 0.2,
  hipY: -40.4,
  torsoLean: 10,
  head: 1,
  // Linear heel-to-toe track: lead foot flat and forward, rear foot back on
  // the ball with the heel raised.
  footFrontX: 8.6,
  footFrontPitch: 0,
  footBackX: -7.8,
  footBackPitch: -14,
  // Tight peek-a-boo guard: lead hand slightly forward at cheek height,
  // rear hand tucked against the chin.
  handFrontX: 15.5,
  handFrontY: -73.5,
  handBackX: 7,
  handBackY: -75.5,
};

const BOXING_MOTION: StanceMotion = {
  bounceAmp: 0.6,
  bounceSpeed: 7.5,
  swayAmp: 0.3,
  swaySpeed: 2.1,
  rollAmp: 1.2,
  rollSpeed: 3.2,
  guardAmp: 0.35,
  guardSpeed: 7.5,
};

/** Taekwondo: wide bladed kicking stance on the balls of the feet. */
const TAEKWONDO_STANCE: StanceTargets = {
  // Hips sit slightly back over the rear leg so the lead foot stays light.
  hipX: -1.2,
  hipY: -39.6,
  torsoLean: 2,
  head: 2,
  // Wider base, both heels lifted on the balls of the feet.
  footFrontX: 13.5,
  footFrontPitch: -8,
  footBackX: -11.5,
  footBackPitch: -10,
  // Lower, wider sparring guard: lead arm angled forward for balance,
  // rear hand covering the solar plexus and chin.
  handFrontX: 20,
  handFrontY: -70,
  handBackX: 6.5,
  handBackY: -72,
};

const TAEKWONDO_MOTION: StanceMotion = {
  bounceAmp: 0.85,
  bounceSpeed: 9.5,
  swayAmp: 0.9,
  swaySpeed: 4.2,
  rollAmp: 2.4,
  rollSpeed: 4.6,
  guardAmp: 0.55,
  guardSpeed: 9.5,
};

/** Compact stance builder: hipY is stored as the negative height of the hip above ground. */
function makeStance(
  hipX: number,
  hipHeight: number,
  torsoLean: number,
  head: number,
  footFrontX: number,
  footFrontPitch: number,
  footBackX: number,
  footBackPitch: number,
  handFrontX: number,
  handFrontY: number,
  handBackX: number,
  handBackY: number,
  motion: StanceMotion,
): StanceDef {
  return {
    targets: {
      hipX,
      hipY: -hipHeight,
      torsoLean,
      head,
      footFrontX,
      footFrontPitch,
      footBackX,
      footBackPitch,
      handFrontX,
      handFrontY,
      handBackX,
      handBackY,
    },
    motion,
  };
}

function makeMotion(
  bounceAmp: number,
  bounceSpeed: number,
  swayAmp: number,
  swaySpeed: number,
  rollAmp: number,
  rollSpeed: number,
  guardAmp: number,
  guardSpeed: number,
  footTapAmp = 0,
  footTapSpeed = 5,
): StanceMotion {
  return { bounceAmp, bounceSpeed, swayAmp, swaySpeed, rollAmp, rollSpeed, guardAmp, guardSpeed, footTapAmp, footTapSpeed };
}

export const STANCE_DEFS: Record<StyleId, StanceDef> = {
  boxing: { targets: BOXING_STANCE, motion: BOXING_MOTION },
  taekwondo: { targets: TAEKWONDO_STANCE, motion: TAEKWONDO_MOTION },

  // Muay Thai: tall square-ish upright stance, hands high palms forward, lead
  // foot light on the ball and tapping to check kicks.
  muaythai: makeStance(
    0, 41.6, 3, 1,
    9.4, -15, -9.2, -17,
    17, -76.5, 10.5, -78,
    makeMotion(0.8, 8.5, 0.55, 3.2, 1.5, 3.6, 0.45, 8.5, 5.5, 7.2),
  ),

  // Wing Chun: narrow, upright, slightly pigeon-toed stance with weight sunk
  // into the knees, lead hand down the centerline and rear hand at the chest.
  wingchun: makeStance(
    0, 37.4, 0, 0,
    6.8, 0, -6.2, -3,
    23, -65, 8.5, -68.5,
    makeMotion(0.35, 6.5, 0.15, 2.0, 0.55, 2.2, 0.28, 6.5),
  ),

  // Karate: wide, deep rooted Zenkutsu/Kiba hybrid, both feet flat, lead arm
  // extended forward and rear fist chambered at the hip (hikite).
  karate: makeStance(
    0, 35.8, 5, 0,
    15.2, 0, -13.4, 0,
    24.5, -63.5, 8.2, -51.5,
    makeMotion(0.5, 5.0, 0.2, 2.2, 0.7, 2.4, 0.22, 5.0),
  ),

  // Judo: low center of gravity, hips back, knees deeply bent and flat feet,
  // both hands open and reaching at lapel/sleeve height.
  judo: makeStance(
    -2.2, 32.8, 16, 2,
    11.6, 0, -9.8, 0,
    21.5, -57, 15, -61,
    makeMotion(0.4, 4.0, 0.7, 2.6, 1.6, 2.8, 0.35, 4.2),
  ),

  // Kickboxing: bladed Dutch stance on the balls of the feet, medium-high
  // kickboxing guard and a lively bounce.
  kickboxing: makeStance(
    -1.0, 39.7, 6, 1,
    12.4, -5, -11.0, -18,
    20, -70.5, 6.8, -74,
    makeMotion(0.8, 8.5, 0.5, 3.2, 1.6, 3.6, 0.45, 8.5),
  ),

  // Lethwei: bare-knuckle squared stance, chin tucked forward, high tight
  // guard and narrow base for elbows and headbutts.
  lethwei: makeStance(
    -0.3, 39.0, 9, 4,
    9.8, -8, -8.4, -17,
    18, -72, 9, -74.5,
    makeMotion(0.65, 7.0, 0.45, 3.0, 1.4, 3.4, 0.4, 7.0),
  ),

  // Jeet Kune Do: lead side-forward intercepting stance, lead hand extended
  // and rear hand high, weight on the balls of the feet.
  jeetkunedo: makeStance(
    0.4, 40.1, 4, 1,
    10.6, -5, -8.2, -13,
    23.5, -66, 7, -70.5,
    makeMotion(0.7, 9.0, 0.5, 3.5, 1.8, 4.0, 0.45, 9.0),
  ),

  // Dambe: lead shield arm reaching forward, rope-wrapped rear fist carried
  // low and behind, staggered feet with the rear heel lifted.
  dambe: makeStance(
    0.5, 40.2, 7, -3,
    11.0, -4, -10.2, -16,
    25, -63, -7.5, -51.5,
    makeMotion(0.5, 4.8, 0.8, 3.0, 1.6, 3.0, 0.55, 4.8),
  ),

  // Kalaripayattu: wide, supple animal stance with low shoulders, both heels
  // light and guard hands open at chest height.
  kalaripayattu: makeStance(
    0, 36.6, 2, 0,
    13.2, -7, -12.2, -13,
    19, -65, 5.5, -69,
    makeMotion(0.75, 7.5, 0.8, 3.8, 2.0, 4.0, 0.4, 7.5),
  ),

  // Bajiquan: very wide, deep horse stance with flat feet and a low guard,
  // rear hand held at the waist.
  bajiquan: makeStance(
    0, 33.6, 4, 0,
    16.0, 0, -15.6, 0,
    18, -61, 3.5, -54,
    makeMotion(0.35, 4.5, 0.6, 2.4, 0.8, 2.4, 0.25, 4.5),
  ),

  // Savate: tall upright fencer lean, lead foot forward on the ball and rear
  // foot back on the ball, lead hand low and rear hand high by the chin.
  savate: makeStance(
    -0.8, 41.0, -4, 4,
    12.0, -8, -11.0, -18,
    20.5, -66, 7.5, -74,
    makeMotion(0.55, 7.5, 0.35, 2.8, 1.4, 3.2, 0.35, 7.5),
  ),

  // Ditangquan: low crouched tumble-ready base, torso pitched forward, hands
  // carried low and feet staggered.
  ditangquan: makeStance(
    -1.0, 31.2, 26, 4,
    12.8, -4, -11.2, -12,
    18.5, -45.5, 8, -47,
    makeMotion(0.5, 6.0, 0.9, 4.0, 2.2, 4.2, 0.45, 6.0),
  ),

  // Panantukan: low centerline empty-hand boxing stance, torso pitched
  // forward, both open hands ready at chest height.
  panantukan: makeStance(
    -0.6, 38.2, 13, -3,
    9.6, -4, -8.4, -13,
    19.5, -65.5, 8.5, -65,
    makeMotion(0.6, 8.0, 0.45, 3.4, 1.5, 3.8, 0.4, 8.0),
  ),
};

/** Linear blend between two sets of stance targets. */
export function blendStance(a: StanceTargets, b: StanceTargets, w: number): StanceTargets {
  const out = { ...a };
  for (const key of STANCE_KEYS) out[key] = a[key] + (b[key] - a[key]) * w;
  return out;
}

/** Per-style tuning for the layered idle sway system. */
export interface IdleSwayScale {
  /** Frequency multiplier for the root sway/bounce. */
  freq: number;
  /** Vertical double-bounce amplitude multiplier. */
  bounce: number;
  /** Horizontal hip sway amplitude multiplier. */
  sway: number;
  /** Torso tilt and counter-head multiplier. */
  roll: number;
  /** Guard/hand micro-oscillation multiplier. */
  guard: number;
}

export const IDLE_DEFAULT_SCALE: IdleSwayScale = { freq: 1, bounce: 1, sway: 1, roll: 1, guard: 1 };
export const IDLE_GROUNDED_SCALE: IdleSwayScale = { freq: 0.86, bounce: 0.78, sway: 0.95, roll: 0.82, guard: 0.75 };
export const IDLE_BOUNCY_SCALE: IdleSwayScale = { freq: 1.1, bounce: 1.12, sway: 1.05, roll: 1.08, guard: 1.1 };

/** Base idle sway parameters (rig units are approximately pixels at H = 100). */
export const IDLE_SWAY = {
  upperLag: 0.14,
  swayFreq: 2.4,
  swayAmp: 2.4,
  bounceAmp: 2.8,
  torsoAmp: 2.0,
  headCounter: 0.4,
  handRigPerDeg: 0.42,
  leadHandFreq: 3.2,
  leadHandAmp: 3.0,
  rearHandFreq: 2.7,
  rearHandAmp: 2.4,
} as const;

/** Bouncy/rhythmic styles move faster; grounded styles sit heavier and slower. */
export const IDLE_STYLE_TUNING: Record<StyleId, IdleSwayScale> = {
  boxing: { freq: 1.08, bounce: 1.12, sway: 1.05, roll: 1.1, guard: 1.12 },
  taekwondo: { freq: 1.1, bounce: 1.15, sway: 1.0, roll: 1.05, guard: 1.05 },
  muaythai: { freq: 1.0, bounce: 1.02, sway: 0.95, roll: 1.0, guard: 1.0 },
  wingchun: { freq: 0.9, bounce: 0.8, sway: 0.88, roll: 0.82, guard: 0.85 },
  karate: { freq: 0.88, bounce: 0.8, sway: 0.9, roll: 0.85, guard: 0.82 },
  judo: { freq: 0.86, bounce: 0.78, sway: 1.0, roll: 0.85, guard: 0.78 },
  kickboxing: { freq: 1.08, bounce: 1.1, sway: 1.0, roll: 1.05, guard: 1.08 },
  lethwei: { freq: 0.98, bounce: 0.98, sway: 0.92, roll: 0.95, guard: 0.98 },
  jeetkunedo: { freq: 1.12, bounce: 1.08, sway: 0.98, roll: 1.08, guard: 1.1 },
  dambe: { freq: 0.96, bounce: 0.95, sway: 1.0, roll: 1.0, guard: 0.9 },
  kalaripayattu: { freq: 1.05, bounce: 1.05, sway: 1.05, roll: 1.08, guard: 1.0 },
  bajiquan: { freq: 0.85, bounce: 0.8, sway: 1.0, roll: 0.85, guard: 0.75 },
  savate: { freq: 1.04, bounce: 0.96, sway: 0.9, roll: 1.0, guard: 0.98 },
  ditangquan: { freq: 1.0, bounce: 0.96, sway: 1.05, roll: 1.02, guard: 0.92 },
  panantukan: { freq: 1.06, bounce: 1.02, sway: 0.96, roll: 1.0, guard: 1.04 },
};

/** Deterministic pseudo-random phase (radians) for enemy/multi-fighter instances. */
export function idlePhaseForSeed(seed: number): number {
  const v = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return (v - Math.floor(v)) * Math.PI * 2;
}

/**
 * Sway blend factor 0..1 across a strike: fades out through windup, stays 0 in
 * impact, then eases back in during recovery so idle motion never blurs a hit.
 */
export function idleSwayWeight(
  progress: number | null,
  strike: { windupEnd: number; impactEnd: number } | null,
): number {
  if (!strike || progress === null || !Number.isFinite(progress)) return 1;
  const p = Math.max(0, Math.min(1, progress));
  const windupEnd = Math.max(0.0001, strike.windupEnd);
  const impactEnd = Math.max(windupEnd + 0.0001, strike.impactEnd);
  if (p <= 0) return 1;
  if (p < windupEnd) {
    const u = p / windupEnd;
    return 1 - u * u * (3 - 2 * u);
  }
  if (p <= impactEnd) return 0;
  const u = Math.max(0, Math.min(1, (p - impactEnd) / Math.max(0.0001, 1 - impactEnd)));
  return u * u * (3 - 2 * u);
}

/**
 * Multi-layered, phase-offset idle motion.
 * Root hip sway + double-frequency bounce drive the planted-foot leg IK;
 * torso, head and guard follow with a 0.14s delay plus independent hand
 * micro-oscillations. `weight` blends the whole layer away during strikes.
 */
export function animateStance(
  base: StanceTargets,
  motion: StanceMotion,
  time: number,
  phase = 0,
  weight = 1,
  styleId?: StyleId,
): StanceTargets {
  const w = Number.isFinite(weight) ? Math.max(0, Math.min(1, weight)) : 1;
  const scale = styleId ? IDLE_STYLE_TUNING[styleId] ?? IDLE_DEFAULT_SCALE : IDLE_DEFAULT_SCALE;
  const swayFreq = IDLE_SWAY.swayFreq * scale.freq;
  const swayPhase = time * swayFreq + phase;
  const swayOffset = Math.sin(swayPhase) * IDLE_SWAY.swayAmp * scale.sway * w;
  // Positive hipY moves the hip down toward the planted feet; abs(sin) doubles frequency.
  const bounceOffset = Math.abs(Math.sin(swayPhase)) * IDLE_SWAY.bounceAmp * scale.bounce * w;

  // Upper body follows the root bounce with a short delay.
  const upperTime = time - IDLE_SWAY.upperLag;
  const torsoOffset =
    Math.sin(upperTime * swayFreq * 1.08 + phase + 0.45) * IDLE_SWAY.torsoAmp * scale.roll * w;
  const headOffset = -IDLE_SWAY.headCounter * torsoOffset;
  const upperSway =
    Math.sin(upperTime * swayFreq + phase * 0.9 + 0.3) * IDLE_SWAY.swayAmp * 0.5 * scale.sway * w;
  // Delayed guard bob follows the body down so hands stay near the guard instead of
  // pinning to ground-space targets and over-flexing the IK arms.
  const upperBounce = Math.abs(Math.sin(upperTime * swayFreq + phase)) * IDLE_SWAY.bounceAmp * scale.bounce * w;

  // Independent lead/rear guard micro-oscillations (2-4 degrees equivalent).
  const leadWave = upperTime * IDLE_SWAY.leadHandFreq + phase + 0.35;
  const rearWave = upperTime * IDLE_SWAY.rearHandFreq + phase * 1.17 + 1.1;
  const handScale = IDLE_SWAY.handRigPerDeg * scale.guard * w;
  const leadY = Math.sin(leadWave) * IDLE_SWAY.leadHandAmp * handScale;
  const leadX = Math.cos(leadWave * 0.83 + 0.6) * IDLE_SWAY.leadHandAmp * 0.45 * handScale;
  const rearY = Math.sin(rearWave) * IDLE_SWAY.rearHandAmp * handScale;
  const rearX = Math.cos(rearWave * 0.77 + 1.4) * IDLE_SWAY.rearHandAmp * 0.4 * handScale;

  const tapAmp = motion.footTapAmp ?? 0;
  const tap = tapAmp !== 0 ? Math.sin(time * (motion.footTapSpeed ?? 5) + phase * 0.35) * tapAmp * w : 0;
  return {
    ...base,
    hipX: base.hipX + swayOffset,
    hipY: base.hipY + bounceOffset,
    torsoLean: base.torsoLean + torsoOffset,
    head: base.head + headOffset,
    footFrontPitch: base.footFrontPitch + tap,
    handFrontX: base.handFrontX + upperSway + leadX,
    handFrontY: base.handFrontY + upperBounce * 0.82 + leadY,
    handBackX: base.handBackX + upperSway + rearX,
    handBackY: base.handBackY + upperBounce * 0.82 + rearY,
  };
}
