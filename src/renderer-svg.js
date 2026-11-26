// SPDX-License-Identifier: MIT
// SVG output for the same skeleton: a static pose exporter (server or clipboard
// friendly) and a live renderer that updates SVG nodes in the browser.

import { clamp } from './math.js';
import { defaultSkeleton } from './skeleton.js';

export const SVG_STYLE = {
  stroke: '#0f172a',
  farStroke: '#94a3b8',
  headFill: '#0f172a',
  width: 0,
};

function escapeAttr(value) {
  return String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

/**
 * Render a single pose to a standalone SVG string.
 * @param {object} pose
 * @param {object} [options] { width, height, scale, facing, padding, style, background, skeleton }
 */
export function poseToSVG(pose, options = {}) {
  const skeleton = options.skeleton || defaultSkeleton;
  const scale = options.scale ?? 1.6;
  const facing = options.facing === -1 ? -1 : 1;
  const style = { ...SVG_STYLE, ...(options.style || {}) };
  const padding = options.padding ?? 16;
  const bounds = skeleton.bounds(pose);
  const width = options.width || Math.ceil(bounds.width * scale + padding * 2);
  const height = options.height || Math.ceil(bounds.height * scale + padding * 2);
  const cx = width / 2;
  // Hip sits at bounds.maxY px above the bottom edge, so the whole figure fits.
  const cy = height - padding - bounds.maxY * scale;
  const root = pose.root || { x: 0, y: 0, rot: 0 };
  const resolved = skeleton.resolve(pose);

  const parts = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${escapeAttr(options.label || 'stick figure pose')}">`
  );
  if (options.background) {
    parts.push(`<rect width="${width}" height="${height}" fill="${escapeAttr(options.background)}"/>`);
  }
  parts.push(`<g transform="translate(${cx} ${cy}) scale(${facing * scale} ${scale}) translate(${root.x || 0} ${root.y || 0})" stroke-linecap="round" stroke-linejoin="round" fill="none">`);

  for (const name of skeleton.drawOrder) {
    const bone = resolved.bones[name];
    if (!bone || bone.kind === 'root') continue;
    const far = bone.depth === 'far';
    const color = far ? style.farStroke : style.stroke;
    const widthPx = style.width || bone.width;
    if (bone.radius) {
      parts.push(
        `<circle cx="${bone.end.x.toFixed(2)}" cy="${bone.end.y.toFixed(2)}" r="${bone.radius}" fill="${escapeAttr(style.headFill)}" stroke="none"/>`
      );
      parts.push(
        `<line x1="${bone.start.x.toFixed(2)}" y1="${bone.start.y.toFixed(2)}" x2="${bone.end.x.toFixed(2)}" y2="${bone.end.y.toFixed(2)}" stroke="${escapeAttr(color)}" stroke-width="${widthPx}"/>`
      );
      continue;
    }
    parts.push(
      `<line x1="${bone.start.x.toFixed(2)}" y1="${bone.start.y.toFixed(2)}" x2="${bone.end.x.toFixed(2)}" y2="${bone.end.y.toFixed(2)}" stroke="${escapeAttr(color)}" stroke-width="${widthPx}"/>`
    );
  }
  parts.push('</g></svg>');
  return parts.join('\n');
}

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Live SVG renderer. Creates one line (and one circle for the head) per bone
 * and mutates attributes on each frame — no layout thrash, no canvas needed.
 */
export class SVGRenderer {
  constructor(svgElement, options = {}) {
    if (!svgElement) throw new Error('SVGRenderer needs an <svg> element');
    this.svg = svgElement;
    this.skeleton = options.skeleton || defaultSkeleton;
    this.style = { ...SVG_STYLE, ...(options.style || {}) };
    this.nodes = {};
    this.group = document.createElementNS(SVG_NS, 'g');
    this.group.setAttribute('stroke-linecap', 'round');
    this.group.setAttribute('stroke-linejoin', 'round');
    this.group.setAttribute('fill', 'none');
    this.svg.appendChild(this.group);

    for (const name of this.skeleton.drawOrder) {
      const bone = this.skeleton.byName.get(name);
      if (!bone || bone.kind === 'root') continue;
      if (bone.radius) {
        const circle = document.createElementNS(SVG_NS, 'circle');
        circle.setAttribute('fill', this.style.headFill);
        circle.setAttribute('stroke', 'none');
        this.group.appendChild(circle);
        this.nodes[`${name}:head`] = circle;
      }
      const line = document.createElementNS(SVG_NS, 'line');
      line.setAttribute('stroke', bone.depth === 'far' ? this.style.farStroke : this.style.stroke);
      line.setAttribute('stroke-width', this.style.width || bone.width);
      this.group.appendChild(line);
      this.nodes[name] = line;
    }
  }

  draw(pose, options = {}) {
    const width = options.width || 240;
    const height = options.height || 240;
    const scale = options.scale ?? 1.8;
    const facing = options.facing === -1 ? -1 : 1;
    const root = pose.root || { x: 0, y: 0, rot: 0 };
    const alpha = clamp(options.alpha ?? 1);
    this.svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    this.group.setAttribute(
      'transform',
      `translate(${options.x ?? width / 2} ${options.y ?? height * 0.85}) scale(${facing * scale} ${scale}) translate(${root.x || 0} ${root.y || 0})`
    );
    this.group.setAttribute('opacity', alpha);

    const resolved = this.skeleton.resolve(pose);
    for (const name of this.skeleton.drawOrder) {
      const bone = resolved.bones[name];
      if (!bone || bone.kind === 'root') continue;
      const line = this.nodes[name];
      if (!line) continue;
      line.setAttribute('x1', bone.start.x.toFixed(2));
      line.setAttribute('y1', bone.start.y.toFixed(2));
      line.setAttribute('x2', bone.end.x.toFixed(2));
      line.setAttribute('y2', bone.end.y.toFixed(2));
      const circle = this.nodes[`${name}:head`];
      if (circle) {
        circle.setAttribute('cx', bone.end.x.toFixed(2));
        circle.setAttribute('cy', bone.end.y.toFixed(2));
        circle.setAttribute('r', bone.radius);
      }
    }
    return this;
  }
}
