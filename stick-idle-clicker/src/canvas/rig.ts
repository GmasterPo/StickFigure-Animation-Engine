import {
  NEUTRAL_POSE,
  POSE_KEYS,
  type EaseName,
  type JointPose,
  type Keyframe,
  type PoseKey,
  type StrikeDef,
  type StyleId,
} from '../data/styles';
import {
  animateStance,
  IDLE_DEFAULT_SCALE,
  IDLE_SWAY,
  type IdleSwayScale,
  type StanceDef,
  type StanceTargets,
} from '../data/stances';
import type { WeaponStrikeDef } from '../data/weaponStrikes';
import {
  ARM_POLE,
  DEG,
  FOOT,
  FOREARM,
  HIP_WIDTH,
  LEG_POLE,
  RIG_HEIGHT,
  SHOULDER_T,
  SHOULDER_WIDTH,
  SHIN,
  THIGH,
  TORSO_LEN,
  UPPER_ARM,
  add,
  angleOf,
  dir,
  mul,
  solveTwoBoneIK,
  sub,
  type Vec,
} from '../rigMath';

export type { Vec } from '../rigMath';

/** Joint coordinates for one pose, in rig units where total height H = 100. */
export interface Rig {
  hip: Vec;
  neck: Vec;
  head: Vec;
  headRadius: number;
  headAngle: number;
  shoulderFront: Vec;
  elbowFront: Vec;
  handFront: Vec;
  handTipFront: Vec;
  /** Down-based angle of the lead forearm (0 = down, 90 = forward). */
  forearmFrontAngle: number;
  shoulderBack: Vec;
  elbowBack: Vec;
  handBack: Vec;
  handTipBack: Vec;
  forearmBackAngle: number;
  hipFront: Vec;
  kneeFront: Vec;
  ankleFront: Vec;
  toeFront: Vec;
  hipBack: Vec;
  kneeBack: Vec;
  ankleBack: Vec;
  toeBack: Vec;
  /** Lowest foot height before hip offsets; used to plant the figure on the ground. */
  anchorY: number;
}

// Proportions from the spec, relative to total height H = 100 rig units.
export const HEAD_RADIUS = 0.08 * RIG_HEIGHT;
const HEAD_OFFSET = 12;
const HAND = 5;

/** Screen-space rotation around the hip for `spin` (degrees, positive = clockwise on screen). */
function rotate(v: Vec, deg: number): Vec {
  if (deg === 0) return { x: v.x, y: v.y };
  const r = deg * DEG;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return { x: v.x * c - v.y * s, y: v.x * s + v.y * c };
}

/** Interior angle (degrees) at joint `b` between segments b->a and b->c. */
export function jointAngleDeg(a: Vec, b: Vec, c: Vec): number {
  const v1 = sub(a, b);
  const v2 = sub(c, b);
  const n = Math.hypot(v1.x, v1.y) * Math.hypot(v2.x, v2.y);
  if (n < 1e-6) return 180;
  const cos = Math.max(-1, Math.min(1, (v1.x * v2.x + v1.y * v2.y) / n));
  return Math.acos(cos) / DEG;
}

/**
 * Forward kinematics for the procedural stick-figure rig.
 * 0 degrees points straight down, +90 forward (+X), +180 straight up.
 *
 * Legs are solved with two-bone IK from each hip to its foot target so the
 * knees always bend forward toward the facing direction (+X) with a natural
 * flexion, even when a pose's raw joint angles would hyperextend.
 */
