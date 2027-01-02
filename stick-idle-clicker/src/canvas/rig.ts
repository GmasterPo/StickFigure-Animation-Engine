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
  LEG_MAX_REACH,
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

  const legFrontIK = solveTwoBoneIK(hipFrontRaw, rawAnkleFront, THIGH, SHIN, LEG_POLE, LEG_MAX_REACH);
  const legBackIK = solveTwoBoneIK(hipBackRaw, rawAnkleBack, THIGH, SHIN, LEG_POLE, LEG_MAX_REACH);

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

  const legFront = solveTwoBoneIK(hipFront, stanceAnkle(t.footFrontPitch, t.footFrontX), THIGH, SHIN, LEG_POLE, LEG_MAX_REACH);
  const legBack = solveTwoBoneIK(hipBack, stanceAnkle(t.footBackPitch, t.footBackX), THIGH, SHIN, LEG_POLE, LEG_MAX_REACH);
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

export const STEP_BACK_FOOT_PX = 9;
export const STEP_BACK_LIFT_PX = 4.5;

/**
 * Final hip + two-bone leg IK pass. Keeps both planted foot targets fixed in
 * rig space while moving the hip by (hipDx, hipDown), optionally moves/lifts
 * the rear foot for a step-back, and solves both legs once with max-reach
 * clamping so stacked idle/flinch/knockback offsets never snap a knee straight.
 */
