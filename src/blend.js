// SPDX-License-Identifier: MIT
// Pose blending and a small animation mixer (crossfades, additive layers,
// per-layer speed control). This is what keeps transitions fluid instead of
// snapping between mannequin poses.

import { clamp, lerp, lerpAngle } from './math.js';
import { BASIC_POSE } from './skeleton.js';
import { AnimationClip } from './clip.js';
import { Emitter } from './emitter.js';

export function clonePose(pose) {
  return {
    root: { x: pose.root?.x || 0, y: pose.root?.y || 0, rot: pose.root?.rot || 0 },
    rotations: { ...(pose.rotations || {}) },
  };
}

/** Linear blend: weight 0 returns `a`, weight 1 returns `b`. */
export function blendPoses(a, b, weight) {
  const w = clamp(weight);
  const rotations = {};
  for (const key of new Set([...Object.keys(a.rotations || {}), ...Object.keys(b.rotations || {})])) {
    // Angles take the shortest arc so a 350° spin blend does not unwind.
    rotations[key] = lerpAngle(a.rotations?.[key] || 0, b.rotations?.[key] || 0, w);
  }
  return {
    root: {
      x: lerp(a.root?.x || 0, b.root?.x || 0, w),
      y: lerp(a.root?.y || 0, b.root?.y || 0, w),
      rot: lerpAngle(a.root?.rot || 0, b.root?.rot || 0, w),
    },
    rotations,
  };
}

/** Additive layering: adds `layer`'s deltas on top of `base`. */
export function addPoses(base, layer, weight = 1) {
  const rotations = { ...(base.rotations || {}) };
  for (const [bone, value] of Object.entries(layer.rotations || {})) {
    const rest = BASIC_POSE[bone] ?? 0;
    const delta = value - rest;
    rotations[bone] = (rotations[bone] ?? rest) + delta * weight;
  }
  return {
    root: {
      x: (base.root?.x || 0) + (layer.root?.x || 0) * weight,
      y: (base.root?.y || 0) + (layer.root?.y || 0) * weight,
      rot: (base.root?.rot || 0) + (layer.root?.rot || 0) * weight,
    },
    rotations,
  };
}

/**
 * Weighted multi-pose blend. Accepts `[{ pose, weight, additive }]`.
 * Non-additive layers share their weight, additive layers scale their deltas.
 */
export function blendLayerList(layers, fallback = { root: { x: 0, y: 0, rot: 0 }, rotations: { ...BASIC_POSE } }) {
  let total = 0;
  for (const layer of layers) if (!layer.additive) total += layer.weight;
  let result = null;
  if (total <= 0.0001) {
    result = clonePose(fallback);
  } else {
    let accumulated = 0;
    for (const layer of layers) {
      if (layer.additive) continue;
      accumulated += layer.weight;
      result = result
        ? blendPoses(result, layer.pose, layer.weight / accumulated)
        : clonePose({ root: layer.pose.root, rotations: { ...layer.pose.rotations } });
    }
  }
  for (const layer of layers) {
    if (!layer.additive) continue;
    result = addPoses(result, layer.pose, layer.weight);
  }
  return result;
}

/**
 * A layered clip player.
 *
 * ```js
 * const mixer = new AnimationMixer({ skeleton });
 * const idle = mixer.play(idleClip, { loop: true });
 * mixer.play(runClip, { weight: 0.4, additive: false, fadeIn: 0.2 });
 * mixer.update(dt);
 * renderer.draw(mixer.pose);
 * ```
 */
export class AnimationMixer extends Emitter {
  constructor({ skeleton, basePose = BASIC_POSE } = {}) {
    super();
    this.skeleton = skeleton || null;
    this.basePose = basePose;
    this.layers = [];
    this.events = [];
    this._pose = null;
    this._dirty = true;
  }

