import type { Keyframe, JointPose } from '../data/styles';
import type { WeaponStrikeDef } from '../data/weaponStrikes';
import { SpringAngle } from './spring';

export type ArmSide = 'front' | 'back';

/** Tuned spring constants for secondary follow-through motion. */
export const SECONDARY_SPRINGS = {
  head: { stiffness: 180, damping: 14 },
  offHand: { stiffness: 140, damping: 12 },
  weapon: { stiffness: 220, damping: 13 },
} as const;

const HEAD_HIT_IMPULSE = 420;
const HEAD_TORSO_GAIN = 0.035;
const HEAD_LUNGE_GAIN = 0.0025;
const HEAD_TARGET_MAX = 12;
const HEAD_OFFSET_MAX = 18;

const OFFHAND_SHOULDER_PULL = 11;
const OFFHAND_ELBOW_PULL = 7;
const OFFHAND_OFFSET_MAX = 18;

const WEAPON_ANGVEL_GAIN = 0.01;
const WEAPON_TARGET_MAX = 14;
const WEAPON_OFFSET_MAX = 18;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function smoothstep(t: number): number {
  const u = clamp(t, 0, 1);
  return u * u * (3 - 2 * u);
}

function shortestAngleDelta(from: number, to: number): number {
  let delta = (to - from) % 360;
  if (delta > 180) delta -= 360;
  if (delta <= -180) delta += 360;
  return delta;
}

export interface SecondaryOffsets {
  head: number;
  armFront: number;
  elbowFront: number;
  armBack: number;
  elbowBack: number;
  weaponTilt: number;
}

export const ZERO_SECONDARY_OFFSETS: SecondaryOffsets = {
  head: 0,
  armFront: 0,
  elbowFront: 0,
  armBack: 0,
  elbowBack: 0,
  weaponTilt: 0,
};

export interface SecondaryMotionState {
  head: SpringAngle;
  offShoulder: SpringAngle;
  offElbow: SpringAngle;
  weapon: SpringAngle;
  strikeArm: ArmSide;
  offArm: ArmSide;
  prevTorsoLean: number;
  prevHipX: number;
  prevArmAngle: number;
  prevTime: number;
  prevHitJitter: number;
  /** Hit impulse queued during hitstop and released on the first unpaused frame. */
  pendingHeadImpulse: number;
  initialized: boolean;
  torsoVel: number;
  hipVel: number;
  lungeAccel: number;
  handVel: number;
}

/** Fresh spring state for a fighter spawn, wave transition, or style switch. */
export function createSecondaryMotionState(): SecondaryMotionState {
  return {
    head: new SpringAngle(SECONDARY_SPRINGS.head.stiffness, SECONDARY_SPRINGS.head.damping),
    offShoulder: new SpringAngle(SECONDARY_SPRINGS.offHand.stiffness, SECONDARY_SPRINGS.offHand.damping),
    offElbow: new SpringAngle(SECONDARY_SPRINGS.offHand.stiffness, SECONDARY_SPRINGS.offHand.damping),
    weapon: new SpringAngle(SECONDARY_SPRINGS.weapon.stiffness, SECONDARY_SPRINGS.weapon.damping),
    strikeArm: 'front',
    offArm: 'back',
    prevTorsoLean: 0,
    prevHipX: 0,
    prevArmAngle: 0,
    prevTime: 0,
    prevHitJitter: 0,
    pendingHeadImpulse: 0,
    initialized: false,
    torsoVel: 0,
    hipVel: 0,
    lungeAccel: 0,
    handVel: 0,
  };
}

const strikingArmCache = new WeakMap<Keyframe[], ArmSide>();

/**
 * Infer the striking arm from the authored keyframes: the arm with the larger
 * total shoulder + elbow sweep between windup and impact is the striker. The
 * other arm is the free off-hand.
 */
export function strikingArmFromKeyframes(keyframes: Keyframe[]): ArmSide {
  const cached = strikingArmCache.get(keyframes);
  if (cached) return cached;
  const windup = keyframes[1]?.pose ?? {};
  const impact = keyframes[2]?.pose ?? {};
  const frontScore =
    Math.abs(shortestAngleDelta(windup.armFront ?? impact.armFront ?? 0, impact.armFront ?? windup.armFront ?? 0)) +
    Math.abs(shortestAngleDelta(windup.elbowFront ?? impact.elbowFront ?? 0, impact.elbowFront ?? windup.elbowFront ?? 0));
  const backScore =
    Math.abs(shortestAngleDelta(windup.armBack ?? impact.armBack ?? 0, impact.armBack ?? windup.armBack ?? 0)) +
    Math.abs(shortestAngleDelta(windup.elbowBack ?? impact.elbowBack ?? 0, impact.elbowBack ?? windup.elbowBack ?? 0));
  const arm: ArmSide = frontScore >= backScore ? 'front' : 'back';
  strikingArmCache.set(keyframes, arm);
  return arm;
}

