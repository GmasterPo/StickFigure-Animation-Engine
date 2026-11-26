// SPDX-License-Identifier: MIT
// Canvas 2D renderer: tapered round-capped limbs, depth-dimmed far limbs and
// optional motion trails. Deliberately dependency free so it drops into any
// HTML5 game loop.

import { clamp, DEG2RAD, lerp, mod } from './math.js';
import { defaultSkeleton } from './skeleton.js';

export const CANVAS_STYLE = {
  stroke: '#f2f5f9',
  farStroke: '#7f8a9b',
  headFill: '#f2f5f9',
  headStroke: 'rgba(0,0,0,0.35)',
  joint: 'rgba(20,24,31,0.55)',
  lineScale: 1,
  headScale: 1,
  alpha: 1,
  groundShadow: 'rgba(0,0,0,0.35)',
  gravityLine: 'rgba(120,170,255,0.35)',
};

function parseColor(hex) {
  if (typeof hex !== 'string') return null;
  const clean = hex.replace('#', '');
  if (clean.length !== 6 && clean.length !== 3) return null;
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  return {
    r: parseInt(full.slice(0, 2), 16),
    g: parseInt(full.slice(2, 4), 16),
    b: parseInt(full.slice(4, 6), 16),
  };
}

function mixColor(a, b, t) {
  const ca = parseColor(a);
  const cb = parseColor(b);
  if (!ca || !cb) return t < 0.5 ? a : b;
  const r = Math.round(lerp(ca.r, cb.r, t));
  const g = Math.round(lerp(ca.g, cb.g, t));
  const bl = Math.round(lerp(ca.b, cb.b, t));
  return `rgb(${r}, ${g}, ${bl})`;
}

export class CanvasRenderer {
  constructor(target, options = {}) {
    this.canvas = target && target.canvas ? target.canvas : target;
    this.ctx = target && target.canvas ? target : target && target.getContext ? target.getContext('2d') : null;
    if (!this.ctx) throw new Error('CanvasRenderer needs a <canvas> or a 2D context');
    this.skeleton = options.skeleton || defaultSkeleton;
    this.style = { ...CANVAS_STYLE, ...(options.style || {}) };
    this.width = this.canvas.width || 0;
    this.height = this.canvas.height || 0;
  }

  /** Resize the backing store for the device pixel ratio. Returns css size. */
  resize(width, height, dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1) {
    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(height * dpr);
    if (this.canvas.style) {
      this.canvas.style.width = `${width}px`;
      this.canvas.style.height = `${height}px`;
    }
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.width = width;
    this.height = height;
    this.dpr = dpr;
    return { width, height };
  }

