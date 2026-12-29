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

/** Explicit stance definitions. Other styles derive a stance from their idle pose. */
export const STANCE_DEFS: Partial<Record<StyleId, StanceDef>> = {
  boxing: { targets: BOXING_STANCE, motion: BOXING_MOTION },
  taekwondo: { targets: TAEKWONDO_STANCE, motion: TAEKWONDO_MOTION },
};

/** Linear blend between two sets of stance targets. */
export function blendStance(a: StanceTargets, b: StanceTargets, w: number): StanceTargets {
  const out = { ...a };
  for (const key of STANCE_KEYS) out[key] = a[key] + (b[key] - a[key]) * w;
  return out;
}

/** Idle breathing, bounce and weight shifts. Feet stay planted. */
export function animateStance(base: StanceTargets, motion: StanceMotion, time: number, phase = 0): StanceTargets {
  const bounce = Math.sin(time * motion.bounceSpeed + phase);
  const sway = Math.sin(time * motion.swaySpeed + phase * 0.6);
  const roll = Math.sin(time * motion.rollSpeed + phase);
  const guard = Math.sin(time * motion.guardSpeed + phase);
  const guardAlt = Math.sin(time * motion.guardSpeed + phase + Math.PI);
  return {
    ...base,
    hipX: base.hipX + sway * motion.swayAmp,
    hipY: base.hipY + bounce * motion.bounceAmp,
    torsoLean: base.torsoLean + roll * motion.rollAmp,
    head: base.head - roll * motion.rollAmp * 0.35,
    handFrontX: base.handFrontX + roll * 0.6,
    handFrontY: base.handFrontY - guard * motion.guardAmp,
    handBackX: base.handBackX + roll * 0.6,
    handBackY: base.handBackY - guardAlt * motion.guardAmp * 0.8,
  };
}