  /**
   * Add a clip layer.
   * @returns {object} layer handle for `stop`/`setWeight`
   */
  play(clip, options = {}) {
    const instance = clip instanceof AnimationClip ? clip : new AnimationClip(clip);
    const layer = {
      id: options.id || instance.id,
      clip: instance,
      time: options.time || 0,
      speed: options.speed ?? instance.speed ?? 1,
      weight: options.weight ?? 1,
      targetWeight: options.weight ?? 1,
      fadeIn: options.fadeIn ?? 0,
      fadeOut: 0,
      additive: !!options.additive,
      loop: options.loop || instance.loop,
      age: 0,
      finished: false,
      removed: false,
    };
    layer.time = options.startTime ?? layer.time;
    if (layer.fadeIn > 0) layer.weight = 0;
    this.layers.push(layer);
    this._dirty = true;
    this.emit('play', layer);
    return layer;
  }

  setWeight(layer, weight, fade = 0) {
    if (!layer || layer.removed) return this;
    layer.targetWeight = weight;
    if (fade > 0) {
      layer.fadeIn = fade;
      layer.age = 0;
    } else {
      layer.weight = weight;
    }
    this._dirty = true;
    return this;
  }

  stop(layer, fadeOut = 0) {
    if (!layer || layer.removed) return this;
    if (fadeOut <= 0) {
      layer.removed = true;
      this.layers = this.layers.filter((l) => l !== layer);
    } else {
      layer.fadeOut = fadeOut;
      layer.fadeAge = 0;
      layer.weightAtFadeOut = layer.weight;
      layer.targetWeight = 0;
    }
    this._dirty = true;
    return this;
  }

  stopAll(fadeOut = 0) {
    for (const layer of [...this.layers]) this.stop(layer, fadeOut);
    return this;
  }

  /** Time until the first non-looping layer finishes (or Infinity). */
  get remaining() {
    let best = Infinity;
    for (const l of this.layers) {
      if (l.loop === 'once') best = Math.min(best, Math.max(0, l.clip.duration - l.time) / (l.speed || 1));
    }
    return best;
  }

  update(dt) {
    const events = [];
    for (const layer of this.layers) {
      if (layer.removed) continue;
      const clip = layer.clip;
      const speed = layer.speed || 1;
      layer.age += dt;
      const prevRaw = layer.time;
      layer.time += dt * speed;

      if (layer.loop === 'once' && layer.time >= clip.duration) {
        layer.finished = true;
        this.emit('finished', layer);
        if (layer.hold !== true) layer.time = clip.duration;
      }
      const raw = layer.time;
      const found = clip.eventsBetween(prevRaw, raw);
      for (const ev of found) events.push({ ...ev, layer: layer.id, clip: clip.id });
      if (layer.loop !== 'once' && layer.time > clip.duration) {
        this.emit('loop', layer);
        if (layer.loop === 'once') layer.time = clip.duration;
      }

      if (layer.fadeIn > 0) {
        layer.weight = clamp(layer.age / layer.fadeIn) * layer.targetWeight;
        if (layer.age >= layer.fadeIn) {
          layer.fadeIn = 0;
          layer.weight = layer.targetWeight;
        }
      }
      if (layer.fadeOut > 0) {
        layer.fadeAge += dt;
        layer.weight = Math.max(0, 1 - layer.fadeAge / layer.fadeOut) * (layer.weightAtFadeOut ?? layer.weight);
        if (layer.fadeAge >= layer.fadeOut) layer.removed = true;
      }
    }

    if (this.layers.some((l) => l.removed)) this.layers = this.layers.filter((l) => !l.removed);
    this.events = events;
    this._dirty = true;
    return events;
  }

  /** The blended pose of every active layer. */
  get pose() {
    if (!this._dirty && this._pose) return this._pose;
    const fallback = { root: { x: 0, y: 0, rot: 0 }, rotations: { ...this.basePose } };
    const layers = this.layers
      .filter((l) => !l.removed && l.weight > 0.0001)
      .map((l) => ({
        pose: l.clip.sample(l.time, { base: this.basePose }),
        weight: l.weight,
        additive: l.additive,
        id: l.id,
      }));
    this._pose = blendLayerList(layers, fallback);
    this._dirty = false;
    return this._pose;
  }

  /** Clip ids currently contributing, with weights — handy for debug overlays. */
  get debugLayers() {
    return this.layers
      .filter((l) => !l.removed && l.weight > 0.001)
      .map((l) => ({ id: l.id, weight: Number(l.weight.toFixed(3)), time: Number(l.time.toFixed(3)), additive: l.additive }));
  }
}
