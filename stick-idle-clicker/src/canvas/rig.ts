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
  DEFAULT_STANCE_MOTION,
  STANCE_DEFS,
  animateStance,
  type StanceDef,
  type StanceTargets,
} from '../data/stances';
import type { WeaponStrikeDef } from '../data/weaponStrikes';

export interface Vec {
  x: number;
  y: number;
}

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

const DEG = Math.PI / 180;

// Proportions from the spec, relative to total height H = 100 rig units.
export const RIG_HEIGHT = 100;
export const HEAD_RADIUS = 0.08 * RIG_HEIGHT;
export const TORSO_LEN = 0.32 * RIG_HEIGHT;
export const UPPER_ARM = 0.16 * RIG_HEIGHT;
export const FOREARM = 0.16 * RIG_HEIGHT;
export const THIGH = 0.22 * RIG_HEIGHT;
export const SHIN = 0.22 * RIG_HEIGHT;
const HEAD_OFFSET = 12;
const HAND = 5;
const FOOT = 9;
const SHOULDER_T = 0.84;
const SHOULDER_WIDTH = 4.4;
const HIP_WIDTH = 2.4;

/** Leg pole: knees always bend forward (+X), never backward or inverted. */
const LEG_POLE: Vec = { x: 1, y: -0.2 };
/** Arm pole: elbows drop down and tuck toward the ribs. */
const ARM_POLE: Vec = { x: 0, y: 1 };

/** Unit vector for the spec convention: 0 = down, +90 = forward (+X), +180 = up. */
function d(deg: number): Vec {
  const r = deg * DEG;
  return { x: Math.sin(r), y: Math.cos(r) };
}

function add(a: Vec, b: Vec): Vec {
  return { x: a.x + b.x, y: a.y + b.y };
}

function sub(a: Vec, b: Vec): Vec {
  return { x: a.x - b.x, y: a.y - b.y };
}

function mul(v: Vec, scale: number): Vec {
  return { x: v.x * scale, y: v.y * scale };
}

/** Absolute segment angle in the pose convention from a vector (0 = down, +90 = forward). */
function angleOf(v: Vec): number {
  return Math.atan2(v.x, v.y) / DEG;
}

/** Screen-space rotation around the hip for `spin` (degrees, positive = clockwise on screen). */
function rotate(v: Vec, deg: number): Vec {
  if (deg === 0) return { x: v.x, y: v.y };
  const r = deg * DEG;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return { x: v.x * c - v.y * s, y: v.x * s + v.y * c };
}

export interface TwoBoneSolution {
  mid: Vec;
  end: Vec;
}

/**
 * Analytic two-bone IK solver.
 *
 * The mid joint bends toward `pole` (a direction hint, not a target point).
 * The end joint is clamped to the reachable range [|upper-lower|, upper+lower]
 * so the limb never hyperextends or folds through itself.
 */