export function resolveFinalLegPose(
  pose: JointPose,
  hipDx = 0,
  hipDown = 0,
  stepBack = 0,
  stepLift = 0,
): JointPose {
  const b = Math.max(0, Math.min(1, stepBack));
  const l = Math.max(0, Math.min(1, stepLift));
  const dx = Number.isFinite(hipDx) ? hipDx : 0;
  const down = Number.isFinite(hipDown) ? hipDown : 0;
  if (Math.abs(dx) < 1e-6 && Math.abs(down) < 1e-6 && b <= 0.001 && l <= 0.001) return pose;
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
  const oldFront = solveTwoBoneIK(hipFrontRaw, rawAnkleFront, THIGH, SHIN, LEG_POLE, LEG_MAX_REACH);
  const oldBack = solveTwoBoneIK(hipBackRaw, rawAnkleBack, THIGH, SHIN, LEG_POLE, LEG_MAX_REACH);
  const oldShinFront = angleOf(sub(oldFront.end, oldFront.mid));
  const oldShinBack = angleOf(sub(oldBack.end, oldBack.mid));
  const oldPitchFront = oldShinFront + pose.footFront;
  const oldPitchBack = oldShinBack + pose.footBack;

  const localHipDelta = rotate({ x: dx, y: down }, -pose.spin);
  const localStepDelta = rotate(
    { x: -STEP_BACK_FOOT_PX * b, y: -STEP_BACK_LIFT_PX * l },
    -pose.spin,
  );
  const frontTarget = sub(oldFront.end, localHipDelta);
  const backTarget = add(sub(oldBack.end, localHipDelta), localStepDelta);
  const newFront = solveTwoBoneIK(hipFrontRaw, frontTarget, THIGH, SHIN, LEG_POLE, LEG_MAX_REACH);
  const newBack = solveTwoBoneIK(hipBackRaw, backTarget, THIGH, SHIN, LEG_POLE, LEG_MAX_REACH);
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

/** Shift a flat pose's hip while grounded leg IK keeps both feet planted. */
export function applyGroundedHipShiftPose(pose: JointPose, dx: number, down: number): JointPose {
  return resolveFinalLegPose(pose, dx, down, 0, 0);
}

/** Procedural rear-foot step-back / foot-plant adjustment for knockback recovery. */
export function applyStepBackPose(pose: JointPose, back: number, lift: number): JointPose {
  return resolveFinalLegPose(pose, 0, 0, back, lift);
}

/** Final anatomical angle limits applied after strike/idle/flinch/spring layers. */
export const JOINT_LIMITS = {
  torsoLean: { min: -36, max: 58 },
  neck: { min: -52, max: 28 },
  shoulder: { min: -170, max: 180 },
  elbow: { min: -178, max: 178 },
} as const;

/**
 * Clamp an angle into [min, max] on the circle, keeping the closest equivalent
 * orientation. Authored keys are interpolated along shortest arcs, so e.g. an
 * elbow at -253 deg is the same limb pose as +107 deg and must not be snapped
 * 75 deg back to the numeric edge. Angles inside the dead arc snap to its
 * nearest endpoint, so folds/inversions near +/-180 are still prevented.
 */
function clampJointAngle(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return 0;
  if (v >= min && v <= max) return v;
  const wrapped = ((((v - min) % 360) + 360) % 360) + min;
  if (wrapped <= max) return wrapped;
  const toMax = wrapped - max;
  const toMin = min + 360 - wrapped;
  return toMax <= toMin ? max : min;
}

/** Step F: clamp resolved joint angles so stacked layers cannot invert a limb. */
export function clampFinalJointAngles(pose: JointPose): JointPose {
  return {
    ...pose,
    torsoLean: clampJointAngle(pose.torsoLean, JOINT_LIMITS.torsoLean.min, JOINT_LIMITS.torsoLean.max),
    head: clampJointAngle(pose.head, JOINT_LIMITS.neck.min, JOINT_LIMITS.neck.max),
    armFront: clampJointAngle(pose.armFront, JOINT_LIMITS.shoulder.min, JOINT_LIMITS.shoulder.max),
    armBack: clampJointAngle(pose.armBack, JOINT_LIMITS.shoulder.min, JOINT_LIMITS.shoulder.max),
    elbowFront: clampJointAngle(pose.elbowFront, JOINT_LIMITS.elbow.min, JOINT_LIMITS.elbow.max),
    elbowBack: clampJointAngle(pose.elbowBack, JOINT_LIMITS.elbow.min, JOINT_LIMITS.elbow.max),
  };
}

export interface IdlePoseOptions {
  /** 0..1 sway blend (0 during windup/impact, ramps up in recovery). */
  weight?: number;
  /** Frequency/amplitude scaling (grounded bosses, bouncy enemies, etc.). */
  scale?: IdleSwayScale;
}

export interface IdleSwayOffsets {
  hipDx: number;
  hipDown: number;
  torsoLean: number;
  head: number;
  armFront: number;
  elbowFront: number;
  armBack: number;
  elbowBack: number;
}

/**
 * Step C idle offsets: horizontal/vertical hip sway plus delayed torso/head
 * counter-tilt and guard micro-oscillations. Kept separate so the renderer can
 * fold hip offsets into the final leg IK pass instead of solving legs twice.
 */
export function sampleIdleSwayOffsets(
  time: number,
  phase = 0,
  options: IdlePoseOptions = {},
): IdleSwayOffsets {
  const w = Number.isFinite(options.weight) ? Math.max(0, Math.min(1, options.weight ?? 1)) : 1;
  const scale = options.scale ?? IDLE_DEFAULT_SCALE;
  const swayFreq = IDLE_SWAY.swayFreq * scale.freq;
  const swayPhase = time * swayFreq + phase;
  const hipDx = Math.sin(swayPhase) * IDLE_SWAY.swayAmp * scale.sway * w;
  const hipDown = Math.abs(Math.sin(swayPhase)) * IDLE_SWAY.bounceAmp * scale.bounce * w;
  const upperTime = time - IDLE_SWAY.upperLag;
  const torsoLean =
    Math.sin(upperTime * swayFreq * 1.08 + phase + 0.45) * IDLE_SWAY.torsoAmp * scale.roll * w;
  const head = -IDLE_SWAY.headCounter * torsoLean;
  const armFront =
    Math.sin(upperTime * IDLE_SWAY.leadHandFreq + phase + 0.35) *
    IDLE_SWAY.leadHandAmp * scale.guard * w;
  const elbowFront =
    Math.sin(upperTime * IDLE_SWAY.leadHandFreq * 0.86 + phase + 1.15) *
    IDLE_SWAY.leadHandAmp * 1.05 * scale.guard * w;
  const armBack =
    Math.sin(upperTime * IDLE_SWAY.rearHandFreq + phase * 1.17 + 1.1) *
    IDLE_SWAY.rearHandAmp * scale.guard * w;
  const elbowBack =
    Math.sin(upperTime * IDLE_SWAY.rearHandFreq * 1.12 + phase * 0.9 + 2.0) *
    IDLE_SWAY.rearHandAmp * 1.05 * scale.guard * w;
  return { hipDx, hipDown, torsoLean, head, armFront, elbowFront, armBack, elbowBack };
}

/** Multi-layered idle motion for flat poses, grounded through final leg IK. */
export function sampleIdlePose(
  idle: JointPose,
  time: number,
  phase = 0,
  options: IdlePoseOptions = {},
): JointPose {
  const offsets = sampleIdleSwayOffsets(time, phase, options);
  const grounded = resolveFinalLegPose(idle, offsets.hipDx, offsets.hipDown);
  return {
    ...grounded,
    torsoLean: idle.torsoLean + offsets.torsoLean,
    head: idle.head + offsets.head,
    armFront: idle.armFront + offsets.armFront,
    elbowFront: idle.elbowFront + offsets.elbowFront,
    armBack: idle.armBack + offsets.armBack,
    elbowBack: idle.elbowBack + offsets.elbowBack,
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
