// SPDX-License-Identifier: MIT
// Procedural animation: continuous, speed-driven locomotion that never repeats
// a baked frame. Useful when a game needs walk/run/sprint at arbitrary speeds,
// or when a clip needs secondary motion on top of it.

import { clamp, damp, lerp, mod, TAU } from './math.js';
import { BASIC_POSE } from './skeleton.js';

function withBase(rotations) {
  return { root: { x: 0, y: 0, rot: 0 }, rotations: { ...BASIC_POSE, ...rotations } };
}

/** One leg of a side-view gait cycle. `phase` wraps at 1. */
function legCycle(phase, { swing = 26, kneeBend = 34, footFollow = 0.8 } = {}) {
  const p = mod(phase, 1);
  const swingTerm = Math.cos(p * TAU);
  const thigh = -swing * swingTerm;
  const knee = 5 + kneeBend * Math.max(0, Math.sin((p - 0.55) * TAU));
  const foot = -(thigh + knee) * footFollow;
  return { thigh, knee, foot };
}

/**
 * A walking pose for gait phase 0..1.
 * Left leg leads at phase 0; the contralateral arm swings forward with it.
 */
export function buildWalkPose(phase = 0, options = {}) {
  const {
    stride = 1,
    armSwing = 1,
    bob = 2.2,
    lean = 3,
    kneeBend = 34,
  } = options;
  const p = mod(phase, 1);
  const legL = legCycle(p, { swing: 24 * stride, kneeBend });
  const legR = legCycle(p + 0.5, { swing: 24 * stride, kneeBend });
  const armAmp = 20 * armSwing;
  const armCos = Math.cos(p * TAU);
  const bobY = -bob * Math.abs(Math.sin(p * TAU));
  const sway = Math.sin(p * TAU) * 1.6 * armSwing;

  return {
    root: { x: 0, y: bobY, rot: lean },
    rotations: {
      ...BASIC_POSE,
      'thigh.L': legL.thigh,
      'shin.L': legL.knee,
      'foot.L': legL.foot,
      'thigh.R': legR.thigh,
      'shin.R': legR.knee,
      'foot.R': legR.foot,
      'upperArm.R': -armAmp * armCos,
      'foreArm.R': -18 - 10 * Math.max(0, -armCos),
      'upperArm.L': armAmp * armCos,
      'foreArm.L': -18 - 10 * Math.max(0, armCos),
      'spine': 2 + sway * 0.3,
      'chest': -1 - sway * 0.2,
      'neck': 1,
      'head': -sway * 0.5,
    },
  };
}

/** A running pose: longer stride, forward lean, elbows bent, two flight phases. */
export function buildRunPose(phase = 0, options = {}) {
  const {
    stride = 1.5,
    armSwing = 1.6,
    bob = 5,
    lean = 13,
    kneeBend = 62,
  } = options;
  const p = mod(phase, 1);
  const legL = legCycle(p, { swing: 30 * stride, kneeBend });
  const legR = legCycle(p + 0.5, { swing: 30 * stride, kneeBend });
  const armAmp = 34 * armSwing;
  const armCos = Math.cos(p * TAU);
  const bobY = -bob * (0.5 - 0.5 * Math.cos(p * TAU * 2));

  return {
    root: { x: 0, y: bobY, rot: lean },
    rotations: {
      ...BASIC_POSE,
      'thigh.L': legL.thigh - 6,
      'shin.L': legL.knee,
      'foot.L': legL.foot,
      'thigh.R': legR.thigh - 6,
      'shin.R': legR.knee,
      'foot.R': legR.foot,
      'upperArm.R': -armAmp * armCos - 8,
      'foreArm.R': -70 - 15 * armCos,
      'upperArm.L': armAmp * armCos - 8,
      'foreArm.L': -70 + 15 * armCos,
      'hand.R': -10,
      'hand.L': -10,
      'spine': 3,
      'chest': -2,
      'neck': 2,
      'head': -3,
    },
  };
}

/** Breathing idle with a slow weight shift — no baked keyframes needed. */
export function buildIdlePose(time = 0, options = {}) {
  const { breath = 1, sway = 1, speed = 1 } = options;
  const t = time * speed;
  const b = Math.sin(t * 1.7) * breath;
  const s = Math.sin(t * 0.55) * sway;
  const s2 = Math.sin(t * 0.55 + 1.2) * sway;
  return {
    root: { x: 0, y: -0.6 * Math.abs(Math.sin(t * 1.7)), rot: 0 },
    rotations: {
      ...BASIC_POSE,
      spine: 2 - b * 0.8 + s * 0.6,
      chest: -1 + b * 1.2,
      neck: 1 - b * 0.4,
      head: -s * 1.2,
      'upperArm.L': -9 + s2 * 1.4,
      'foreArm.L': -12 - b * 2,
      'upperArm.R': 7 - s2 * 1.4,
      'foreArm.R': -16 + b * 2,
      'thigh.L': -4 + s * 0.5,
      'thigh.R': 3 - s * 0.5,
      'shin.L': 7,
      'shin.R': 4,
    },
  };
}

