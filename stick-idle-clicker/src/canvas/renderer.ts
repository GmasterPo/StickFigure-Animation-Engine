import { BALANCE } from '../data/balance';
import { BOSS_BY_ID, BOSS_COUNTER_ZONE_RADIUS, BOSS_STROKE_MULT, type BossId } from '../data/bosses';
import { ENEMY_BY_ID, type EnemyEmblem, type EnemyWeapon } from '../data/enemies';
import {
  IDLE_BOUNCY_SCALE,
  IDLE_DEFAULT_SCALE,
  IDLE_GROUNDED_SCALE,
  IDLE_STYLE_TUNING,
  STANCE_BLEND_SECONDS,
  STANCE_DEFS,
  animateStance,
  blendStance,
  idlePhaseForSeed,
  idleSwayWeight,
  type IdleSwayScale,
  type StanceDef,
  type StanceTargets,
} from '../data/stances';
import {
  STYLE_BY_ID,
  type JointPose,
  type MartialStyle,
  type StrikeDef,
  type StyleId,
  type TrailKind,
} from '../data/styles';
import { WEAPON_BY_ID, type WeaponDef, type WeaponId } from '../data/weapons';
import { weaponStrikeFor, type WeaponStrikeDef } from '../data/weaponStrikes';
import type { BossView, EnemyView, FloatKind, GamePhase, GameView, HitHeight } from '../engine/types';
import {
  MotionSmearTracker,
  drawMotionSmears,
  smearWindowIntensity,
} from './motionSmear';
import {
  createSecondaryMotionState,
  updateSecondaryMotion,
  withSecondaryOffsets,
  type SecondaryMotionState,
} from './secondaryMotion';
import { LEG_LENGTH, LEG_MAX_REACH } from '../rigMath';
import {
  JOINT_LIMITS,
  clampFinalJointAngles,
  computeRig,
  computeStancePose,
  jointAngleDeg,
  resolveFinalLegPose,
  runPose,
  sampleIdleSwayOffsets,
  sampleStancePose,
  sampleStrikePose,
  sampleWeaponStrikePose,
  type Rig,
  type Vec,
} from './rig';

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function mod(n: number, m: number): number {
  return ((n % m) + m) % m;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16),
  ];
}

function mixHex(a: string, b: string, t: number): string {
  const [r1, g1, b1] = hexToRgb(a);
  const [r2, g2, b2] = hexToRgb(b);
  const r = Math.round(r1 + (r2 - r1) * t);
  const g = Math.round(g1 + (g2 - g1) * t);
  const bl = Math.round(b1 + (b2 - b1) * t);
  return `rgb(${r}, ${g}, ${bl})`;
}

function rgba(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function shade(hex: string, factor: number): string {
  const [r, g, b] = hexToRgb(hex);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * factor)));
  return `rgb(${f(r)}, ${f(g)}, ${f(b)})`;
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function dist(a: Vec, b: Vec): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

interface FigureColors {
  near: string;
  far: string;
  head: string;
  accent: string;
}

const HERO_COLORS: FigureColors = {
  near: '#f3ead8',
  far: '#b8a88e',
  head: '#fff7e8',
  accent: '#E2B04A',
};

interface FigureOptions {
  x: number;
  groundY: number;
  scale: number;
  facing: 1 | -1;
  colors: FigureColors;
  weapon?: WeaponDef;
  /** Attack progress / trail colour for animated weapons (nunchucks swing, fist glow). */
  weaponAnim?: WeaponAnim;
  enemyWeapon?: EnemyWeapon;
  /** Stage Boss id: draws the boss gear and longer flowing headband trails. */
  boss?: BossId | null;
  /** Spring-driven wrist/weapon tilt offset in degrees. */
  weaponTilt?: number;
  strokeMult?: number;
  glow?: string;
  time: number;
  rotate?: number;
  offsetY?: number;
  groundShadow?: boolean;
  /** Render-only elastic scale applied around the ground contact point. */
  squashX?: number;
  squashY?: number;
}

/** Joint anchors needed to draw a weapon, in rig units. Rig satisfies this shape. */
export interface WeaponAnchors {
  handFront: Vec;
  handTipFront: Vec;
  handBack: Vec;
  handTipBack: Vec;
  elbowFront: Vec;
  elbowBack: Vec;
  /** Down-based forearm angles (0 = down, 90 = forward). */
  forearmFrontAngle: number;
  forearmBackAngle: number;
}

export interface WeaponAnim {
  time: number;
  /** Normalized progress of the current strike, or null when idle. */
  progress: number | null;
  strike: StrikeDef | null;
  /** Accent colour, e.g. the equipped style's trail colour. */
  trailColor: string;
}

interface Star {
  x: number;
  y: number;
  size: number;
  phase: number;
}

const SPEED_STREAKS = [
  { y: 0.13, len: 64, alpha: 0.1, speed: 1.8, shift: 0.05 },
  { y: 0.25, len: 92, alpha: 0.07, speed: 1.4, shift: 0.32 },
  { y: 0.39, len: 54, alpha: 0.09, speed: 2.1, shift: 0.58 },
  { y: 0.52, len: 78, alpha: 0.06, speed: 1.6, shift: 0.79 },
  { y: 0.66, len: 62, alpha: 0.08, speed: 1.9, shift: 0.21 },
];

// Additive hit-flinch profile (final pose stage only). The curve peaks near
// 0.42, so these base amplitudes land at the intended peak ranges:
// high torso lean 12-22 deg, body fold 10-18 deg, hip back 4-10 px,
// crouch 2-5 px, guard flare 8-14 deg.
const FLINCH_TORSO_HIGH = 50;
const FLINCH_TORSO_BODY = 42;
const FLINCH_TORSO_BACK_MAX = 22;
const FLINCH_TORSO_FWD_MAX = 18;
const FLINCH_TOTAL_BACK_MAX = 28;
const FLINCH_TOTAL_FWD_MAX = 22;
const FLINCH_HIP_BACK = 20;
const FLINCH_HIP_BACK_MAX = 10;
const FLINCH_HIP_DROP = 10;
const FLINCH_HIP_DROP_MAX = 5;
const FLINCH_ARM_FLARE = 32;
const FLINCH_ARM_FLARE_MAX = 14;
const FLINCH_HEAD_HIGH = 12;
const FLINCH_HEAD_HIGH_MAX = 6;
const FLINCH_HEAD_BODY = 6;
const FLINCH_HEAD_BODY_MAX = 3;
const KNOCKBACK_LEAN_GAIN = 0.04;
const KNOCKBACK_LEAN_MAX = 10;

// Render-only elastic squash/stretch around the planted-foot midpoint.
const SQUASH_WINDUP_X = 1.03;
const SQUASH_WINDUP_Y = 0.96;
const SQUASH_IMPACT_X = 0.97;
const SQUASH_IMPACT_Y = 1.04;
const SQUASH_RECOVERY_SECONDS = 0.08;

export interface StrikeSquash {
  x: number;
  y: number;
}

/**
 * Elastic scale for a strike: coil at the windup apex, brief extension on the
 * hit frame (held while hitstop freezes the pose), then settle to 1,1 over the
 * first 0.08s of recovery. Render-time only: physics and IK never see this.
 */
export function strikeSquash(
  progress: number | null,
  strike: { windupEnd: number; impactEnd: number } | null,
  durationSeconds = 0,
  frozen = false,
): StrikeSquash {
  if (progress === null || !strike || !Number.isFinite(progress)) return { x: 1, y: 1 };
  const p = clamp01(progress);
  const windupEnd = Math.max(0.0001, strike.windupEnd);
  const impactEnd = Math.max(windupEnd + 0.0001, strike.impactEnd);
  if (p <= windupEnd) {
    const u = clamp01(p / windupEnd);
    const coil = u * u * (3 - 2 * u);
    return { x: 1 + (SQUASH_WINDUP_X - 1) * coil, y: 1 + (SQUASH_WINDUP_Y - 1) * coil };
  }
  const dur = durationSeconds > 0.0001 ? durationSeconds : 1;
  const recoveryElapsed = p > impactEnd ? (p - impactEnd) * dur : 0;
  if (frozen && p >= impactEnd - 0.02 && (p <= impactEnd || recoveryElapsed < SQUASH_RECOVERY_SECONDS)) {
    return { x: SQUASH_IMPACT_X, y: SQUASH_IMPACT_Y };
  }
  if (p <= impactEnd) {
    const u = clamp01((p - windupEnd) / (impactEnd - windupEnd));
    const k = u * u * (3 - 2 * u);
    return {
      x: SQUASH_WINDUP_X + (SQUASH_IMPACT_X - SQUASH_WINDUP_X) * k,
      y: SQUASH_WINDUP_Y + (SQUASH_IMPACT_Y - SQUASH_WINDUP_Y) * k,
    };
  }
  if (recoveryElapsed >= SQUASH_RECOVERY_SECONDS) return { x: 1, y: 1 };
  const k = clamp01(recoveryElapsed / SQUASH_RECOVERY_SECONDS);
  const settle = k * k * (3 - 2 * k);
  return {
    x: SQUASH_IMPACT_X + (1 - SQUASH_IMPACT_X) * settle,
    y: SQUASH_IMPACT_Y + (1 - SQUASH_IMPACT_Y) * settle,
  };
}

/** Midpoint between planted feet in rig units; falls back to the lower foot in a kick. */
function plantedContactX(rig: Rig): number {
  const front = rig.ankleFront.y >= rig.toeFront.y ? rig.ankleFront : rig.toeFront;
  const back = rig.ankleBack.y >= rig.toeBack.y ? rig.ankleBack : rig.toeBack;
  const high = Math.max(front.y, back.y);
  const low = Math.min(front.y, back.y);
  if (high - low <= 6) return (front.x + back.x) * 0.5;
  return front.y >= back.y ? front.x : back.x;
}

interface DiagClampFlags {
  torso: number;
  neck: number;
  armFront: number;
  armBack: number;
  elbowFront: number;
  elbowBack: number;
}

const DIAG_NEAR_LIMIT_DEG = 2.5;

/** 0 = free, 1 = near an anatomical limit, 2 = clamp is editing the angle. */
function angleLimitState(raw: number, limit: { min: number; max: number }): number {
  if (!Number.isFinite(raw)) return 0;
  const near = DIAG_NEAR_LIMIT_DEG;
  if (raw >= limit.min && raw <= limit.max) {
    return raw <= limit.min + near || raw >= limit.max - near ? 1 : 0;
  }
  // Same periodic wrap as clampFinalJointAngles: equivalent orientations are valid.
  const wrapped = ((((raw - limit.min) % 360) + 360) % 360) + limit.min;
  if (wrapped <= limit.max) {
    return wrapped <= limit.min + near || wrapped >= limit.max - near ? 1 : 0;
  }
  return 2;
}

function attackPhaseLabel(
  progress: number,
  strike: { windupEnd: number; impactEnd: number },
): string {
  const p = clamp01(progress);
  if (p < strike.windupEnd) return 'windup';
  if (p <= strike.impactEnd) return 'impact';
  return 'recovery';
}

/** Combine style, belt-tier, and weapon accents into a smear tint. */
function smearTint(
  styleColor: string,
  strikeColor: string | undefined,
  weapon: WeaponDef | null,
  beltColor?: string,
): string {
  let color = strikeColor || styleColor;
  if (weapon && weapon.draw.kind !== 'fist' && weapon.draw.kind !== 'brass') {
    color = mixHex(color, weapon.draw.accent, 0.4);
  }
  if (beltColor) color = mixHex(color, beltColor, 0.2);
  return color;
}

interface TipPoint {
  x: number;
  y: number;
}

/** Lead-hand weapon tip in final rig space; false for unarmed weapons. */
function heroWeaponTip(rig: Rig, weapon: WeaponDef, tiltDeg: number, out: TipPoint): boolean {
  const kind = weapon.draw.kind;
  if (kind === 'fist' || kind === 'brass') return false;
  const raw = forearmVector(rig.handFront, rig.handTipFront, rig.forearmFrontAngle);
  let dx = raw.x;
  let dy = raw.y;
  if (tiltDeg !== 0) {
    const a = tiltDeg * DEG;
    const c = Math.cos(a);
    const s = Math.sin(a);
    dx = raw.x * c + raw.y * s;
    dy = -raw.x * s + raw.y * c;
  }
  const nx = -dy;
  const ny = dx;
  let along = weapon.draw.length;
  let normal = 0;
  switch (kind) {
    case 'staff':
      along = weapon.draw.length * 0.5;
      break;
    case 'nunchucks':
      along = weapon.draw.length * 2 + 11.5;
      break;
    case 'tonfas':
      along = weapon.draw.length - weapon.draw.grip;
      break;
    case 'blade':
      along = weapon.draw.length + 2.5;
      normal = -5.2;
      break;
    case 'takoba':
      along = weapon.draw.length + 3.2;
      break;
    case 'pudao':
      along = weapon.draw.length + 26;
      break;
    case 'meteorhammer':
      along = weapon.draw.length + 10;
      break;
    case 'karambit':
      along = weapon.draw.length * 0.75;
      break;
    default:
      along = weapon.draw.length;
      break;
  }
  out.x = rig.handFront.x + dx * along + nx * normal;
  out.y = rig.handFront.y + dy * along + ny * normal;
  return true;
}

/** Lead-hand enemy weapon tip in final rig space; false for shield/fists. */
function enemyWeaponTip(
  rig: Rig,
  enemyWeapon: EnemyWeapon,
  boss: BossId | null,
  tiltDeg: number,
  out: TipPoint,
): boolean {
  let along = 0;
  if (boss) {
    if (boss === 'juggernaut') along = 52;
    else if (boss === 'phantom') along = 66;
    else return false;
  } else if (enemyWeapon === 'club') {
    along = 44;
  } else if (enemyWeapon === 'daggers') {
    along = 20;
  } else {
    return false;
  }
  const angle = (rig.forearmFrontAngle + tiltDeg) * DEG;
  out.x = rig.handFront.x + Math.sin(angle) * along;
  out.y = rig.handFront.y + Math.cos(angle) * along;
  return true;
}

/** Flinch decay shape: fast snap, smooth settle. u = elapsed fraction 0..1. */
export function flinchCurve(remaining: number, duration: number): number {
  if (remaining <= 0 || duration <= 0) return 0;
  const u = clamp01(1 - remaining / duration);
  return Math.sin(u * Math.PI) * Math.pow(1 - u, 1.5);
}

export interface HitReactionInput {
  flinchIntensity: number;
  flinchTimer: number;
  flinchDuration: number;
  hitHeight: HitHeight;
  knockbackVx: number;
  /** +1 hero, -1 enemy (renderer flips the enemy rig horizontally). */
  facing: 1 | -1;
}

export interface FlinchPoseOffsets {
  torsoLean: number;
  head: number;
  armFront: number;
  elbowFront: number;
  armBack: number;
  elbowBack: number;
  hipDx: number;
  hipDown: number;
}

/**
 * Step D hit reaction as pure offsets: directional flinch angles, guard flare,
 * head recoil and knockback momentum lean. Hip pushback/drop is accumulated for
 * the single final leg IK pass.
 */
export function flinchPoseOffsets(reaction: HitReactionInput): FlinchPoseOffsets {
  const curve = flinchCurve(reaction.flinchTimer, reaction.flinchDuration);
  const severity = Math.max(0, Math.min(1.35, reaction.flinchIntensity));
  const k = curve * severity;
  const high = reaction.hitHeight === 'high';
  const lean = Math.max(
    -KNOCKBACK_LEAN_MAX,
    Math.min(KNOCKBACK_LEAN_MAX, reaction.knockbackVx * KNOCKBACK_LEAN_GAIN * reaction.facing),
  );
  if (k <= 0.0001) {
    return { torsoLean: lean, head: 0, armFront: 0, elbowFront: 0, armBack: 0, elbowBack: 0, hipDx: 0, hipDown: 0 };
  }
  const torsoFlinch = high
    ? -Math.min(FLINCH_TORSO_HIGH * k, FLINCH_TORSO_BACK_MAX)
    : Math.min(FLINCH_TORSO_BODY * k, FLINCH_TORSO_FWD_MAX);
  const hipDx = -Math.min(FLINCH_HIP_BACK * k, FLINCH_HIP_BACK_MAX);
  const hipDown = Math.min(FLINCH_HIP_DROP * k, FLINCH_HIP_DROP_MAX);
  const armFlare = high ? Math.min(FLINCH_ARM_FLARE * k, FLINCH_ARM_FLARE_MAX) : 0;
  const headFlinch = high
    ? -Math.min(FLINCH_HEAD_HIGH * k, FLINCH_HEAD_HIGH_MAX)
    : Math.min(FLINCH_HEAD_BODY * k, FLINCH_HEAD_BODY_MAX);
  const torsoDelta = Math.max(
    -FLINCH_TOTAL_BACK_MAX,
    Math.min(FLINCH_TOTAL_FWD_MAX, torsoFlinch + lean),
  );
  return {
    torsoLean: torsoDelta,
    head: headFlinch,
    armFront: armFlare,
    elbowFront: armFlare * 0.25,
    armBack: -armFlare,
    elbowBack: -armFlare * 0.25,
    hipDx,
    hipDown,
  };
}

/**
 * Legacy single-call additive hit reaction: adds the flinch offsets and solves
 * the grounded leg IK immediately. The main renderer pipeline splits these so
 * springs see the composite pose and leg IK runs once, last.
 */
export function applyHitReaction(pose: JointPose, reaction: HitReactionInput): JointPose {
  const o = flinchPoseOffsets(reaction);
  const posed: JointPose = {
    ...pose,
    torsoLean: pose.torsoLean + o.torsoLean,
    head: pose.head + o.head,
    armFront: pose.armFront + o.armFront,
    elbowFront: pose.elbowFront + o.elbowFront,
    armBack: pose.armBack + o.armBack,
    elbowBack: pose.elbowBack + o.elbowBack,
  };
  return resolveFinalLegPose(posed, o.hipDx, o.hipDown);
}

/** Step C blend: knockback smoothly fades idle sway out, then back in on recovery. */
export function knockbackIdleAttenuation(knockbackVx: number, knockbackOffset: number): number {
  const v = clamp01(Math.abs(knockbackVx) / 180);
  const o = clamp01(Math.abs(knockbackOffset) / 10);
  const k = Math.max(v, o);
  const smooth = k * k * (3 - 2 * k);
  return 1 - smooth;
}

/** Step-back envelope: quick lift-and-plant, hold planted, then recover. */
export function stepBackFactors(timer: number, duration: number): { back: number; lift: number } {
  if (timer <= 0 || duration <= 0) return { back: 0, lift: 0 };
  const u = clamp01(1 - timer / duration);
  const smooth = (t: number): number => {
    const x = clamp01(t);
    return x * x * (3 - 2 * x);
  };
  const extend = smooth(u / 0.45);
  const recover = smooth((u - 0.68) / 0.32);
  const back = extend * (1 - recover);
  const liftOut = u < 0.55 ? Math.sin(Math.PI * (u / 0.55)) : 0;
  const liftBack = u > 0.68 ? Math.sin(Math.PI * ((u - 0.68) / 0.32)) * 0.7 : 0;
  return { back, lift: Math.max(liftOut, liftBack) };
}

/** Subtle 2-3 frame torso/head micro-vibration on the defender during impact hitstop. */
function applyHitJitter(
  pose: JointPose,
  time: number,
  seed: number,
  remaining: number,
  duration: number,
): JointPose {
  if (remaining <= 0) return pose;
  const fade = Math.min(1, remaining / Math.max(0.001, duration));
  const phase = seed * 7.3;
  const jx = Math.sin(time * 128 + phase) * 1.8 * fade;
  const jy = Math.cos(time * 157 + phase * 0.6) * 1.4 * fade;
  return {
    ...pose,
    hipX: pose.hipX + jx * 0.55,
    torsoLean: pose.torsoLean + jx * 0.3,
    head: pose.head + jy,
  };
}

function limb(
  ctx: CanvasRenderingContext2D,
  points: Vec[],
  widths: number[],
  color: string,
): void {
  ctx.strokeStyle = color;
  for (let i = 0; i < points.length - 1; i += 1) {
    ctx.lineWidth = widths[i];
    ctx.beginPath();
    ctx.moveTo(points[i].x, points[i].y);
    ctx.lineTo(points[i + 1].x, points[i + 1].y);
    ctx.stroke();
  }
}

function line(
  ctx: CanvasRenderingContext2D,
  a: Vec,
  b: Vec,
  width: number,
  color: string,
): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
}

function drawHeadband(
  ctx: CanvasRenderingContext2D,
  rig: Rig,
  color: string,
  time: number,
  flow = 1,
): void {
  const hx = rig.head.x;
  const hy = rig.head.y;
  const wave = Math.sin(time * 10);
  const wave2 = Math.sin(time * 10 + 1.6);
  const len = flow > 1.5 ? 1.9 : 1;
  line(ctx, { x: hx - 8.2, y: hy - 2.3 }, { x: hx + 8.2, y: hy - 2.3 }, 2.6, color);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2 * Math.min(1.7, Math.max(1, flow));
  ctx.lineCap = 'round';
  // Flowing ribbons: longer and more animated for Stage Bosses (flow > 1.5).
  ctx.beginPath();
  ctx.moveTo(hx - 7.6, hy - 1.4);
  ctx.quadraticCurveTo(hx - 14 * len, hy - 4 + wave * 1.5 * len, hx - 20.5 * len, hy - 2 + wave * 2.8 * len);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(hx - 7.2, hy - 0.4);
  ctx.quadraticCurveTo(hx - 15 * len, hy + 1.4 + wave2 * 1.5 * len, hx - 22.5 * len, hy + 2 + wave2 * 2.4 * len);
  ctx.stroke();
  if (len > 1) {
    const wave3 = Math.sin(time * 10 + 3.1);
    ctx.beginPath();
    ctx.moveTo(hx - 7.4, hy + 0.2);
    ctx.quadraticCurveTo(hx - 16 * len, hy + 5 + wave3 * 1.6 * len, hx - 25 * len, hy + 0.6 + wave3 * 3.2 * len);
    ctx.stroke();
  }
}

/** Unit vector along the lead forearm, from the elbow to the hand joint. */
function forearmVector(hand: Vec, tip: Vec, forearmAngle: number): Vec {
  const v = { x: tip.x - hand.x, y: tip.y - hand.y };
  const len = Math.hypot(v.x, v.y);
  if (len > 1e-4) return { x: v.x / len, y: v.y / len };
  const r = forearmAngle * DEG;
  return { x: Math.sin(r), y: Math.cos(r) };
}