export function computeRig(pose: JointPose): Rig {
  const torsoA = 180 - pose.torsoLean;
  const torso = dir(torsoA);
  // Forward perpendicular: points +X when the torso is upright.
  const fwd = dir(90 - pose.torsoLean);

  const neck = mul(torso, TORSO_LEN);
  const shoulderCenter = mul(torso, TORSO_LEN * SHOULDER_T);
  const shoulderFront = add(shoulderCenter, mul(fwd, SHOULDER_WIDTH));
  const shoulderBack = add(shoulderCenter, mul(fwd, -SHOULDER_WIDTH));

  const headDirA = torsoA + pose.head;
  const head = add(neck, mul(dir(headDirA), HEAD_OFFSET));

  // Arms: (upper, lower) angles are absolute segment angles.
  const elbowFront = add(shoulderFront, mul(dir(pose.armFront), UPPER_ARM));
  const handFront = add(elbowFront, mul(dir(pose.elbowFront), FOREARM));
  const handTipFront = add(handFront, mul(dir(pose.elbowFront), HAND));

  const elbowBack = add(shoulderBack, mul(dir(pose.armBack), UPPER_ARM));
  const handBack = add(elbowBack, mul(dir(pose.elbowBack), FOREARM));
  const handTipBack = add(handBack, mul(dir(pose.elbowBack), HAND));

  // Legs: the authored angles give the ankle targets, then IK places the knee
  // on the forward side of the hip-ankle line.
  const hipFrontRaw: Vec = { x: HIP_WIDTH, y: 0 };
  const hipBackRaw: Vec = { x: -HIP_WIDTH, y: 0 };

  const rawAnkleFront = add(hipFrontRaw, add(mul(dir(pose.legFront), THIGH), mul(dir(pose.kneeFront), SHIN)));
  const rawAnkleBack = add(hipBackRaw, add(mul(dir(pose.legBack), THIGH), mul(dir(pose.kneeBack), SHIN)));

  const legFrontIK = solveTwoBoneIK(hipFrontRaw, rawAnkleFront, THIGH, SHIN, LEG_POLE);
  const legBackIK = solveTwoBoneIK(hipBackRaw, rawAnkleBack, THIGH, SHIN, LEG_POLE);

  const kneeFrontRaw = legFrontIK.mid;
  const ankleFrontRaw = legFrontIK.end;
  const kneeBackRaw = legBackIK.mid;
  const ankleBackRaw = legBackIK.end;

  const shinFrontAngle = angleOf(sub(ankleFrontRaw, kneeFrontRaw));
  const shinBackAngle = angleOf(sub(ankleBackRaw, kneeBackRaw));
  const toeFrontRaw = add(ankleFrontRaw, mul(dir(shinFrontAngle + 90 + pose.footFront), FOOT));
  const toeBackRaw = add(ankleBackRaw, mul(dir(shinBackAngle + 90 + pose.footBack), FOOT));

  // Spin the whole body around the hip, then apply the hip offset.
  const spin = pose.spin;
  const rHipFront = rotate(hipFrontRaw, spin);
  const rKneeFront = rotate(kneeFrontRaw, spin);
  const rAnkleFront = rotate(ankleFrontRaw, spin);
  const rToeFront = rotate(toeFrontRaw, spin);
  const rHipBack = rotate(hipBackRaw, spin);
  const rKneeBack = rotate(kneeBackRaw, spin);
  const rAnkleBack = rotate(ankleBackRaw, spin);
  const rToeBack = rotate(toeBackRaw, spin);

  const anchorY = Math.max(rToeFront.y, rToeBack.y, rAnkleFront.y, rAnkleBack.y);

  const offset: Vec = { x: pose.hipX, y: pose.hipY };
  const place = (v: Vec): Vec => add(rotate(v, spin), offset);
  const placeRaw = (v: Vec): Vec => add(v, offset);

  return {
    hip: place({ x: 0, y: 0 }),
    neck: place(neck),
    head: place(head),
    headRadius: HEAD_RADIUS,
    headAngle: torsoA + pose.head + spin,
    shoulderFront: place(shoulderFront),
    elbowFront: place(elbowFront),
    handFront: place(handFront),
    handTipFront: place(handTipFront),
    forearmFrontAngle: pose.elbowFront + spin,
    shoulderBack: place(shoulderBack),
    elbowBack: place(elbowBack),
    handBack: place(handBack),
    handTipBack: place(handTipBack),
    forearmBackAngle: pose.elbowBack + spin,
    hipFront: placeRaw(rHipFront),
    kneeFront: placeRaw(rKneeFront),
    ankleFront: placeRaw(rAnkleFront),
    toeFront: placeRaw(rToeFront),
    hipBack: placeRaw(rHipBack),
    kneeBack: placeRaw(rKneeBack),
    ankleBack: placeRaw(rAnkleBack),
    toeBack: placeRaw(rToeBack),
    anchorY,
  };
}

// ------------------------------------------------------- stance solving

/** Ankle height in ground space for a foot pitch (0 = flat, negative = heel raised). */
function stanceAnkle(pitchDeg: number, x: number): Vec {
  return { x, y: FOOT * Math.sin(Math.min(0, pitchDeg) * DEG) };
}

/**
 * Solves stance targets into joint angles.
 * Legs use two-bone IK with the forward knee pole; arms use two-bone IK with
 * the elbow pole so the guard stays tucked and both feet stay on the ground.
 */