/** Counter-balance extension curve: subtle load in windup, peak at hit, settle in recovery. */
function strikeExtension(progress: number, strike: { windupEnd: number; impactEnd: number }): number {
  const p = clamp(progress, 0, 1);
  const windupEnd = Math.max(0.0001, strike.windupEnd);
  const impactEnd = Math.max(windupEnd + 0.0001, strike.impactEnd);
  if (p <= windupEnd) return 0.35 * smoothstep(p / windupEnd);
  if (p <= impactEnd) return 0.35 + 0.65 * smoothstep((p - windupEnd) / (impactEnd - windupEnd));
  return 1 - smoothstep((p - impactEnd) / Math.max(0.0001, 1 - impactEnd));
}

export interface SecondaryMotionInput {
  time: number;
  /** Sampled authored pose (before secondary offsets and hit jitter). */
  pose: JointPose;
  /** True while the fighter's hitstopTimer > 0: freeze spring integration. */
  paused: boolean;
  /** Defender hit-jitter timer: a rising edge adds a sharp head impulse. */
  hitJitter: number;
  /** Additive flinch severity used to scale the head impact impulse. */
  flinchIntensity?: number;
  /** High/head hits snap the head harder than body hits. */
  hitHeight?: 'high' | 'body';
  strike: { windupEnd: number; impactEnd: number; keyframes: Keyframe[] } | null;
  progress: number | null;
  weaponStrike: WeaponStrikeDef | null;
  /** Extra forward lunge in rig units (enemy lane lunge), used for head lag. */
  lungeRig?: number;
}

function armAngle(pose: JointPose, side: ArmSide): number {
  return side === 'front' ? pose.elbowFront : pose.elbowBack;
}

/**
 * Advance all secondary springs for one fighter and return angle offsets.
 * Call once per rendered frame. Paused frames keep current/velocity frozen.
 */
