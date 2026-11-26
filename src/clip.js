// SPDX-License-Identifier: MIT
// AnimationClip: sparse, eased keyframes over the stick humanoid rig, plus
// JSON serialisation. Clips are the portable unit of this ecosystem: every
// repository ships clips in this format and any engine instance can play them.

import { clamp, ease, mod } from './math.js';
import { BASIC_POSE } from './skeleton.js';

export const CLIP_FORMAT = 'stickfigure-clip';
export const CLIP_VERSION = '1.0';
export const DEFAULT_EASE = 'easeInOutSine';
export const LOOP_MODES = ['loop', 'once', 'pingpong'];

/**
 * A track is `[[time, value], [time, value, easing], ...]`.
 * `time` is in seconds, `value` is degrees for rotations / px for root offsets,
 * and `easing` names the curve used from that key to the next one.
 */
export function normalizeKeys(keys = []) {
  return keys
    .map((k) => (Array.isArray(k) ? { t: Number(k[0]), v: Number(k[1]), ease: k[2] } : { t: Number(k.time), v: Number(k.value), ease: k.ease }))
    .filter((k) => Number.isFinite(k.t) && Number.isFinite(k.v))
    .sort((a, b) => a.t - b.t);
}

export function sampleKeys(keys, time, defaultEase = DEFAULT_EASE) {
  if (!keys || keys.length === 0) return 0;
  if (keys.length === 1) return keys[0].v;
  if (time <= keys[0].t) return keys[0].v;
  const last = keys[keys.length - 1];
  if (time >= last.t) return last.v;

  let lo = 0;
  let hi = keys.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (keys[mid].t <= time) lo = mid;
    else hi = mid;
  }
  const a = keys[lo];
  const b = keys[hi];
  const span = b.t - a.t;
  if (span <= 0) return b.v;
  const u = clamp((time - a.t) / span);
  const curved = ease(a.ease || defaultEase, u);
  return a.v + (b.v - a.v) * curved;
}

/**
 * Sample a raw track map at `time` seconds.
 * Tracks may address bones directly (`"upperArm.R"`) or root channels
 * (`"root.x"`, `"root.y"`, `"root.rot"`).
 */
export function sampleTracks(tracks = {}, time, defaultEase = DEFAULT_EASE) {
  const rotations = {};
  const root = { x: 0, y: 0, rot: 0 };
  for (const [channel, keys] of Object.entries(tracks)) {
    const value = sampleKeys(keys, time, defaultEase);
    if (channel.startsWith('root.')) {
      const prop = channel.slice(5);
      if (prop in root) root[prop] = value;
      continue;
    }
    rotations[channel] = (rotations[channel] || 0) + value;
  }
  return { rotations, root };
}

export class AnimationClip {
  /**
   * @param {object} def
   * @param {string} def.id
   * @param {string} [def.name]
   * @param {number} def.duration seconds
   * @param {'loop'|'once'|'pingpong'} [def.loop]
   * @param {object} def.tracks channel -> keyframes
   * @param {Array} [def.events] [{ time, name, data }]
   * @param {string} [def.ease] default segment easing
   * @param {object} [def.meta] free-form metadata (category, tags, source...)
   */
  constructor(def = {}) {
    if (!def.id) throw new Error('AnimationClip requires an id');
    this.id = def.id;
    this.name = def.name || def.id;
    this.duration = Number(def.duration) || 0.5;
    this.loop = LOOP_MODES.includes(def.loop) ? def.loop : 'loop';
    this.speed = Number(def.speed) || 1;
    this.ease = def.ease || DEFAULT_EASE;
    this.meta = { ...(def.meta || {}) };
    this.events = (def.events || []).map((e) => ({ time: Number(e.time) || 0, name: e.name, data: e.data })).sort((a, b) => a.time - b.time);
    this.tracks = {};
    for (const [channel, keys] of Object.entries(def.tracks || {})) {
      const normalized = normalizeKeys(keys);
      if (normalized.length) this.tracks[channel] = normalized;
    }
    this.channels = Object.keys(this.tracks);
  }

  /** Playback time for a raw (already accumulated) clock value. */
  localTime(rawTime) {
    const d = this.duration;
    if (d <= 0) return 0;
    if (this.loop === 'loop') return mod(rawTime, d);
    if (this.loop === 'pingpong') {
      const t = mod(rawTime, d * 2);
      return t > d ? d * 2 - t : t;
    }
    return clamp(rawTime, 0, d);
  }

  /** True when the raw clock passed the end of a non-looping clip. */
  isFinished(rawTime) {
    return this.loop === 'once' && rawTime >= this.duration;
  }

  /**
   * Sample a full pose. Missing channels are filled from `base` (the neutral
   * stance by default) so blending and rendering always see every bone.
   */
  sample(time, options = {}) {
    const base = options.base === undefined ? BASIC_POSE : options.base;
    const t = options.normalize === false ? time : this.localTime(time);
    const { rotations, root } = sampleTracks(this.tracks, t, this.ease);
    const merged = {};
    for (const [bone, value] of Object.entries(base || {})) merged[bone] = value;
    for (const [bone, value] of Object.entries(rotations)) merged[bone] = (merged[bone] || 0) + value;
    const baseRoot = options.baseRoot || { x: 0, y: 0, rot: 0 };
    return {
      root: { x: baseRoot.x + root.x, y: baseRoot.y + root.y, rot: baseRoot.rot + root.rot },
      rotations: merged,
      clip: this.id,
      time: t,
      alpha: 1,
    };
  }

