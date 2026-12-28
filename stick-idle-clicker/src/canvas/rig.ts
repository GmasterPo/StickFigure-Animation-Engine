import {
  NEUTRAL_POSE,
  POSE_KEYS,
  type EaseName,
  type JointPose,
  type Keyframe,
  type StrikeDef,
} from '../data/styles';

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

/** Unit vector for the spec convention: 0 = down, +90 = forward (+X), +180 = up. */
function d(deg: number): Vec {
  const r = deg * DEG;
  return { x: Math.sin(r), y: Math.cos(r) };
}

function add(a: Vec, b: Vec): Vec {
  return { x: a.x + b.x, y: a.y + b.y };
}

function mul(v: Vec, scale: number): Vec {
  return { x: v.x * scale, y: v.y * scale };
}

/** Screen-space rotation around the hip for `spin` (degrees, positive = clockwise on screen). */
function rotate(v: Vec, deg: number): Vec {
  if (deg === 0) return { x: v.x, y: v.y };
  const r = deg * DEG;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return { x: v.x * c - v.y * s, y: v.x * s + v.y * c };
}

/**
 * Forward kinematics for the procedural stick-figure rig.
 * 0 degrees points straight down, +90 forward (+X), +180 straight up.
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

  // Legs: (hip, knee) angles are absolute thigh/shin angles.
  const hipFrontRaw: Vec = { x: HIP_WIDTH, y: 0 };
  const hipBackRaw: Vec = { x: -HIP_WIDTH, y: 0 };

  const kneeFrontRaw = add(hipFrontRaw, mul(d(pose.legFront), THIGH));
  const ankleFrontRaw = add(kneeFrontRaw, mul(d(pose.kneeFront), SHIN));
  const toeFrontRaw = add(ankleFrontRaw, mul(d(pose.kneeFront + 90 + pose.footFront), FOOT));

  const kneeBackRaw = add(hipBackRaw, mul(d(pose.legBack), THIGH));
  const ankleBackRaw = add(kneeBackRaw, mul(d(pose.kneeBack), SHIN));
  const toeBackRaw = add(ankleBackRaw, mul(d(pose.kneeBack + 90 + pose.footBack), FOOT));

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

function blendPose(a: JointPose, b: JointPose, w: number): JointPose {
  const out = { ...a };
  for (const key of POSE_KEYS) out[key] = a[key] + (b[key] - a[key]) * w;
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