export function updateSecondaryMotion(
  state: SecondaryMotionState,
  input: SecondaryMotionInput,
): SecondaryOffsets {
  const { pose, time, paused } = input;
  const lungeRig = input.lungeRig ?? 0;
  const xPos = pose.hipX + lungeRig;

  const active = Boolean(input.strike && input.progress !== null);
  const frames = input.weaponStrike?.keyframes ?? input.strike?.keyframes ?? null;
  const activeArm = active && frames ? strikingArmFromKeyframes(frames) : null;

  if (!state.initialized) {
    state.initialized = true;
    state.prevTime = time;
    state.prevTorsoLean = pose.torsoLean;
    state.prevHipX = xPos;
    state.prevHitJitter = input.hitJitter;
    if (activeArm) state.strikeArm = activeArm;
    state.offArm = state.strikeArm === 'front' ? 'back' : 'front';
    state.prevArmAngle = armAngle(pose, state.strikeArm);
    return ZERO_SECONDARY_OFFSETS;
  }

  const hitTriggered = input.hitJitter > state.prevHitJitter + 0.0001;
  state.prevHitJitter = input.hitJitter;
  const severity = clamp(input.flinchIntensity ?? 1, 0.25, 1.35);
  const heightScale = input.hitHeight === 'body' ? 0.35 : 1;
  const headImpulse = -HEAD_HIT_IMPULSE * severity * heightScale;
  const rawDt = time - state.prevTime;
  state.prevTime = time;
  const dt = Number.isFinite(rawDt) ? Math.min(Math.max(rawDt, 0), 0.033) : 0;

  if (paused) {
    // Step A freeze gate: keep all spring currents and velocities untouched.
    // Queue a triggered hit impulse so it fires on the first unpaused frame.
    if (hitTriggered) state.pendingHeadImpulse += headImpulse;
    state.prevTorsoLean = pose.torsoLean;
    state.prevHipX = xPos;
    state.prevArmAngle = armAngle(pose, state.strikeArm);
    state.torsoVel = 0;
    state.hipVel = 0;
    state.lungeAccel = 0;
    state.handVel = 0;
    return currentOffsets(state);
  }

  if (dt <= 0) {
    if (hitTriggered) state.head.impulse(headImpulse);
    return currentOffsets(state);
  }

  const queuedImpulse = headImpulse + state.pendingHeadImpulse;
  state.pendingHeadImpulse = 0;
  if (Math.abs(queuedImpulse) > 0.0001) state.head.impulse(queuedImpulse);

  // --- core tracking: torso angular velocity and horizontal lunge acceleration.
  const rawTorsoVel = clamp((pose.torsoLean - state.prevTorsoLean) / dt, -900, 900);
  state.prevTorsoLean = pose.torsoLean;
  state.torsoVel += (rawTorsoVel - state.torsoVel) * Math.min(1, dt * 18);

  const rawHipVel = clamp((xPos - state.prevHipX) / dt, -800, 800);
  state.prevHipX = xPos;
  const nextHipVel = state.hipVel + (rawHipVel - state.hipVel) * Math.min(1, dt * 20);
  const rawAccel = clamp((nextHipVel - state.hipVel) / dt, -12000, 12000);
  state.lungeAccel += (rawAccel - state.lungeAccel) * Math.min(1, dt * 10);
  state.hipVel = nextHipVel;

  // --- head/neck tilt: counter-rotate against torso spin and forward lunge.
  const headTarget = clamp(
    -state.torsoVel * HEAD_TORSO_GAIN - state.lungeAccel * HEAD_LUNGE_GAIN,
    -HEAD_TARGET_MAX,
    HEAD_TARGET_MAX,
  );
  state.head.update(headTarget, dt);
  state.head.current = clamp(state.head.current, -HEAD_OFFSET_MAX, HEAD_OFFSET_MAX);

  // --- off-hand: drive the non-striking arm with a counter-balance pull-back.
  if (activeArm && activeArm !== state.strikeArm) {
    state.strikeArm = activeArm;
    state.handVel = 0;
    state.prevArmAngle = armAngle(pose, state.strikeArm);
  }
  const nextOffArm: ArmSide = state.strikeArm === 'front' ? 'back' : 'front';
  if (nextOffArm !== state.offArm) {
    state.offArm = nextOffArm;
    state.offShoulder.reset();
    state.offElbow.reset();
  }
  const extension = active && input.strike && input.progress !== null ? strikeExtension(input.progress, input.strike) : 0;
  const shoulderTarget = -OFFHAND_SHOULDER_PULL * extension;
  const elbowTarget = OFFHAND_ELBOW_PULL * extension;
  state.offShoulder.update(shoulderTarget, dt);
  state.offShoulder.current = clamp(state.offShoulder.current, -OFFHAND_OFFSET_MAX, OFFHAND_OFFSET_MAX);
  state.offElbow.update(elbowTarget, dt);
  state.offElbow.current = clamp(state.offElbow.current, -OFFHAND_OFFSET_MAX, OFFHAND_OFFSET_MAX);

  // --- weapon/wrist tilt: lag hand angular velocity, then whip and rebound.
  const currentArmAngle = armAngle(pose, state.strikeArm);
  const rawHandVel = clamp(shortestAngleDelta(state.prevArmAngle, currentArmAngle) / dt, -3600, 3600);
  state.prevArmAngle = currentArmAngle;
  state.handVel += (rawHandVel - state.handVel) * Math.min(1, dt * 22);
  const weaponTarget = clamp(-state.handVel * WEAPON_ANGVEL_GAIN, -WEAPON_TARGET_MAX, WEAPON_TARGET_MAX);
  state.weapon.update(weaponTarget, dt);
  state.weapon.current = clamp(state.weapon.current, -WEAPON_OFFSET_MAX, WEAPON_OFFSET_MAX);

  return currentOffsets(state);
}

function currentOffsets(state: SecondaryMotionState): SecondaryOffsets {
  return {
    head: state.head.current,
    armFront: state.offArm === 'front' ? state.offShoulder.current : 0,
    elbowFront: state.offArm === 'front' ? state.offElbow.current : 0,
    armBack: state.offArm === 'back' ? state.offShoulder.current : 0,
    elbowBack: state.offArm === 'back' ? state.offElbow.current : 0,
    weaponTilt: state.weapon.current,
  };
}

/** Apply secondary offsets at the final angle stage, before forward kinematics. */
export function withSecondaryOffsets(pose: JointPose, offsets: SecondaryOffsets): JointPose {
  if (
    offsets.head === 0 &&
    offsets.armFront === 0 &&
    offsets.elbowFront === 0 &&
    offsets.armBack === 0 &&
    offsets.elbowBack === 0
  ) {
    return pose;
  }
  return {
    ...pose,
    head: pose.head + offsets.head,
    armFront: pose.armFront + offsets.armFront,
    elbowFront: pose.elbowFront + offsets.elbowFront,
    armBack: pose.armBack + offsets.armBack,
    elbowBack: pose.elbowBack + offsets.elbowBack,
  };
}

/** Reset a spring state back to rest, keeping the same object identity. */
export function resetSecondaryMotionState(state: SecondaryMotionState): void {
  state.head.reset();
  state.offShoulder.reset();
  state.offElbow.reset();
  state.weapon.reset();
  state.strikeArm = 'front';
  state.offArm = 'back';
  state.prevTorsoLean = 0;
  state.prevHipX = 0;
  state.prevArmAngle = 0;
  state.prevTime = 0;
  state.prevHitJitter = 0;
  state.pendingHeadImpulse = 0;
  state.initialized = false;
  state.torsoVel = 0;
  state.hipVel = 0;
  state.lungeAccel = 0;
  state.handVel = 0;
}
