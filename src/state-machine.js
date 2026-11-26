// SPDX-License-Identifier: MIT
// Declarative animation state machine with crossfaded transitions, parameters
// and triggers. States map to clips; transitions describe *why* to leave a
// state, which keeps gameplay code free of animation bookkeeping.

import { clamp, ease } from './math.js';
import { BASIC_POSE, defaultSkeleton } from './skeleton.js';
import { AnimationClip } from './clip.js';
import { blendPoses } from './blend.js';
import { Emitter } from './emitter.js';

function compare(actual, spec) {
  if (spec === undefined) return true;
  if (typeof spec === 'function') return !!spec(actual);
  return actual === spec;
}

/**
 * Evaluate a transition condition.
 * Supported shapes:
 *   { param: 'speed', gte: 2 }
 *   { param: 'grounded', equals: false }
 *   { trigger: 'attack' }              // consumed when the transition fires
 *   { finished: true }                 // non-looping clip reached its end
 *   { time: 0.25 }                     // state time >= 0.25s
 *   { all: [...] } / { any: [...] }
 *   (sm, state) => boolean
 */
export function evaluateCondition(when, sm, state) {
  if (!when) return false;
  if (typeof when === 'function') return !!when(sm, state);
  if (Array.isArray(when)) return when.every((w) => evaluateCondition(w, sm, state));
  if (when.all) return when.all.every((w) => evaluateCondition(w, sm, state));
  if (when.any) return when.any.some((w) => evaluateCondition(w, sm, state));
  if (when.not) return !evaluateCondition(when.not, sm, state);

  let ok = true;
  if (when.trigger !== undefined) ok = ok && !!sm.parameters[when.trigger];
  if (when.param !== undefined) {
    const value = sm.parameters[when.param];
    if ('equals' in when) ok = ok && value === when.equals;
    if ('not' in when) ok = ok && value !== when.not;
    if ('gte' in when) ok = ok && Number(value) >= when.gte;
    if ('gt' in when) ok = ok && Number(value) > when.gt;
    if ('lte' in when) ok = ok && Number(value) <= when.lte;
    if ('lt' in when) ok = ok && Number(value) < when.lt;
    if ('in' in when) ok = ok && when.in.includes(value);
    if ('test' in when) ok = ok && compare(value, when.test);
  }
  if (when.finished !== undefined && state) ok = ok && !!state.finished === !!when.finished;
  if (when.time !== undefined && state) ok = ok && state.time >= when.time;
  return ok;
}

export class AnimationStateMachine extends Emitter {
  /**
   * @param {object} options
   * @param {object} options.states  name -> { clip, loop, speed, fadeIn, next, transitions: [] }
   * @param {string} options.initial
   * @param {object} [options.clips] id -> AnimationClip | clip JSON
   */
  constructor(options = {}) {
    super();
    this.skeleton = options.skeleton || defaultSkeleton;
    this.basePose = options.basePose || BASIC_POSE;
    this.parameters = { ...(options.parameters || {}) };
    this._triggers = new Set();

    this.clips = new Map();
    for (const [id, clip] of Object.entries(options.clips || {})) this.addClip(id, clip);

    this.states = new Map();
    for (const [name, config] of Object.entries(options.states || {})) {
      this.states.set(name, {
        name,
        clip: config.clip,
        loop: config.loop || 'loop',
        speed: config.speed ?? 1,
        fadeIn: config.fadeIn ?? 0.12,
        next: config.next || null,
        interruptible: config.interruptible !== false,
        transitions: (config.transitions || [])
          .map((tr) => ({ duration: 0.1, priority: 0, ...tr }))
          .sort((a, b) => b.priority - a.priority),
        meta: config.meta || {},
        onEnter: config.onEnter,
        onExit: config.onExit,
        onUpdate: config.onUpdate,
      });
    }

    this.initial = options.initial || this.states.keys().next().value;
    this.state = null;
    this.current = null;
    this.outgoing = null;
    this.fade = { active: false, duration: 0, elapsed: 0, weight: 1 };
    this.events = [];
    this._pose = null;
    this._dirty = true;
    this.elapsed = 0;

    if (this.initial) this.reset(this.initial);
  }

  addClip(id, clip) {
    this.clips.set(id, clip instanceof AnimationClip ? clip : new AnimationClip(clip));
    return this;
  }

  resolveClip(nameOrClip) {
    if (!nameOrClip) return null;
    if (nameOrClip instanceof AnimationClip) return nameOrClip;
    const found = this.clips.get(nameOrClip);
    if (!found) throw new Error(`AnimationStateMachine: unknown clip "${nameOrClip}"`);
    return found;
  }

