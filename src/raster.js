// SPDX-License-Identifier: MIT
// Tiny software rasteriser. It draws a posed skeleton into an RGBA buffer so
// the asset bakers can produce real PNG sprite sheets without a browser, a GPU
// or any external dependency.

import { clamp } from './math.js';
import { defaultSkeleton } from './skeleton.js';

export const RASTER_STYLE = {
  stroke: [242, 245, 249, 255],
  far: [125, 137, 155, 255],
  head: [242, 245, 249, 255],
  shadow: null,
};

function blend(data, index, color, coverage) {
  if (coverage <= 0) return;
  const a = clamp(coverage) * (color[3] === undefined ? 255 : color[3]) / 255;
  const dstA = data[index + 3] / 255;
  const outA = a + dstA * (1 - a);
  if (outA <= 0) return;
  for (let c = 0; c < 3; c += 1) {
    data[index + c] = (color[c] * a + data[index + c] * dstA * (1 - a)) / outA;
  }
  data[index + 3] = outA * 255;
}

function drawCircle(data, width, height, cx, cy, radius, color) {
  const minX = Math.max(0, Math.floor(cx - radius - 1));
  const maxX = Math.min(width - 1, Math.ceil(cx + radius + 1));
  const minY = Math.max(0, Math.floor(cy - radius - 1));
  const maxY = Math.min(height - 1, Math.ceil(cy + radius + 1));
  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      const coverage = clamp(radius + 0.5 - d);
      blend(data, (y * width + x) * 4, color, coverage);
    }
  }
}

function drawCapsule(data, width, height, x1, y1, x2, y2, radius, color) {
  const minX = Math.max(0, Math.floor(Math.min(x1, x2) - radius - 1));
  const maxX = Math.min(width - 1, Math.ceil(Math.max(x1, x2) + radius + 1));
  const minY = Math.max(0, Math.floor(Math.min(y1, y2) - radius - 1));
  const maxY = Math.min(height - 1, Math.ceil(Math.max(y1, y2) + radius + 1));
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy || 1e-6;
  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      const px = x + 0.5 - x1;
      const py = y + 0.5 - y1;
      const t = clamp((px * dx + py * dy) / lenSq);
      const d = Math.hypot(px - dx * t, py - dy * t);
      const coverage = clamp(radius + 0.5 - d);
      blend(data, (y * width + x) * 4, color, coverage);
    }
  }
}

/**
 * Rasterise one pose.
 * @returns {{ data: Uint8ClampedArray, width: number, height: number }}
 */
export function renderPoseToRGBA(pose, options = {}) {
  const skeleton = options.skeleton || defaultSkeleton;
  const width = options.width || 128;
  const height = options.height || 128;
  const scale = options.scale ?? 1;
  const facing = options.facing === -1 ? -1 : 1;
  const originX = options.originX ?? width / 2;
  const originY = options.originY ?? height * 0.66;
  const style = { ...RASTER_STYLE, ...(options.style || {}) };
  const root = pose.root || { x: 0, y: 0, rot: 0 };
  const data = new Uint8ClampedArray(width * height * 4);

  const resolved = skeleton.resolve(pose);
  const toX = (x) => originX + facing * (x + (root.x || 0)) * scale;
  const toY = (y) => originY + (y + (root.y || 0)) * scale;

  if (style.shadow) {
    const groundY = toY(options.groundY ?? 42);
    for (let i = 0; i < 3; i += 1) {
      drawCapsule(data, width, height, toX(-16) - i, groundY + i * 0.4, toX(16) + i, groundY + i * 0.4, 2, [...style.shadow, 22]);
    }
  }

  for (const name of skeleton.drawOrder) {
    const bone = resolved.bones[name];
    if (!bone || bone.kind === 'root') continue;
    const far = bone.depth === 'far';
    const color = far ? style.far : style.stroke;
    const r = (bone.width * (far ? 0.94 : 1)) / 2;
    if (bone.radius) {
      drawCapsule(data, width, height, toX(bone.start.x), toY(bone.start.y), toX(bone.end.x), toY(bone.end.y), Math.max(1, bone.width / 2), color);
      drawCircle(data, width, height, toX(bone.end.x), toY(bone.end.y), bone.radius * scale, style.head);
      continue;
    }
    drawCapsule(data, width, height, toX(bone.start.x), toY(bone.start.y), toX(bone.end.x), toY(bone.end.y), r * scale, color);
  }

  return { data, width, height };
}

/** Copy an RGBA frame into a larger sheet buffer at pixel (dx, dy). */
export function blit(target, frame, dx, dy) {
  const { data, width, height } = frame;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const src = (y * width + x) * 4;
      const dst = ((dy + y) * target.width + dx + x) * 4;
      if (src + 3 >= data.length) continue;
      const a = data[src + 3] / 255;
      if (a <= 0) continue;
      for (let c = 0; c < 3; c += 1) {
        target.data[dst + c] = data[src + c] * a + target.data[dst + c] * (1 - a);
      }
      target.data[dst + 3] = Math.max(target.data[dst + 3], data[src + 3]);
    }
  }
  return target;
}

export function createBuffer(width, height) {
  return { width, height, data: new Uint8ClampedArray(width * height * 4) };
}