/** Impact-phase intensity 0..1 for the current strike, or 0 outside IMPACT (or idle). */
function impactIntensity(anim: WeaponAnim | undefined): number {
  if (!anim || !anim.strike || anim.progress === null) return 0;
  const s = anim.strike;
  if (anim.progress < s.windupEnd || anim.progress > s.impactEnd) return 0;
  return clamp01((anim.progress - s.windupEnd) / Math.max(0.0001, s.impactEnd - s.windupEnd));
}

/**
 * Procedural weapon drawing anchored to the hand joints, in the figure's local
 * rig space (rig units, facing +X). All six weapons use the forearm vector
 * (elbow -> hand) so they rotate with the arm each frame.
 */
function drawWeaponArt(
  ctx: CanvasRenderingContext2D,
  weapon: WeaponDef,
  anchors: WeaponAnchors,
  anim?: WeaponAnim,
  tiltDeg = 0,
): void {
  const { kind, length, grip, width, color, accent } = weapon.draw;
  const hand = anchors.handFront;
  const handBack = anchors.handBack;
  // Lead forearm vector (elbow -> hand); the weapon rotates with it plus the
  // spring-driven wrist tilt offset applied at the final draw stage.
  const rawD = forearmVector(hand, anchors.handTipFront, anchors.forearmFrontAngle);
  const rawDb = forearmVector(handBack, anchors.handTipBack, anchors.forearmBackAngle);
  const tilt = tiltDeg * DEG;
  const ct = Math.cos(tilt);
  const st = Math.sin(tilt);
  const tiltVec = (v: Vec): Vec => ({ x: v.x * ct + v.y * st, y: -v.x * st + v.y * ct });
  const d = tiltDeg === 0 ? rawD : tiltVec(rawD);
  const db = tiltDeg === 0 ? rawDb : tiltVec(rawDb);
  const nx = -d.y;
  const ny = d.x;
  const trailColor = anim?.trailColor ?? accent;
  const time = anim?.time ?? 0;
  const impactU = impactIntensity(anim);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (kind === 'fist') {
    // Bare Fists: glowing knuckle wraps on BOTH hands in the style's trail colour.
    for (const [h, dir] of [
      [hand, d],
      [handBack, db],
    ] as const) {
      const px = -dir.y;
      const py = dir.x;
      const cx = h.x + dir.x * 3.2;
      const cy = h.y + dir.y * 3.2;
      ctx.save();
      ctx.shadowColor = trailColor;
      ctx.shadowBlur = 12;
      ctx.strokeStyle = trailColor;
      ctx.lineWidth = 5.2;
      ctx.beginPath();
      ctx.moveTo(cx - px * 4.6, cy - py * 4.6);
      ctx.lineTo(cx + px * 4.6, cy + py * 4.6);
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cx - px * 3.2, cy - py * 3.2);
      ctx.lineTo(cx + px * 3.2, cy + py * 3.2);
      ctx.stroke();
      ctx.fillStyle = trailColor;
      ctx.beginPath();
      ctx.arc(cx + dir.x * 3.4, cy + dir.y * 3.4, 1.7, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
    return;
  }

  if (kind === 'brass') {
    // Brass Knuckles: thick gold metallic caps over both fists.
    for (const [h, dir] of [
      [hand, d],
      [handBack, db],
    ] as const) {
      const angle = Math.atan2(dir.y, dir.x);
      ctx.save();
      ctx.translate(h.x + dir.x * 4.2, h.y + dir.y * 4.2);
      ctx.rotate(angle);
      const grad = ctx.createLinearGradient(0, -5.5, 0, 5.5);
      grad.addColorStop(0, '#FFE8B0');
      grad.addColorStop(0.45, color);
      grad.addColorStop(1, '#a85a22');
      roundRect(ctx, -5.4, -5.4, 11.6, 10.8, 3.6);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = '#7c2d12';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      // Knuckle ridges.
      ctx.fillStyle = '#FFE8B0';
      for (const ky of [-3.2, 0, 3.2]) {
        ctx.beginPath();
        ctx.arc(5.4, ky, 1.5, 0, TAU);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(-3.4, -3.6);
      ctx.lineTo(2.6, -3.6);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
    return;
  }

  if (kind === 'staff') {
    // Bo Staff: a 90px brown wooden staff centered on the lead hand, parallel to the forearm.
    const half = length / 2;
    const back: Vec = { x: hand.x - d.x * half, y: hand.y - d.y * half };
    const front: Vec = { x: hand.x + d.x * half, y: hand.y + d.y * half };
    line(ctx, back, front, width + 1.3, '#4a2c12');
    line(ctx, back, front, width, color);
    line(
      ctx,
      { x: back.x + nx * 0.8, y: back.y + ny * 0.8 },
      { x: front.x + nx * 0.8, y: front.y + ny * 0.8 },
      width * 0.28,
      accent,
    );
    // Grip wraps near the hand and capped ends.
    ctx.strokeStyle = '#d9b382';
    ctx.lineWidth = 1.1;
    for (let i = -2; i <= 2; i += 1) {
      const gx = hand.x + d.x * (i * 2.6);
      const gy = hand.y + d.y * (i * 2.6);
      ctx.beginPath();
      ctx.moveTo(gx + nx * width * 0.7, gy + ny * width * 0.7);
      ctx.lineTo(gx - nx * width * 0.7, gy - ny * width * 0.7);
      ctx.stroke();
    }
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(back.x, back.y, 1.9, 0, TAU);
    ctx.arc(front.x, front.y, 1.9, 0, TAU);
    ctx.fill();
    ctx.restore();
    return;
  }

  if (kind === 'nunchucks') {
    // Nunchucks: dark-wood handle in the lead hand, a flexible chain arc, and a
    // second handle that hangs back at rest and whips forward during IMPACT.
    const u = impactIntensity(anim);
    const h1a: Vec = { x: hand.x - d.x * grip, y: hand.y - d.y * grip };
    const h1b: Vec = { x: hand.x + d.x * length, y: hand.y + d.y * length };
    const wobble = Math.sin(time * 5.2) * 0.22 * (1 - u);
    const swing = -1.55 + 2.35 * u + wobble;
    const ca = Math.cos(swing);
    const sa = Math.sin(swing);
    const d2: Vec = { x: d.x * ca - d.y * sa, y: d.x * sa + d.y * ca };
    const chainLen = 11.5;
    const h2a: Vec = { x: h1b.x + d2.x * chainLen, y: h1b.y + d2.y * chainLen };
    const h2b: Vec = { x: h2a.x + d2.x * length, y: h2a.y + d2.y * length };

    // Chain arc: quadratic curve bulging away from the swing.
    const mx = (h1b.x + h2a.x) / 2;
    const my = (h1b.y + h2a.y) / 2;
    const cx = mx + nx * (4.2 - 6 * u);
    const cy = my + ny * (4.2 - 6 * u);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2.3;
    ctx.setLineDash([1.4, 2.4]);
    ctx.beginPath();
    ctx.moveTo(h1b.x, h1b.y);
    ctx.quadraticCurveTo(cx, cy, h2a.x, h2a.y);
    ctx.stroke();
    ctx.setLineDash([]);

    // Handle 1 (in hand).
    line(ctx, h1a, h1b, width + 1.4, '#120d0a');
    line(ctx, h1a, h1b, width, color);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(h1b.x - d.x * 2.6 - nx * width * 0.72, h1b.y - d.y * 2.6 - ny * width * 0.72);
    ctx.lineTo(h1b.x - d.x * 2.6 + nx * width * 0.72, h1b.y - d.y * 2.6 + ny * width * 0.72);
    ctx.stroke();
    // Handle 2 (swinging).
    line(ctx, h2a, h2b, width + 1.4, '#120d0a');
    line(ctx, h2a, h2b, width, color);
    const n2x = -d2.y;
    const n2y = d2.x;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(h2a.x + d2.x * 2.6 - n2x * width * 0.72, h2a.y + d2.y * 2.6 - n2y * width * 0.72);
    ctx.lineTo(h2a.x + d2.x * 2.6 + n2x * width * 0.72, h2a.y + d2.y * 2.6 + n2y * width * 0.72);
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(h2b.x, h2b.y, 1.8, 0, TAU);
    ctx.fill();
    if (u > 0) {
      // Motion smear while whipping forward.
      ctx.globalAlpha = 0.55 * u;
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(h1b.x, h1b.y, chainLen + length * 0.5, Math.atan2(d.y, d.x) + swing - 0.6, Math.atan2(d.y, d.x) + swing);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  if (kind === 'tonfas') {
    // Twin Tonfas: dark batons mounted along BOTH forearms, extending past the elbows.
    const arms: Array<{ elbow: Vec; hand: Vec; dir: Vec }> = [
      { elbow: anchors.elbowFront, hand, dir: d },
      { elbow: anchors.elbowBack, hand: handBack, dir: db },
    ];
    for (const arm of arms) {
      const dir = arm.dir;
      const px = -dir.y;
      const py = dir.x;
      const back: Vec = { x: arm.elbow.x - dir.x * grip, y: arm.elbow.y - dir.y * grip };
      const front: Vec = { x: arm.hand.x + dir.x * (length - grip), y: arm.hand.y + dir.y * (length - grip) };
      line(ctx, back, front, width + 1.2, '#05080f');
      line(ctx, back, front, width, color);
      line(
        ctx,
        { x: back.x - px * 0.7, y: back.y - py * 0.7 },
        { x: front.x - px * 0.7, y: front.y - py * 0.7 },
        width * 0.3,
        accent,
      );
      // Side handle at the hand, angled perpendicular to the forearm.
      const side: Vec = { x: arm.hand.x + px * 6, y: arm.hand.y + py * 6 };
      line(ctx, arm.hand, side, width * 0.85, color);
      line(ctx, arm.hand, side, width * 0.28, accent);
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(back.x, back.y, 1.7, 0, TAU);
      ctx.arc(side.x, side.y, 1.6, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  if (kind === 'takoba') {
    // Takoba: wide double-edged steel broadsword with a crescent pommel and heavy orange slash arcs.
    const u = impactU;
    const half = width * 0.62;
    const back: Vec = { x: hand.x - d.x * grip, y: hand.y - d.y * grip };
    const guard: Vec = { x: hand.x + d.x * 3.2, y: hand.y + d.y * 3.2 };
    const tip: Vec = { x: guard.x + d.x * length, y: guard.y + d.y * length };
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(guard.x + nx * half, guard.y + ny * half);
    ctx.lineTo(tip.x + nx * half * 0.28, tip.y + ny * half * 0.28);
    ctx.lineTo(tip.x - nx * half * 0.28, tip.y - ny * half * 0.28);
    ctx.lineTo(guard.x - nx * half, guard.y - ny * half);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    // Fuller (centre ridge).
    line(ctx, { x: guard.x + d.x * 4, y: guard.y + d.y * 4 }, { x: tip.x - d.x * 6, y: tip.y - d.y * 6 }, 1.1, '#f8fafc');
    // Grip and crossguard.
    line(ctx, back, guard, width * 0.52, '#3f2a1a');
    line(
      ctx,
      { x: guard.x + nx * (half + 2.2), y: guard.y + ny * (half + 2.2) },
      { x: guard.x - nx * (half + 2.2), y: guard.y - ny * (half + 2.2) },
      2.6,
      accent,
    );
    // Crescent pommel.
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(back.x - d.x * 1.5, back.y - d.y * 1.5, 4.2, Math.atan2(ny, nx) - 1.9, Math.atan2(-ny, -nx) + 1.9);
    ctx.stroke();
    // Heavy orange slash arcs during IMPACT.
    if (u > 0) {
      const alpha = Math.sin(u * Math.PI);
      const shoulder = { x: hand.x - d.x * 16, y: hand.y - d.y * 16 };
      const reach = Math.max(26, dist(shoulder, tip) + 6);
      ctx.globalAlpha = alpha * 0.9;
      ctx.strokeStyle = '#F77F00';
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.arc(shoulder.x, shoulder.y, reach, -1.0, 0.8);
      ctx.stroke();
      ctx.globalAlpha = alpha * 0.65;
      ctx.strokeStyle = '#FFE8B0';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(shoulder.x, shoulder.y, reach + 3, -0.95, 0.7);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  if (kind === 'urumi') {
    // Urumi: flexible multi-segment sine-wave whip blade lashing in figure-eights (~120px).
    const u = impactU;
    const segments = 12;
    const phase = time * 9 + u * 5.2;
    const amp = 2.5 + 9.5 * u;
    const baseAngle = Math.atan2(d.y, d.x);
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = 8;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const [lw, col] of [
      [width + 2.2, color],
      [width * 0.5, '#e6fffb'],
    ] as const) {
      ctx.strokeStyle = col;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.moveTo(hand.x, hand.y);
      for (let i = 1; i <= segments; i += 1) {
        const t = i / segments;
        const along = t * length * (0.9 + 0.1 * u);
        const wave =
          Math.sin(t * Math.PI * 2.2 + phase) * amp * t + Math.sin(t * Math.PI * 4.4 - phase * 1.3) * amp * 0.35 * t;
        const px = hand.x + Math.cos(baseAngle) * along - Math.sin(baseAngle) * wave;
        const py = hand.y + Math.sin(baseAngle) * along + Math.cos(baseAngle) * wave;
        ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    // Hilt.
    const hilt: Vec = { x: hand.x - d.x * (grip + 2), y: hand.y - d.y * (grip + 2) };
    line(ctx, hilt, hand, 2.6, '#9aa7b8');
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(hilt.x, hilt.y, 1.9, 0, TAU);
    ctx.fill();
    ctx.restore();
    ctx.restore();
    return;
  }

  if (kind === 'pudao') {
    // Pudao: long wooden shaft with a broad curved cleaver blade that slams down on IMPACT.
    const u = impactU;
    const inImpact = anim && anim.strike && anim.progress !== null && anim.progress >= anim.strike.windupEnd && anim.progress <= anim.strike.impactEnd;
    const tilt = inImpact ? -0.55 + 1.15 * u : 0;
    const a = Math.atan2(d.y, d.x) + tilt;
    const ax = { x: Math.cos(a), y: Math.sin(a) };
    const px = -ax.y;
    const py = ax.x;
    const butt: Vec = { x: hand.x - ax.x * grip, y: hand.y - ax.y * grip };
    const tip: Vec = { x: hand.x + ax.x * 26, y: hand.y + ax.y * 26 };
    // Shaft.
    line(ctx, butt, tip, width, color);
    line(
      ctx,
      { x: butt.x + px * 0.7, y: butt.y + py * 0.7 },
      { x: tip.x + px * 0.7, y: tip.y + py * 0.7 },
      width * 0.25,
      '#c98a4b',
    );
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(butt.x, butt.y, 1.9, 0, TAU);
    ctx.arc(tip.x, tip.y, 2, 0, TAU);
    ctx.fill();
    // Broad curved cleaver blade at the tip.
    const bladeBack: Vec = { x: tip.x + ax.x * length * 0.16, y: tip.y + ax.y * length * 0.16 };
    const bladeTip: Vec = { x: tip.x + ax.x * length, y: tip.y + ax.y * length };
    const bladeCtrl: Vec = {
      x: tip.x + ax.x * length * 0.62 - px * 8.5,
      y: tip.y + ax.y * length * 0.62 - py * 8.5,
    };
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(tip.x - px * 2.2, tip.y - py * 2.2);
    ctx.quadraticCurveTo(bladeCtrl.x, bladeCtrl.y, bladeTip.x, bladeTip.y);
    ctx.quadraticCurveTo(
      tip.x + ax.x * length * 0.45 + px * 3,
      tip.y + ax.y * length * 0.45 + py * 3,
      bladeBack.x - px * 2.6,
      bladeBack.y - py * 2.6,
    );
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    // Ground slam flash during IMPACT.
    if (u > 0) {
      const alpha = Math.sin(u * Math.PI);
      ctx.globalAlpha = alpha * 0.8;
      ctx.strokeStyle = '#fca5a5';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(tip.x + ax.x * 8, tip.y + ax.y * 8, 10 + u * 16, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  if (kind === 'canne') {
    // Canne de Combat: tapered wood cane with a silver tip and lunge glint.
    const u = impactU;
    const back: Vec = { x: hand.x - d.x * grip, y: hand.y - d.y * grip };
    const tip: Vec = { x: hand.x + d.x * length, y: hand.y + d.y * length };
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(back.x + nx * width * 0.85, back.y + ny * width * 0.85);
    ctx.lineTo(tip.x + nx * width * 0.32, tip.y + ny * width * 0.32);
    ctx.lineTo(tip.x - nx * width * 0.32, tip.y - ny * width * 0.32);
    ctx.lineTo(back.x - nx * width * 0.85, back.y - ny * width * 0.85);
    ctx.closePath();
    ctx.fill();
    // Grip wrap and silver tip.
    line(ctx, back, { x: back.x + d.x * 7, y: back.y + d.y * 7 }, width * 1.5, '#92400e');
    line(ctx, { x: tip.x - d.x * 6, y: tip.y - d.y * 6 }, tip, width * 0.9, accent);
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(tip.x, tip.y, 1.7, 0, TAU);
    ctx.fill();
    if (u > 0) {
      const alpha = Math.sin(u * Math.PI);
      ctx.globalAlpha = alpha * 0.9;
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i += 1) {
        const ang = Math.atan2(d.y, d.x) + (i - 1.5) * 0.42;
        ctx.beginPath();
        ctx.moveTo(tip.x + Math.cos(ang) * 5, tip.y + Math.sin(ang) * 5);
        ctx.lineTo(tip.x + Math.cos(ang) * (11 + u * 8), tip.y + Math.sin(ang) * (11 + u * 8));
        ctx.stroke();
      }
    }
    ctx.restore();
    return;
  }

  if (kind === 'meteorhammer') {
    // Meteor Hammer: rope from the lead hand to a glowing crimson steel sphere on an orbital arc.
    const u = impactU;
    const angle = time * 7.5 + u * 5.5;
    const radius = length + 10 + 14 * u;
    const sx = hand.x + Math.cos(angle) * radius - 2;
    const sy = hand.y + Math.sin(angle) * radius * 0.8 - 2;
    // Rope: gently curving line from the hand to the sphere.
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(hand.x, hand.y);
    ctx.quadraticCurveTo((hand.x + sx) / 2 + nx * 4, (hand.y + sy) / 2 + ny * 4 + 5, sx, sy);
    ctx.stroke();
    // Orbital motion smear.
    ctx.globalAlpha = 0.45;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(hand.x, hand.y - 2, radius, radius * 0.8, 0, angle - 0.9, angle);
    ctx.stroke();
    ctx.globalAlpha = 1;
    // Glowing crimson sphere.
    ctx.shadowColor = color;
    ctx.shadowBlur = 12;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(sx, sy, 5.4, 0, TAU);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(sx - 1.6, sy - 1.8, 1.9, 0, TAU);
    ctx.fill();
    ctx.restore();
    return;
  }

  if (kind === 'karambit') {
    // Karambit: reverse-grip curved talon blades with tight yellow slash rings on IMPACT.
    const u = impactU;
    for (const [h, dir] of [
      [hand, d],
      [handBack, db],
    ] as const) {
      const px = -dir.y;
      const py = dir.x;
      // Finger ring behind the hand.
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(h.x - dir.x * (grip + 1.6), h.y - dir.y * (grip + 1.6), 3.2, 0, TAU);
      ctx.stroke();
      // Curved talon: starts at the hand and hooks forward then down.
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(h.x + dir.x * 2, h.y + dir.y * 2);
      ctx.quadraticCurveTo(
        h.x + dir.x * length * 0.85 + px * 2.5,
        h.y + dir.y * length * 0.85 + py * 2.5,
        h.x + dir.x * length * 0.55 - px * 7.5,
        h.y + dir.y * length * 0.55 - py * 7.5,
      );
      ctx.stroke();
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(h.x + dir.x * 2, h.y + dir.y * 2);
      ctx.quadraticCurveTo(
        h.x + dir.x * length * 0.85 - px * 1.2,
        h.y + dir.y * length * 0.85 - py * 1.2,
        h.x + dir.x * length * 0.55 - px * 9,
        h.y + dir.y * length * 0.55 - py * 9,
      );
      ctx.stroke();
    }
    if (u > 0) {
      const alpha = Math.sin(u * Math.PI);
      for (const h of [hand, handBack]) {
        ctx.globalAlpha = alpha * 0.85;
        ctx.strokeStyle = color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(h.x, h.y, 9 + u * 8, 0, TAU);
        ctx.stroke();
        ctx.globalAlpha = alpha * 0.55;
        ctx.strokeStyle = accent;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(h.x, h.y, 12 + u * 11, -0.6, 2.1);
        ctx.stroke();
      }
    }
    ctx.restore();
    return;
  }

  // Katana: curved silver blade with a gold guard, extending forward from the lead hand.
  const hiltBack: Vec = { x: hand.x - d.x * (grip + 1.5), y: hand.y - d.y * (grip + 1.5) };
  const guard: Vec = { x: hand.x + d.x * 2.5, y: hand.y + d.y * 2.5 };
  const tip: Vec = { x: guard.x + d.x * length - nx * 5.2, y: guard.y + d.y * length - ny * 5.2 };
  const ctrl: Vec = { x: guard.x + d.x * length * 0.55 - nx * 1.2, y: guard.y + d.y * length * 0.55 - ny * 1.2 };

  // Hilt wrap and pommel.
  line(ctx, hiltBack, guard, width + 1.6, '#1e1b33');
  line(ctx, hiltBack, guard, width * 0.72, '#3f3350');
  ctx.strokeStyle = accent;
  ctx.lineWidth = 0.9;
  for (let i = 1; i <= 3; i += 1) {
    const t = i / 4;
    const wx = hiltBack.x + (guard.x - hiltBack.x) * t;
    const wy = hiltBack.y + (guard.y - hiltBack.y) * t;
    ctx.beginPath();
    ctx.moveTo(wx + nx * 1.8, wy + ny * 1.8);
    ctx.lineTo(wx - nx * 1.8, wy - ny * 1.8);
    ctx.stroke();
  }
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(hiltBack.x, hiltBack.y, 1.9, 0, TAU);
  ctx.fill();

  // Gold guard (tsuba), perpendicular to the blade.
  line(
    ctx,
    { x: guard.x + nx * 5.6, y: guard.y + ny * 5.6 },
    { x: guard.x - nx * 5.6, y: guard.y - ny * 5.6 },
    width + 0.9,
    '#a16207',
  );
  line(
    ctx,
    { x: guard.x + nx * 5.2, y: guard.y + ny * 5.2 },
    { x: guard.x - nx * 5.2, y: guard.y - ny * 5.2 },
    width + 0.2,
    accent,
  );

  // Curved blade: outline, silver body, bright cutting edge with a white-blue glow.
  ctx.save();
  ctx.shadowColor = 'rgba(186, 230, 253, 0.9)';
  ctx.shadowBlur = 7;
  for (const [lw, col, off] of [
    [width + 1.2, '#94a3b8', 0],
    [width, color, 0],
    [width * 0.32, '#ffffff', 0.7],
  ] as const) {
    ctx.strokeStyle = col;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(guard.x - nx * off, guard.y - ny * off);
    ctx.quadraticCurveTo(ctrl.x - nx * off, ctrl.y - ny * off, tip.x - nx * off, tip.y - ny * off);
    ctx.stroke();
  }
  ctx.restore();
  ctx.restore();
}

/**
 * Draw a static procedural preview of a weapon (used by the Weapons tab icons).
 * All six weapons render with the same drawing code as the hero's hands.
 */
export function drawWeaponPreview(
  canvas: HTMLCanvasElement,
  weaponId: WeaponId,
  trailColor: string,
  sizeCss = 46,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const dpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 3);
  canvas.width = Math.max(1, Math.round(sizeCss * dpr));
  canvas.height = Math.max(1, Math.round(sizeCss * dpr));
  const def = WEAPON_BY_ID[weaponId];
  const fit: Record<string, { scale: number; ox: number; oy: number }> = {
    fist: { scale: 1.45, ox: 0.42, oy: 0.56 },
    brass: { scale: 1.45, ox: 0.38, oy: 0.56 },
    staff: { scale: 0.44, ox: 0.5, oy: 0.5 },
    nunchucks: { scale: 0.82, ox: 0.17, oy: 0.36 },
    tonfas: { scale: 0.85, ox: 0.52, oy: 0.46 },
    blade: { scale: 0.75, ox: 0.22, oy: 0.38 },
    takoba: { scale: 0.44, ox: 0.34, oy: 0.55 },
    urumi: { scale: 0.36, ox: 0.13, oy: 0.5 },
    pudao: { scale: 0.36, ox: 0.36, oy: 0.66 },
    canne: { scale: 0.5, ox: 0.2, oy: 0.64 },
    meteorhammer: { scale: 0.33, ox: 0.56, oy: 0.44 },
    karambit: { scale: 1.25, ox: 0.56, oy: 0.38 },
  };
  const cfg = fit[def.draw.kind] ?? fit.fist;
  // The fit table is tuned for a 46px card emblem; scale it up for larger previews.
  const zoom = cfg.scale * (sizeCss / 46);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, sizeCss, sizeCss);
  ctx.save();
  ctx.translate(sizeCss * cfg.ox, sizeCss * cfg.oy);
  ctx.rotate(0.5);
  ctx.scale(zoom, zoom);
  const jab = STYLE_BY_ID.boxing.strikes[0];
  const mid = jab.windupEnd + (jab.impactEnd - jab.windupEnd) * 0.7;
  const anchors: WeaponAnchors = {
    handFront: { x: 0, y: 0 },
    handTipFront: { x: 5, y: 0 },
    handBack: { x: 0.5, y: 3.2 },
    handTipBack: { x: 5.5, y: 3.2 },
    elbowFront: { x: -16, y: 0 },
    elbowBack: { x: -15.5, y: 3.2 },
    forearmFrontAngle: 90,
    forearmBackAngle: 90,
  };
  drawWeaponArt(ctx, def, anchors, { time: 0.6, progress: mid, strike: jab, trailColor });
  ctx.restore();
}

/** Per-archetype enemy weapons: war club, dual daggers, or the riot shield. */
function drawEnemyWeapon(
  ctx: CanvasRenderingContext2D,
  rig: Rig,
  kind: EnemyWeapon,
  near: string,
  accent: string,
  tiltDeg = 0,
): void {
  const fdx = Math.sin((rig.forearmFrontAngle + tiltDeg) * DEG);
  const fdy = Math.cos((rig.forearmFrontAngle + tiltDeg) * DEG);
  const hand = rig.handFront;
  const bdx = Math.sin((rig.forearmBackAngle + tiltDeg) * DEG);
  const bdy = Math.cos((rig.forearmBackAngle + tiltDeg) * DEG);
  const handB = rig.handBack;

  if (kind === 'club') {
    const base: Vec = { x: hand.x - fdx * 8, y: hand.y - fdy * 8 };
    const tip: Vec = { x: hand.x + fdx * 40, y: hand.y + fdy * 40 };
    line(ctx, base, tip, 5.4, '#6b4a2b');
    line(
      ctx,
      { x: hand.x + fdx * 16, y: hand.y + fdy * 16 },
      { x: tip.x + fdx * 4, y: tip.y + fdy * 4 },
      9.5,
      '#8a6038',
    );
    ctx.strokeStyle = '#c9a26b';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 3; i += 1) {
      const px = hand.x + fdx * (24 + i * 7);
      const py = hand.y + fdy * (24 + i * 7);
      ctx.beginPath();
      ctx.moveTo(px - fdy * 5, py + fdx * 5);
      ctx.lineTo(px + fdy * 5, py - fdx * 5);
      ctx.stroke();
    }
    ctx.fillStyle = '#c9a26b';
    ctx.beginPath();
    ctx.arc(tip.x + fdx * 2, tip.y + fdy * 2, 3, 0, TAU);
    ctx.fill();
    return;
  }

  if (kind === 'daggers') {
    for (const [h, dx, dy] of [
      [hand, fdx, fdy],
      [handB, bdx, bdy],
    ] as const) {
      const guardX = h.x + dx * 4;
      const guardY = h.y + dy * 4;
      const tip: Vec = { x: guardX + dx * 16, y: guardY + dy * 16 };
      line(ctx, { x: h.x - dx * 4, y: h.y - dy * 4 }, { x: guardX, y: guardY }, 2.4, '#2b2444');
      line(ctx, { x: guardX + dy * 3.4, y: guardY - dx * 3.4 }, { x: guardX - dy * 3.4, y: guardY + dx * 3.4 }, 2, accent);
      line(ctx, { x: guardX, y: guardY }, tip, 2.6, '#e2e8f0');
      line(ctx, { x: guardX, y: guardY }, tip, 1, '#ffffff');
    }
    return;
  }

  if (kind === 'shield') {
    // Thick vertical riot shield held in front of the lead arm.
    const sx = Math.max(rig.handFront.x, rig.elbowFront.x) + 16;
    const sy = rig.elbowFront.y - 26;
    roundRect(ctx, sx - 7.5, sy, 15, 68, 4);
    ctx.fillStyle = '#334155';
    ctx.fill();
    ctx.strokeStyle = '#93c5fd';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    // View slit and rivets.
    ctx.fillStyle = 'rgba(147, 197, 253, 0.75)';
    ctx.fillRect(sx - 4.5, sy + 12, 9, 4);
    ctx.fillRect(sx - 4.5, sy + 22, 9, 3);
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.6)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(sx - 6, sy + 38);
    ctx.lineTo(sx + 6, sy + 38);
    ctx.moveTo(sx, sy + 1);
    ctx.lineTo(sx, sy + 67);
    ctx.stroke();
    ctx.fillStyle = accent;
    for (const ry of [sy + 6, sy + 62]) {
      ctx.beginPath();
      ctx.arc(sx, ry, 1.7, 0, TAU);
      ctx.fill();
    }
    // Reinforce the visible plate edge.
    void near;
  }
}

/** Forward body lunge in world px: coil back in windup, drive forward in impact, settle in recovery. */
function enemyAttackLunge(strike: StrikeDef, progress: number): number {
  const coil = strike.heavy ? 7 : 4;
  const drive = strike.heavy ? 20 : 13;
  if (progress < strike.windupEnd) {
    const u = clamp01(progress / Math.max(0.0001, strike.windupEnd));
    return -coil * Math.sin(u * Math.PI * 0.5);
  }
  if (progress <= strike.impactEnd) {
    const u = clamp01((progress - strike.windupEnd) / Math.max(0.0001, strike.impactEnd - strike.windupEnd));
    const out = 1 - (1 - u) * (1 - u);
    return -coil + (drive + coil) * out;
  }
  const u = clamp01((progress - strike.impactEnd) / Math.max(0.0001, 1 - strike.impactEnd));
  const settle = u * u * (3 - 2 * u);
  return drive * (1 - settle);
}

/** Stage Boss gear drawn in the figure's local rig space (facing +X). */
function drawBossGear(
  ctx: CanvasRenderingContext2D,
  rig: Rig,
  boss: BossId,
  time: number,
): void {
  const fdx = Math.sin(rig.forearmFrontAngle * DEG);
  const fdy = Math.cos(rig.forearmFrontAngle * DEG);
  const hand = rig.handFront;
  const bdx = Math.sin(rig.forearmBackAngle * DEG);
  const bdy = Math.cos(rig.forearmBackAngle * DEG);
  const handB = rig.handBack;

  if (boss === 'juggernaut') {
    // Warhammer in the lead hand.
    const hb: Vec = { x: hand.x - fdx * 14, y: hand.y - fdy * 14 };
    const ht: Vec = { x: hand.x + fdx * 44, y: hand.y + fdy * 44 };
    line(ctx, hb, ht, 5.2, '#4b5563');
    line(ctx, hb, { x: hb.x + fdx * 12, y: hb.y + fdy * 12 }, 6.4, '#ef4444');
    ctx.save();
    ctx.translate(ht.x + fdx * 6, ht.y + fdy * 6);
    ctx.rotate(Math.atan2(fdy, fdx));
    roundRect(ctx, -9, -17, 22, 34, 5);
    ctx.fillStyle = '#6b7280';
    ctx.fill();
    ctx.strokeStyle = '#d1d5db';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(-3, -17, 4, 34);
    ctx.restore();
    // Heavy tower shield on the back arm.
    const sx = Math.max(rig.handBack.x, rig.elbowBack.x) + 12;
    const sy = rig.elbowBack.y - 38;
    roundRect(ctx, sx - 10, sy, 20, 88, 5);
    ctx.fillStyle = '#3f4a5c';
    ctx.fill();
    ctx.strokeStyle = '#fb923c';
    ctx.lineWidth = 2.8;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(251, 146, 60, 0.8)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(sx, sy + 4);
    ctx.lineTo(sx, sy + 84);
    ctx.moveTo(sx - 8, sy + 36);
    ctx.lineTo(sx + 8, sy + 36);
    ctx.stroke();
    return;
  }

  if (boss === 'phantom') {
    // Long iaido katana with a violet glow in the lead hand.
    const guard: Vec = { x: hand.x + fdx * 4, y: hand.y + fdy * 4 };
    const tip: Vec = { x: guard.x + fdx * 62, y: guard.y + fdy * 62 };
    line(ctx, { x: hand.x - fdx * 10, y: hand.y - fdy * 10 }, guard, 3.4, '#2e1065');
    line(
      ctx,
      { x: guard.x - fdy * 5.6, y: guard.y + fdx * 5.6 },
      { x: guard.x + fdy * 5.6, y: guard.y - fdx * 5.6 },
      2.2,
      '#c4b5fd',
    );
    ctx.save();
    ctx.shadowColor = '#a78bfa';
    ctx.shadowBlur = 12;
    line(ctx, guard, tip, 3.2, '#e9e4ff');
    line(ctx, guard, tip, 1.2, '#ffffff');
    ctx.restore();
    // Short wakizashi on the back hand.
    const g2: Vec = { x: handB.x + bdx * 4, y: handB.y + bdy * 4 };
    const t2: Vec = { x: g2.x + bdx * 26, y: g2.y + bdy * 26 };
    line(ctx, { x: handB.x - bdx * 6, y: handB.y - bdy * 6 }, g2, 2.6, '#2e1065');
    line(ctx, g2, t2, 2.4, '#c4b5fd');
    return;
  }

  // Crimson Grandmaster: glowing crimson chi orbs around both fists and flowing sash ribbons.
  const pulse = 0.75 + 0.25 * Math.sin(time * 6);
  for (const [h, dx, dy] of [
    [hand, fdx, fdy],
    [handB, bdx, bdy],
  ] as const) {
    const cx = h.x + dx * 4;
    const cy = h.y + dy * 4;
    const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, 15);
    g.addColorStop(0, `rgba(255, 190, 190, ${0.95 * pulse})`);
    g.addColorStop(0.45, `rgba(239, 68, 68, ${0.75 * pulse})`);
    g.addColorStop(1, 'rgba(239, 68, 68, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, 15, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#ffe4e6';
    ctx.beginPath();
    ctx.arc(cx, cy, 3.4, 0, TAU);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(239, 68, 68, 0.72)';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  const w1 = Math.sin(time * 7);
  const w2 = Math.sin(time * 7 + 1.4);
  ctx.beginPath();
  ctx.moveTo(rig.shoulderBack.x, rig.shoulderBack.y);
  ctx.quadraticCurveTo(
    rig.shoulderBack.x - 18,
    rig.shoulderBack.y + 6 + w1 * 3,
    rig.shoulderBack.x - 34,
    rig.shoulderBack.y + 2 + w1 * 5,
  );
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(rig.shoulderBack.x, rig.shoulderBack.y + 2);
  ctx.quadraticCurveTo(
    rig.shoulderBack.x - 16,
    rig.shoulderBack.y + 12 + w2 * 3,
    rig.shoulderBack.x - 30,
    rig.shoulderBack.y + 10 + w2 * 5,
  );
  ctx.stroke();
}

type TrailStyle = { color: string; kind: TrailKind };

/**
 * Procedural motion trails drawn during the extension phase of a strike (from
 * the end of the windup to the peak-extension hit frame), in the hero's local
 * rig space (units = rig units, facing +X).
 */
function drawStrikeTrail(
  ctx: CanvasRenderingContext2D,
  rig: Rig,
  trail: TrailStyle,
  strike: StrikeDef,
  progress: number,
  spin: number,
  alphaScale = 1,
): void {
  if (progress < strike.windupEnd || progress > strike.impactEnd) return;
  const u = clamp01((progress - strike.windupEnd) / Math.max(0.0001, strike.impactEnd - strike.windupEnd));
  const alpha = Math.min(1, u * 4) * (1 - 0.35 * u) * alphaScale;
  if (alpha <= 0.02) return;
  const color = trail.color;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (trail.kind === 'jab-streaks') {
    // #FFD166 jab streaks trailing the lead fist.
    const tip = rig.handTipFront;
    const len = 34 + 18 * u;
    for (let i = 0; i < 3; i += 1) {
      const oy = (i - 1) * 4.2;
      const start = { x: Math.max(rig.elbowFront.x + 4, tip.x - len * (0.75 + i * 0.18)), y: tip.y + oy * 0.6 };
      ctx.globalAlpha = alpha * (0.85 - i * 0.2);
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.6 - i * 0.5;
      ctx.beginPath();
      ctx.moveTo(start.x, start.y + oy * 0.3);
      ctx.lineTo(tip.x, tip.y + oy);
      ctx.stroke();
    }
    if (strike.heavy) {
      ctx.globalAlpha = alpha * 0.7;
      ctx.strokeStyle = color;
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.arc(rig.shoulderFront.x, rig.shoulderFront.y, dist(rig.shoulderFront, rig.handTipFront), -0.9, 0.7);
      ctx.stroke();
    }
  } else if (trail.kind === 'cross-streaks') {
    // Rear-hand straight punch: gold streaks trailing the rear fist.
    const tip = rig.handTipBack;
    const len = 32 + 18 * u;
    for (let i = 0; i < 3; i += 1) {
      const oy = (i - 1) * 4.2;
      const start = {
        x: Math.max(rig.elbowBack.x + 4, tip.x - len * (0.75 + i * 0.18)),
        y: tip.y + oy * 0.6,
      };
      ctx.globalAlpha = alpha * (0.85 - i * 0.2);
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.8 - i * 0.5;
      ctx.beginPath();
      ctx.moveTo(start.x, start.y + oy * 0.3);
      ctx.lineTo(tip.x, tip.y + oy);
      ctx.stroke();
    }
    ctx.globalAlpha = alpha * 0.8;
    ctx.fillStyle = '#FFE8B0';
    ctx.beginPath();
    ctx.arc(tip.x, tip.y, 3.2, 0, TAU);
    ctx.fill();
  } else if (trail.kind === 'hook-arc') {
    // Lead hook: compact horizontal arc sweeping across head height.
    const pivot = rig.shoulderFront;
    const fist = rig.handTipFront;
    const r = Math.max(14, dist(pivot, fist));
    const end = Math.atan2(fist.y - pivot.y, fist.x - pivot.x);
    const sweep = 1.05 + 0.45 * u;
    for (const [width, spread, a] of [
      [8, 1, 0.22],
      [4, 0.7, 0.5],
      [2.2, 0.45, 0.9],
    ] as const) {
      ctx.globalAlpha = alpha * a;
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.ellipse(pivot.x, pivot.y, r, r * 0.45, -0.35, end - sweep * spread, end + 0.08);
      ctx.stroke();
    }
    ctx.globalAlpha = alpha * 0.9;
    ctx.fillStyle = '#FFE8B0';
    ctx.beginPath();
    ctx.arc(fist.x, fist.y, 3.2, 0, TAU);
    ctx.fill();
  } else if (trail.kind === 'uppercut-arc') {
    // Rear uppercut: rising vertical trail driven from the waist to chin height.
    const fist = rig.handTipBack;
    const start = { x: fist.x - 10, y: fist.y + 24 * (0.45 + 0.55 * u) };
    const ctrl = { x: fist.x - 12, y: fist.y + 8 };
    for (const [width, a] of [
      [8, 0.22],
      [4, 0.5],
      [2.2, 0.9],
    ] as const) {
      ctx.globalAlpha = alpha * a;
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(start.x, start.y);
      ctx.quadraticCurveTo(ctrl.x, ctrl.y, fist.x, fist.y);
      ctx.stroke();
    }
    ctx.globalAlpha = alpha * 0.75;
    ctx.strokeStyle = '#FFE8B0';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(fist.x - 1.5, fist.y + 16 * (0.4 + 0.6 * u));
    ctx.lineTo(fist.x + 0.5, fist.y + 3);
    ctx.stroke();
  } else if (trail.kind === 'side-arc') {
    // Side kick: straight thrust streaks trailing the kicking foot.
    const foot = rig.ankleFront;
    const tip = rig.toeFront;
    const len = 30 + 22 * u;
    for (let i = 0; i < 3; i += 1) {
      const oy = (i - 1) * 5;
      ctx.globalAlpha = alpha * (0.8 - i * 0.18);
      ctx.strokeStyle = color;
      ctx.lineWidth = 3 - i * 0.6;
      ctx.beginPath();
      ctx.moveTo(Math.min(foot.x, tip.x) - len * (0.7 + i * 0.15), foot.y + oy * 0.6);
      ctx.lineTo(foot.x, foot.y + oy * 0.2);
      ctx.stroke();
    }
    ctx.globalAlpha = alpha * 0.85;
    ctx.strokeStyle = '#c8fff0';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(tip.x - 8 - u * 10, tip.y - 2);
    ctx.lineTo(tip.x - 2, tip.y - 3);
    ctx.stroke();
  } else if (trail.kind === 'axe-arc') {
    // Axe kick: tall vertical arc from overhead down through the target line.
    const foot = rig.ankleFront;
    const cx = rig.hip.x;
    const cy = rig.hip.y - 8;
    const r = Math.max(24, dist({ x: cx, y: cy }, foot));
    const angle = Math.atan2(foot.y - cy, foot.x - cx);
    for (const [width, spread, a] of [
      [9, 0.95, 0.22],
      [4.6, 0.7, 0.5],
      [2.2, 0.45, 0.9],
    ] as const) {
      ctx.globalAlpha = alpha * a;
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.arc(cx, cy, r * (width > 5 ? 0.88 : 0.98), angle - spread * (0.5 + 0.5 * u), angle + 0.18);
      ctx.stroke();
    }
    ctx.globalAlpha = alpha * 0.7;
    ctx.strokeStyle = '#c8fff0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(foot.x - 1.5, foot.y - 24 * (0.4 + 0.6 * u));
    ctx.lineTo(foot.x + 1, foot.y - 3);
    ctx.stroke();
  } else if (trail.kind === 'crescent-arc') {
    // #06D6A0 crescent arcs swept by the kicking leg.
    const foot = rig.ankleFront;
    const r = Math.max(18, dist(rig.hip, foot));
    const angle = Math.atan2(foot.y - rig.hip.y, foot.x - rig.hip.x);
    const sweep = Math.PI * 1.15;
    const layers: Array<[number, number]> = [
      [10, 0.22],
      [6, 0.45],
      [2.6, 0.92],
    ];
    for (const [width, a] of layers) {
      ctx.globalAlpha = alpha * a;
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.arc(rig.hip.x, rig.hip.y, r * (width > 6 ? 0.86 : 0.98), angle - sweep * (0.35 + u * 0.5), angle + 0.22);
      ctx.stroke();
    }
    if (Math.abs(spin) > 90) {
      ctx.globalAlpha = alpha * 0.55;
      ctx.strokeStyle = color;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(rig.hip.x, rig.hip.y, 30, 0, TAU);
      ctx.stroke();
    }
  } else if (trail.kind === 'slash-marks') {
    // #EF476F elbow / knee slash marks.
    const points: Vec[] = [rig.elbowBack, rig.ankleFront, rig.elbowFront];
    for (let i = 0; i < points.length; i += 1) {
      const p = points[i];
      const len = 20 + i * 6;
      ctx.globalAlpha = alpha * (0.9 - i * 0.2);
      ctx.strokeStyle = color;
      ctx.lineWidth = 3.6 - i * 0.6;
      ctx.beginPath();
      ctx.moveTo(p.x - len * 0.75, p.y - len * 0.55);
      ctx.lineTo(p.x + len * 0.35, p.y + len * 0.4);
      ctx.moveTo(p.x - len * 0.5, p.y + len * 0.45);
      ctx.lineTo(p.x + len * 0.55, p.y - len * 0.35);
      ctx.stroke();
    }
  } else if (trail.kind === 'shockwave') {
    // Lethwei headbutt / heavy gold shockwave rings expanding from the head.
    const cx = rig.head.x + 5;
    const cy = rig.head.y + 9;
    for (let i = 0; i < 3; i += 1) {
      const k = clamp01(u * 1.15 - i * 0.12);
      if (k <= 0) continue;
      ctx.globalAlpha = (1 - k) * (0.9 - i * 0.2);
      ctx.strokeStyle = color;
      ctx.lineWidth = 4.4 - i * 1.1;
      ctx.beginPath();
      ctx.arc(cx, cy, 8 + k * 40 + i * 6, -0.45, Math.PI + 0.45);
      ctx.stroke();
    }
    ctx.globalAlpha = alpha * 0.6;
    ctx.strokeStyle = '#FFE8B0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 6 + u * 18, 0, TAU);
    ctx.stroke();
  } else if (trail.kind === 'knee-arc') {
    // Muay Thai clinch knee / Karate rising kick: arc sweeping up through the knee.
    const knee = rig.kneeFront;
    const foot = rig.ankleFront;
    const cx = rig.hip.x;
    const cy = rig.hip.y + 4;
    const r = Math.max(16, dist({ x: cx, y: cy }, knee));
    const angle = Math.atan2(knee.y - cy, knee.x - cx);
    for (const [width, a] of [
      [9, 0.2],
      [4.6, 0.48],
      [2.2, 0.9],
    ] as const) {
      ctx.globalAlpha = alpha * a;
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.arc(cx, cy, r * (width > 5 ? 0.86 : 0.98), angle - 0.9 * (0.35 + u * 0.65), angle + 0.22);
      ctx.stroke();
    }
    ctx.globalAlpha = alpha * 0.72;
    ctx.strokeStyle = '#FFE8B0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(foot.x - 6 * (0.4 + 0.6 * u), foot.y + 14);
    ctx.lineTo(knee.x, knee.y);
    ctx.lineTo(foot.x, foot.y);
    ctx.stroke();
  } else if (trail.kind === 'rope-fist') {
    // Dambe: glowing #F77F00 impact rings around the oversized rope-wrapped rear fist.
    const fist = rig.handTipBack;
    const r = Math.max(10, dist(rig.elbowBack, fist));
    for (let i = 0; i < 2; i += 1) {
      const k = clamp01(u * 1.1 - i * 0.15);
      if (k <= 0) continue;
      ctx.globalAlpha = (1 - k) * (0.95 - i * 0.3);
      ctx.strokeStyle = color;
      ctx.lineWidth = 4.6 - i * 1.8;
      ctx.beginPath();
      ctx.arc(fist.x, fist.y, r * (0.5 + k * 1.3), 0, TAU);
      ctx.stroke();
    }
    ctx.globalAlpha = alpha * 0.9;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(fist.x, fist.y, 8 + 3 * Math.sin(u * Math.PI), 0, TAU);
    ctx.fill();
    ctx.globalAlpha = alpha * 0.75;
    ctx.strokeStyle = '#FFE8B0';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(fist.x - 34 * (0.4 + u * 0.6), fist.y - 2);
    ctx.lineTo(fist.x + 6, fist.y);
    ctx.stroke();
  } else if (trail.kind === 'nerve-sparks') {
    // Kalaripayattu: cyan #00F5D4 nerve-strike sparks along the kick / palm path.
    const sparks: Vec[] = [rig.ankleFront, rig.handTipFront, rig.kneeFront];
    for (let i = 0; i < sparks.length; i += 1) {
      const p = sparks[i];
      const len = 12 + 8 * u + i * 3;
      ctx.globalAlpha = alpha * (0.95 - i * 0.22);
      ctx.strokeStyle = i === 0 ? color : '#aefcf2';
      ctx.lineWidth = 2.2 - i * 0.4;
      for (let j = 0; j < 4; j += 1) {
        const a = (j / 4) * TAU + u * 1.6 + i;
        ctx.beginPath();
        ctx.moveTo(p.x + Math.cos(a) * 3, p.y + Math.sin(a) * 3);
        ctx.lineTo(p.x + Math.cos(a) * len, p.y + Math.sin(a) * len);
        ctx.stroke();
      }
      ctx.fillStyle = '#e6fffb';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2.2 + u * 1.4, 0, TAU);
      ctx.fill();
    }
  } else if (trail.kind === 'seismic-rings') {
    // Bajiquan: expanding ground shockwave rings under the hero.
    const gy = rig.anchorY;
    for (let i = 0; i < 3; i += 1) {
      const k = clamp01(u * 1.15 - i * 0.18);
      if (k <= 0) continue;
      ctx.globalAlpha = (1 - k) * (0.9 - i * 0.22);
      ctx.strokeStyle = color;
      ctx.lineWidth = 4 - i * 0.9;
      ctx.beginPath();
      ctx.ellipse(-2 + k * 10, gy, 12 + k * 44 + i * 5, (12 + k * 44 + i * 5) * 0.3, 0, 0, TAU);
      ctx.stroke();
    }
    ctx.globalAlpha = alpha * 0.8;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(0, gy, 10 + u * 8, 4 + u * 2.4, 0, 0, TAU);
    ctx.fill();
  } else if (trail.kind === 'whip-arc') {
    // Savate: horizontal blue #3A86FF fouetté whip arcs from the boot tip.
    const foot = rig.ankleFront;
    const cx = rig.hip.x;
    const cy = rig.hip.y - 6;
    const r = Math.max(24, dist({ x: cx, y: cy }, foot) + 6);
    const angle = Math.atan2(foot.y - cy, foot.x - cx);
    for (const [width, spread, a] of [
      [9, 1.0, 0.25],
      [4.6, 0.7, 0.55],
      [2.2, 0.45, 0.95],
    ] as const) {
      ctx.globalAlpha = alpha * a;
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.ellipse(cx, cy, r, r * 0.62, 0, angle - spread * (0.6 + u * 0.6), angle + spread * 0.35);
      ctx.stroke();
    }
    ctx.globalAlpha = alpha * 0.9;
    ctx.fillStyle = '#9ec5ff';
    ctx.beginPath();
    ctx.arc(foot.x, foot.y, 3.4, 0, TAU);
    ctx.fill();
  } else if (trail.kind === 'scissor-arcs') {
    // Ditangquan: two purple #8338EC arcs cutting in opposite directions.
    for (const [foot, dir] of [
      [rig.ankleFront, 1],
      [rig.ankleBack, -1],
    ] as const) {
      const r = Math.max(20, dist(rig.hip, foot));
      const angle = Math.atan2(foot.y - rig.hip.y, foot.x - rig.hip.x);
      ctx.globalAlpha = alpha * 0.9;
      ctx.strokeStyle = color;
      ctx.lineWidth = 4.4;
      ctx.beginPath();
      ctx.arc(rig.hip.x, rig.hip.y, r, angle - dir * 0.9, angle + dir * 0.3, dir < 0);
      ctx.stroke();
      ctx.globalAlpha = alpha * 0.55;
      ctx.strokeStyle = '#d8b4fe';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(rig.hip.x, rig.hip.y, r * 0.86, angle - dir * 0.7, angle + dir * 0.25, dir < 0);
      ctx.stroke();
    }
  } else if (trail.kind === 'hammer-strikes') {
    // Panantukan: rapid amber #FFBE0B hammer-fist and elbow chop marks.
    const points: Array<[Vec, number]> = [
      [rig.handBack, -1],
      [rig.elbowFront, 1],
      [rig.handFront, -1],
    ];
    for (let i = 0; i < points.length; i += 1) {
      const [p, dir] = points[i];
      const len = 16 + i * 4;
      ctx.globalAlpha = alpha * (0.92 - i * 0.2);
      ctx.strokeStyle = color;
      ctx.lineWidth = 3.6 - i * 0.6;
      ctx.beginPath();
      ctx.moveTo(p.x - 10, p.y - len * 0.8);
      ctx.lineTo(p.x + 8 * dir + u * 6, p.y + len * 0.45);
      ctx.stroke();
    }
  } else {
    // #118AB2 translucent fist afterimages along the punch path.
    const from = rig.handFront;
    const to = rig.handTipFront;
    const count = 6;
    for (let i = 1; i <= count; i += 1) {
      const k = i / (count + 1);
      const px = to.x - (to.x - from.x) * k - k * 14;
      const py = to.y - (to.y - from.y) * k - k * 3;
      const rr = 5.6 + k * 1.8;
      ctx.globalAlpha = alpha * (0.16 + k * 0.24);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(px, py, rr, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = alpha * (0.4 + k * 0.45);
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(px, py, rr, 0, TAU);
      ctx.stroke();
    }
    ctx.globalAlpha = alpha * 0.85;
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(from.x - 16, from.y - 2);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
    // Back-fist echo.
    ctx.globalAlpha = alpha * 0.5;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(rig.handBack.x - 10, rig.handBack.y, 5, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function floatColor(kind: FloatKind): string {
  switch (kind) {
    case 'crit':
      return '#E2B04A';
    case 'gold':
      return '#E2B04A';
    case 'splash':
      return '#46A87D';
    case 'bleed':
      return '#d96a5a';
    case 'parry':
      return '#d9b46a';
    case 'info':
      return '#e8dcc4';
    case 'execute':
      return '#f3d58a';
    case 'reflect':
      return '#e08a3c';
    case 'counter':
      return '#E2B04A';
    case 'gem':
      return '#e6a6c8';
    case 'advantage':
      return '#E2B04A';
    case 'hurt':
      return '#e06a55';
    default:
      return '#f4ead6';
  }
}

/** rgba() string from a #rrggbb colour or an "rgb(r, g, b)" string (e.g. mixHex output). */
function hexAlpha(color: string, alpha: number): string {
  if (color.startsWith('rgb')) return color.replace('rgb(', 'rgba(').replace(')', `, ${alpha})`);
  return rgba(color, alpha);
}

/**
 * Canvas 2D renderer for the combat lane. It reads one GameView per frame and
 * keeps no game state of its own beyond canvas size.
 */
export class CombatRenderer {
  private readonly ctx: CanvasRenderingContext2D;
  private width = 0;
  private height = 0;
  private dpr = 1;
  private readonly stars: Star[] = [];
  // Stance transition state: targets blend from the previous style to the new one.
  private stanceFrom: StanceTargets | null = null;
  private stanceToDef: StanceDef | null = null;
  private stanceStyleId: StyleId | null = null;
  private stanceBlendStartMs = 0;
  /** Dev-only POSE GUIDES overlay (joints, knee angles, ground plane). */
  private poseGuides = false;
  /** Secondary spring motion state, reset on spawn, wave/phase changes and style/weapon swaps. */
  private heroSprings: SecondaryMotionState = createSecondaryMotionState();
  private enemySprings = new Map<number, SecondaryMotionState>();
  /** Post-FK extremity ring buffers for velocity-driven smear crescents. */
  private readonly heroSmear = new MotionSmearTracker();
  private enemySmears = new Map<number, MotionSmearTracker>();
  private readonly tipScratch: TipPoint = { x: 0, y: 0 };
  /** Dev-only Rig & Frame Diagnostic Overlay. Off by default: all paths early-return. */
  private diagnostics = false;
  private readonly diag = {
    lastWallMs: 0,
    emaFrameMs: 16.67,
    windowPeakMs: 0,
    spikeUntilMs: 0,
    lastTextMs: 0,
    fpsLine: '',
    peakLine: '',
    playerLine1: '',
    playerLine2: '',
    enemyLine1: '',
    enemyLine2: '',
    playerIdle: 0,
    playerAttackPhase: 'idle',
    playerHitstop: 0,
    playerFlinch: 0,
    playerStyle: '',
    playerWeapon: '',
    enemyIdle: 0,
    enemyAttackPhase: 'none',
    enemyHitstop: 0,
    enemyFlinch: 0,
    enemyName: '—',
    enemyWeapon: '—',
  };
  private readonly clampFlags: DiagClampFlags = {
    torso: 0,
    neck: 0,
    armFront: 0,
    armBack: 0,
    elbowFront: 0,
    elbowBack: 0,
  };
  private springWave = -1;
  private springPhase: GamePhase | null = null;
  private springStyleId: StyleId | null = null;
  private springWeaponId: WeaponId | null = null;
  /** Per-spawn idle phase so the hero and enemies never sway in unison. */
  private heroIdlePhase = Math.random() * Math.PI * 2;
  /** Per-fighter pose clocks: advance only outside hitstop so freeze frames truly freeze. */
  private lastViewTime = -1;
  private heroPoseTime = 0;
  private enemyPoseTimes = new Map<number, number>();

  constructor(canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context is not available');
    this.ctx = ctx;

    let seed = 1234567;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    for (let i = 0; i < 28; i += 1) {
      this.stars.push({
        x: rand(),
        y: rand(),
        size: 0.6 + rand() * 1.2,
        phase: rand() * TAU,
      });
    }
  }

  /** Dev POSE GUIDES overlay toggle: draws joints, knee angles and the ground line. */
  setPoseGuides(enabled: boolean): void {
    this.poseGuides = enabled;
  }

  /** Dev Rig & Frame Diagnostic Overlay toggle. Off means zero diagnostic work per frame. */
  setDiagnostics(enabled: boolean): void {
    if (this.diagnostics === enabled) return;
    this.diagnostics = enabled;
    const d = this.diag;
    d.lastWallMs = 0;
    d.emaFrameMs = 16.67;
    d.windowPeakMs = 0;
    d.spikeUntilMs = 0;
    d.lastTextMs = 0;
    if (!enabled) {
      d.fpsLine = '';
      d.peakLine = '';
      d.playerLine1 = '';
      d.playerLine2 = '';
      d.enemyLine1 = '';
      d.enemyLine2 = '';
    }
  }

  /** Record which anatomical clamps edited or nearly edited the pre-clamp pose. */
  private recordClampFlags(pre: JointPose): void {
    const f = this.clampFlags;
    f.torso = angleLimitState(pre.torsoLean, JOINT_LIMITS.torsoLean);
    f.neck = angleLimitState(pre.head, JOINT_LIMITS.neck);
    f.armFront = angleLimitState(pre.armFront, JOINT_LIMITS.shoulder);
    f.armBack = angleLimitState(pre.armBack, JOINT_LIMITS.shoulder);
    f.elbowFront = angleLimitState(pre.elbowFront, JOINT_LIMITS.elbow);
    f.elbowBack = angleLimitState(pre.elbowBack, JOINT_LIMITS.elbow);
  }

  private currentStanceTargets(
    time: number,
    nowMs: number,
    phase: number,
    weight: number,
    styleId: StyleId | null,
  ): StanceTargets | null {
    if (!this.stanceToDef) return null;
    const animated = animateStance(
      this.stanceToDef.targets,
      this.stanceToDef.motion,
      time,
      phase,
      weight,
      styleId ?? undefined,
    );
    if (!this.stanceFrom) return animated;
    const raw = clamp01((nowMs - this.stanceBlendStartMs) / (STANCE_BLEND_SECONDS * 1000));
    if (raw >= 1) {
      this.stanceFrom = null;
      return animated;
    }
    const eased = raw * raw * (3 - 2 * raw);
    return blendStance(this.stanceFrom, animated, eased);
  }

  /** Current animated stance targets, blending from the previous style over ~180 ms. */
  private resolveStanceTargets(
    styleId: StyleId,
    time: number,
    nowMs: number,
    phase = 0,
    weight = 1,
  ): StanceTargets {
    const def = STANCE_DEFS[styleId];
    if (this.stanceStyleId !== styleId) {
      // Snapshot what is on screen now so a style toggle never pops.
      const previous = this.currentStanceTargets(time, nowMs, phase, weight, this.stanceStyleId);
      this.stanceFrom = previous;
      this.stanceBlendStartMs = nowMs;
      this.stanceStyleId = styleId;
    }
    this.stanceToDef = def;
    return (
      this.currentStanceTargets(time, nowMs, phase, weight, styleId) ??
      animateStance(def.targets, def.motion, time, phase, weight, styleId)
    );
  }

  /** Reset secondary springs on spawns, wave/phase changes and style/weapon swaps. */
  private syncSecondaryLifecycle(view: GameView): void {
    const waveChanged = view.wave !== this.springWave;
    const phaseChanged = view.phase !== this.springPhase;
    if (waveChanged || phaseChanged) {
      this.heroSprings = createSecondaryMotionState();
      this.enemySprings.clear();
      this.heroSmear.clear();
      this.enemySmears.clear();
      this.heroIdlePhase = Math.random() * Math.PI * 2;
      this.heroPoseTime = 0;
      this.enemyPoseTimes.clear();
      this.stanceFrom = null;
      this.stanceBlendStartMs = 0;
      this.lastViewTime = view.time;
    } else if (view.styleId !== this.springStyleId || view.weaponId !== this.springWeaponId) {
      this.heroSprings = createSecondaryMotionState();
      this.heroSmear.clear();
      this.heroIdlePhase = Math.random() * Math.PI * 2;
      this.heroPoseTime = 0;
      this.stanceFrom = null;
      this.stanceBlendStartMs = 0;
      this.lastViewTime = view.time;
    }
    this.springWave = view.wave;
    this.springPhase = view.phase;
    this.springStyleId = view.styleId;
    this.springWeaponId = view.weaponId;
    // Drop spring/pose-clock state for enemies that left the lane (corpse, wave clear).
    if (view.enemies.length === 0) {
      this.enemySprings.clear();
      this.enemyPoseTimes.clear();
      this.enemySmears.clear();
    } else if (this.enemySprings.size > 0 || this.enemyPoseTimes.size > 0 || this.enemySmears.size > 0) {
      const live = new Set(view.enemies.map((enemy) => enemy.uid));
      for (const uid of this.enemySprings.keys()) {
        if (!live.has(uid)) this.enemySprings.delete(uid);
      }
      for (const uid of this.enemyPoseTimes.keys()) {
        if (!live.has(uid)) this.enemyPoseTimes.delete(uid);
      }
      for (const uid of this.enemySmears.keys()) {
        if (!live.has(uid)) this.enemySmears.delete(uid);
      }
    }
  }

  resize(width: number, height: number, dpr: number): void {
    if (width <= 0 || height <= 0) return;
    this.width = width;
    this.height = height;
    this.dpr = dpr;
    this.ctx.canvas.width = Math.max(1, Math.round(width * dpr));
    this.ctx.canvas.height = Math.max(1, Math.round(height * dpr));
  }

  render(view: GameView): void {
    if (this.width <= 0 || this.height <= 0) return;
    this.syncSecondaryLifecycle(view);
    // Step A clock gate: only advance each fighter's pose clock when hitstopTimer <= 0.
    const rawFrameDt = this.lastViewTime < 0 ? 0 : Math.min(0.05, Math.max(0, view.time - this.lastViewTime));
    this.lastViewTime = view.time;
    if (view.hero.hitstop <= 0) this.heroPoseTime += rawFrameDt;
    for (const enemy of view.enemies) {
      let t = this.enemyPoseTimes.get(enemy.uid);
      if (t === undefined) {
        t = 0;
        this.enemyPoseTimes.set(enemy.uid, t);
      }
      if (enemy.hitstop <= 0) {
        t += rawFrameDt;
        this.enemyPoseTimes.set(enemy.uid, t);
      }
    }
    const { ctx, width, height } = this;
    // World-px lane scale: 330 world px fill the canvas height. Rig height H = 100
    // units is drawn at 100 world px, so spec reach values (60-95 px) match the
    // figure proportions and queued enemies do not pile on top of each other.
    const laneScale = height / 330;
    const rigScale = laneScale;
    const heroX = width * BALANCE.heroAnchorX;
    // Visual knockback slide is additive on screen; gameplay reach/distance stay deterministic.
    const heroScreenX = heroX + view.hero.knockbackOffset * laneScale;
    const groundY = height * 0.83;

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    // 5-Wave Combat Zone tint: blends smoothly from the old zone colour to the new one.
    const zoneTint = mixHex(view.zone.tintFrom, view.zone.tint, view.zone.blend);
    this.drawSky(view.time, zoneTint);
    const scrollPx = view.scroll * laneScale;
    this.drawFar(scrollPx, zoneTint);
    this.drawMid(scrollPx, zoneTint);
    this.drawGround(scrollPx, view.phase === 'RUNNING', view.time, zoneTint);

    const shakeAmount = view.shake > 0.001 ? Math.pow(view.shake, 1.4) : 0;
    const amp = Math.min(1.4, laneScale);
    const shakeX = Math.sin(view.time * 93 + 1.3) * shakeAmount * 7 * amp;
    const shakeY = Math.cos(view.time * 71) * shakeAmount * 5.5 * amp;

    if (this.diagnostics) {
      this.diag.enemyAttackPhase = 'none';
      this.diag.enemyIdle = 0;
      this.diag.enemyHitstop = 0;
      this.diag.enemyFlinch = 0;
      this.diag.enemyName = '—';
      this.diag.enemyWeapon = '—';
    }

    ctx.save();
    ctx.translate(shakeX, shakeY);

    // Corpses (farthest first), then living enemies back-to-front, then the hero.
    for (const corpse of view.corpses) {
      this.drawEnemy(view, corpse, heroX, groundY, rigScale, laneScale);
    }
    for (let i = view.enemies.length - 1; i >= 0; i -= 1) {
      this.drawEnemy(view, view.enemies[i], heroX, groundY, rigScale, laneScale, i === 0);
    }
    this.drawHero(view, heroScreenX, groundY, rigScale);
    if (view.boss?.telegraph) this.drawBossTelegraph(view, heroX, groundY, laneScale, rigScale);
    if (view.executeFlash > 0.001) this.drawExecuteSlash(view, groundY);
    this.drawFloats(view, heroX, groundY, laneScale);
    this.drawParticles(view, heroX, groundY, laneScale);
    ctx.restore();

    this.drawOverlay(view);
    if (this.diagnostics) this.drawDiagnosticOverlay(view);
  }

  // ------------------------------------------------------------ background

  private drawSky(time: number, tint: string): void {
    const { ctx, width, height } = this;
    const horizon = height * 0.85;
    // Warm Sumi ink & aged lacquer sky instead of cold navy.
    const sky = ctx.createLinearGradient(0, 0, 0, horizon);
    sky.addColorStop(0, '#141210');
    sky.addColorStop(0.45, '#231d18');
    sky.addColorStop(0.78, '#33271f');
    sky.addColorStop(1, '#4a3325');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, horizon);

    // Soft ink-wash clouds: broad radial washes across the paper sky.
    const inkWashA = ctx.createRadialGradient(width * 0.18, height * 0.08, 0, width * 0.18, height * 0.08, width * 0.72);
    inkWashA.addColorStop(0, 'rgba(8, 6, 5, 0.5)');
    inkWashA.addColorStop(0.6, 'rgba(8, 6, 5, 0.12)');
    inkWashA.addColorStop(1, 'rgba(8, 6, 5, 0)');
    ctx.fillStyle = inkWashA;
    ctx.fillRect(0, 0, width, horizon);
    const inkWashB = ctx.createRadialGradient(width * 0.82, height * 0.34, 0, width * 0.82, height * 0.34, width * 0.62);
    inkWashB.addColorStop(0, 'rgba(226, 176, 74, 0.1)');
    inkWashB.addColorStop(0.55, 'rgba(200, 62, 43, 0.05)');
    inkWashB.addColorStop(1, 'rgba(20, 18, 16, 0)');
    ctx.fillStyle = inkWashB;
    ctx.fillRect(0, 0, width, horizon);

    // Zone tint wash: shifts smoothly during a 5-wave Zone Shift.
    const wash = ctx.createLinearGradient(0, 0, 0, horizon);
    wash.addColorStop(0, hexAlpha(tint, 0.18));
    wash.addColorStop(0.55, hexAlpha(tint, 0.07));
    wash.addColorStop(1, hexAlpha(tint, 0.16));
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, width, horizon);

    ctx.fillStyle = '#e8d8b8';
    for (const star of this.stars) {
      ctx.globalAlpha = 0.16 + 0.2 * Math.sin(time * 1.4 + star.phase);
      ctx.beginPath();
      ctx.arc(star.x * width, star.y * height * 0.5, star.size, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    const sunX = width * 0.74;
    const sunY = height * 0.23;
    const sunR = height * 0.075;
    const glow = ctx.createRadialGradient(sunX, sunY, sunR * 0.2, sunX, sunY, sunR * 3.2);
    glow.addColorStop(0, 'rgba(226, 176, 74, 0.42)');
    glow.addColorStop(0.4, 'rgba(200, 120, 62, 0.14)');
    glow.addColorStop(1, 'rgba(200, 120, 62, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR * 3.2, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#D9A84E';
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR, 0, TAU);
    ctx.fill();
  }

  private drawFar(scrollPx: number, tint: string): void {
    const { ctx, width, height } = this;
    const s = scrollPx * 0.14;
    const baseY = height * 0.83 - height * 0.09;
    const period = Math.max(96, width * 0.26);
    const heights = [0.2, 0.33, 0.24, 0.39, 0.17, 0.29];
    const startIndex = Math.floor(s / period);
    const offset = -mod(s, period);
    const count = Math.ceil(width / period) + 2;

    for (let k = 0; k < count; k += 1) {
      const index = startIndex + k;
      const h = heights[mod(index, heights.length)] * height;
      const x0 = offset + k * period;
      const peakX = x0 + period * 0.5;
      const peakY = baseY - h;
      ctx.fillStyle = '#1c1612';
      ctx.beginPath();
      ctx.moveTo(x0 - 2, baseY + 2);
      ctx.lineTo(peakX, peakY);
      ctx.lineTo(x0 + period + 2, baseY + 2);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = 'rgba(226, 176, 74, 0.12)';
      ctx.beginPath();
      ctx.moveTo(peakX, peakY);
      ctx.lineTo(peakX - period * 0.09, peakY + h * 0.24);
      ctx.lineTo(peakX - period * 0.01, peakY + h * 0.17);
      ctx.lineTo(peakX + period * 0.07, peakY + h * 0.27);
      ctx.closePath();
      ctx.fill();
    }

    // Zone-tinted haze over the far hills near the horizon.
    const haze = ctx.createLinearGradient(0, baseY - height * 0.42, 0, baseY + 2);
    haze.addColorStop(0, hexAlpha(tint, 0));
    haze.addColorStop(1, hexAlpha(tint, 0.16));
    ctx.fillStyle = haze;
    ctx.fillRect(0, baseY - height * 0.42, width, height * 0.42 + 2);
  }

  private drawMid(scrollPx: number, tint: string): void {
    const { ctx, width, height } = this;
    const s = scrollPx * 0.42;
    const groundY = height * 0.83;
    const ridgeY = (x: number): number => {
      const wx = x + s;
      return (
        groundY -
        height * 0.115 -
        Math.sin(wx * 0.0075) * height * 0.042 -
        Math.sin(wx * 0.019 + 1.7) * height * 0.018
      );
    };

    const fill = ctx.createLinearGradient(0, groundY - height * 0.2, 0, groundY);
    fill.addColorStop(0, '#241d17');
    fill.addColorStop(1, '#120f0c');
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(0, groundY + 1);
    for (let x = 0; x <= width + 16; x += 16) ctx.lineTo(x, ridgeY(x));
    ctx.lineTo(width, groundY + 1);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(180, 146, 92, 0.28)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let x = 0; x <= width + 16; x += 16) {
      if (x === 0) ctx.moveTo(0, ridgeY(0));
      else ctx.lineTo(x, ridgeY(x));
    }
    ctx.stroke();

    // Zone tint hugging the mid ridge.
    const glow = ctx.createLinearGradient(0, groundY - height * 0.17, 0, groundY);
    glow.addColorStop(0, hexAlpha(tint, 0));
    glow.addColorStop(1, hexAlpha(tint, 0.14));
    ctx.fillStyle = glow;
    ctx.fillRect(0, groundY - height * 0.17, width, height * 0.17);
  }

  private drawGround(scrollPx: number, running: boolean, time: number, tint: string): void {
    const { ctx, width, height } = this;
    const groundY = height * 0.83;

    if (running) {
      ctx.save();
      ctx.lineCap = 'round';
      for (const streak of SPEED_STREAKS) {
        const range = width + 240;
        const x = width + 120 - mod(scrollPx * streak.speed + width * streak.shift, range);
        const y = height * streak.y;
        ctx.strokeStyle = `rgba(230, 205, 160, ${streak.alpha})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + streak.len, y);
        ctx.stroke();
      }
      ctx.restore();
    }

    const fill = ctx.createLinearGradient(0, groundY, 0, height);
    fill.addColorStop(0, '#1c1713');
    fill.addColorStop(1, '#0b0908');
    ctx.fillStyle = fill;
    ctx.fillRect(0, groundY, width, height - groundY);

    // Zone tint on the training floor.
    ctx.fillStyle = hexAlpha(tint, 0.08);
    ctx.fillRect(0, groundY, width, height - groundY);

    ctx.fillStyle = 'rgba(226, 176, 74, 0.1)';
    ctx.fillRect(0, groundY - 3, width, 4);
    ctx.strokeStyle = '#b08a52';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, groundY);
    ctx.lineTo(width, groundY);
    ctx.stroke();

    // Ground moves left as the hero runs right: scroll distance pushes the ticks
    // toward -X, the same direction as the far and mid layers.
    const step = 44;
    const offset = -mod(scrollPx, step);
    ctx.strokeStyle = 'rgba(212, 175, 55, 0.24)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    for (let x = offset - step; x < width + step; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, groundY + 9);
      ctx.lineTo(x - 10, groundY + 21);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(212, 175, 55, 0.1)';
    for (let x = offset - step * 0.5; x < width + step; x += step) {
      const bob = Math.sin(time * 4 + x * 0.02) * 1.2;
      ctx.beginPath();
      ctx.moveTo(x, groundY + 25 + bob);
      ctx.lineTo(x - 6, groundY + 33 + bob);
      ctx.stroke();
    }
  }

  // -------------------------------------------------------------- figures

  private drawHero(view: GameView, heroX: number, groundY: number, rigScale: number): void {
    const style = STYLE_BY_ID[view.styleId];
    const weapon = WEAPON_BY_ID[view.weaponId];
    const hero = view.hero;
    const poseTime = this.heroPoseTime;
    const frozen = hero.hitstop > 0;
    // Use the frozen pose clock for style-blend timing so hitstop also holds stance blends.
    const nowMs = poseTime * 1000;
    let activeStrike: StrikeDef | null = null;
    let activeWeaponStrike: WeaponStrikeDef | null = null;
    let strikeProgress: number | null = null;
    let tapProgress: number | null = null;
    if (hero.attack) {
      activeStrike = hero.attack.strike;
      activeWeaponStrike = weaponStrikeFor(view.weaponId, hero.attack.index);
      strikeProgress = hero.attack.progress;
    } else if (view.phase !== 'RUNNING' && hero.tapAnim > 0) {
      tapProgress = clamp01(1 - hero.tapAnim / hero.tapDuration);
      activeStrike = style.strikes[0];
      activeWeaponStrike = weaponStrikeFor(view.weaponId, 0);
      strikeProgress = tapProgress;
    }
    // Step B: base stance (no idle animation yet) or eased strike keyframes.
    const swayWindow = activeWeaponStrike
      ? {
          windupEnd: activeWeaponStrike.keyframes[1]?.t ?? 0.2,
          impactEnd: activeWeaponStrike.keyframes[2]?.t ?? 0.5,
        }
      : activeStrike;
    const stancePose = computeStancePose(
      this.resolveStanceTargets(view.styleId, poseTime, nowMs, this.heroIdlePhase, 0),
    );
    let pose: JointPose;
    if (hero.attack && activeStrike) {
      pose = activeWeaponStrike
        ? sampleWeaponStrikePose(stancePose, activeWeaponStrike, hero.attack.progress, activeStrike)
        : sampleStrikePose(stancePose, activeStrike, hero.attack.progress);
    } else if (view.phase === 'RUNNING') {
      pose = runPose(poseTime * 9.5);
    } else if (activeStrike && tapProgress !== null) {
      pose = activeWeaponStrike
        ? sampleWeaponStrikePose(stancePose, activeWeaponStrike, tapProgress, activeStrike)
        : sampleStrikePose(stancePose, activeStrike, tapProgress);
    } else {
      pose = stancePose;
    }
    // Step C: attenuated idle sway (strike ramp + smooth knockback fade).
    const idleWeight =
      view.phase === 'RUNNING'
        ? 0
        : idleSwayWeight(strikeProgress, swayWindow) * knockbackIdleAttenuation(hero.knockbackVx, hero.knockbackOffset);
    const styleIdleScale = IDLE_STYLE_TUNING[view.styleId] ?? IDLE_DEFAULT_SCALE;
    const idleOffsets = sampleIdleSwayOffsets(poseTime, this.heroIdlePhase, {
      weight: idleWeight,
      scale: styleIdleScale,
    });
    // Step D: additive directional flinch and knockback momentum lean.
    const flinchOffsets = flinchPoseOffsets({
      flinchIntensity: hero.flinchIntensity,
      flinchTimer: hero.flinchTimer,
      flinchDuration: hero.flinchDuration,
      hitHeight: hero.hitHeight,
      knockbackVx: hero.knockbackVx,
      facing: 1,
    });
    const hipDx = idleOffsets.hipDx + flinchOffsets.hipDx;
    const hipDown = idleOffsets.hipDown + flinchOffsets.hipDown;
    pose = {
      ...pose,
      torsoLean: pose.torsoLean + idleOffsets.torsoLean + flinchOffsets.torsoLean,
      head: pose.head + idleOffsets.head + flinchOffsets.head,
      armFront: pose.armFront + idleOffsets.armFront + flinchOffsets.armFront,
      elbowFront: pose.elbowFront + idleOffsets.elbowFront + flinchOffsets.elbowFront,
      armBack: pose.armBack + idleOffsets.armBack + flinchOffsets.armBack,
      elbowBack: pose.elbowBack + idleOffsets.elbowBack + flinchOffsets.elbowBack,
    };
    // Step E: springs track the true composite B-D target pose and hip motion.
    const compositeTarget: JointPose = hipDx !== 0 ? { ...pose, hipX: pose.hipX + hipDx } : pose;
    const secondary = updateSecondaryMotion(this.heroSprings, {
      time: poseTime,
      pose: compositeTarget,
      paused: frozen,
      hitJitter: hero.hitJitter,
      flinchIntensity: hero.flinchIntensity,
      hitHeight: hero.hitHeight,
      strike: activeStrike,
      progress: strikeProgress,
      weaponStrike: activeWeaponStrike,
      lungeRig: 0,
    });
    pose = withSecondaryOffsets(pose, secondary);
    // Step F: anatomical joint clamps after all angle layers.
    const heroPreClamp = this.diagnostics ? pose : null;
    pose = clampFinalJointAngles(pose);
    if (heroPreClamp) this.recordClampFlags(heroPreClamp);
    // Step G: resolve final hip position and both legs with one max-reach IK pass.
    const heroStep = stepBackFactors(hero.stepBackTimer, hero.stepBackDuration);
    pose = resolveFinalLegPose(pose, hipDx, hipDown, heroStep.back, heroStep.lift);
    // Step A visual jitter only: applied after the frozen pose is resolved.
    if (hero.hitJitter > 0) {
      pose = applyHitJitter(pose, view.time, 0.7, hero.hitJitter, hero.hitJitterDuration);
    }
    const rig = computeRig(pose);
    const hipScreenY = groundY - rig.anchorY * rigScale;

    // Render-only elastic squash/stretch around the planted-foot midpoint.
    const squashDuration = hero.attack ? activeStrike?.duration ?? 0 : tapProgress !== null ? hero.tapDuration : 0;
    const squash = strikeSquash(strikeProgress, swayWindow, squashDuration, frozen);

    // Post-FK extremity ring buffer for velocity smear crescents.
    if (activeStrike && strikeProgress !== null) {
      const hasTip = heroWeaponTip(rig, weapon, secondary.weaponTilt, this.tipScratch);
      this.heroSmear.update(poseTime, rig, this.tipScratch.x, this.tipScratch.y, hasTip);
    } else {
      this.heroSmear.clear();
    }

    // Dojo Chi Aura behind the hero (escalates with Dan rank).
    this.drawChiAura(view, heroX, groundY, rigScale, rig);

    // Velocity smear crescents sit immediately behind the figure strokes.
    const heroSmearWindow =
      activeStrike && strikeProgress !== null
        ? smearWindowIntensity(
            strikeProgress,
            swayWindow ?? activeStrike,
            hero.attack ? activeStrike.duration : hero.tapDuration,
          )
        : 0;
    if (heroSmearWindow > 0.001) {
      const smearColor = smearTint(style.trailColor, activeStrike?.trailColor, weapon, view.beltColor);
      const smearCtx = this.ctx;
      smearCtx.save();
      smearCtx.translate(heroX, hipScreenY);
      smearCtx.scale(rigScale, rigScale);
      drawMotionSmears(smearCtx, this.heroSmear, smearColor, heroSmearWindow);
      smearCtx.restore();
    }

    this.drawFigure(rig, {
      x: heroX,
      groundY,
      scale: rigScale,
      facing: 1,
      colors: { ...HERO_COLORS, accent: style.accent },
      weapon,
      weaponTilt: secondary.weaponTilt,
      weaponAnim: { time: poseTime, progress: strikeProgress, strike: activeStrike, trailColor: activeStrike?.trailColor || style.trailColor },
      time: poseTime,
      squashX: squash.x,
      squashY: squash.y,
    });

    // Motion trails during the IMPACT phase: the strike's own colour/kind, plus a
    // secondary hybrid trail (alternating punch streaks / kick arcs, elbow slashes /
    // headbutt shockwaves, fist afterimages / sweep arcs).
    const trailsFor = (strike: StrikeDef): TrailStyle[] => {
      const primary: TrailStyle = {
        color: strike.trailColor || style.trailColor,
        kind: strike.trailKind || style.trailKind,
      };
      if (!style.hybrid || !style.hybridTrails) return [primary];
      const secondary = style.hybridTrails.find((t) => t.kind !== primary.kind);
      return secondary ? [primary, secondary] : [primary];
    };
    const ctx = this.ctx;

    // Exotic style accents: Dambe rope-wrapped rear fist, Savate glowing boot tips.
    if (style.id === 'dambe' || style.abilities.savateBonus) {
      ctx.save();
      ctx.translate(heroX, hipScreenY);
      ctx.scale(rigScale, rigScale);
      if (style.id === 'dambe') {
        const fist = rig.handTipBack;
        ctx.shadowColor = '#F77F00';
        ctx.shadowBlur = 14;
        ctx.fillStyle = '#F77F00';
        ctx.beginPath();
        ctx.arc(fist.x, fist.y, 8.6, 0, TAU);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = '#FFE8B0';
        ctx.lineWidth = 1.4;
        for (let i = -1; i <= 1; i += 1) {
          ctx.beginPath();
          ctx.moveTo(fist.x - 6, fist.y + i * 3.4);
          ctx.lineTo(fist.x + 6, fist.y + i * 3.4 - 1.4);
          ctx.stroke();
        }
        ctx.fillStyle = '#FFD9A0';
        ctx.beginPath();
        ctx.arc(fist.x + 2.4, fist.y - 2.2, 2, 0, TAU);
        ctx.fill();
      }
      if (style.abilities.savateBonus) {
        for (const foot of [rig.toeFront, rig.toeBack]) {
          ctx.shadowColor = '#3A86FF';
          ctx.shadowBlur = 12;
          ctx.fillStyle = '#3A86FF';
          ctx.beginPath();
          ctx.arc(foot.x, foot.y, 3.8, 0, TAU);
          ctx.fill();
          ctx.shadowBlur = 0;
          ctx.fillStyle = '#cfe0ff';
          ctx.beginPath();
          ctx.arc(foot.x, foot.y, 1.6, 0, TAU);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    if (activeStrike && !hero.attack) {
      const progress = 1 - hero.tapAnim / hero.tapDuration;
      if (progress >= activeStrike.windupEnd && progress <= activeStrike.impactEnd) {
        ctx.save();
        ctx.translate(heroX, hipScreenY);
        ctx.scale(rigScale, rigScale);
        trailsFor(activeStrike).forEach((t, i) =>
          drawStrikeTrail(ctx, rig, t, activeStrike, progress, pose.spin, i === 0 ? 1 : 0.8),
        );
        ctx.restore();
      }
    }
    const autoAttack = hero.attack;
    if (autoAttack) {
      ctx.save();
      ctx.translate(heroX, hipScreenY);
      ctx.scale(rigScale, rigScale);
      trailsFor(autoAttack.strike).forEach((t, i) =>
        drawStrikeTrail(ctx, rig, t, autoAttack.strike, autoAttack.progress, pose.spin, i === 0 ? 1 : 0.8),
      );
      ctx.restore();
    }

    // Weapon IMPACT effects.
    if (activeStrike && strikeProgress !== null && strikeProgress >= activeStrike.windupEnd && strikeProgress <= activeStrike.impactEnd) {
      const u = clamp01((strikeProgress - activeStrike.windupEnd) / Math.max(0.0001, activeStrike.impactEnd - activeStrike.windupEnd));
      const alpha = Math.sin(u * Math.PI);

      if (weapon.draw.kind === 'blade' && alpha > 0.02) {
        // Katana: sharp white-blue crescent slash trails on IMPACT.
        ctx.save();
        ctx.translate(heroX, hipScreenY);
        ctx.scale(rigScale, rigScale);
        ctx.lineCap = 'round';
        const cx = rig.shoulderFront.x;
        const cy = rig.shoulderFront.y;
        const r = Math.max(26, dist(rig.shoulderFront, rig.handTipFront) + 8);
        const endAngle = Math.atan2(rig.handTipFront.y - cy, rig.handTipFront.x - cx);
        const a0 = endAngle - 2.1 * (0.35 + u * 0.65);
        const layers: Array<[number, string, number, number]> = [
          [11, 'rgba(125, 211, 252, 0.28)', 1, 1],
          [5.5, 'rgba(186, 230, 253, 0.62)', 1, 1],
          [2.2, '#ffffff', 1, 1],
          [2.6, 'rgba(186, 230, 253, 0.75)', 0.9, 0.8],
        ];
        for (const [lw, col, a, rr] of layers) {
          ctx.globalAlpha = alpha * a;
          ctx.strokeStyle = col;
          ctx.lineWidth = lw;
          ctx.beginPath();
          ctx.arc(cx, cy, r * rr, a0, endAngle + 0.12);
          ctx.stroke();
        }
        ctx.restore();
      }

      if (weapon.draw.kind === 'brass') {
        // Brass Knuckles: wider impact shockwave rings at the fist.
        const k = clamp01((u - 0.1) / 0.9);
        if (k > 0) {
          const px = heroX + rig.handTipFront.x * rigScale;
          const py = hipScreenY + rig.handTipFront.y * rigScale;
          ctx.save();
          for (let i = 0; i < 2; i += 1) {
            const radius = (10 + k * 34 + i * 12) * rigScale;
            ctx.globalAlpha = (1 - k) * (i === 0 ? 0.95 : 0.6);
            ctx.strokeStyle = i === 0 ? '#F4A261' : '#FFE8B0';
            ctx.lineWidth = (i === 0 ? 4 : 2.4) * rigScale;
            ctx.beginPath();
            ctx.arc(px, py, radius, 0, TAU);
            ctx.stroke();
          }
          ctx.restore();
        }
      }
    }
    if (hero.counterAnim > 0) {
      const k = hero.counterAnim / Math.max(0.01, hero.counterDuration);
      ctx.save();
      ctx.translate(heroX, hipScreenY);
      ctx.scale(rigScale, rigScale);
      ctx.lineCap = 'round';
      for (let i = 0; i < 3; i += 1) {
        const off = i * 6 + 4;
        ctx.globalAlpha = 0.55 * k;
        ctx.fillStyle = style.trailColor;
        ctx.beginPath();
        ctx.arc(rig.handTipFront.x - off, rig.handTipFront.y - 2 + i * 3, 5.4, 0, TAU);
        ctx.fill();
        ctx.globalAlpha = 0.8 * k;
        ctx.strokeStyle = '#7dd3fc';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(rig.shoulderFront.x + 6, rig.shoulderFront.y, 15 + i * 7, -0.8, 0.5);
        ctx.stroke();
      }
      ctx.restore();
    }
    if (hero.counterAnim === 0 && view.phase === 'COMBAT' && !hero.attack) {
      // Idle guard shimmer in the style's trail colour keeps the style readable.
      const ctx2 = this.ctx;
      ctx2.save();
      ctx2.globalAlpha = 0.25 + 0.1 * Math.sin(view.time * 3);
      ctx2.fillStyle = style.trailColor;
      ctx2.beginPath();
      ctx2.arc(heroX + rig.handTipFront.x * rigScale, hipScreenY + rig.handTipFront.y * rigScale, 2.4, 0, TAU);
      ctx2.fill();
      ctx2.restore();
    }
    // Player health bar above the hero's head.
    this.drawHeroHud(view, heroX, hipScreenY - 82 * rigScale);
    if (this.poseGuides) {
      this.drawPoseGuides(rig, heroX, groundY, rigScale, style, weapon, activeWeaponStrike, activeStrike);
    }
    if (this.diagnostics) {
      const d = this.diag;
      d.playerIdle = idleWeight;
      d.playerAttackPhase =
        activeStrike && strikeProgress !== null
          ? attackPhaseLabel(strikeProgress, swayWindow ?? activeStrike)
          : 'idle';
      d.playerHitstop = hero.hitstop;
      d.playerFlinch = hero.flinchIntensity;
      d.playerStyle = style.name;
      d.playerWeapon = weapon.name;
      this.drawRigDiagnostics(rig, heroX, hipScreenY, rigScale, 1, view.time);
    }
  }

  /** Player HP bar above the hero: green fill, red hit flash, pulsing at low health. */
  private drawHeroHud(view: GameView, x: number, headTop: number): void {
    const { ctx } = this;
    const ui = Math.max(0.85, Math.min(1.25, this.height / 320));
    const w = 64 * ui;
    const h = 7 * ui;
    const y = headTop - 14 * ui;
    const hpMax = Math.max(1, view.hero.hpMax);
    const ratio = Math.max(0, Math.min(1, view.hero.hp / hpMax));
    const low = ratio <= 0.3;
    const hit = view.hero.flinch > 0.55;
    const pulse = low ? 0.75 + 0.25 * Math.sin(view.time * 10) : 1;

    ctx.save();
    roundRect(ctx, x - w / 2, y, w, h, h / 2);
    ctx.fillStyle = 'rgba(18, 14, 11, 0.84)';
    ctx.fill();
    if (ratio > 0) {
      const grad = ctx.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
      if (hit) {
        grad.addColorStop(0, '#C83E2B');
        grad.addColorStop(1, '#f1c7a8');
      } else if (low) {
        grad.addColorStop(0, '#C83E2B');
        grad.addColorStop(1, '#e08a3c');
      } else {
        // Celadon jade HP bar.
        grad.addColorStop(0, '#2f8f68');
        grad.addColorStop(1, '#7fd1ad');
      }
      ctx.globalAlpha = pulse;
      roundRect(ctx, x - w / 2 + 1, y + 1, Math.max(2, (w - 2) * ratio), h - 2, (h - 2) / 2);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    roundRect(ctx, x - w / 2, y, w, h, h / 2);
    ctx.strokeStyle = 'rgba(212, 175, 55, 0.42)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // HP value above the bar.
    ctx.font = `800 ${Math.round(7.5 * ui)}px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = 'rgba(10, 7, 5, 0.86)';
    const label = `HP ${Math.ceil(view.hero.hp)}/${Math.round(hpMax)}`;
    ctx.strokeText(label, x, y - 2.5 * ui);
    ctx.fillStyle = hit ? '#ffd9c9' : low ? '#f5b3a4' : '#bde6d2';
    ctx.fillText(label, x, y - 2.5 * ui);
    ctx.restore();
  }

  /**
   * Dev-only POSE GUIDES overlay: draws the joint chain, ground plane, facing
   * arrow and interior knee angles so stance silhouettes can be checked.
   */
  private drawPoseGuides(
    rig: Rig,
    heroX: number,
    groundY: number,
    rigScale: number,
    style: MartialStyle,
    weapon: WeaponDef,
    weaponStrike: WeaponStrikeDef | null,
    strike: StrikeDef | null,
  ): void {
    const { ctx } = this;
    const hipScreenY = groundY - rig.anchorY * rigScale;
    const inv = 1 / Math.max(0.2, rigScale);
    ctx.save();
    ctx.translate(heroX, hipScreenY);
    ctx.scale(rigScale, rigScale);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Ground plane: anchorY maps to the screen groundY line.
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.75)';
    ctx.lineWidth = 1.2 * inv;
    ctx.setLineDash([4 * inv, 3 * inv]);
    ctx.beginPath();
    ctx.moveTo(-32, rig.anchorY);
    ctx.lineTo(50, rig.anchorY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Facing arrow (+X).
    const arrowY = rig.anchorY - 12;
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.9)';
    ctx.fillStyle = 'rgba(125, 211, 252, 0.9)';
    ctx.lineWidth = 1.4 * inv;
    ctx.beginPath();
    ctx.moveTo(-30, arrowY);
    ctx.lineTo(-16, arrowY);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-16, arrowY);
    ctx.lineTo(-19.5, arrowY - 2.2);
    ctx.lineTo(-19.5, arrowY + 2.2);
    ctx.closePath();
    ctx.fill();

    // Guide skeleton lines.
    const guideLinear = (points: Vec[], color: string, width = 1.3) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width * inv;
      ctx.beginPath();
      ctx.moveTo(points[0].x, points[0].y);
      for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i].x, points[i].y);
      ctx.stroke();
    };
    guideLinear([rig.hip, rig.neck, rig.head], 'rgba(134, 239, 172, 0.85)');
    guideLinear([rig.hipFront, rig.hipBack], 'rgba(134, 239, 172, 0.65)');
    guideLinear([rig.shoulderFront, rig.shoulderBack], 'rgba(134, 239, 172, 0.65)');
    guideLinear([rig.hipFront, rig.kneeFront, rig.ankleFront, rig.toeFront], 'rgba(251, 191, 36, 0.9)');
    guideLinear([rig.hipBack, rig.kneeBack, rig.ankleBack, rig.toeBack], 'rgba(244, 114, 182, 0.9)');
    guideLinear([rig.shoulderFront, rig.elbowFront, rig.handFront, rig.handTipFront], 'rgba(96, 165, 250, 0.85)');
    guideLinear([rig.shoulderBack, rig.elbowBack, rig.handBack, rig.handTipBack], 'rgba(167, 139, 250, 0.85)');

    // Joint markers.
    const dot = (p: Vec, r: number, color: string) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, TAU);
      ctx.fill();
    };
    dot(rig.hip, 1.9, '#86efac');
    dot(rig.neck, 1.6, '#86efac');
    dot(rig.shoulderFront, 1.8, '#93c5fd');
    dot(rig.shoulderBack, 1.8, '#c4b5fd');
    dot(rig.elbowFront, 1.9, '#60a5fa');
    dot(rig.elbowBack, 1.9, '#a78bfa');
    dot(rig.handFront, 1.9, '#60a5fa');
    dot(rig.handBack, 1.9, '#a78bfa');
    dot(rig.hipFront, 2, '#fbbf24');
    dot(rig.hipBack, 2, '#f472b6');
    dot(rig.kneeFront, 2.5, '#fbbf24');
    dot(rig.kneeBack, 2.5, '#f472b6');
    dot(rig.ankleFront, 2, '#fbbf24');
    dot(rig.ankleBack, 2, '#f472b6');

    // Ground contact rings on each foot.
    const contactFoot = (ankle: Vec, toe: Vec): Vec =>
      Math.abs(ankle.y - rig.anchorY) <= Math.abs(toe.y - rig.anchorY) ? ankle : toe;
    for (const p of [contactFoot(rig.ankleFront, rig.toeFront), contactFoot(rig.ankleBack, rig.toeBack)]) {
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 1.4 * inv;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2.8, 0, TAU);
      ctx.stroke();
    }

    // Knee angles: arc between thigh and shin plus the hip-ankle chord.
    const drawKnee = (label: string, hip: Vec, knee: Vec, ankle: Vec, color: string) => {
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.6)';
      ctx.lineWidth = 0.8 * inv;
      ctx.setLineDash([2.5 * inv, 2.5 * inv]);
      ctx.beginPath();
      ctx.moveTo(hip.x, hip.y);
      ctx.lineTo(ankle.x, ankle.y);
      ctx.stroke();
      ctx.setLineDash([]);
      const a1 = Math.atan2(hip.y - knee.y, hip.x - knee.x);
      let diff = Math.atan2(ankle.y - knee.y, ankle.x - knee.x) - a1;
      while (diff > Math.PI) diff -= TAU;
      while (diff < -Math.PI) diff += TAU;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5 * inv;
      ctx.beginPath();
      ctx.arc(knee.x, knee.y, 6.5, a1, a1 + diff, diff < 0);
      ctx.stroke();
      const angle = Math.round(jointAngleDeg(hip, knee, ankle));
      const lx = Math.max(knee.x, (hip.x + ankle.x) / 2) + 4;
      const ly = knee.y + (label === 'F' ? -7 : 5);
      const text = `${label} ${angle}°`;
      ctx.font = `800 ${9 * inv}px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 2.5 * inv;
      ctx.strokeStyle = 'rgba(3, 7, 15, 0.85)';
      ctx.strokeText(text, lx, ly);
      ctx.fillStyle = color;
      ctx.fillText(text, lx, ly);
    };
    drawKnee('F', rig.hipFront, rig.kneeFront, rig.ankleFront, '#fbbf24');
    drawKnee('B', rig.hipBack, rig.kneeBack, rig.ankleBack, '#f472b6');

    ctx.restore();

    // Style label in screen space, clear of the figure.
    ctx.save();
    ctx.font = '800 9px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const action = weaponStrike ? ` · ${weaponStrike.motion.toUpperCase()}` : '';
    const body = strike?.signatureBody ? ` · ${strike.name.toUpperCase()}` : '';
    const label = `POSE GUIDES · ${style.name.toUpperCase()} · ${weapon.name.toUpperCase()}${action}${body}`;
    const labelY = this.diagnostics ? 64 : 32;
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = 'rgba(3, 7, 15, 0.85)';
    ctx.strokeText(label, 10, labelY);
    ctx.fillStyle = 'rgba(226, 236, 255, 0.9)';
    ctx.fillText(label, 10, labelY);
    ctx.restore();
  }

  /**
   * Dojo Chi Aura: a soft pulsing glow and ring around the hero's feet and
   * shoulders. Faint white at 1st Dan, cyan at 3rd Dan, gold at 5th Dan+.
   */
  private drawChiAura(view: GameView, heroX: number, groundY: number, rigScale: number, rig: Rig): void {
    const rank = Math.max(0, Math.floor(view.danRank || 0));
    if (rank <= 0) return;
    const { ctx } = this;
    const tier = rank >= 5 ? 2 : rank >= 3 ? 1 : 0;
    const color = tier === 2 ? '#facc15' : tier === 1 ? '#22d3ee' : '#e2e8f0';
    const strength = Math.min(1, 0.4 + rank * 0.09);
    const pulse = 0.75 + 0.25 * Math.sin(view.time * (2.6 + tier * 0.6));
    const hipY = groundY - rig.anchorY * rigScale;
    const shoulderX = heroX + rig.shoulderFront.x * rigScale * 0.35;
    const shoulderY = hipY + rig.shoulderFront.y * rigScale;

    ctx.save();
    // Feet: pulsing ground rings.
    const ringCount = 1 + tier + (rank >= 8 ? 1 : 0);
    for (let i = 0; i < ringCount; i += 1) {
      const phase = (view.time * (0.5 + tier * 0.12) + i / ringCount) % 1;
      const rx = (26 + phase * (26 + tier * 10)) * rigScale;
      const ry = rx * 0.3;
      ctx.globalAlpha = (1 - phase) * strength * 0.85;
      ctx.strokeStyle = color;
      ctx.lineWidth = (2.6 - tier * 0.4) * rigScale;
      ctx.beginPath();
      ctx.ellipse(heroX, groundY + 2, rx, ry, 0, 0, TAU);
      ctx.stroke();
    }
    ctx.globalAlpha = strength * 0.42 * pulse;
    const footGlow = ctx.createRadialGradient(heroX, groundY, 2, heroX, groundY, 46 * rigScale);
    footGlow.addColorStop(0, rgba(color, 0.75));
    footGlow.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = footGlow;
    ctx.beginPath();
    ctx.ellipse(heroX, groundY, 46 * rigScale, 14 * rigScale, 0, 0, TAU);
    ctx.fill();

    // Shoulders: soft halo with orbiting chi dots.
    const haloR = 46 * rigScale;
    const halo = ctx.createRadialGradient(shoulderX, shoulderY, 2, shoulderX, shoulderY, haloR);
    halo.addColorStop(0, rgba(color, 0.36 + 0.1 * tier));
    halo.addColorStop(0.55, rgba(color, 0.12));
    halo.addColorStop(1, rgba(color, 0));
    ctx.globalAlpha = strength * pulse;
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(shoulderX, shoulderY, haloR, 0, TAU);
    ctx.fill();

    const orbitCount = 2 + tier * 2;
    for (let i = 0; i < orbitCount; i += 1) {
      const angle = view.time * (1.1 + tier * 0.35) + (i / orbitCount) * TAU;
      const ox = shoulderX + Math.cos(angle) * 34 * rigScale;
      const oy = shoulderY + Math.sin(angle) * 17 * rigScale;
      ctx.globalAlpha = strength * (0.55 + 0.35 * Math.sin(view.time * 6 + i * 1.7));
      ctx.fillStyle = tier === 0 ? '#ffffff' : tier === 1 ? '#a5f3fc' : '#fef08a';
      ctx.beginPath();
      ctx.arc(ox, oy, (1.8 + tier * 0.6) * rigScale, 0, TAU);
      ctx.fill();
    }
    if (tier >= 2) {
      // 5th Dan+: thin gold shoulder arc.
      ctx.globalAlpha = strength * 0.55 * pulse;
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.2 * rigScale;
      ctx.beginPath();
      ctx.arc(shoulderX, shoulderY, 30 * rigScale, -2.5, -0.65);
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * Draw one style pose into a small preview canvas (Styles tab modal).
   * `progress` = null shows the living idle stance, 0..1 plays the first strike.
   */
  renderPosePreview(styleId: StyleId, progress: number | null, sizeCss = 260): void {
    const style = STYLE_BY_ID[styleId];
    if (!style) return;
    const ctx = this.ctx;
    const dpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 3);
    const w = sizeCss;
    const h = Math.round(sizeCss * 0.78);
    ctx.canvas.width = Math.max(1, Math.round(w * dpr));
    ctx.canvas.height = Math.max(1, Math.round(h * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const now = typeof performance !== 'undefined' ? performance.now() / 1000 : 0;
    const strike = style.strikes[0];
    const stance = STANCE_DEFS[styleId];
    const basePose = sampleStancePose(stance, now, 0, styleId);
    const pose = progress === null ? basePose : sampleStrikePose(basePose, strike, progress);
    const rig = computeRig(pose);
    const scale = h / 150;
    const groundY = h * 0.9;
    const heroX = w * 0.42;

    ctx.fillStyle = 'rgba(9, 14, 28, 0.65)';
    ctx.fillRect(0, 0, w, h);
    const glow = ctx.createRadialGradient(heroX, groundY - 40 * scale, 4, heroX, groundY - 40 * scale, 120 * scale);
    glow.addColorStop(0, rgba(style.trailColor, 0.16));
    glow.addColorStop(1, rgba(style.trailColor, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.28)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, groundY);
    ctx.lineTo(w, groundY);
    ctx.stroke();

    this.drawFigure(rig, {
      x: heroX,
      groundY,
      scale,
      facing: 1,
      colors: { ...HERO_COLORS, accent: style.accent },
      time: now,
      strokeMult: 1.05,
    });

    // Exotic accents (same as the combat lane): rope-wrapped rear fist, boot glows.
    if (style.id === 'dambe' || style.abilities.savateBonus) {
      ctx.save();
      ctx.translate(heroX, groundY - rig.anchorY * scale);
      ctx.scale(scale, scale);
      if (style.id === 'dambe') {
        const fist = rig.handTipBack;
        ctx.fillStyle = '#F77F00';
        ctx.beginPath();
        ctx.arc(fist.x, fist.y, 8.6, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = '#FFE8B0';
        ctx.lineWidth = 1.4;
        for (let i = -1; i <= 1; i += 1) {
          ctx.beginPath();
          ctx.moveTo(fist.x - 6, fist.y + i * 3.4);
          ctx.lineTo(fist.x + 6, fist.y + i * 3.4 - 1.4);
          ctx.stroke();
        }
      }
      if (style.abilities.savateBonus) {
        for (const foot of [rig.toeFront, rig.toeBack]) {
          ctx.fillStyle = '#3A86FF';
          ctx.beginPath();
          ctx.arc(foot.x, foot.y, 3.8, 0, TAU);
          ctx.fill();
          ctx.fillStyle = '#cfe0ff';
          ctx.beginPath();
          ctx.arc(foot.x, foot.y, 1.6, 0, TAU);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    if (progress !== null) {
      const hipScreenY = groundY - rig.anchorY * scale;
      ctx.save();
      ctx.translate(heroX, hipScreenY);
      ctx.scale(scale, scale);
      drawStrikeTrail(
        ctx,
        rig,
        { color: strike.trailColor || style.trailColor, kind: strike.trailKind || style.trailKind },
        strike,
        progress,
        pose.spin,
      );
      ctx.restore();
    }
  }

  private drawEnemy(
    view: GameView,
    enemy: EnemyView,
    heroX: number,
    groundY: number,
    rigScale: number,
    laneScale: number,
    showName = false,
  ): void {
    const archetype = ENEMY_BY_ID[enemy.archetype];
    const bossArch = enemy.boss ? BOSS_BY_ID[enemy.boss] : null;
    const idlePose = bossArch ? bossArch.idle : archetype.idle;
    const knockedPose = bossArch ? bossArch.knocked : archetype.knocked;
    // During the telegraph the boss freezes in its exaggerated windup pose.
    const telegraphing = Boolean(bossArch && view.boss?.telegraph && view.enemy?.uid === enemy.uid);
    const attack = !bossArch && !enemy.dying && enemy.stunned <= 0 ? enemy.attack : null;
    const activeStrike = attack ? attack.strike : telegraphing && bossArch ? bossArch.heavy : null;
    const strikeProgress = attack ? attack.progress : telegraphing && bossArch ? bossArch.heavy.windupEnd : null;
    const lunge = attack ? enemyAttackLunge(attack.strike, attack.progress) : 0;
    const enemyRigScale = rigScale * enemy.scale;
    const lungeRig = !enemy.dying && enemyRigScale > 0 ? (lunge * laneScale) / enemyRigScale : 0;
    const enemyIdleScale: IdleSwayScale =
      bossArch?.id === 'juggernaut' || archetype.id === 'brute'
        ? IDLE_GROUNDED_SCALE
        : bossArch?.id === 'phantom' || archetype.id === 'assassin' || archetype.id === 'acrobat'
          ? IDLE_BOUNCY_SCALE
          : IDLE_DEFAULT_SCALE;
    const enemyIdlePhase = idlePhaseForSeed(enemy.uid);
    const poseTime = this.enemyPoseTimes.get(enemy.uid) ?? 0;
    const frozen = !enemy.dying && enemy.hitstop > 0;
    // Step B: base authored pose/strike keyframes (no idle sway yet).
    let pose: JointPose;
    if (enemy.dying) {
      pose = knockedPose;
    } else if (telegraphing && bossArch) {
      pose = sampleStrikePose(idlePose, bossArch.heavy, bossArch.heavy.windupEnd);
    } else if (enemy.stunned > 0) {
      pose = { ...idlePose, torsoLean: idlePose.torsoLean - 12, head: idlePose.head - 14 };
    } else if (attack) {
      pose = sampleStrikePose(idlePose, attack.strike, attack.progress);
    } else if (view.phase === 'RUNNING' || enemy.charging) {
      pose = runPose(enemy.walkCycle + poseTime * 8);
    } else {
      pose = idlePose;
    }
    let weaponTilt = 0;
    let diagEnemyIdle = 0;
    if (!enemy.dying) {
      // Step C: attenuated idle sway.
      const enemyIdleWeight =
        view.phase === 'RUNNING' || enemy.charging || enemy.stunned > 0
          ? 0
          : idleSwayWeight(strikeProgress, activeStrike) *
            knockbackIdleAttenuation(enemy.knockbackVx, enemy.knockbackOffset);
      if (this.diagnostics) diagEnemyIdle = enemyIdleWeight;
      const idleOffsets = sampleIdleSwayOffsets(poseTime, enemyIdlePhase, {
        weight: enemyIdleWeight,
        scale: enemyIdleScale,
      });
      // Step D: additive directional flinch and knockback momentum lean.
      const flinchOffsets = flinchPoseOffsets({
        flinchIntensity: enemy.flinchIntensity,
        flinchTimer: enemy.flinchTimer,
        flinchDuration: enemy.flinchDuration,
        hitHeight: enemy.hitHeight,
        knockbackVx: enemy.knockbackVx,
        facing: -1,
      });
      const hipDx = idleOffsets.hipDx + flinchOffsets.hipDx;
      const hipDown = idleOffsets.hipDown + flinchOffsets.hipDown;
      pose = {
        ...pose,
        torsoLean: pose.torsoLean + idleOffsets.torsoLean + flinchOffsets.torsoLean,
        head: pose.head + idleOffsets.head + flinchOffsets.head,
        armFront: pose.armFront + idleOffsets.armFront + flinchOffsets.armFront,
        elbowFront: pose.elbowFront + idleOffsets.elbowFront + flinchOffsets.elbowFront,
        armBack: pose.armBack + idleOffsets.armBack + flinchOffsets.armBack,
        elbowBack: pose.elbowBack + idleOffsets.elbowBack + flinchOffsets.elbowBack,
      };
      // Step E: springs track the true composite B-D target pose and hip motion.
      const compositeTarget: JointPose = hipDx !== 0 ? { ...pose, hipX: pose.hipX + hipDx } : pose;
      let springState = this.enemySprings.get(enemy.uid);
      if (!springState) {
        springState = createSecondaryMotionState();
        this.enemySprings.set(enemy.uid, springState);
      }
      const secondary = updateSecondaryMotion(springState, {
        time: poseTime,
        pose: compositeTarget,
        paused: frozen,
        hitJitter: enemy.hitJitter,
        flinchIntensity: enemy.flinchIntensity,
        hitHeight: enemy.hitHeight,
        strike: activeStrike,
        progress: strikeProgress,
        weaponStrike: null,
        lungeRig,
      });
      pose = withSecondaryOffsets(pose, secondary);
      weaponTilt = secondary.weaponTilt;
      // Step F: anatomical joint clamps after all angle layers.
      const enemyPreClamp = this.diagnostics ? pose : null;
      pose = clampFinalJointAngles(pose);
      if (enemyPreClamp) this.recordClampFlags(enemyPreClamp);
      // Step G: resolve final hip position and both legs with one max-reach IK pass.
      const enemyStep = stepBackFactors(enemy.stepBackTimer, enemy.stepBackDuration);
      pose = resolveFinalLegPose(pose, hipDx, hipDown, enemyStep.back, enemyStep.lift);
    }
    // Step A visual jitter only: applied after the frozen pose is resolved.
    if (!enemy.dying && enemy.hitJitter > 0) {
      pose = applyHitJitter(pose, view.time, enemy.uid * 0.31 + 1.3, enemy.hitJitter, enemy.hitJitterDuration);
    }
    const rig = computeRig(pose);
    const flash = enemy.dying ? 0 : clamp01(enemy.hitFlash);
    const baseNear = bossArch ? bossArch.near : archetype.near;
    const baseFar = bossArch ? bossArch.far : archetype.far;
    const baseHead = bossArch ? bossArch.head : archetype.head;
    const accent = bossArch ? bossArch.accent : archetype.accent;
    const near = mixHex(baseNear, '#ffffff', flash * 0.85);
    const far = mixHex(shade(baseFar, 0.8), '#ffffff', flash * 0.75);
    const head = mixHex(baseHead, '#ffffff', flash * 0.85);
    const screenX = heroX + (enemy.distance - lunge) * laneScale + (enemy.dying ? 0 : enemy.knockbackOffset * laneScale);
    const enemyHipScreenY = groundY - rig.anchorY * enemyRigScale;

    // Render-only elastic squash/stretch; corpses and downed poses stay untouched.
    const enemySquash = enemy.dying
      ? { x: 1, y: 1 }
      : strikeSquash(strikeProgress, activeStrike, activeStrike?.duration ?? 0, frozen);

    // Post-FK extremity ring buffer for velocity smear crescents.
    let smearTracker = this.enemySmears.get(enemy.uid);
    if (attack && !enemy.dying) {
      if (!smearTracker) {
        smearTracker = new MotionSmearTracker();
        this.enemySmears.set(enemy.uid, smearTracker);
      }
      const hasTip = enemyWeaponTip(rig, archetype.weapon, enemy.boss, weaponTilt, this.tipScratch);
      smearTracker.update(poseTime, rig, this.tipScratch.x, this.tipScratch.y, hasTip);
    } else if (smearTracker) {
      smearTracker.clear();
    }

    // Velocity smear crescents sit immediately behind the enemy figure strokes.
    const enemySmearWindow = attack
      ? smearWindowIntensity(attack.progress, attack.strike, attack.strike.duration)
      : 0;
    if (attack && smearTracker && enemySmearWindow > 0.001) {
      const smearColor = smearTint(
        attack.strike.trailColor || accent,
        undefined,
        null,
        bossArch ? bossArch.accent : undefined,
      );
      const smearCtx = this.ctx;
      smearCtx.save();
      smearCtx.translate(screenX, enemyHipScreenY);
      smearCtx.scale(-enemyRigScale, enemyRigScale);
      drawMotionSmears(smearCtx, smearTracker, smearColor, enemySmearWindow);
      smearCtx.restore();
    }

    this.drawFigure(rig, {
      x: screenX,
      groundY,
      scale: enemyRigScale,
      facing: -1,
      colors: { near, far, head, accent },
      enemyWeapon: bossArch ? 'none' : archetype.weapon,
      boss: enemy.boss,
      weaponTilt,
      strokeMult: bossArch ? BOSS_STROKE_MULT : archetype.strokeMult,
      glow: enemy.dying ? undefined : bossArch ? bossArch.glow : archetype.glow,
      time: poseTime,
      rotate: enemy.dying ? enemy.rot : 0,
      offsetY: enemy.y,
      groundShadow: !enemy.dying,
      squashX: enemySquash.x,
      squashY: enemySquash.y,
    });

    // Coloured motion trail during the enemy strike's IMPACT phase.
    if (attack && attack.progress >= attack.strike.windupEnd && attack.progress <= attack.strike.impactEnd) {
      const ctx = this.ctx;
      const hipScreenY = groundY - rig.anchorY * enemyRigScale;
      ctx.save();
      ctx.translate(screenX, hipScreenY);
      ctx.scale(-enemyRigScale, enemyRigScale);
      drawStrikeTrail(
        ctx,
        rig,
        { color: attack.strike.trailColor, kind: attack.strike.trailKind },
        attack.strike,
        attack.progress,
        pose.spin,
        0.9,
      );
      ctx.restore();
    }

    // Crimson Grandmaster: glowing red Chi Reflection Aura ring.
    if (!enemy.dying && bossArch?.chiAura && view.boss?.auraActive) {
      const hipScreenY = groundY - rig.anchorY * enemyRigScale;
      const cx = screenX;
      const cy = hipScreenY - 16 * enemyRigScale;
      const r = 58 * enemyRigScale;
      const ctx = this.ctx;
      const pulse = 0.72 + 0.28 * Math.sin(view.time * 6);
      ctx.save();
      const g = ctx.createRadialGradient(cx, cy, r * 0.25, cx, cy, r);
      g.addColorStop(0, 'rgba(239, 68, 68, 0)');
      g.addColorStop(0.72, `rgba(239, 68, 68, ${0.16 * pulse})`);
      g.addColorStop(1, `rgba(239, 68, 68, ${0.42 * pulse})`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = '#fecaca';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([10, 8]);
      ctx.lineDashOffset = -view.time * 30;
      ctx.beginPath();
      ctx.arc(cx, cy, r - 6, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
      ctx.font = '800 9px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.lineWidth = 2.5;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(4, 7, 15, 0.8)';
      ctx.strokeText('CHI REFLECTION', cx, cy - r - 3);
      ctx.fillStyle = '#fca5a5';
      ctx.fillText('CHI REFLECTION', cx, cy - r - 3);
      ctx.restore();
    }

    // Stage Bosses use the top Boss Health Bar instead of a nameplate over the head.
    if (!enemy.dying && !bossArch) {
      const hipScreenY = groundY - rig.anchorY * enemyRigScale;
      const headTop = hipScreenY - 82 * enemyRigScale;
      this.drawEnemyHud(enemy, screenX, headTop, archetype.strokeMult, showName);
    }
    if (this.diagnostics && !enemy.dying) {
      const d = this.diag;
      d.enemyIdle = diagEnemyIdle;
      d.enemyAttackPhase = attack
        ? attackPhaseLabel(attack.progress, attack.strike)
        : enemy.stunned > 0
          ? 'stun'
          : enemy.charging
            ? 'charge'
            : 'idle';
      d.enemyHitstop = enemy.hitstop;
      d.enemyFlinch = enemy.flinchIntensity;
      d.enemyName = enemy.name;
      d.enemyWeapon = bossArch ? bossArch.id : archetype.weapon;
      this.drawRigDiagnostics(rig, screenX, enemyHipScreenY, enemyRigScale, -1, view.time);
    }
  }

  /** Draw joint dots, leg IK reach gauges and clamp rings over one fighter. */
  private drawRigDiagnostics(
    rig: Rig,
    x: number,
    hipScreenY: number,
    scale: number,
    facing: 1 | -1,
    time: number,
  ): void {
    const { ctx } = this;
    const f = this.clampFlags;
    ctx.save();
    ctx.translate(x, hipScreenY);
    ctx.scale(facing * scale, scale);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Two-bone leg IK reach gauges: hip -> target ankle.
    const drawReach = (hip: Vec, ankle: Vec): void => {
      const d = Math.hypot(ankle.x - hip.x, ankle.y - hip.y);
      let color = '#22c55e';
      if (d >= LEG_MAX_REACH - 0.02) color = '#ef4444';
      else if (d / LEG_LENGTH >= 0.92) color = '#facc15';
      ctx.globalAlpha = 0.8;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(hip.x, hip.y);
      ctx.lineTo(ankle.x, ankle.y);
      ctx.stroke();
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(ankle.x, ankle.y, 1.7, 0, TAU);
      ctx.fill();
    };
    drawReach(rig.hipFront, rig.ankleFront);
    drawReach(rig.hipBack, rig.ankleBack);

    // Tiny color-coded joint dots: hips, torso, neck, shoulders, elbows, knees.
    ctx.globalAlpha = 1;
    const dot = (px: number, py: number, r: number, color: string): void => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, TAU);
      ctx.fill();
    };
    const spineX = (rig.hip.x + rig.neck.x) * 0.5;
    const spineY = (rig.hip.y + rig.neck.y) * 0.5;
    dot(rig.hip.x, rig.hip.y, 1.9, '#4ade80');
    dot(rig.hipFront.x, rig.hipFront.y, 1.6, '#4ade80');
    dot(rig.hipBack.x, rig.hipBack.y, 1.6, '#4ade80');
    dot(spineX, spineY, 1.6, '#22d3ee');
    dot(rig.neck.x, rig.neck.y, 1.8, '#22d3ee');
    dot(rig.shoulderFront.x, rig.shoulderFront.y, 1.7, '#60a5fa');
    dot(rig.shoulderBack.x, rig.shoulderBack.y, 1.7, '#60a5fa');
    dot(rig.elbowFront.x, rig.elbowFront.y, 1.7, '#fbbf24');
    dot(rig.elbowBack.x, rig.elbowBack.y, 1.7, '#fbbf24');
    dot(rig.kneeFront.x, rig.kneeFront.y, 1.8, '#c084fc');
    dot(rig.kneeBack.x, rig.kneeBack.y, 1.8, '#c084fc');

    // Clamp rings: amber near a limit, flashing red when the clamp edits the angle.
    const pulse = 0.55 + 0.45 * Math.sin(time * 22);
    const ring = (px: number, py: number, r: number, state: number): void => {
      if (state <= 0) return;
      ctx.globalAlpha = state >= 2 ? 0.55 + 0.45 * pulse : 0.45 + 0.25 * pulse;
      ctx.strokeStyle = state >= 2 ? '#ef4444' : '#f59e0b';
      ctx.lineWidth = state >= 2 ? 2 : 1.4;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, TAU);
      ctx.stroke();
    };
    ring(spineX, spineY, 10, f.torso);
    ring(rig.neck.x, rig.neck.y, 7, f.neck);
    ring(rig.shoulderFront.x, rig.shoulderFront.y, 7, f.armFront);
    ring(rig.shoulderBack.x, rig.shoulderBack.y, 7, f.armBack);
    ring(rig.elbowFront.x, rig.elbowFront.y, 7, f.elbowFront);
    ring(rig.elbowBack.x, rig.elbowBack.y, 7, f.elbowBack);
    ctx.restore();
  }

  /**
   * Dev Rig & Frame Diagnostic HUD + strike hitbox outlines. Only called when
   * `diagnostics` is on; text strings are rebuilt at most every 100 ms.
   */
  private drawDiagnosticOverlay(view: GameView): void {
    const { ctx, width, height } = this;
    const d = this.diag;
    const wall = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const instantMs = d.lastWallMs > 0 ? Math.max(0, wall - d.lastWallMs) : 16.67;
    d.lastWallMs = wall;
    d.emaFrameMs += (instantMs - d.emaFrameMs) * 0.12;
    if (instantMs > d.windowPeakMs) d.windowPeakMs = instantMs;
    if (instantMs > 16.6) d.spikeUntilMs = wall + 350;
    if (d.lastTextMs === 0 || wall - d.lastTextMs >= 100) {
      d.lastTextMs = wall;
      const fps = d.emaFrameMs > 0.001 ? 1000 / d.emaFrameMs : 0;
      d.fpsLine = `FPS ${fps.toFixed(1)}  ${d.emaFrameMs.toFixed(1)}ms`;
      d.peakLine = `PEAK ${d.windowPeakMs.toFixed(1)}ms  ${d.windowPeakMs > 16.6 ? 'SPIKE' : 'OK'}`;
      d.windowPeakMs = 0;
      d.playerLine1 = `P ${view.phase} | ${d.playerAttackPhase} | idle ${d.playerIdle.toFixed(2)}`;
      d.playerLine2 = `  hs ${d.playerHitstop.toFixed(3)} | flinch ${d.playerFlinch.toFixed(2)} | ${d.playerStyle}/${d.playerWeapon}`;
      d.enemyLine1 = `E ${d.enemyName} | ${d.enemyAttackPhase} | idle ${d.enemyIdle.toFixed(2)}`;
      d.enemyLine2 = `  hs ${d.enemyHitstop.toFixed(3)} | flinch ${d.enemyFlinch.toFixed(2)} | ${d.enemyWeapon}`;
    }

    const laneScale = height / 330;
    const rigScale = laneScale;
    const heroX = width * BALANCE.heroAnchorX;
    const groundY = height * 0.83;
    const top = groundY - 74 * rigScale;
    const bottom = groundY - 12 * rigScale;

    // Hero active strike hitbox window (impact phase, incl. frozen hit frames).
    let heroStrike: StrikeDef | null = null;
    let heroProgress = 0;
    if (view.hero.attack) {
      heroStrike = view.hero.attack.strike;
      heroProgress = view.hero.attack.progress;
    } else if (view.phase !== 'RUNNING' && view.hero.tapAnim > 0) {
      heroStrike = STYLE_BY_ID[view.styleId].strikes[0];
      heroProgress = clamp01(1 - view.hero.tapAnim / Math.max(0.0001, view.hero.tapDuration));
    }
    if (heroStrike && heroProgress >= heroStrike.windupEnd && heroProgress <= heroStrike.impactEnd) {
      const u = clamp01((heroProgress - heroStrike.windupEnd) / Math.max(0.0001, heroStrike.impactEnd - heroStrike.windupEnd));
      const hx = heroX + view.hero.knockbackOffset * laneScale;
      const reachX = hx + Math.max(24, view.heroReach) * laneScale;
      const left = hx + 8 * rigScale;
      ctx.save();
      ctx.globalAlpha = 0.45 + 0.55 * u;
      ctx.fillStyle = 'rgba(56, 189, 248, 0.12)';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.rect(left, top, Math.max(8, reachX - left), bottom - top);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(reachX, top - 3);
      ctx.lineTo(reachX, bottom + 3);
      ctx.stroke();
      ctx.restore();
    }

    // Primary enemy active strike hitbox window.
    const primary = view.enemy ?? view.enemies[0] ?? null;
    if (primary && !primary.dying && primary.attack) {
      const strike = primary.attack.strike;
      const p = primary.attack.progress;
      if (p >= strike.windupEnd && p <= strike.impactEnd) {
        const u = clamp01((p - strike.windupEnd) / Math.max(0.0001, strike.impactEnd - strike.windupEnd));
        const lunge = enemyAttackLunge(strike, p);
        const ex = heroX + (primary.distance - lunge) * laneScale + primary.knockbackOffset * laneScale;
        const left = ex - Math.max(18, primary.distance - 10) * laneScale;
        ctx.save();
        ctx.globalAlpha = 0.45 + 0.55 * u;
        ctx.fillStyle = 'rgba(251, 113, 133, 0.12)';
        ctx.strokeStyle = '#fb7185';
        ctx.lineWidth = 1.4;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.rect(left, top, Math.max(8, ex - left), bottom - top);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    // Compact monospace state card, top-right.
    const spikeActive = wall < d.spikeUntilMs;
    const cardW = Math.min(270, Math.max(140, width - 16));
    const cardX = width - cardW - 8;
    const cardY = 8;
    const pad = 7;
    const lineH = 11.5;
    const cardH = pad * 2 + lineH * 6;
    ctx.save();
    roundRect(ctx, cardX, cardY, cardW, cardH, 6);
    ctx.fillStyle = 'rgba(4, 9, 18, 0.78)';
    ctx.fill();
    ctx.strokeStyle = spikeActive ? 'rgba(248, 113, 113, 0.85)' : 'rgba(125, 211, 252, 0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.font = '700 8.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const maxW = cardW - pad * 2;
    const tx = cardX + pad;
    const ty = cardY + pad;
    ctx.fillStyle = spikeActive ? '#fca5a5' : '#a7f3d0';
    ctx.fillText(d.fpsLine, tx, ty, maxW);
    ctx.fillStyle = spikeActive ? '#fdba74' : '#94a3b8';
    ctx.fillText(d.peakLine, tx, ty + lineH, maxW);
    ctx.fillStyle = '#bae6fd';
    ctx.fillText(d.playerLine1, tx, ty + lineH * 2, maxW);
    ctx.fillText(d.playerLine2, tx, ty + lineH * 3, maxW);
    ctx.fillStyle = '#fecdd3';
    ctx.fillText(d.enemyLine1, tx, ty + lineH * 4, maxW);
    ctx.fillText(d.enemyLine2, tx, ty + lineH * 5, maxW);
    ctx.restore();
  }

  private drawFigure(rig: Rig, opts: FigureOptions): void {
    const { ctx } = this;
    const { x, groundY, scale, facing, colors } = opts;
    const hipScreenY = groundY - rig.anchorY * scale + (opts.offsetY ?? 0) * scale;
    const mult = opts.strokeMult ?? 1;

    if (opts.groundShadow !== false) {
      ctx.save();
      ctx.globalAlpha = opts.offsetY && opts.offsetY < -6 ? 0.12 : 0.3;
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.ellipse(x, groundY + 3, 27 * scale, 5 * scale, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    // Archetype aura (Shadow Assassin / Acrobat): pulsing glow behind the body.
    if (opts.glow) {
      ctx.save();
      const pulse = 0.55 + 0.25 * Math.sin(opts.time * 5 + opts.x * 0.03);
      const gx = x;
      const gy = hipScreenY - 16 * scale;
      const gr = 78 * scale;
      const g = ctx.createRadialGradient(gx, gy, gr * 0.1, gx, gy, gr);
      g.addColorStop(0, rgba(opts.glow, 0.34 * pulse));
      g.addColorStop(0.55, rgba(opts.glow, 0.14 * pulse));
      g.addColorStop(1, rgba(opts.glow, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(gx, gy, gr, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    ctx.save();
    // Render-only elastic squash/stretch pivoted at the ground contact point.
    const squashX = opts.squashX ?? 1;
    const squashY = opts.squashY ?? 1;
    if (squashX !== 1 || squashY !== 1) {
      const pivotX = x + facing * plantedContactX(rig) * scale;
      const pivotY = groundY + (opts.offsetY ?? 0) * scale;
      ctx.translate(pivotX, pivotY);
      ctx.scale(squashX, squashY);
      ctx.translate(-pivotX, -pivotY);
    }
    ctx.translate(x, hipScreenY);
    if (opts.rotate) ctx.rotate(opts.rotate * DEG);
    ctx.scale(facing * scale, scale);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Back limbs.
    limb(ctx, [rig.hipBack, rig.kneeBack, rig.ankleBack, rig.toeBack], [5.2 * mult, 4.8 * mult, 3.6 * mult], colors.far);
    limb(
      ctx,
      [rig.shoulderBack, rig.elbowBack, rig.handBack, rig.handTipBack],
      [4.4 * mult, 4.0 * mult, 3.2 * mult],
      colors.far,
    );

    // Torso and neck.
    line(ctx, rig.hip, rig.neck, 5.8 * mult, colors.near);
    line(ctx, rig.neck, rig.head, 4.6 * mult, colors.near);

    // Head.
    ctx.beginPath();
    ctx.arc(rig.head.x, rig.head.y, rig.headRadius * (mult > 1.2 ? 1.04 : 1), 0, TAU);
    ctx.fillStyle = colors.head;
    ctx.fill();

    // Front limbs.
    limb(ctx, [rig.hipFront, rig.kneeFront, rig.ankleFront, rig.toeFront], [5.2 * mult, 4.8 * mult, 3.6 * mult], colors.near);
    limb(
      ctx,
      [rig.shoulderFront, rig.elbowFront, rig.handFront, rig.handTipFront],
      [4.4 * mult, 4.0 * mult, 3.2 * mult],
      colors.near,
    );

    // Headband with trailing ribbons (accent colour identifies the archetype/style).
    ctx.lineCap = 'round';
    const bandOff = mult > 1.2 ? 1.06 : 1;
    ctx.save();
    ctx.translate(rig.head.x, rig.head.y);
    ctx.scale(bandOff, bandOff);
    ctx.translate(-rig.head.x, -rig.head.y);
    drawHeadband(ctx, rig, colors.accent, opts.time, opts.boss ? 1.9 : 1);
    ctx.restore();

    const weaponTilt = opts.weaponTilt ?? 0;
    if (opts.weapon) drawWeaponArt(ctx, opts.weapon, rig, opts.weaponAnim, weaponTilt);
    if (opts.boss) {
      const tiltedRig =
        weaponTilt === 0
          ? rig
          : {
              ...rig,
              forearmFrontAngle: rig.forearmFrontAngle + weaponTilt,
              forearmBackAngle: rig.forearmBackAngle + weaponTilt,
            };
      drawBossGear(ctx, tiltedRig, opts.boss, opts.time);
    } else if (opts.enemyWeapon && opts.enemyWeapon !== 'none') {
      drawEnemyWeapon(ctx, rig, opts.enemyWeapon, colors.near, colors.accent, weaponTilt);
    }

    ctx.restore();
  }

  /** HP bar, name, and the archetype indicator badge above an enemy. */
  private drawEnemyHud(enemy: EnemyView, x: number, headTop: number, strokeMult: number, showName: boolean): void {
    const ctx = this.ctx;
    const ui = Math.max(0.85, Math.min(1.25, this.height / 320));
    const archetype = ENEMY_BY_ID[enemy.archetype];
    const w = 56 * ui * Math.min(1.2, Math.max(0.95, strokeMult));
    const h = 6 * ui;
    const y = headTop - 22 * ui;
    const ratio = Math.max(0, Math.min(1, enemy.hp.div(enemy.hpMax).toNumber()));
    roundRect(ctx, x - w / 2, y, w, h, h / 2);
    ctx.fillStyle = 'rgba(6, 10, 20, 0.78)';
    ctx.fill();
    if (ratio > 0) {
      roundRect(ctx, x - w / 2 + 1, y + 1, Math.max(2, (w - 2) * ratio), h - 2, (h - 2) / 2);
      ctx.fillStyle = archetype.badge;
      ctx.fill();
    }
    roundRect(ctx, x - w / 2, y, w, h, h / 2);
    ctx.strokeStyle = 'rgba(200, 220, 255, 0.3)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Status rows: bleed (red tick), stun (yellow), knockback (green).
    if (enemy.bleed > 0) {
      ctx.fillStyle = '#ef476f';
      ctx.fillRect(x - w / 2, y + h + 2 * ui, w * Math.min(1, enemy.bleed / 3), 2 * ui);
    }
    if (enemy.stunned > 0) {
      ctx.fillStyle = '#facc15';
      ctx.fillRect(x - w / 2, y - 4 * ui, w * Math.min(1, enemy.stunned / 0.65), 2 * ui);
    }

    // Archetype indicator badge (colored dot + emblem) above the HP bar.
    const br = 9.5 * ui;
    const by = y - br - 6 * ui;
    ctx.beginPath();
    ctx.arc(x, by, br, 0, TAU);
    ctx.fillStyle = 'rgba(8, 12, 24, 0.85)';
    ctx.fill();
    ctx.strokeStyle = archetype.badge;
    ctx.lineWidth = 2 * ui;
    ctx.stroke();
    this.drawEmblemGlyph(archetype.emblem, x, by, br * 0.62, archetype.badge);

    // Name label above the badge, for the primary target only so packs stay readable.
    if (showName) {
      ctx.font = `700 ${Math.round(8.5 * ui)}px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = 'rgba(4, 7, 15, 0.75)';
      const label = archetype.short.toUpperCase();
      ctx.strokeText(label, x, by - br - 2.5 * ui);
      ctx.fillStyle = archetype.badge;
      ctx.fillText(label, x, by - br - 2.5 * ui);
    }
  }

  /** Small vector glyphs for the archetype indicator badges. */
  private drawEmblemGlyph(emblem: EnemyEmblem, x: number, y: number, r: number, color: string): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = Math.max(1.4, r * 0.32);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    switch (emblem) {
      case 'fist':
        // Knuckle block.
        roundRect(ctx, -r * 0.8, -r * 0.5, r * 1.6, r * 1.15, r * 0.4);
        ctx.fill();
        ctx.strokeStyle = 'rgba(8, 12, 24, 0.75)';
        ctx.lineWidth = Math.max(1, r * 0.2);
        ctx.beginPath();
        ctx.moveTo(-r * 0.3, -r * 0.45);
        ctx.lineTo(-r * 0.3, -r * 0.05);
        ctx.moveTo(r * 0.05, -r * 0.45);
        ctx.lineTo(r * 0.05, -r * 0.05);
        ctx.stroke();
        break;
      case 'shield':
        ctx.moveTo(0, -r * 0.95);
        ctx.lineTo(r * 0.8, -r * 0.55);
        ctx.lineTo(r * 0.8, r * 0.15);
        ctx.quadraticCurveTo(r * 0.7, r * 0.75, 0, r * 1.0);
        ctx.quadraticCurveTo(-r * 0.7, r * 0.75, -r * 0.8, r * 0.15);
        ctx.lineTo(-r * 0.8, -r * 0.55);
        ctx.closePath();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.4);
        ctx.lineTo(0, r * 0.45);
        ctx.stroke();
        break;
      case 'dagger':
        ctx.moveTo(-r * 0.85, r * 0.85);
        ctx.lineTo(r * 0.6, -r * 0.75);
        ctx.moveTo(-r * 0.45, -r * 0.45);
        ctx.lineTo(r * 0.85, r * 0.5);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-r * 0.45, -r * 0.3);
        ctx.lineTo(-r * 0.15, r * 0.05);
        ctx.stroke();
        break;
      case 'club':
        ctx.moveTo(-r * 0.75, r * 0.85);
        ctx.lineTo(r * 0.55, -r * 0.6);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(r * 0.45, -r * 0.5, r * 0.42, 0, TAU);
        ctx.fill();
        break;
      case 'bolt':
        ctx.moveTo(r * 0.25, -r * 0.95);
        ctx.lineTo(-r * 0.45, r * 0.05);
        ctx.lineTo(r * 0.1, r * 0.05);
        ctx.lineTo(-r * 0.25, r * 0.95);
        ctx.stroke();
        break;
    }
    ctx.restore();
  }

  // -------------------------------------------------------------- effects

  private drawFloats(view: GameView, heroX: number, groundY: number, scale: number): void {
    const { ctx } = this;
    const ui = Math.max(0.85, Math.min(1.25, this.height / 320));
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    for (let i = 0; i < view.floats.length; i += 1) {
      const f = view.floats[i];
      const alpha = clamp01((f.life / f.maxLife) * 2.2);
      if (alpha <= 0) continue;
      const small = f.kind === 'bleed' || f.kind === 'info' || f.kind === 'splash' || f.kind === 'hurt';
      const size =
        f.kind === 'crit' || f.kind === 'execute' || f.kind === 'counter'
          ? 21 * ui
          : f.kind === 'gold' || f.kind === 'gem'
            ? 15 * ui
            : small
              ? 11.5 * ui
              : 16 * ui;
      ctx.globalAlpha = alpha;
      ctx.font = `800 ${Math.round(size)}px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif`;
      // Stable per-label radial spread keeps stacked combo numbers legible.
      let hash = i * 17;
      for (let c = 0; c < f.text.length; c += 1) hash = (hash * 31 + f.text.charCodeAt(c)) | 0;
      const angle = (Math.abs(hash) % 360) * (Math.PI / 180);
      const spread = (2.2 + (i % 4) * 1.2) * ui;
      const sx = heroX + f.x * scale + Math.cos(angle) * spread;
      const sy = groundY + f.y * scale + Math.sin(angle) * spread * 0.65;
      // Dark ink outline + soft drop-shadow for contrast over fighters and effects.
      ctx.shadowColor = 'rgba(10, 7, 5, 0.92)';
      ctx.shadowBlur = 4.5 * ui;
      ctx.shadowOffsetY = 1.6 * ui;
      ctx.lineWidth = 4.2;
      ctx.strokeStyle = 'rgba(13, 10, 8, 0.96)';
      ctx.strokeText(f.text, sx, sy);
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
      ctx.fillStyle = floatColor(f.kind);
      ctx.fillText(f.text, sx, sy);
      if (f.tag) {
        // Small caption under the number, e.g. the gold "ADVANTAGE" tag.
        ctx.font = `900 ${Math.round(7.4 * ui)}px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif`;
        ctx.lineWidth = 3.2;
        ctx.strokeStyle = 'rgba(13, 10, 8, 0.96)';
        const tagY = sy + size * 0.62 + 4.5 * ui;
        ctx.strokeText(f.tag, sx, tagY);
        ctx.fillStyle = '#E2B04A';
        ctx.fillText(f.tag, sx, tagY);
      }
    }
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.globalAlpha = 1;
  }

  /** Katana execution: a full-width horizontal white-blue slash across the lane. */
  /**
   * Telegraphed heavy attack overlay: bright warning `!` above the boss, the
   * fixed Gold Counter Zone around the hero and the shrinking target ring.
   */
  private drawBossTelegraph(
    view: GameView,
    heroX: number,
    groundY: number,
    laneScale: number,
    rigScale: number,
  ): void {
    const telegraph = view.boss?.telegraph;
    const bossEnemy = view.enemies.find((e) => e.boss !== null);
    if (!telegraph || !bossEnemy || !view.boss) return;
    const { ctx } = this;
    const ui = Math.max(0.85, Math.min(1.25, this.height / 320));
    const t = view.time;
    const p = clamp01(telegraph.progress);
    const win = telegraph.inWindow;

    // Fixed Gold Counter Zone circle around the hero.
    const zoneX = heroX;
    const zoneY = groundY - 54 * rigScale;
    const zoneR = BOSS_COUNTER_ZONE_RADIUS * laneScale;
    ctx.save();
    const glow = ctx.createRadialGradient(zoneX, zoneY, zoneR * 0.2, zoneX, zoneY, zoneR * 1.4);
    glow.addColorStop(0, win ? 'rgba(255, 209, 102, 0.3)' : 'rgba(255, 209, 102, 0.1)');
    glow.addColorStop(1, 'rgba(255, 209, 102, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(zoneX, zoneY, zoneR * 1.4, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#FFD166';
    ctx.lineWidth = win ? 3.4 : 2;
    ctx.globalAlpha = win ? 0.95 + 0.05 * Math.sin(t * 30) : 0.6;
    ctx.beginPath();
    ctx.arc(zoneX, zoneY, zoneR, 0, TAU);
    ctx.stroke();
    ctx.globalAlpha = win ? 0.7 : 0.32;
    ctx.lineWidth = 1.2;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.arc(zoneX, zoneY, zoneR + 5 * laneScale, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;

    // Shrinking target ring converging onto the Gold Counter Zone.
    const eased = Math.pow(1 - p, 1.7);
    const ringR = zoneR * (1 + 1.45 * eased);
    const ringColor = win ? '#FFE9A8' : p > 0.45 ? '#FDBA74' : '#f87171';
    ctx.strokeStyle = ringColor;
    ctx.lineWidth = win ? 3.6 : 2.8;
    ctx.globalAlpha = 0.95;
    ctx.beginPath();
    ctx.arc(zoneX, zoneY, ringR, 0, TAU);
    ctx.stroke();
    ctx.globalAlpha = 1;

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    if (win) {
      // Window open: bright gold halo + pulsing TAP! prompt.
      ctx.globalAlpha = 0.4;
      ctx.lineWidth = 7;
      ctx.strokeStyle = '#FFD166';
      ctx.beginPath();
      ctx.arc(zoneX, zoneY, ringR, 0, TAU);
      ctx.stroke();
      ctx.globalAlpha = 0.7 + 0.3 * Math.sin(t * 26);
      ctx.font = `900 ${Math.round(17 * ui)}px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif`;
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(4, 7, 15, 0.85)';
      ctx.strokeText('TAP!', zoneX, zoneY - zoneR - 18 * ui);
      ctx.fillStyle = '#FFD166';
      ctx.fillText('TAP!', zoneX, zoneY - zoneR - 18 * ui);
      ctx.globalAlpha = 1;
    } else if (p > 0.45) {
      ctx.font = `800 ${Math.round(9 * ui)}px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif`;
      ctx.fillStyle = 'rgba(253, 186, 116, 0.9)';
      ctx.fillText('GET READY', zoneX, zoneY - zoneR - 18 * ui);
    }
    if (telegraph.earlyTapped) {
      ctx.font = `800 ${Math.round(8.5 * ui)}px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif`;
      ctx.fillStyle = '#fbbf24';
      ctx.fillText('EARLY · STUN -50%', zoneX, zoneY + zoneR + 14 * ui);
    }

    // Bright warning flash `!` above the boss.
    const bossRigScale = rigScale * bossEnemy.scale;
    const bossX = heroX + bossEnemy.distance * laneScale;
    const bossTop = groundY - 105 * bossRigScale;
    const ex = Math.max(54, Math.min(this.width - 54, bossX));
    // Keep the mark below the top Boss HUD bar (y 8..64) so it is never hidden.
    const ey = Math.max(94, bossTop - 2 * ui);
    const flash = 0.55 + 0.45 * Math.sin(t * 22);
    const badgeR = 12 * ui;
    // Red glow halo behind the flashing warning badge.
    const mark = ctx.createRadialGradient(ex, ey, badgeR * 0.3, ex, ey, badgeR * 2.6);
    mark.addColorStop(0, `rgba(248, 113, 113, ${0.6 * flash})`);
    mark.addColorStop(1, 'rgba(248, 113, 113, 0)');
    ctx.fillStyle = mark;
    ctx.beginPath();
    ctx.arc(ex, ey, badgeR * 2.6, 0, TAU);
    ctx.fill();
    // Dark warning disc with a bright pulsing border.
    ctx.beginPath();
    ctx.arc(ex, ey, badgeR, 0, TAU);
    ctx.fillStyle = `rgba(40, 8, 12, ${0.86 + 0.12 * flash})`;
    ctx.fill();
    ctx.strokeStyle = `rgba(255, ${Math.round(96 + 130 * flash)}, 96, 1)`;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    // Bright `!` glyph.
    ctx.font = `900 ${Math.round(19 * ui)}px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif`;
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(4, 7, 15, 0.9)';
    ctx.strokeText('!', ex, ey + 0.5);
    ctx.fillStyle = flash > 0.5 ? '#fff3b0' : '#ff6b6b';
    ctx.fillText('!', ex, ey + 0.5);
    // Heavy attack name tag under the badge.
    ctx.font = `800 ${Math.round(8.5 * ui)}px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif`;
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(4, 7, 15, 0.85)';
    ctx.strokeText(view.boss.heavyName.toUpperCase(), ex, ey + badgeR + 10 * ui);
    ctx.fillStyle = '#fecaca';
    ctx.fillText(view.boss.heavyName.toUpperCase(), ex, ey + badgeR + 10 * ui);
    ctx.restore();
  }

  /** Prominent Stage Boss HUD across the top of the canvas: name, HP bar and 30s countdown. */
  private drawBossHud(boss: BossView, ui: number, time: number): void {
    const { ctx, width } = this;
    const arch = BOSS_BY_ID[boss.id];
    const x = 10;
    const y = 8;
    const w = width - 20;
    const h = 56;
    const low = boss.timeLeft <= 5;
    ctx.save();
    roundRect(ctx, x, y, w, h, 6);
    ctx.fillStyle = 'rgba(20, 16, 12, 0.92)';
    ctx.fill();
    ctx.strokeStyle = arch.badge;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Top row: boss name and the 30-second countdown timer.
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = `900 ${Math.round(11.5 * ui)}px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif`;
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(boss.name.toUpperCase(), x + 10, y + 14 * ui);
    const timerAlpha = low ? 0.65 + 0.35 * Math.sin(time * 12) : 1;
    ctx.textAlign = 'right';
    ctx.fillStyle = low ? `rgba(248, 113, 113, ${timerAlpha})` : '#fde68a';
    ctx.fillText(`TIME ${boss.timeLeft.toFixed(1)}s`, x + w - 10, y + 14 * ui);

    // Boss Health Bar.
    const bx = x + 10;
    const bw = w - 20;
    const by = y + 23 * ui;
    const bh = 11 * ui;
    const ratio = Math.max(0, Math.min(1, boss.hp.div(boss.hpMax).toNumber()));
    roundRect(ctx, bx, by, bw, bh, bh / 2);
    ctx.fillStyle = 'rgba(3, 6, 14, 0.9)';
    ctx.fill();
    if (ratio > 0) {
      const grad = ctx.createLinearGradient(bx, 0, bx + bw, 0);
      grad.addColorStop(0, arch.badge);
      grad.addColorStop(1, arch.accent);
      roundRect(ctx, bx + 1, by + 1, Math.max(2, (bw - 2) * ratio), bh - 2, (bh - 2) / 2);
      ctx.fillStyle = grad;
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(4, 7, 15, 0.55)';
    ctx.lineWidth = 1;
    for (const q of [0.25, 0.5, 0.75]) {
      ctx.beginPath();
      ctx.moveTo(bx + bw * q, by + 1);
      ctx.lineTo(bx + bw * q, by + bh - 1);
      ctx.stroke();
    }
    roundRect(ctx, bx, by, bw, bh, bh / 2);
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Thin 30-second countdown bar under the health bar.
    const ty = by + bh + 4 * ui;
    const th = 3 * ui;
    roundRect(ctx, bx, ty, bw, th, th / 2);
    ctx.fillStyle = 'rgba(3, 6, 14, 0.85)';
    ctx.fill();
    const tRatio = Math.max(0, Math.min(1, boss.timeLeft / Math.max(0.01, boss.timeTotal)));
    if (tRatio > 0) {
      roundRect(ctx, bx, ty, Math.max(2, bw * tRatio), th, th / 2);
      ctx.fillStyle = low ? '#f87171' : '#facc15';
      ctx.fill();
    }

    // Status line: telegraph callout, aura warning or hero stun.
    let status = '';
    let statusColor = '#fecaca';
    if (boss.telegraph) {
      status = boss.telegraph.earlyTapped
        ? `${boss.heavyName.toUpperCase()} · EARLY TAP · STUN -50%`
        : `${boss.heavyName.toUpperCase()} · TAP IN THE GOLD RING`;
      statusColor = boss.telegraph.inWindow ? '#FFD166' : '#fca5a5';
    } else if (boss.auraActive) {
      status = 'CHI REFLECTION AURA · COUNTER TO SHATTER';
      statusColor = '#f87171';
    } else if (boss.heroStunned) {
      status = 'STUNNED';
      statusColor = '#fca5a5';
    }
    if (status) {
      ctx.textAlign = 'center';
      ctx.font = `800 ${Math.round(8.5 * ui)}px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif`;
      ctx.fillStyle = statusColor;
      ctx.fillText(status, x + w / 2, y + 47 * ui);
    }
    ctx.restore();
  }

  private drawExecuteSlash(view: GameView, groundY: number): void {
    const { ctx, width, height } = this;
    const total = Math.max(0.01, view.executeDuration);
    const k = clamp01(1 - view.executeFlash / total);
    const alpha = Math.sin(clamp01(k * 1.08) * Math.PI);
    if (alpha <= 0.01) return;
    const grow = Math.min(1, k * 4);
    const half = width * 0.58 * grow;
    const cx = width * 0.5;
    const cy = groundY - height * 0.27;
    const tilt = -height * 0.03;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    const layers: Array<[number, string]> = [
      [15, 'rgba(125, 211, 252, 0.32)'],
      [7, 'rgba(186, 230, 253, 0.72)'],
      [2.4, '#ffffff'],
    ];
    for (const [lw, col] of layers) {
      const grad = ctx.createLinearGradient(cx - half, 0, cx + half, 0);
      grad.addColorStop(0, 'rgba(255, 255, 255, 0)');
      grad.addColorStop(0.1, col);
      grad.addColorStop(0.9, col);
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.strokeStyle = grad;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.moveTo(cx - half, cy - tilt);
      ctx.lineTo(cx + half, cy + tilt);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawParticles(view: GameView, heroX: number, groundY: number, scale: number): void {
    const { ctx } = this;
    const ui = Math.max(0.85, Math.min(1.25, this.height / 320));
    for (const p of view.particles) {
      const alpha = clamp01(p.life / p.maxLife);
      if (alpha <= 0) continue;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(heroX + p.x * scale, groundY + p.y * scale, p.size * ui, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  private drawOverlay(view: GameView): void {
    const { ctx, width, height } = this;
    const ui = Math.max(0.85, Math.min(1.25, height / 320));

    const serif = '"Palatino Linotype", "Book Antiqua", Palatino, Georgia, "Songti SC", serif';
    // Traditional ink-wood nameplate plaque with gold corner brackets.
    const drawPlaque = (bx: number, by: number, bw: number, bh: number, accent: string): void => {
      roundRect(ctx, bx, by, bw, bh, 4);
      const plate = ctx.createLinearGradient(0, by, 0, by + bh);
      plate.addColorStop(0, 'rgba(52, 41, 30, 0.95)');
      plate.addColorStop(0.55, 'rgba(34, 27, 21, 0.95)');
      plate.addColorStop(1, 'rgba(21, 17, 14, 0.96)');
      ctx.fillStyle = plate;
      ctx.fill();
      ctx.strokeStyle = 'rgba(212, 175, 55, 0.4)';
      ctx.lineWidth = 1;
      ctx.stroke();
      roundRect(ctx, bx + 2.5, by + 2.5, bw - 5, bh - 5, 2);
      ctx.strokeStyle = 'rgba(212, 175, 55, 0.14)';
      ctx.lineWidth = 1;
      ctx.stroke();
      // Corner notch / bracket accents.
      const bl = Math.min(6, bh * 0.28);
      ctx.strokeStyle = hexAlpha(accent, 0.85);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(bx + 2, by + 2 + bl);
      ctx.lineTo(bx + 2, by + 2);
      ctx.lineTo(bx + 2 + bl, by + 2);
      ctx.moveTo(bx + bw - 2 - bl, by + 2);
      ctx.lineTo(bx + bw - 2, by + 2);
      ctx.lineTo(bx + bw - 2, by + 2 + bl);
      ctx.moveTo(bx + 2, by + bh - 2 - bl);
      ctx.lineTo(bx + 2, by + bh - 2);
      ctx.lineTo(bx + 2 + bl, by + bh - 2);
      ctx.moveTo(bx + bw - 2 - bl, by + bh - 2);
      ctx.lineTo(bx + bw - 2, by + bh - 2);
      ctx.lineTo(bx + bw - 2, by + bh - 2 - bl);
      ctx.stroke();
    };

    if (view.boss) {
      // Stage Boss HUD replaces the phase plaque while a boss is on the lane.
      this.drawBossHud(view.boss, ui, view.time);
    } else {
      const labels = { RUNNING: 'RUNNING', COMBAT: 'COMBAT', DYING: 'K.O.' } as const;
      const dots = { RUNNING: '#46A87D', COMBAT: '#C83E2B', DYING: '#E2B04A' } as const;
      const text = labels[view.phase];
      ctx.font = `800 ${Math.round(10.5 * ui)}px ${serif}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const textWidth = ctx.measureText(text).width;
      const pillW = textWidth + 34 * ui;
      const pillH = 25 * ui;
      const px = 12;
      const py = 12;
      drawPlaque(px, py, pillW, pillH, dots[view.phase]);
      ctx.fillStyle = dots[view.phase];
      ctx.beginPath();
      ctx.arc(px + 13 * ui, py + pillH / 2, 3.2 * ui, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#f2e3c5';
      ctx.fillText(text, px + 22 * ui, py + pillH / 2 + 0.5);
    }

    // Zone / stance status plaques under the phase plaque (under the Boss HUD while a boss is active).
    const zoneTint = mixHex(view.zone.tintFrom, view.zone.tint, view.zone.blend);
    let chipY = view.boss ? 72 * ui : 45 * ui;
    const chipX = 12;
    const drawChip = (text: string, color: string): void => {
      ctx.font = `800 ${Math.round(8.2 * ui)}px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const w = ctx.measureText(text).width + 27 * ui;
      const h = 19 * ui;
      drawPlaque(chipX, chipY, w, h, color);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(chipX + 10 * ui, chipY + h / 2, 2.6 * ui, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#f2e3c5';
      ctx.fillText(text, chipX + 16 * ui, chipY + h / 2 + 0.5);
      chipY += h + 4 * ui;
    };
    drawChip(`ZONE · ${view.zone.name.toUpperCase()}`, zoneTint);
    if (view.advantage) drawChip('ADVANTAGE · +50% DMG · +50% XP', '#ffe066');
    if (view.hero.freshStance > 0) {
      drawChip(`FRESH STANCE · +25% SPD · ${Math.max(0, view.hero.freshStance).toFixed(1)}s`, '#5eead4');
    }
    if (view.adaptation.adapted) {
      drawChip(`ADAPTED · -20% DMG · STREAK ${view.adaptation.streak}`, '#fb7185');
    }

    if (view.phase === 'COMBAT') {
      const alpha = 0.5 + 0.28 * Math.sin(view.time * 6);
      ctx.globalAlpha = alpha;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `800 ${Math.round(10.5 * ui)}px ${serif}`;
      ctx.fillStyle = '#ecdcc0';
      // Sits just above the Quick-Swap dock at the bottom edge of the viewport.
      ctx.fillText('TAP TO STRIKE', width / 2, height - 40);
      ctx.globalAlpha = 1;
    }

    const banner = view.banner;
    if (banner) {
      const fadeIn = Math.min(1, banner.time / 0.22);
      const fadeOut = clamp01((banner.duration - banner.time) / 0.45);
      const alpha = Math.min(fadeIn, fadeOut);
      if (alpha > 0) {
        let size = Math.round(Math.max(24, Math.min(36, height * 0.09)));
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        ctx.font = `900 ${size}px ${serif}`;
        // Shrink long banners (Zone Shift / Boss Escaped) so they always fit the lane width.
        let measure = ctx.measureText(banner.text).width;
        if (measure > width - 24) {
          size = Math.max(14, Math.floor((size * (width - 24)) / measure));
          ctx.font = `900 ${size}px ${serif}`;
          measure = ctx.measureText(banner.text).width;
        }
        const bannerY = height * 0.27;
        ctx.lineWidth = 6;
        ctx.strokeStyle = 'rgba(10, 7, 5, 0.86)';
        ctx.strokeText(banner.text, width / 2, bannerY);
        ctx.fillStyle = '#f4e2bf';
        ctx.shadowColor = 'rgba(226, 176, 74, 0.35)';
        ctx.shadowBlur = 10;
        ctx.fillText(banner.text, width / 2, bannerY);
        ctx.shadowBlur = 0;
        // Cinnabar-and-gold brush rule under the banner title.
        const ruleW = Math.max(40, Math.min(width * 0.5, measure * 0.72));
        const ruleY = bannerY + size * 0.62;
        const rule = ctx.createLinearGradient(width / 2 - ruleW / 2, 0, width / 2 + ruleW / 2, 0);
        rule.addColorStop(0, 'rgba(200, 62, 43, 0)');
        rule.addColorStop(0.2, '#C83E2B');
        rule.addColorStop(0.8, '#E2B04A');
        rule.addColorStop(1, 'rgba(226, 176, 74, 0)');
        ctx.fillStyle = rule;
        ctx.fillRect(width / 2 - ruleW / 2, ruleY, ruleW, 2);
        ctx.restore();
      }
    }
  }
}
