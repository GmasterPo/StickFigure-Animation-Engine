// SPDX-License-Identifier: MIT
// Bone hierarchy + forward kinematics for the default stick humanoid.
//
// Angle convention: 0deg points right (+X), 90deg points down (+Y, canvas
// coordinates are y-down). Every bone stores a *rest* angle relative to its
// parent; animation data stores a delta on top of that rest angle. This keeps
// animation JSON readable ("raise the upper arm by -90" reads like the motion)
// and lets any clip animate only the bones it cares about.

import { DEG2RAD } from './math.js';

/**
 * The canonical rig. All four repositories use exactly this skeleton, so a clip
 * authored for one repository can be played by any of them.
 *
 * `depth: 'far'` limbs are rendered behind the torso with reduced opacity,
 * which is what gives a flat stick figure its sense of depth.
 */
export const HUMANOID_SKELETON = {
  name: 'stick-humanoid',
  version: 1,
  units: 'px',
  // Standing height in px, hip at y=0, ground at y=+height/2. Informational.
  height: 112,
  bones: [
    { name: 'root', parent: null, length: 0, rest: 0, width: 0, kind: 'root' },
    { name: 'pelvis', parent: 'root', length: 6, rest: -90, width: 10 },
    { name: 'spine', parent: 'pelvis', length: 22, rest: 0, width: 10 },
    { name: 'chest', parent: 'spine', length: 18, rest: 0, width: 11 },
    { name: 'neck', parent: 'chest', length: 5, rest: 0, width: 7 },
    { name: 'head', parent: 'neck', length: 12, rest: 0, width: 0, radius: 8.5 },

    { name: 'upperArm.L', parent: 'chest', length: 17, rest: 180, offset: [13, -1.5], width: 6, depth: 'far' },
    { name: 'foreArm.L', parent: 'upperArm.L', length: 15, rest: 0, width: 5.5, depth: 'far' },
    { name: 'hand.L', parent: 'foreArm.L', length: 5, rest: 0, width: 4.5, depth: 'far' },

    { name: 'upperArm.R', parent: 'chest', length: 17, rest: 180, offset: [13, 1.5], width: 6, depth: 'near' },
    { name: 'foreArm.R', parent: 'upperArm.R', length: 15, rest: 0, width: 5.5, depth: 'near' },
    { name: 'hand.R', parent: 'foreArm.R', length: 5, rest: 0, width: 4.5, depth: 'near' },

    { name: 'thigh.L', parent: 'root', length: 20, rest: 90, width: 8.5, depth: 'far' },
    { name: 'shin.L', parent: 'thigh.L', length: 20, rest: 0, width: 7.5, depth: 'far' },
    { name: 'foot.L', parent: 'shin.L', length: 9, rest: -90, width: 5.5, depth: 'far' },

    { name: 'thigh.R', parent: 'root', length: 20, rest: 90, width: 8.5, depth: 'near' },
    { name: 'shin.R', parent: 'thigh.R', length: 20, rest: 0, width: 7.5, depth: 'near' },
    { name: 'foot.R', parent: 'shin.R', length: 9, rest: -90, width: 5.5, depth: 'near' },
  ],
  // Back-to-front painting order. Far limbs first, then the torso, then the
  // near limbs so the body reads clearly at small sizes.
  drawOrder: [
    'thigh.L', 'shin.L', 'foot.L',
    'upperArm.L', 'foreArm.L', 'hand.L',
    'pelvis', 'spine', 'chest', 'neck', 'head',
    'thigh.R', 'shin.R', 'foot.R',
    'upperArm.R', 'foreArm.R', 'hand.R',
  ],
};

/**
 * Neutral standing pose deltas, in degrees. Clips are authored on top of this
 * so a clip only has to describe what is unusual about it; unspecified bones
 * always fall back to this relaxed stance rather than a stiff T-pose.
 */
export const BASIC_POSE = {
  'pelvis': 0,
  'spine': 2,
  'chest': -1,
  'neck': 1,
  'head': 0,
  'upperArm.L': -9,
  'foreArm.L': -12,
  'hand.L': 4,
  'upperArm.R': 7,
  'foreArm.R': -16,
  'hand.R': -3,
  'thigh.L': -4,
  'shin.L': 7,
  'foot.L': -3,
  'thigh.R': 3,
  'shin.R': 4,
  'foot.R': -1,
};

/** Create an empty pose object (root at the origin, all bones at rest). */
export function createPose(root = { x: 0, y: 0, rot: 0 }) {
  return {
    root: { x: root.x || 0, y: root.y || 0, rot: root.rot || 0 },
    rotations: {},
  };
}

/** A pose holding the neutral stance. */
export function restPose() {
  return { root: { x: 0, y: 0, rot: 0 }, rotations: { ...BASIC_POSE } };
}

