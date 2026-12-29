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

export const DEFAULT_STANCE_MOTION: StanceMotion = {
  bounceAmp: 0.45,
  bounceSpeed: 5.2,
  swayAmp: 0.25,
  swaySpeed: 2.2,
  rollAmp: 1,
  rollSpeed: 2.4,
  guardAmp: 0.25,
  guardSpeed: 5.2,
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

/** Idle breathing, bounce and weight shifts. Feet stay planted (or tap in place). */
export function animateStance(base: StanceTargets, motion: StanceMotion, time: number, phase = 0): StanceTargets {
  const bounce = Math.sin(time * motion.bounceSpeed + phase);
  const sway = Math.sin(time * motion.swaySpeed + phase * 0.6);
  const roll = Math.sin(time * motion.rollSpeed + phase);
  const guard = Math.sin(time * motion.guardSpeed + phase);
  const guardAlt = Math.sin(time * motion.guardSpeed + phase + Math.PI);
  const tapAmp = motion.footTapAmp ?? 0;
  const tap = tapAmp !== 0 ? Math.sin(time * (motion.footTapSpeed ?? 5) + phase * 0.35) : 0;
  return {
    ...base,
    hipX: base.hipX + sway * motion.swayAmp,
    hipY: base.hipY + bounce * motion.bounceAmp,
    torsoLean: base.torsoLean + roll * motion.rollAmp,
    head: base.head - roll * motion.rollAmp * 0.35,
    footFrontPitch: base.footFrontPitch + tap * tapAmp,
    handFrontX: base.handFrontX + roll * 0.6,
    handFrontY: base.handFrontY - guard * motion.guardAmp,
    handBackX: base.handBackX + roll * 0.6,
    handBackY: base.handBackY - guardAlt * motion.guardAmp * 0.8,
  };
}
