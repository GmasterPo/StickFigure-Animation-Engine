/**
 * Shared skeleton proportions, vector helpers and two-bone IK for the rig and
 * the pose authoring helpers. Angle convention: 0 = down, +90 = forward (+X),
 * +180 = up. Coordinates use rig units where total height H = 100.
 */

export interface Vec {
  x: number;
  y: number;
}

export interface TwoBoneSolution {
  mid: Vec;
  end: Vec;
}

export const DEG = Math.PI / 180;

// Proportions from the spec, relative to total height H = 100 rig units.
export const RIG_HEIGHT = 100;
export const TORSO_LEN = 0.32 * RIG_HEIGHT;
export const UPPER_ARM = 0.16 * RIG_HEIGHT;
export const FOREARM = 0.16 * RIG_HEIGHT;
export const THIGH = 0.22 * RIG_HEIGHT;
export const SHIN = 0.22 * RIG_HEIGHT;
export const LEG_LENGTH = THIGH + SHIN;
/** Leg IK cap: keep a small knee bend so stacked offsets never snap the leg straight. */
export const LEG_MAX_REACH = LEG_LENGTH * 0.98;
export const FOOT = 9;
export const SHOULDER_T = 0.84;
export const SHOULDER_WIDTH = 4.4;
export const HIP_WIDTH = 2.4;

/** Leg pole: knees always bend forward (+X), never backward or inverted. */
export const LEG_POLE: Vec = { x: 1, y: -0.2 };
/** Arm pole: elbows drop down and tuck toward the ribs. */
export const ARM_POLE: Vec = { x: 0, y: 1 };

/** Unit vector for the spec convention: 0 = down, +90 = forward (+X), +180 = up. */
export function dir(deg: number): Vec {
  const r = deg * DEG;
  return { x: Math.sin(r), y: Math.cos(r) };
}

export function add(a: Vec, b: Vec): Vec {
  return { x: a.x + b.x, y: a.y + b.y };
}

export function sub(a: Vec, b: Vec): Vec {
  return { x: a.x - b.x, y: a.y - b.y };
}

export function mul(v: Vec, scale: number): Vec {
  return { x: v.x * scale, y: v.y * scale };
}

/** Absolute segment angle in the pose convention from a vector (0 = down, +90 = forward). */
export function angleOf(v: Vec): number {
  return Math.atan2(v.x, v.y) / DEG;
}

/**
 * Analytic two-bone IK solver.
 *
 * The mid joint bends toward `pole` (a direction hint, not a target point).
 * The end joint is clamped to the reachable range [|upper-lower|, upper+lower]
 * so the limb never hyperextends or folds through itself.
 */
export function solveTwoBoneIK(
  root: Vec,
  target: Vec,
  upper: number,
  lower: number,
  pole: Vec,
  maxReach = upper + lower - 0.05,
): TwoBoneSolution {
  const dx = target.x - root.x;
  const dy = target.y - root.y;
  const raw = Math.hypot(dx, dy);
  const minReach = Math.abs(upper - lower) + 0.5;
  const maxAllowed = upper + lower - 0.05;
  const cappedReach = Math.min(maxAllowed, Math.max(minReach, Number.isFinite(maxReach) ? maxReach : maxAllowed));
  const dist = Math.min(cappedReach, Math.max(minReach, raw));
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