export function solveTwoBoneIK(root: Vec, target: Vec, upper: number, lower: number, pole: Vec): TwoBoneSolution {
  const dx = target.x - root.x;
  const dy = target.y - root.y;
  const raw = Math.hypot(dx, dy);
  const minReach = Math.abs(upper - lower) + 0.5;
  const maxReach = upper + lower - 0.05;
  const dist = Math.min(maxReach, Math.max(minReach, raw));
  let ux = 0;
  let uy = 1;
  if (raw > 1e-6) {
    ux = dx / raw;
    uy = dy / raw;
  }
  const along = (upper * upper - lower * lower + dist * dist) / (2 * dist);
  const height = Math.sqrt(Math.max(0, upper * upper - along * along));
  // Perpendicular to the root->target line; flip it to point toward the pole.
  let px = -uy;
  let py = ux;
  if (px * pole.x + py * pole.y < 0) {
    px = -px;
    py = -py;
  }
  return {
    mid: { x: root.x + ux * along + px * height, y: root.y + uy * along + py * height },
    end: { x: root.x + ux * dist, y: root.y + uy * dist },
  };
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
  const torso = d(torsoA);
  // Forward perpendicular: points +X when the torso is upright.
  const fwd = d(90 - pose.torsoLean);

  const neck = mul(torso, TORSO_LEN);
  const shoulderCenter = mul(torso, TORSO_LEN * SHOULDER_T);
  const shoulderFront = add(shoulderCenter, mul(fwd, SHOULDER_WIDTH));
  const shoulderBack = add(shoulderCenter, mul(fwd, -SHOULDER_WIDTH));

  const headDirA = torsoA + pose.head;
  const head = add(neck, mul(d(headDirA), HEAD_OFFSET));

  // Arms: (upper, lower) angles are absolute segment angles.
  const elbowFront = add(shoulderFront, mul(d(pose.armFront), UPPER_ARM));
  const handFront = add(elbowFront, mul(d(pose.elbowFront), FOREARM));
  const handTipFront = add(handFront, mul(d(pose.elbowFront), HAND));

  const elbowBack = add(shoulderBack, mul(d(pose.armBack), UPPER_ARM));
  const handBack = add(elbowBack, mul(d(pose.elbowBack), FOREARM));
  const handTipBack = add(handBack, mul(d(pose.elbowBack), HAND));

  // Legs: the authored angles give the ankle targets, then IK places the knee
  // on the forward side of the hip-ankle line.
  const hipFrontRaw: Vec = { x: HIP_WIDTH, y: 0 };
  const hipBackRaw: Vec = { x: -HIP_WIDTH, y: 0 };

  const rawAnkleFront = add(hipFrontRaw, add(mul(d(pose.legFront), THIGH), mul(d(pose.kneeFront), SHIN)));
  const rawAnkleBack = add(hipBackRaw, add(mul(d(pose.legBack), THIGH), mul(d(pose.kneeBack), SHIN)));

  const legFrontIK = solveTwoBoneIK(hipFrontRaw, rawAnkleFront, THIGH, SHIN, LEG_POLE);
  const legBackIK = solveTwoBoneIK(hipBackRaw, rawAnkleBack, THIGH, SHIN, LEG_POLE);

  const kneeFrontRaw = legFrontIK.mid;
  const ankleFrontRaw = legFrontIK.end;
  const kneeBackRaw = legBackIK.mid;
  const ankleBackRaw = legBackIK.end;

  const shinFrontAngle = angleOf(sub(ankleFrontRaw, kneeFrontRaw));
  const shinBackAngle = angleOf(sub(ankleBackRaw, kneeBackRaw));
  const toeFrontRaw = add(ankleFrontRaw, mul(d(shinFrontAngle + 90 + pose.footFront), FOOT));
  const toeBackRaw = add(ankleBackRaw, mul(d(shinBackAngle + 90 + pose.footBack), FOOT));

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
  const torso = d(torsoA);
  const fwd = d(90 - t.torsoLean);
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

const DERIVED_STANCE_CACHE = new Map<StyleId, StanceDef>();

/**
 * Stance definition for a style: explicit targets for Boxing and Taekwondo,
 * or targets derived from the style's authored idle pose for all other styles.
 */
export function stanceForStyle(styleId: StyleId, idle: JointPose): StanceDef {
  const explicit = STANCE_DEFS[styleId];
  if (explicit) return explicit;
  const cached = DERIVED_STANCE_CACHE.get(styleId);
  if (cached) return cached;
  const rig = computeRig(idle);
  const hipX = rig.hip.x;
  const footFrontX = rig.ankleFront.x;
  const footBackX = rig.ankleBack.x;
  // Keep both feet within leg reach with a slight, natural knee bend even when
  // the authored idle angles would hyperextend a leg.
  const maxReach = THIGH + SHIN - 0.05;
  const reachHeight = (footX: number, hipJointedX: number): number => {
    const dx = footX - hipJointedX;
    return Math.sqrt(Math.max(1, maxReach * maxReach - dx * dx)) - 0.8;
  };
  const oldHeight = rig.anchorY - rig.hip.y;
  const hipHeight = Math.min(
    oldHeight,
    reachHeight(footFrontX, hipX + HIP_WIDTH),
    reachHeight(footBackX, hipX - HIP_WIDTH),
  );
  const armDrop = oldHeight - hipHeight;
  const derived: StanceDef = {
    targets: {
      hipX,
      hipY: -hipHeight,
      torsoLean: idle.torsoLean,
      head: idle.head,
      footFrontX,
      footFrontPitch: Math.min(0, idle.kneeFront + idle.footFront),
      footBackX,
      footBackPitch: Math.min(0, idle.kneeBack + idle.footBack),
      handFrontX: rig.handFront.x,
      handFrontY: rig.handFront.y - rig.anchorY + armDrop,
      handBackX: rig.handBack.x,
      handBackY: rig.handBack.y - rig.anchorY + armDrop,
    },
    motion: DEFAULT_STANCE_MOTION,
  };
  DERIVED_STANCE_CACHE.set(styleId, derived);
  return derived;
}

/** Living idle pose for a stance: targets are animated, then solved. */
export function sampleStancePose(stance: StanceDef, time: number, phase = 0): JointPose {
  return computeStancePose(animateStance(stance.targets, stance.motion, time, phase));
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

export function sampleStrikePose(idle: JointPose, strike: StrikeDef, progress: number): JointPose {
  return sampleKeyframes(idle, strike.keyframes, progress);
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
  const weaponPose = sampleKeyframes(idle, weaponStrike.keyframes, progress);
  if (!strike?.signatureBody) return weaponPose;
  const bodyPose = sampleKeyframes(idle, strike.keyframes, progress);
  return {
    ...bodyPose,
    armFront: weaponPose.armFront,
    elbowFront: weaponPose.elbowFront,
    armBack: weaponPose.armBack,
    elbowBack: weaponPose.elbowBack,
  };
}

/** Idle breathing: small offsets that never change the stance. */
export function sampleIdlePose(idle: JointPose, time: number, phase = 0): JointPose {
  const b = Math.sin(time * 2.2 + phase);
  const b2 = Math.sin(time * 1.1 + 0.7 + phase);
  return {
    ...idle,
    torsoLean: idle.torsoLean + b * 1.5 + b2 * 0.5,
    head: idle.head + b * 0.8,
    armFront: idle.armFront + b * 1.8,
    elbowFront: idle.elbowFront + b2 * 1.6,
    armBack: idle.armBack - b * 1.6,
    elbowBack: idle.elbowBack - b2 * 1.4,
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