export function computeStancePose(t: StanceTargets): JointPose {
  const hip: Vec = { x: t.hipX, y: t.hipY };
  const torsoA = 180 - t.torsoLean;
  const torso = dir(torsoA);
  const fwd = dir(90 - t.torsoLean);
  const shoulderCenter = add(hip, mul(torso, TORSO_LEN * SHOULDER_T));
  const shoulderFront = add(shoulderCenter, mul(fwd, SHOULDER_WIDTH));
  const shoulderBack = add(shoulderCenter, mul(fwd, -SHOULDER_WIDTH));
  const hipFront: Vec = { x: hip.x + HIP_WIDTH, y: hip.y };
  const hipBack: Vec = { x: hip.x - HIP_WIDTH, y: hip.y };

  const legFront = solveTwoBoneIK(hipFront, stanceAnkle(t.footFrontPitch, t.footFrontX), THIGH, SHIN, LEG_POLE);
  const legBack = solveTwoBoneIK(hipBack, stanceAnkle(t.footBackPitch, t.footBackX), THIGH, SHIN, LEG_POLE);
  const armFront = solveTwoBoneIK(
    shoulderFront,
    { x: t.handFrontX, y: t.handFrontY },
    UPPER_ARM,
    FOREARM,
    ARM_POLE,
  );
  const armBack = solveTwoBoneIK(shoulderBack, { x: t.handBackX, y: t.handBackY }, UPPER_ARM, FOREARM, ARM_POLE);

  const legFrontAngle = angleOf(sub(legFront.mid, hipFront));
  const shinFrontAngle = angleOf(sub(legFront.end, legFront.mid));
  const legBackAngle = angleOf(sub(legBack.mid, hipBack));
  const shinBackAngle = angleOf(sub(legBack.end, legBack.mid));

  return {
    ...NEUTRAL_POSE,
    hipX: t.hipX,
    hipY: 0,
    spin: 0,
    torsoLean: t.torsoLean,
    head: t.head,
    armFront: angleOf(sub(armFront.mid, shoulderFront)),
    elbowFront: angleOf(sub(armFront.end, armFront.mid)),
    armBack: angleOf(sub(armBack.mid, shoulderBack)),
    elbowBack: angleOf(sub(armBack.end, armBack.mid)),
    legFront: legFrontAngle,
    kneeFront: shinFrontAngle,
    // Stance foot pitch is absolute: 0 = flat, negative = heel raised.
    footFront: t.footFrontPitch - shinFrontAngle,
    legBack: legBackAngle,
    kneeBack: shinBackAngle,
    footBack: t.footBackPitch - shinBackAngle,
  };
}

/** Living idle pose for a stance: targets are animated, then solved. */
export function sampleStancePose(
  stance: StanceDef,
  time: number,
  phase = 0,
  styleId?: StyleId,
  weight = 1,
): JointPose {
  return computeStancePose(animateStance(stance.targets, stance.motion, time, phase, weight, styleId));
}

// ------------------------------------------------------- keyframe sampling

function easeValue(name: EaseName | undefined, t: number): number {
  switch (name) {
    case 'linear':
      return t;
    case 'out':
      return 1 - (1 - t) * (1 - t);
    case 'in':
      return t * t;
    case 'smooth':
    default:
      return t * t * (3 - 2 * t);
  }
}

function resolveFrame(idle: JointPose, frame: Keyframe): JointPose {
  return { ...idle, ...frame.pose };
}

/** Joint angles that interpolate along the shortest arc (never the long way round). */
const WRAP_POSE_KEYS = new Set<PoseKey>([
  'armFront',
  'elbowFront',
  'armBack',
  'elbowBack',
  'legFront',
  'kneeFront',
  'footFront',
  'legBack',
  'kneeBack',
  'footBack',
]);

function shortestAngleDelta(from: number, to: number): number {
  let delta = (to - from) % 360;
  if (delta > 180) delta -= 360;
  if (delta <= -180) delta += 360;
  return delta;
}

function blendPose(a: JointPose, b: JointPose, w: number): JointPose {
  const out = { ...a };
  for (const key of POSE_KEYS) {
    out[key] = WRAP_POSE_KEYS.has(key)
      ? a[key] + shortestAngleDelta(a[key], b[key]) * w
      : a[key] + (b[key] - a[key]) * w;
  }
  return out;
}