/** Airborne pose: tuck on the way up, reach on the way down. */
export function buildAirPose(vy = 0, options = {}) {
  const rise = clamp(-vy / (options.vyScale || 600), -1, 1);
  return {
    root: { x: 0, y: 0, rot: lerp(-4, 8, rise) },
    rotations: {
      ...BASIC_POSE,
      'thigh.L': -38 - rise * 12,
      'shin.L': 55 + rise * 20,
      'foot.L': 12,
      'thigh.R': 12 - rise * 18,
      'shin.R': 26,
      'foot.R': -6,
      'upperArm.L': 26,
      'foreArm.L': -24,
      'upperArm.R': -42,
      'foreArm.R': -52,
      'spine': 3,
      'chest': -2,
      'neck': 3,
      'head': -2,
    },
  };
}

/**
 * Speed-driven locomotion: idle <-> walk <-> run <-> sprint, cross-dissolved
 * continuously and smoothed so no discontinuity is visible when the speed
 * changes abruptly.
 */
export class ProceduralLocomotion {
  constructor(options = {}) {
    this.strideLength = options.strideLength || 62; // px of travel per gait cycle
    this.smoothing = options.smoothing ?? 14;
    this.phase = 0;
    this.clock = 0;
    this.grounded = true;
    this.airTime = 0;
    this.pose = withBase({});
    this.blend = 0;
    this.speed = 0;
  }

  update(dt, state = {}) {
    const speed = Math.max(0, state.speed || 0);
    const grounded = state.grounded !== false;
    this.clock += dt;
    this.speed = speed;
    this.airTime = grounded ? 0 : this.airTime + dt;

    // Gait advances with distance travelled, not with time, so the feet never
    // skate: at any speed the walk keeps the same stride length.
    this.phase = mod(this.phase + (speed * dt) / this.strideLength, 1);

    let target;
    if (!grounded && this.airTime > 0.06) {
      target = buildAirPose(state.vy || 0);
    } else if (speed < 2) {
      target = buildIdlePose(this.clock, state.idle || {});
    } else {
      const walk = buildWalkPose(this.phase, { stride: 1 });
      const run = buildRunPose(this.phase, {});
      const runBlend = clamp((speed - this.strideLength * 0.55) / (this.strideLength * 0.9));
      const rotations = {};
      for (const bone of Object.keys(BASIC_POSE)) {
        rotations[bone] = lerp(walk.rotations[bone] ?? BASIC_POSE[bone], run.rotations[bone] ?? BASIC_POSE[bone], runBlend);
      }
      target = {
        root: {
          x: lerp(walk.root.x, run.root.x, runBlend),
          y: lerp(walk.root.y, run.root.y, runBlend),
          rot: lerp(walk.root.rot, run.root.rot, runBlend),
        },
        rotations,
      };
      this.blend = runBlend;
    }

    const lambda = this.smoothing;
    const smoothed = { root: { ...target.root }, rotations: {} };
    for (const [bone, value] of Object.entries(target.rotations)) {
      smoothed.rotations[bone] = damp(this.pose.rotations[bone] ?? value, value, lambda, dt);
    }
    smoothed.root.x = damp(this.pose.root.x, target.root.x, lambda, dt);
    smoothed.root.y = damp(this.pose.root.y, target.root.y, lambda, dt);
    smoothed.root.rot = damp(this.pose.root.rot, target.root.rot, lambda, dt);
    this.pose = smoothed;
    this.grounded = grounded;
    return this.pose;
  }
}

/** Critically damped spring, for tails, weapons and secondary limb motion. */
export class Spring {
  constructor(value = 0, { stiffness = 120, damping = 18, mass = 1 } = {}) {
    this.value = value;
    this.target = value;
    this.velocity = 0;
    this.stiffness = stiffness;
    this.damping = damping;
    this.mass = mass;
  }

  update(target, dt) {
    this.target = target;
    const force = (target - this.value) * this.stiffness;
    const dampingForce = -this.velocity * this.damping;
    const accel = (force + dampingForce) / this.mass;
    this.velocity += accel * dt;
    this.value += this.velocity * dt;
    return this.value;
  }

  impulse(amount) {
    this.velocity += amount;
    return this;
  }
}

/**
 * Secondary motion: a small spring network that lags selected bones behind the
 * body's world-space velocity. Add it on top of any clip for extra fluidity.
 */
export class SecondaryMotion {
  constructor({ bones = { 'head': 0.35, 'hand.R': 0.5, 'hand.L': 0.4 }, stiffness = 90, damping = 14 } = {}) {
    this.springs = {};
    for (const [bone, scale] of Object.entries(bones)) {
      this.springs[bone] = { spring: new Spring(0, { stiffness, damping }), scale, axis: 'x' };
    }
  }

  /** @param {{x:number,y:number}} velocity world velocity in px/s */
  update(dt, velocity = { x: 0, y: 0 }) {
    for (const [bone, entry] of Object.entries(this.springs)) {
      const target = clamp(-velocity.x / 520, -1, 1) * 12 * entry.scale;
      entry.spring.update(target, dt);
      entry.value = entry.spring.value;
    }
    return this;
  }

  apply(pose) {
    const rotations = { ...pose.rotations };
    for (const [bone, entry] of Object.entries(this.springs)) {
      rotations[bone] = (rotations[bone] ?? BASIC_POSE[bone] ?? 0) + (entry.value || 0);
    }
    return { root: { ...pose.root }, rotations };
  }
}

/** One-call helper for procedural poses by name. */
export function proceduralPose(kind, time, options = {}) {
  if (kind === 'idle') return buildIdlePose(time, options);
  if (kind === 'walk') return buildWalkPose(time, options);
  if (kind === 'run') return buildRunPose(time, options);
  if (kind === 'air') return buildAirPose(options.vy || 0, options);
  return buildIdlePose(time, options);
}
