// SPDX-License-Identifier: MIT
// Small, dependency-free math helpers shared by every StickFigure repository.

export const DEG2RAD = Math.PI / 180;
export const RAD2DEG = 180 / Math.PI;
export const TAU = Math.PI * 2;

export function clamp(v, min = 0, max = 1) {
  return v < min ? min : v > max ? max : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function invLerp(a, b, v) {
  return a === b ? 0 : (v - a) / (b - a);
}

export function mod(n, m) {
  return ((n % m) + m) % m;
}

/** Frame-rate independent exponential smoothing. */
export function damp(current, target, lambda, dt) {
  return lerp(current, target, 1 - Math.exp(-lambda * dt));
}

/** Wrap an angle in degrees to the (-180, 180] range. */
export function wrapDeg(a) {
  return mod(a + 180, 360) - 180;
}

/** Interpolate angles in degrees along the shortest arc. */
export function lerpAngle(a, b, t) {
  return a + wrapDeg(b - a) * t;
}

export function smoothstep(t) {
  t = clamp(t);
  return t * t * (3 - 2 * t);
}

export function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (
    2 * p1 +
    (-p0 + p2) * t +
    (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
    (-p0 + 3 * p1 - 3 * p2 + p3) * t3
  );
}

/**
 * Named easing curves. Every animation keyframe may reference one of these
 * names as its outgoing segment easing; the engine falls back to the clip's
 * default easing when a keyframe does not specify one.
 */
export const EASINGS = {
  linear: (t) => t,
  hold: () => 0,
  step: (t) => (t < 1 ? 0 : 1),
  easeInSine: (t) => 1 - Math.cos((t * Math.PI) / 2),
  easeOutSine: (t) => Math.sin((t * Math.PI) / 2),
  easeInOutSine: (t) => -(Math.cos(Math.PI * t) - 1) / 2,
  easeInQuad: (t) => t * t,
  easeOutQuad: (t) => 1 - (1 - t) * (1 - t),
  easeInOutQuad: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
  easeInCubic: (t) => t * t * t,
  easeOutCubic: (t) => 1 - Math.pow(1 - t, 3),
  easeInOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  easeInQuart: (t) => Math.pow(t, 4),
  easeOutQuart: (t) => 1 - Math.pow(1 - t, 4),
  easeInExpo: (t) => (t === 0 ? 0 : Math.pow(2, 10 * t - 10)),
  easeOutExpo: (t) => (t === 1 ? 1 : 1 - Math.pow(2, -10 * t)),
  easeInOutExpo: (t) =>
    t === 0 ? 0 : t === 1 ? 1 : t < 0.5 ? Math.pow(2, 20 * t - 10) / 2 : (2 - Math.pow(2, -20 * t + 10)) / 2,
  easeOutBack: (t) => 1 + 2.70158 * Math.pow(t - 1, 3) + 1.70158 * Math.pow(t - 1, 2),
  easeInOutBack: (t) =>
    t < 0.5
      ? (Math.pow(2 * t, 2) * (3.5949095 * 2 * t - 2.5949095)) / 2
      : (Math.pow(2 * t - 2, 2) * (3.5949095 * (2 * t - 2) + 2.5949095) + 2) / 2,
  easeOutElastic: (t) => {
    if (t === 0 || t === 1) return t;
    return Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1;
  },
  easeOutBounce: (t) => {
    const n1 = 7.5625;
    const d1 = 2.75;
    if (t < 1 / d1) return n1 * t * t;
    if (t < 2 / d1) return n1 * (t -= 1.5 / d1) * t + 0.75;
    if (t < 2.5 / d1) return n1 * (t -= 2.25 / d1) * t + 0.9375;
    return n1 * (t -= 2.625 / d1) * t + 0.984375;
  },
};

export function ease(name, t) {
  if (typeof name === 'function') return name(clamp(t));
  const fn = EASINGS[name];
  return (fn || EASINGS.easeInOutSine)(clamp(t));
}

/** Tiny 2D vector helpers. Vectors are plain `{x, y}` objects. */
export const V = {
  add: (a, b) => ({ x: a.x + b.x, y: a.y + b.y }),
  sub: (a, b) => ({ x: a.x - b.x, y: a.y - b.y }),
  mul: (a, s) => ({ x: a.x * s, y: a.y * s }),
  len: (a) => Math.hypot(a.x, a.y),
  dist: (a, b) => Math.hypot(a.x - b.x, a.y - b.y),
  norm: (a) => {
    const l = Math.hypot(a.x, a.y) || 1;
    return { x: a.x / l, y: a.y / l };
  },
  dot: (a, b) => a.x * b.x + a.y * b.y,
  perp: (a) => ({ x: -a.y, y: a.x }),
  rotate: (a, deg) => {
    const r = deg * DEG2RAD;
    const c = Math.cos(r);
    const s = Math.sin(r);
    return { x: a.x * c - a.y * s, y: a.x * s + a.y * c };
  },
  fromAngle: (deg, length = 1) => ({
    x: Math.cos(deg * DEG2RAD) * length,
    y: Math.sin(deg * DEG2RAD) * length,
  }),
  lerp: (a, b, t) => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) }),
};

export function degToRad(deg) {
  return deg * DEG2RAD;
}

export function radToDeg(rad) {
  return rad * RAD2DEG;
}