/** Smoothly sample a keyframe sequence layered on top of an idle stance. */
export function sampleKeyframes(idle: JointPose, keyframes: Keyframe[], progress: number): JointPose {
  if (keyframes.length === 0) return idle;
  const t = Math.max(0, Math.min(1, progress));
  const first = keyframes[0];
  const last = keyframes[keyframes.length - 1];
  if (t <= first.t) return resolveFrame(idle, first);
  if (t >= last.t) return resolveFrame(idle, last);
  for (let i = 0; i < keyframes.length - 1; i += 1) {
    const a = keyframes[i];
    const b = keyframes[i + 1];
    if (t >= a.t && t <= b.t) {
      const span = b.t - a.t || 1;
      // Easing stored on the arriving keyframe.
      const u = easeValue(b.ease, (t - a.t) / span);
      return blendPose(resolveFrame(idle, a), resolveFrame(idle, b), u);
    }
  }
  return resolveFrame(idle, last);
}

// ---------------------------------------------- strike easing and follow-through

/** Peak overshoot of the recovery easeOutBack curve (subtle momentum past guard). */
export const STRIKE_RECOVERY_OVERSHOOT = 1.15;

/** Per-group phase lag: energy whips from the core out to the limbs. */
const STRIKE_CHAIN_LAG = {
  core: 0,
  shoulders: 0.08,
  elbows: 0.14,
  hands: 0.2,
} as const;

type StrikeChainGroup = keyof typeof STRIKE_CHAIN_LAG;

/** Joint group per pose key. Ankles/feet use the last (hands) lag group. */
const POSE_CHAIN_GROUP: Record<PoseKey, StrikeChainGroup> = {
  hipX: 'core',
  hipY: 'core',
  spin: 'core',
  torsoLean: 'core',
  head: 'core',
  armFront: 'shoulders',
  armBack: 'shoulders',
  legFront: 'shoulders',
  legBack: 'shoulders',
  elbowFront: 'elbows',
  elbowBack: 'elbows',
  kneeFront: 'elbows',
  kneeBack: 'elbows',
  footFront: 'hands',
  footBack: 'hands',
};

type StrikePhase = 'windup' | 'impact' | 'recovery';

/** Windup: fast pull-back, holds tension at the apex. */
function easeOutCubic(t: number): number {
  const inv = 1 - t;
  return 1 - inv * inv * inv;
}

/** Impact: slow start then explosive acceleration into the hit frame. */
function easeInCubic(t: number): number {
  return t * t * t;
}

/** Recovery: slight overshoot past the guard pose, then settles. */
function easeOutBack(t: number, overshoot: number): number {
  const inv = t - 1;
  return 1 + (overshoot + 1) * inv * inv * inv + overshoot * inv * inv;
}

function easeStrikePhase(t: number, phase: StrikePhase): number {
  if (phase === 'windup') return easeOutCubic(t);
  if (phase === 'impact') return easeInCubic(t);
  return easeOutBack(t, STRIKE_RECOVERY_OVERSHOOT);
}

/** Lag a local phase progress down the kinematic chain. */
function lagPhaseProgress(t: number, lag: number): number {
  if (lag <= 0) return t;
  return Math.max(0, Math.min(1, (t - lag) / (1 - lag)));
}

/**
 * Sample a 4-keyframe strike (stance -> windup -> impact -> stance) with
 * non-linear phase easing and per-joint follow-through lag. All joints still
 * reach each keyframe together at phase boundaries, so hit frames stay exact.
 */
export function sampleStrikeKeyframes(
  idle: JointPose,
  keyframes: Keyframe[],
  progress: number,
): JointPose {
  if (keyframes.length === 0) return idle;
  const t = Math.max(0, Math.min(1, progress));
  if (keyframes.length !== 4) return sampleKeyframes(idle, keyframes, t);
  const first = keyframes[0];
  const last = keyframes[3];
  if (t <= first.t) return resolveFrame(idle, first);
  if (t >= last.t) return resolveFrame(idle, last);

  const phases: StrikePhase[] = ['windup', 'impact', 'recovery'];
  let index = 0;
  for (let i = 0; i < 3; i += 1) {
    if (t <= keyframes[i + 1].t) {
      index = i;
      break;
    }
  }
  const fromFrame = keyframes[index];
  const toFrame = keyframes[index + 1];
  const span = toFrame.t - fromFrame.t || 1;
  const localT = Math.max(0, Math.min(1, (t - fromFrame.t) / span));
  const phase = phases[index];
  const from = resolveFrame(idle, fromFrame);
  const to = resolveFrame(idle, toFrame);
  const out = { ...from };
  for (const key of POSE_KEYS) {
    const lag = STRIKE_CHAIN_LAG[POSE_CHAIN_GROUP[key]];
    const groupT = easeStrikePhase(lagPhaseProgress(localT, lag), phase);
    out[key] = WRAP_POSE_KEYS.has(key)
      ? from[key] + shortestAngleDelta(from[key], to[key]) * groupT
      : from[key] + (to[key] - from[key]) * groupT;
  }
  return out;
}