  clear(color) {
    const { ctx } = this;
    ctx.save();
    ctx.setTransform(this.dpr || 1, 0, 0, this.dpr || 1, 0, 0);
    ctx.clearRect(0, 0, this.width || this.canvas.width, this.height || this.canvas.height);
    if (color) {
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, this.width || this.canvas.width, this.height || this.canvas.height);
    }
    ctx.restore();
  }

  /**
   * Draw a pose.
   * @param {object} pose
   * @param {object} [options]
   * @param {number} [options.x] screen x of the hip
   * @param {number} [options.y] screen y of the hip
   * @param {number} [options.scale]
   * @param {1|-1} [options.facing]
   * @param {number} [options.alpha]
   * @param {number} [options.groundY] draws a contact shadow when provided
   */
  draw(pose, options = {}) {
    const style = { ...this.style, ...(options.style || {}) };
    const { ctx } = this;
    const scale = options.scale ?? 1;
    const facing = options.facing === -1 ? -1 : 1;
    const alpha = clamp((options.alpha ?? 1) * (style.alpha ?? 1));
    if (alpha <= 0.001) return;

    const resolved = this.skeleton.resolve(pose);
    const root = pose.root || { x: 0, y: 0, rot: 0 };

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.translate(options.x || 0, options.y || 0);
    ctx.scale(facing * scale, scale);
    ctx.translate(root.x || 0, root.y || 0);

    if (options.groundY !== undefined && style.groundShadow) {
      ctx.save();
      ctx.globalAlpha = alpha * 0.5;
      ctx.fillStyle = style.groundShadow;
      ctx.beginPath();
      ctx.ellipse(0, options.groundY - (options.y || 0), 20, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    const lineScale = style.lineScale ?? 1;
    for (const name of this.skeleton.drawOrder) {
      const bone = resolved.bones[name];
      if (!bone || bone.kind === 'root') continue;
      const far = bone.depth === 'far';
      ctx.strokeStyle = far ? style.farStroke : style.stroke;
      ctx.fillStyle = far ? style.farStroke : style.stroke;
      ctx.lineWidth = bone.width * lineScale * (far ? 0.92 : 1);

      if (bone.radius) {
        // Head: a filled circle at the end of the head bone.
        const r = bone.radius * (style.headScale || 1);
        ctx.beginPath();
        ctx.arc(bone.end.x, bone.end.y, r, 0, Math.PI * 2);
        ctx.fillStyle = style.headFill;
        ctx.fill();
        if (style.headStroke) {
          ctx.lineWidth = 1.2;
          ctx.strokeStyle = style.headStroke;
          ctx.stroke();
        }
        // Neck stub from the bone start to the circle edge.
        ctx.beginPath();
        ctx.moveTo(bone.start.x, bone.start.y);
        ctx.lineTo(bone.end.x, bone.end.y);
        ctx.strokeStyle = far ? style.farStroke : style.stroke;
        ctx.lineWidth = bone.width;
        ctx.stroke();
        continue;
      }

      ctx.beginPath();
      ctx.moveTo(bone.start.x, bone.start.y);
      ctx.lineTo(bone.end.x, bone.end.y);
      ctx.stroke();

      if (options.joints) {
        ctx.save();
        ctx.globalAlpha = alpha * 0.5;
        ctx.fillStyle = style.joint;
        ctx.beginPath();
        ctx.arc(bone.end.x, bone.end.y, Math.max(1, bone.width * 0.28), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    if (options.velocityLine && options.velocity) {
      ctx.strokeStyle = style.gravityLine;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(options.velocity.x * 0.08, options.velocity.y * 0.08);
      ctx.stroke();
    }

    ctx.restore();
  }

  /** Draw several poses with a taper; used for motion trails and smears. */
  drawTrail(poses, options = {}) {
    poses.forEach((entry, index) => {
      const t = (index + 1) / poses.length;
      const pose = entry.pose || entry;
      this.draw(pose, {
        ...options,
        alpha: (options.alpha ?? 1) * t * 0.35,
        style: {
          ...(options.style || {}),
          stroke: options.trailColor || mixColor(this.style.stroke, this.style.farStroke, 0.6),
          farStroke: options.trailColor || this.style.farStroke,
          headFill: options.trailColor || this.style.stroke,
        },
      });
    });
  }
}

/**
 * Fixed-length pose history for motion trails / afterimages.
 *
 * ```js
 * const trail = new MotionTrail(14);
 * trail.push(pose);
 * renderer.drawTrail(trail.poses, { x, y, facing, scale });
 * ```
 */
export class MotionTrail {
  constructor(length = 12) {
    this.length = length;
    this.poses = [];
  }

  push(pose) {
    this.poses.push({ root: { ...pose.root }, rotations: { ...pose.rotations } });
    while (this.poses.length > this.length) this.poses.shift();
    return this;
  }

  clear() {
    this.poses.length = 0;
    return this;
  }
}

/** Draw a simple ground line with parallax ticks (handy for examples). */
export function drawGround(ctx, { width, y, color = '#232a36', tick = '#2f3947' }) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, y);
  ctx.lineTo(width, y);
  ctx.stroke();
  ctx.strokeStyle = tick;
  ctx.lineWidth = 1;
  for (let x = mod(-performanceLikeTime(), 60); x < width; x += 60) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 14, y + 8);
    ctx.stroke();
  }
  ctx.restore();
}

function performanceLikeTime() {
  if (typeof performance !== 'undefined') return performance.now() * 0.02;
  return Date.now() * 0.02;
}

export const blendColor = mixColor;
export const rotateDeg = (deg) => deg * DEG2RAD;