  /** Events in the raw-time window (prev, next]; handles loop wrap. */
  eventsBetween(prevTime, nextTime) {
    if (!this.events.length) return [];
    const d = this.duration;
    const out = [];
    if (this.loop === 'once') {
      for (const e of this.events) if (e.time > prevTime && e.time <= nextTime) out.push(e);
      return out;
    }
    if (nextTime >= prevTime && nextTime - prevTime < d) {
      for (const e of this.events) if (e.time > prevTime && e.time <= nextTime) out.push(e);
      return out;
    }
    // wrapped or skipped a whole cycle
    const span = nextTime - prevTime;
    if (span >= d) return this.events.slice();
    const from = mod(prevTime, d);
    const to = mod(nextTime, d);
    for (const e of this.events) {
      if ((from < to && e.time > from && e.time <= to) || (from >= to && (e.time > from || e.time <= to))) {
        out.push(e);
      }
    }
    return out;
  }

  toJSON() {
    const tracks = {};
    for (const [channel, keys] of Object.entries(this.tracks)) {
      tracks[channel] = keys.map((k) => (k.ease ? [k.t, k.v, k.ease] : [k.t, k.v]));
    }
    return {
      format: CLIP_FORMAT,
      version: CLIP_VERSION,
      id: this.id,
      name: this.name,
      duration: this.duration,
      loop: this.loop,
      speed: this.speed,
      ease: this.ease,
      ...(this.meta && Object.keys(this.meta).length ? { meta: this.meta } : {}),
      ...(this.events.length ? { events: this.events } : {}),
      tracks,
    };
  }

  static fromJSON(json) {
    const data = typeof json === 'string' ? JSON.parse(json) : json;
    if (data.format && data.format !== CLIP_FORMAT) {
      throw new Error(`Unsupported clip format "${data.format}" (expected "${CLIP_FORMAT}")`);
    }
    return new AnimationClip(data);
  }
}

/** Author a clip from plain data and get an AnimationClip back. */
export function defineClip(def) {
  return new AnimationClip(def);
}

/** Build a clip from a list of `[time, pose]` keyframes (authoring sugar). */
export function clipFromPoses(id, keys, options = {}) {
  const tracks = {};
  const sorted = keys.slice().sort((a, b) => a[0] - b[0]);
  for (const [time, pose] of sorted) {
    const rot = pose.rotations || pose;
    for (const [bone, value] of Object.entries(rot)) {
      (tracks[bone] = tracks[bone] || []).push([time, value, pose.ease]);
    }
    if (pose.root) {
      for (const prop of ['x', 'y', 'rot']) {
        if (pose.root[prop] !== undefined) {
          (tracks[`root.${prop}`] = tracks[`root.${prop}`] || []).push([time, pose.root[prop], pose.ease]);
        }
      }
    }
  }
  const duration = options.duration || sorted[sorted.length - 1][0] || 1;
  return new AnimationClip({ id, name: options.name || id, duration, ...options, tracks });
}

/** Structural validation used by the asset builders and by CI. */
export function validateClip(json) {
  const errors = [];
  const warnings = [];
  const data = typeof json === 'string' ? JSON.parse(json) : json;
  if (!data || typeof data !== 'object') return { ok: false, errors: ['clip is not an object'], warnings };
  if (!data.id) errors.push('missing id');
  if (!(Number(data.duration) > 0)) errors.push('duration must be > 0');
  if (data.loop && !LOOP_MODES.includes(data.loop)) errors.push(`invalid loop mode "${data.loop}"`);
  if (!data.tracks || typeof data.tracks !== 'object') errors.push('missing tracks');
  else {
    for (const [channel, keys] of Object.entries(data.tracks)) {
      if (!Array.isArray(keys) || keys.length === 0) {
        errors.push(`track "${channel}" has no keys`);
        continue;
      }
      let last = -Infinity;
      for (const key of keys) {
        const t = Array.isArray(key) ? Number(key[0]) : Number(key.time);
        const v = Array.isArray(key) ? Number(key[1]) : Number(key.value);
        if (!Number.isFinite(t) || !Number.isFinite(v)) {
          errors.push(`track "${channel}" has a non-numeric key`);
          break;
        }
        if (t < last - 1e-9) warnings.push(`track "${channel}" keys are not sorted`);
        if (t > data.duration + 1e-6) errors.push(`track "${channel}" key at ${t}s exceeds duration ${data.duration}s`);
        last = t;
      }
    }
  }
  for (const e of data.events || []) {
    if (!e.name) errors.push('event without a name');
    if (Number(e.time) > (Number(data.duration) || 0) + 1e-6) errors.push(`event "${e.name}" is past the clip duration`);
  }
  if (!data.meta || !data.meta.license) warnings.push('no meta.license declared');
  return { ok: errors.length === 0, errors, warnings };
}