export function sampleStrikePose(idle: JointPose, strike: StrikeDef, progress: number): JointPose {
  return sampleStrikeKeyframes(idle, strike.keyframes, progress);
}

/**
 * Sample an equipped weapon's procedural strike keyframes over the active
 * stance. Signature body attacks keep the style strike's torso, head, hip, spin
 * and leg keyframes; the weapon keyframes still drive both arms.
 */
export function sampleWeaponStrikePose(
  idle: JointPose,
  weaponStrike: WeaponStrikeDef,
  progress: number,
  strike?: StrikeDef | null,
): JointPose {
  const weaponPose = sampleStrikeKeyframes(idle, weaponStrike.keyframes, progress);
  if (!strike?.signatureBody) return weaponPose;
  const bodyPose = sampleStrikeKeyframes(idle, strike.keyframes, progress);
  return {
    ...bodyPose,
    armFront: weaponPose.armFront,
    elbowFront: weaponPose.elbowFront,
    armBack: weaponPose.armBack,
    elbowBack: weaponPose.elbowBack,
  };
}

/**
 * Shift a flat pose's hip while solving both legs back to their planted floor
 * positions with two-bone IK. The vertical drop is baked into the bent legs so
 * computeRig's floor anchor keeps the feet locked to the ground plane.
 */
export function applyGroundedHipShiftPose(pose: JointPose, dx: number, down: number): JointPose {
  if (Math.abs(dx) < 1e-6 && Math.abs(down) < 1e-6) return pose;
  const hipFrontRaw: Vec = { x: HIP_WIDTH, y: 0 };
  const hipBackRaw: Vec = { x: -HIP_WIDTH, y: 0 };
  const rawAnkleFront = add(
    hipFrontRaw,
    add(mul(dir(pose.legFront), THIGH), mul(dir(pose.kneeFront), SHIN)),
  );
  const rawAnkleBack = add(
    hipBackRaw,
    add(mul(dir(pose.legBack), THIGH), mul(dir(pose.kneeBack), SHIN)),
  );
  const oldFront = solveTwoBoneIK(hipFrontRaw, rawAnkleFront, THIGH, SHIN, LEG_POLE);
  const oldBack = solveTwoBoneIK(hipBackRaw, rawAnkleBack, THIGH, SHIN, LEG_POLE);
  const oldShinFront = angleOf(sub(oldFront.end, oldFront.mid));
  const oldShinBack = angleOf(sub(oldBack.end, oldBack.mid));
  const oldPitchFront = oldShinFront + pose.footFront;
  const oldPitchBack = oldShinBack + pose.footBack;

  const localDelta = rotate({ x: dx, y: down }, -pose.spin);
  const newFront = solveTwoBoneIK(hipFrontRaw, sub(oldFront.end, localDelta), THIGH, SHIN, LEG_POLE);
  const newBack = solveTwoBoneIK(hipBackRaw, sub(oldBack.end, localDelta), THIGH, SHIN, LEG_POLE);
  const newShinFront = angleOf(sub(newFront.end, newFront.mid));
  const newShinBack = angleOf(sub(newBack.end, newBack.mid));

  return {
    ...pose,
    hipX: pose.hipX + dx,
    legFront: angleOf(sub(newFront.mid, hipFrontRaw)),
    kneeFront: newShinFront,
    footFront: oldPitchFront - newShinFront,
    legBack: angleOf(sub(newBack.mid, hipBackRaw)),
    kneeBack: newShinBack,
    footBack: oldPitchBack - newShinBack,
  };
}

/**
 * Procedural rear-foot step-back / foot-plant adjustment for knockback recovery.
 * Moves and lifts the rear ankle target (local -X = backward, local -Y = up) and
 * re-solves the rear leg with two-bone IK while the front leg stays planted.
 */