export class Skeleton {
  constructor(def = HUMANOID_SKELETON) {
    this.def = def;
    this.name = def.name;
    this.height = def.height;
    this.bones = def.bones.map((b, index) => ({
      index,
      name: b.name,
      parent: b.parent,
      parentIndex: def.bones.findIndex((p) => p.name === b.parent),
      length: b.length || 0,
      rest: b.rest || 0,
      offset: b.offset || null,
      width: b.width || 6,
      radius: b.radius || 0,
      depth: b.depth || (b.name.endsWith('.L') ? 'far' : b.name.endsWith('.R') ? 'near' : 'body'),
      kind: b.kind || 'bone',
    }));
    this.byName = new Map(this.bones.map((b) => [b.name, b]));
    this.names = this.bones.map((b) => b.name);
    this.drawOrder = (def.drawOrder || this.names).slice();
    this.basePose = { ...BASIC_POSE };
  }

  /** Every pose channel is optional; anything missing falls back to rest. */
  normalizePose(pose = {}) {
    const rotations = {};
    for (const bone of this.bones) {
      const delta = pose.rotations ? pose.rotations[bone.name] : undefined;
      rotations[bone.name] = Number.isFinite(delta) ? delta : bone.rest !== 0 ? 0 : 0;
    }
    const root = pose.root || {};
    return {
      root: {
        x: Number.isFinite(root.x) ? root.x : 0,
        y: Number.isFinite(root.y) ? root.y : 0,
        rot: Number.isFinite(root.rot) ? root.rot : 0,
      },
      rotations,
    };
  }

  /**
   * Forward kinematics. Returns world-space bone segments:
   * `{ bones: { name: { start, end, angle, width, radius, depth } }, order }`.
   */
  resolve(pose = restPose()) {
    const bones = {};
    const order = [];
    const rotations = pose.rotations || {};

    for (const bone of this.bones) {
      const delta = Number.isFinite(rotations[bone.name]) ? rotations[bone.name] : 0;
      const parent = bone.parentIndex >= 0 ? bones[bone.parent] : null;
      let startX, startY, parentAngle;

      if (parent) {
        const along = bone.offset ? bone.offset[0] : this.byName.get(bone.parent).length;
        const side = bone.offset ? bone.offset[1] || 0 : 0;
        const rad = parent.angle * DEG2RAD;
        const dx = Math.cos(rad);
        const dy = Math.sin(rad);
        startX = parent.start.x + dx * along - dy * side;
        startY = parent.start.y + dy * along + dx * side;
        parentAngle = parent.angle;
      } else {
        startX = pose.root ? pose.root.x : 0;
        startY = pose.root ? pose.root.y : 0;
        parentAngle = 0;
      }

      const angle = bone.kind === 'root' ? (pose.root ? pose.root.rot || 0 : 0) : parentAngle + bone.rest + delta;
      const rad = angle * DEG2RAD;
      const end = { x: startX + Math.cos(rad) * bone.length, y: startY + Math.sin(rad) * bone.length };

      bones[bone.name] = {
        name: bone.name,
        start: { x: startX, y: startY },
        end,
        angle,
        length: bone.length,
        width: bone.width,
        radius: bone.radius,
        depth: bone.depth,
        kind: bone.kind,
      };
      order.push(bone.name);
    }

    return { bones, order, root: pose.root || { x: 0, y: 0, rot: 0 } };
  }

  /** World position at `t` (0..1) along a bone. */
  pointOn(name, t = 1, pose = restPose()) {
    const { bones } = this.resolve(pose);
    const b = bones[name];
    if (!b) throw new Error(`Unknown bone "${name}"`);
    return { x: b.start.x + (b.end.x - b.start.x) * t, y: b.start.y + (b.end.y - b.start.y) * t };
  }

  /** World-space head centre (or any bone end) for camera/collision work. */
  joint(name, pose = restPose()) {
    const { bones } = this.resolve(pose);
    const b = bones[name];
    if (!b) throw new Error(`Unknown bone "${name}"`);
    return { ...b.end };
  }

  /** Axis-aligned bounds of a resolved pose, useful for camera framing. */
  bounds(pose = restPose()) {
    const { bones } = this.resolve(pose);
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const name of Object.keys(bones)) {
      const b = bones[name];
      for (const p of [b.start, b.end]) {
        minX = Math.min(minX, p.x);
        minY = Math.min(minY, p.y);
        maxX = Math.max(maxX, p.x);
        maxY = Math.max(maxY, p.y);
      }
      const r = b.radius || 0;
      if (r) {
        minX = Math.min(minX, b.end.x - r);
        minY = Math.min(minY, b.end.y - r);
        maxX = Math.max(maxX, b.end.x + r);
        maxY = Math.max(maxY, b.end.y + r);
      }
    }
    return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY };
  }

  /** Convert a pose authored for "facing right" into a mirrored facing. */
  mirrorPose(pose, facing = -1) {
    if (facing >= 0) return { root: { ...pose.root }, rotations: { ...pose.rotations } };
    return {
      root: { x: pose.root.x, y: pose.root.y, rot: 180 - (pose.root.rot || 0) },
      rotations: { ...pose.rotations },
    };
  }
}

export const defaultSkeleton = new Skeleton();
export const createSkeleton = (def) => new Skeleton(def);