  get pose() {
    if (!this._dirty && this._pose) return this._pose;
    let pose;
    if (this.outgoing && this.fade.weight < 1) {
      const from = this._sampleState(this.outgoing);
      const to = this._sampleState(this.current);
      pose = blendPoses(from, to, ease('easeInOutSine', this.fade.weight));
    } else {
      pose = this._sampleState(this.current);
    }
    this._pose = pose;
    this._dirty = false;
    return pose;
  }

  _sampleState(state) {
    if (!state || !state.clip) return { root: { x: 0, y: 0, rot: 0 }, rotations: { ...this.basePose } };
    return state.clip.sample(state.time, { base: this.basePose });
  }

  get normalizedTime() {
    if (!this.current || !this.current.clip) return 0;
    const d = this.current.clip.duration || 1;
    return clamp(this.current.time / d);
  }

  get clipId() {
    return this.current?.clip?.id || null;
  }

  setParameter(name, value) {
    this.parameters[name] = value;
    return this;
  }

  setParameters(values) {
    Object.assign(this.parameters, values);
    return this;
  }

  getParameter(name) {
    return this.parameters[name];
  }

  /** Fire a one-frame trigger used by `{ trigger: 'name' }` conditions. */
  trigger(name) {
    this.parameters[name] = true;
    this._triggers.add(name);
    return this;
  }

  /** Jump to a state. `duration: 0` snaps without a crossfade. */
  transitionTo(name, options = {}) {
    const config = this.states.get(name);
    if (!config) throw new Error(`AnimationStateMachine: unknown state "${name}"`);
    const clip = this.resolveClip(config.clip);
    const duration = options.duration !== undefined ? options.duration : config.fadeIn;
    const from = this.current;

    if (from && from.config.onExit) from.config.onExit(this, from);
    if (options.restart === false && from && from.name === name) return this;

    this.outgoing = from ? { ...from } : null;
    this.current = {
      name,
      config,
      clip,
      time: options.time || 0,
      speed: options.speed ?? config.speed,
      finished: false,
      enteredAt: this.elapsed,
    };
    this.state = name;
    this.fade = { active: duration > 0 && !!this.outgoing, duration, elapsed: 0, weight: duration > 0 ? 0 : 1 };
    this._dirty = true;
    if (config.onEnter) config.onEnter(this, this.current);
    this.emit('enter', { state: name, from: from?.name || null, clip: clip?.id });
    this.emit('transition', { from: from?.name || null, to: name, duration });
    return this;
  }

  reset(name = this.initial) {
    this.outgoing = null;
    this.current = null;
    if (name) this.transitionTo(name, { duration: 0 });
    else this.state = null;
    return this;
  }

  _advance(state, dt, allowAutoNext = false) {
    if (!state || !state.clip) return;
    const prev = state.time;
    state.time += dt * (state.speed || 1);
    const clip = state.clip;
    const found = clip.eventsBetween(prev, state.time);
    for (const ev of found) this.events.push({ ...ev, state: state.name, clip: clip.id });
    if (clip.loop === 'once' && state.time >= clip.duration) {
      if (!state.finished) {
        state.finished = true;
        this.emit('finished', { state: state.name, clip: clip.id });
      }
      if (state.config.next && allowAutoNext) this.transitionTo(state.config.next);
    }
    if (clip.loop === 'loop' && state.time > clip.duration) {
      this.emit('loop', { state: state.name });
    }
  }

  update(dt) {
    if (!this.current) return this.pose;
    this.events = [];
    this.elapsed += dt;
    this._advance(this.current, dt, true);
    if (this.outgoing) {
      this._advance(this.outgoing, dt);
      if (this.fade.active) {
        this.fade.elapsed += dt;
        this.fade.weight = clamp(this.fade.elapsed / Math.max(0.0001, this.fade.duration));
        if (this.fade.weight >= 1) {
          this.fade.active = false;
          this.outgoing = null;
        }
      }
    }
    this._dirty = true;

    // Automatic transition out of the current state.
    if (this.current.config.onUpdate) this.current.config.onUpdate(this, this.current);
    if (this.current.config.interruptible) {
      for (const transition of this.current.config.transitions) {
        if (evaluateCondition(transition.when, this, this.current)) {
          this.transitionTo(transition.to, { duration: transition.duration });
          break;
        }
      }
    }

    // Triggers live for exactly one update tick.
    for (const name of this._triggers) this.parameters[name] = false;
    this._triggers.clear();

    return this.pose;
  }
}

/** Convenience: build a state machine from a clip list plus a transition table. */
export function createStateMachine({ clips = [], states = [], initial, parameters, skeleton }) {
  const clipMap = {};
  for (const clip of clips) clipMap[clip.id || clip.name] = clip;
  const stateMap = {};
  for (const state of states) stateMap[state.name] = state;
  return new AnimationStateMachine({ clips: clipMap, states: stateMap, initial, parameters, skeleton });
}