export function applyStepBackPose(pose: JointPose, back: number, lift: number): JointPose {
  const b = Math.max(0, Math.min(1, back));
  const l = Math.max(0, Math.min(1, lift));
  if (b <= 0.001 && l <= 0.001) return pose;
  const hipBackRaw: Vec = { x: -HIP_WIDTH, y: 0 };
  const rawAnkleBack = add(
    hipBackRaw,
    add(mul(dir(pose.legBack), THIGH), mul(dir(pose.kneeBack), SHIN)),
  );
  const oldBack = solveTwoBoneIK(hipBackRaw, rawAnkleBack, THIGH, SHIN, LEG_POLE);
  const oldShin = angleOf(sub(oldBack.end, oldBack.mid));
  const oldPitch = oldShin + pose.footBack;
  const target = add(oldBack.end, { x: -9 * b, y: -4.5 * l });
  const newBack = solveTwoBoneIK(hipBackRaw, target, THIGH, SHIN, LEG_POLE);
  const newShin = angleOf(sub(newBack.end, newBack.mid));
  return {
    ...pose,
    legBack: angleOf(sub(newBack.mid, hipBackRaw)),
    kneeBack: newShin,
    footBack: oldPitch - newShin,
  };
}

export interface IdlePoseOptions {
  /** 0..1 sway blend (0 during windup/impact, ramps up in recovery). */
  weight?: number;
  /** Frequency/amplitude scaling (grounded bosses, bouncy enemies, etc.). */
  scale?: IdleSwayScale;
}

/**
 * Multi-layered idle motion for flat poses: grounded hip weight shift,
 * delayed torso/head counter-tilt, and independent guard micro-oscillations.
 */
export function sampleIdlePose(
  idle: JointPose,
  time: number,
  phase = 0,
  options: IdlePoseOptions = {},
): JointPose {
  const w = Number.isFinite(options.weight) ? Math.max(0, Math.min(1, options.weight ?? 1)) : 1;
  const scale = options.scale ?? IDLE_DEFAULT_SCALE;
  const swayFreq = IDLE_SWAY.swayFreq * scale.freq;
  const swayPhase = time * swayFreq + phase;
  const dx = Math.sin(swayPhase) * IDLE_SWAY.swayAmp * scale.sway * w;
  const down = Math.abs(Math.sin(swayPhase)) * IDLE_SWAY.bounceAmp * scale.bounce * w;
  const grounded = applyGroundedHipShiftPose(idle, dx, down);

  const upperTime = time - IDLE_SWAY.upperLag;
  const torsoOffset =
    Math.sin(upperTime * swayFreq * 1.08 + phase + 0.45) * IDLE_SWAY.torsoAmp * scale.roll * w;
  const headOffset = -IDLE_SWAY.headCounter * torsoOffset;

  const leadShoulder =
    Math.sin(upperTime * IDLE_SWAY.leadHandFreq + phase + 0.35) *
    IDLE_SWAY.leadHandAmp * scale.guard * w;
  const leadElbow =
    Math.sin(upperTime * IDLE_SWAY.leadHandFreq * 0.86 + phase + 1.15) *
    IDLE_SWAY.leadHandAmp * 1.05 * scale.guard * w;
  const rearShoulder =
    Math.sin(upperTime * IDLE_SWAY.rearHandFreq + phase * 1.17 + 1.1) *
    IDLE_SWAY.rearHandAmp * scale.guard * w;
  const rearElbow =
    Math.sin(upperTime * IDLE_SWAY.rearHandFreq * 1.12 + phase * 0.9 + 2.0) *
    IDLE_SWAY.rearHandAmp * 1.05 * scale.guard * w;

  return {
    ...grounded,
    torsoLean: idle.torsoLean + torsoOffset,
    head: idle.head + headOffset,
    armFront: idle.armFront + leadShoulder,
    elbowFront: idle.elbowFront + leadElbow,
    armBack: idle.armBack + rearShoulder,
    elbowBack: idle.elbowBack + rearElbow,
  };
}

/** Procedural running-in-place gait for the treadmill state. */
export function runPose(phase: number): JointPose {
  const s = Math.sin(phase);
  const bendF = Math.max(0, Math.sin(phase + 0.7));
  const bendB = Math.max(0, Math.sin(phase + 0.7 + Math.PI));
  const legFront = 8 + 34 * s;
  const legBack = 8 - 34 * s;
  return {
    ...NEUTRAL_POSE,
    torsoLean: 14 + Math.sin(phase * 2) * 1.2,
    head: -3,
    armFront: 42 - 28 * s,
    elbowFront: 108 - 28 * s,
    armBack: 42 + 28 * s,
    elbowBack: 108 + 28 * s,
    legFront,
    kneeFront: legFront - 6 - 52 * bendF,
    legBack,
    kneeBack: legBack - 6 - 52 * bendB,
    hipY: -Math.abs(s) * 2.5,
  };
}
