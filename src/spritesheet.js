// SPDX-License-Identifier: MIT
// Sprite sheet playback for baked stick-figure frames (grid atlas + player).
// The Combat/Movement/Physics repositories ship PNG atlases in this format;
// the Animation Engine can also bake them (see tools/build-assets.mjs).

import { clamp, mod } from './math.js';
import { Emitter } from './emitter.js';

export const ATLAS_FORMAT = 'stickfigure-atlas';
export const ATLAS_VERSION = '1.0';

/**
 * @param {object} atlas
 * @param {string} atlas.image   image file next to the atlas JSON
 * @param {{width:number,height:number}} atlas.cell
 * @param {number} atlas.columns
 * @param {number} atlas.rows
 * @param {object} atlas.animations name -> { frames:[index], fps, loop, events:[{frame,name}] }
 */
export class SpriteSheet {
  constructor(atlas) {
    if (!atlas || !atlas.animations) throw new Error('SpriteSheet needs an atlas with animations');
    this.atlas = atlas;
    this.imageSrc = atlas.image;
    this.cell = atlas.cell || { width: 96, height: 96 };
    this.columns = atlas.columns || 1;
    this.rows = atlas.rows || 1;
    this.animations = atlas.animations;
    this.image = null;
  }

  /** Browser helper: load the PNG and resolve when it is usable. */
  async load() {
    if (typeof Image === 'undefined') throw new Error('SpriteSheet.load() requires a browser Image');
    this.image = new Image();
    this.image.src = this.imageSrc;
    await this.image.decode?.();
    return this;
  }

  /** Cut-out rectangle for a frame index in the atlas grid. */
  frameRect(index) {
    const i = Math.max(0, Math.floor(index));
    const col = i % this.columns;
    const row = Math.floor(i / this.columns);
    return { x: col * this.cell.width, y: row * this.cell.height, width: this.cell.width, height: this.cell.height };
  }

  animation(name) {
    const anim = this.animations[name];
    if (!anim) throw new Error(`SpriteSheet: unknown animation "${name}"`);
    return { fps: 30, loop: 'loop', events: [], ...anim, name };
  }

  get names() {
    return Object.keys(this.animations);
  }
}

/**
 * Frame-accurate sprite animation player with events and blending-free
 * playback. Use `AnimationMixer` when skeletal crossfades are needed.
 */
export class SpriteSheetPlayer extends Emitter {
  constructor(sheet, options = {}) {
    super();
    this.sheet = sheet;
    this.name = options.animation || sheet.names[0];
    this.animation = sheet.animation(this.name);
    this.time = 0;
    this.frameIndex = 0;
    this.playing = true;
    this.loop = options.loop || this.animation.loop;
    this.speed = options.speed ?? 1;
    this.finished = false;
    this.onFrame = options.onFrame || null;
  }

  play(name, options = {}) {
    if (!name) name = this.sheet.names[0];
    this.name = name;
    this.animation = this.sheet.animation(name);
    this.loop = options.loop || this.animation.loop;
    this.speed = options.speed ?? this.speed ?? 1;
    this.time = options.time || 0;
    this.frameIndex = 0;
    this.finished = false;
    this.playing = true;
    this.emit('play', { animation: name });
    return this;
  }

  get frameCount() {
    return this.animation.frames.length;
  }

  get frame() {
    return this.animation.frames[this.frameIndex] ?? 0;
  }

  get duration() {
    return this.frameCount / (this.animation.fps || 30);
  }

  update(dt) {
    if (!this.playing) return this.frame;
    const fps = (this.animation.fps || 30) * (this.speed || 1);
    this.time += dt;
    const total = this.frameCount;
    let index;
    if (this.loop === 'once') {
      index = Math.min(total - 1, Math.floor(this.time * fps));
      if (this.time >= total / fps) {
        index = total - 1;
        if (!this.finished) {
          this.finished = true;
          this.emit('finished', { animation: this.name });
        }
      }
    } else if (this.loop === 'pingpong') {
      const cycle = total * 2 - 2 || 1;
      const step = Math.floor(this.time * fps) % cycle;
      index = step < total ? step : cycle - step;
    } else {
      index = mod(Math.floor(this.time * fps), total);
    }
    if (index !== this.frameIndex) {
      const previous = this.frameIndex;
      this.frameIndex = index;
      const frame = this.frame;
      this.emit('frame', { animation: this.name, frame, index });
      if (this.onFrame) this.onFrame(frame, index, this);
      for (const ev of this.animation.events || []) {
        if (ev.frame > previous && ev.frame <= index) this.emit(ev.name, { ...ev, animation: this.name });
      }
    }
    return this.frame;
  }

  /** Draw the current frame. Anchor is the bottom-centre by default. */
  draw(ctx, options = {}) {
    const image = this.sheet.image;
    if (!image) return;
    const rect = this.sheet.frameRect(this.frame);
    const scale = options.scale ?? 1;
    const facing = options.facing === -1 ? -1 : 1;
    const w = rect.width * scale;
    const h = rect.height * scale;
    const x = options.x ?? 0;
    const y = options.y ?? 0;
    ctx.save();
    ctx.globalAlpha = clamp(options.alpha ?? 1);
    ctx.translate(x, y);
    ctx.scale(facing, 1);
    ctx.drawImage(image, rect.x, rect.y, rect.width, rect.height, -w / 2, -h, w, h);
    ctx.restore();
  }
}

/** Build a grid atlas description from frame names (used by the asset bakers). */
export function createAtlas({ image, cell, columns, animations, meta = {} }) {
  const rows = Math.max(1, Math.ceil(Math.max(...Object.values(animations).map((a) => Math.max(...a.frames) + 1)) / columns));
  return {
    format: ATLAS_FORMAT,
    version: ATLAS_VERSION,
    image,
    cell,
    columns,
    rows,
    ...meta,
    animations,
  };
}
