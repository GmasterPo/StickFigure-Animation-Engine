#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Shared asset baker for every StickFigure repository.
//
// Given clip definitions and a metadata table it writes:
//   animations/<id>.json          portable clip JSON
//   assets/svg/<id>.svg           a poster frame as SVG
//   assets/spritesheets/<g>.png   baked PNG atlas (one per category group)
//   assets/spritesheets/<g>.json  grid atlas for SpriteSheetPlayer
//   manifest.json                 searchable index of everything above
//
// Frame counts are derived from the clip duration, so the sprite sheets always
// match the JSON data.

import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createBuffer, blit, renderPoseToRGBA, poseToSVG, summarizeManifest } from '../src/index.js';
import { encodePNG } from './png.mjs';

export const BAKE_DEFAULTS = {
  fps: 20,
  cell: 128,
  scale: 0.7,
  originX: 64,
  originY: 82,
};

/**
 * @param {object} options
 * @param {object[]} options.entries  metadata rows; each must have an id matching a clip
 * @param {Map|object} options.clips  id -> AnimationClip
 * @param {Record<string, {label:string, description:string, ids:string[]}>} options.groups
 * @param {string} options.outDir     repository root
 * @param {object} options.manifest   repository/engine/license metadata
 */
export async function bakeLibrary({ entries, clips, groups, outDir, manifest }) {
  const clipById = clips instanceof Map ? Object.fromEntries(clips) : clips;
  const fps = manifest.bake?.fps || BAKE_DEFAULTS.fps;
  const cell = manifest.bake?.cell || BAKE_DEFAULTS.cell;
  const scale = manifest.bake?.scale ?? BAKE_DEFAULTS.scale;
  const originX = manifest.bake?.originX ?? BAKE_DEFAULTS.originX;
  const originY = manifest.bake?.originY ?? BAKE_DEFAULTS.originY;

  await mkdir(join(outDir, 'animations'), { recursive: true });
  await mkdir(join(outDir, 'assets', 'svg'), { recursive: true });
  await mkdir(join(outDir, 'assets', 'spritesheets'), { recursive: true });

  const groupOf = {};
  for (const [name, group] of Object.entries(groups)) {
    for (const id of group.ids) groupOf[id] = name;
  }

  const animations = [];
  const frameCursorByGroup = {};
  const sheetBuffers = {};
  const sheetStarts = {};

  for (const entry of entries) {
    const clip = clipById[entry.id];
    if (!clip) throw new Error(`bakeLibrary: no clip for entry "${entry.id}"`);

    // 1. clip JSON
    await writeFile(join(outDir, 'animations', `${entry.id}.json`), `${JSON.stringify(clip.toJSON(), null, 2)}\n`, 'utf8');

    // 2. SVG poster at 45% through the clip (the pose that usually reads best)
    const posterTime = clip.loop === 'loop' ? clip.duration * 0.45 : clip.duration * 0.45;
    const posterPose = clip.sample(posterTime);
    const svg = poseToSVG(posterPose, {
      width: 200,
      height: 200,
      scale: 1.45,
      padding: 20,
      label: `${entry.name || entry.id} — ${entry.action || 'animation'}`,
    }).replace('<svg ', '<svg style="background:#f7f9fc" ');
    await writeFile(join(outDir, 'assets', 'svg', `${entry.id}.svg`), `${svg}\n`, 'utf8');

    // 3. sprite frames
    const groupName = groupOf[entry.id] || 'misc';
    const frameTotal = Math.max(3, Math.round(clip.duration * fps) + 1);
    sheetBuffers[groupName] = sheetBuffers[groupName] || [];
    sheetStarts[groupName] = sheetStarts[groupName] || {};
    frameCursorByGroup[groupName] = frameCursorByGroup[groupName] || 0;
    const startIndex = frameCursorByGroup[groupName];
    sheetStarts[groupName][entry.id] = startIndex;

    const frames = [];
    for (let i = 0; i < frameTotal; i += 1) {
      const t = Math.min(clip.duration, i / fps);
      const pose = clip.sample(t);
      const frame = renderPoseToRGBA(pose, {
        width: cell,
        height: cell,
        scale,
        originX,
        originY,
        style: manifest.bake?.style,
      });
      sheetBuffers[groupName].push(frame);
      frames.push(startIndex + i);
    }
    frameCursorByGroup[groupName] += frameTotal;

    animations.push({
      id: entry.id,
      name: entry.name || clip.name,
      action: entry.action || 'misc',
      style: entry.style || 'realistic',
      complexity: entry.complexity ?? 2,
      duration: Number(clip.duration.toFixed(3)),
      loop: clip.loop,
      speed: entry.speed ?? 1,
      tags: entry.tags || [],
      description: entry.description || '',
      source: entry.source || 'original-procedural',
      license: entry.license || 'MIT',
      attribution: entry.attribution || manifest.attribution || 'StickFigure Animation Ecosystem (MIT)',
      formats: ['json', 'svg', 'spritesheet', 'atlas'],
      engine: manifest.engine?.name || 'StickFigure-Animation-Engine',
      files: {
        json: `animations/${entry.id}.json`,
        svg: `assets/svg/${entry.id}.svg`,
        spritesheet: `assets/spritesheets/${groupName}.png`,
        atlas: `assets/spritesheets/${groupName}.json`,
      },
      sheet: { group: groupName, frames: frames.length, fps },
      events: (clip.events || []).map((e) => ({ time: e.time, name: e.name })),
      ...(entry.moves ? { moves: entry.moves } : {}),
      ...(entry.animation ? { animation: entry.animation } : {}),
      ...(entry.extra || {}),
    });
  }

  // 4. sprite sheets + atlases
  const columns = 8;
  const atlases = {};
  for (const [groupName, frames] of Object.entries(sheetBuffers)) {
    const rows = Math.ceil(frames.length / columns);
    const sheet = createBuffer(columns * cell, rows * cell);
    frames.forEach((frame, index) => {
      blit(sheet, frame, (index % columns) * cell, Math.floor(index / columns) * cell);
    });
    const imageName = `${groupName}.png`;
    await writeFile(join(outDir, 'assets', 'spritesheets', imageName), encodePNG(sheet));
    const atlasAnimations = {};
    for (const anim of animations.filter((a) => a.sheet.group === groupName)) {
      const clip = clipById[anim.id];
      atlasAnimations[anim.id] = {
        frames: Array.from({ length: anim.sheet.frames }, (_, i) => sheetStarts[groupName][anim.id] + i),
        fps,
        loop: clip.loop,
        events: (clip.events || []).map((e) => ({ frame: Math.round(e.time * fps), name: e.name })),
      };
    }
    const atlas = {
      format: 'stickfigure-atlas',
      version: '1.0',
      image: imageName,
      cell: { width: cell, height: cell },
      columns,
      rows,
      scale,
      origin: { x: originX, y: originY },
      license: 'MIT',
      animations: atlasAnimations,
    };
    await writeFile(join(outDir, 'assets', 'spritesheets', `${groupName}.json`), `${JSON.stringify(atlas, null, 2)}\n`, 'utf8');
    atlases[groupName] = `${groupName}.json`;
  }

  // 5. manifest
  const summary = summarizeManifest({ animations });
  const output = {
    format: 'stickfigure-manifest',
    version: '1.0',
    generatedBy: 'tools/bake-lib.mjs',
    generatedAt: manifest.generatedAt || new Date().toISOString().slice(0, 10),
    ...manifest,
    stats: {
      animations: animations.length,
      totalDuration: summary.totalDuration,
      byAction: summary.byAction,
      byStyle: summary.byStyle,
      byLicense: summary.byLicense,
    },
    tags: summary.tags,
    categories: Object.entries(groups).map(([name, group]) => ({
      id: name,
      label: group.label,
      description: group.description,
      count: animations.filter((a) => a.action === name || group.ids.includes(a.id)).length,
    })),
    atlases,
    animations,
  };
  await writeFile(join(outDir, 'manifest.json'), `${JSON.stringify(output, null, 2)}\n`, 'utf8');
  return output;
}
