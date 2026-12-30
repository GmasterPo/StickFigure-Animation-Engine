/**
 * Martial arts styles as data.
 *
 * Angle convention (from the spec): 0 degrees points straight down, +90 points
 * forward (+X), +180 points straight up. Every arm/leg pair of numbers is
 * (upper segment angle, lower segment angle) as absolute angles in that
 * convention. `torsoLean` is degrees of forward lean from vertical.
 * `hipX`/`hipY`/`spin`/`footFront`/`footBack` are small rig extras.
 */

export const POSE_KEYS = [
  'hipX',
  'hipY',
  'spin',
  'torsoLean',
  'head',
  'armFront',
  'elbowFront',
  'armBack',
  'elbowBack',
  'legFront',
  'kneeFront',
  'footFront',
  'legBack',
  'kneeBack',
  'footBack',
] as const;

export type PoseKey = (typeof POSE_KEYS)[number];
export type JointPose = Record<PoseKey, number>;
export type PoseInput = Partial<JointPose>;

export const NEUTRAL_POSE: JointPose = {
  hipX: 0,
  hipY: 0,
  spin: 0,
  torsoLean: 0,
  head: 0,
  armFront: 0,
  elbowFront: 0,
  armBack: 0,
  elbowBack: 0,
  legFront: 0,
  kneeFront: 0,
  footFront: 0,
  legBack: 0,
  kneeBack: 0,
  footBack: 0,
};

/** Build a full pose from partial overrides. */
export function pose(overrides: PoseInput = {}): JointPose {
  return { ...NEUTRAL_POSE, ...overrides };
}

export type EaseName = 'smooth' | 'linear' | 'out' | 'in';

export interface Keyframe {
  /** Normalized time 0..1. */
  t: number;
  pose: PoseInput;
  /** Easing used for the segment that ARRIVES at this keyframe. */
  ease?: EaseName;
}

export type TrailKind =
  | 'jab-streaks'
  | 'crescent-arc'
  | 'cross-streaks'
  | 'hook-arc'
  | 'uppercut-arc'
  | 'side-arc'
  | 'axe-arc'
  | 'knee-arc'
  | 'slash-marks'
  | 'fist-afterimages'
  | 'shockwave'
  // Exotic style trails.
  | 'rope-fist'
  | 'nerve-sparks'
  | 'seismic-rings'
  | 'whip-arc'
  | 'scissor-arcs'
  | 'hammer-strikes';
export type StrikeSpecial =
  | 'lead-hook'
  | 'tornado-kick'
  | 'flying-knee'
  | 'chain-punch'
  | 'headbutt-stun'
  | 'seismic-stomp';

export interface TrailStyleDef {
  color: string;
  kind: TrailKind;
}

export interface StrikeDef {
  id: string;
  name: string;
  windupMs: number;
  impactMs: number;
  recoveryMs: number;
  /** Total strike duration in seconds: (windup + impact + recovery) / 1000. */
  duration: number;
  /** Normalized progress where WINDUP ends and IMPACT begins. */
  windupEnd: number;
  /** Normalized progress where IMPACT ends and RECOVERY begins. */
  impactEnd: number;
  /** Normalized progress where the blow lands. */
  hitAt: number;
  heavy: boolean;
  damageMult: number;
  trailColor: string;
  trailKind: TrailKind;
  special?: StrikeSpecial;
  /**
   * Signature body attack (kicks, headbutts, throws, stomp): when a weapon is
   * equipped, keep this strike's torso, head, hip, spin and leg keyframes and
   * use the weapon keyframes for the arms only.
   */
  signatureBody?: boolean;
  keyframes: Keyframe[];
}

export interface StylePerkTexts {
  yellow: string;
  green: string;
  black: string;
}

export type StyleId =
  | 'boxing'
  | 'taekwondo'
  | 'muaythai'
  | 'wingchun'
  | 'karate'
  | 'judo'
  | 'kickboxing'
  | 'lethwei'
  | 'jeetkunedo'
  | 'dambe'
  | 'kalaripayattu'
  | 'bajiquan'
  | 'savate'
  | 'ditangquan'
  | 'panantukan';
export type StyleEmblem = 'glove' | 'kick' | 'elbow' | 'palm' | 'hybrid';

/** Combat mechanics a style can use. Base styles have one; hybrids combine two. */
export interface StyleAbilities {
  /** Boxing: +8% Attack Speed per consecutive hit on the same target. */
  comboRamp?: boolean;
  /** Taekwondo: 25px knockback plus 60% splash to enemies within 40px behind. */
  knockbackCleave?: boolean;
  /** Muay Thai: 3s bleed at 20% of hit damage per second. */
  bleed?: boolean;
  /** Lethwei: every 5th consecutive hit stuns the target. */
  fifthHitStun?: boolean;
  /** Wing Chun: parry chance negates a hit and fires a Chain Punch counter. */
  parry?: boolean;
  // ---- Exotic style mechanics ----
  /** Dambe: every hit launches the target backward. */
  launch?: { distance: number };
  /** Kalaripayattu: crits can paralyze the target and mark it to take more damage. */
  nerveStrike?: { paralyzeChance: number; paralyzeSeconds: number; vulnBonus: number; vulnSeconds: number };
  /** Bajiquan: every Nth strike triggers an AoE seismic stomp. */
  seismicStomp?: { every: number; stunSeconds: number };
  /** Savate: bonus damage fraction against fast or rushing enemies. */
  savateBonus?: { bonus: number };
  /** Ditangquan: evades heavy enemy strikes while striking; guaranteed crits on knocked/slowed targets. */
  tumbleEvade?: boolean;
  /** Panantukan: each hit weakens enemy Attack Speed and damage. */
  weaken?: { perStack: number; maxStacks: number; seconds: number };
}

export interface MartialStyle {
  id: StyleId;
  name: string;
  tagline: string;
  emblem: StyleEmblem;
  /** Hybrid styles are unlocked with Chi Tokens after both parent styles reached Black Belt. */
  hybrid?: boolean;
  /** Exotic styles are premium styles behind the monetization paywall (src/data/monetization.ts). */
  exotic?: boolean;
  /** Parent styles that must have reached Black Belt (Lv. 200) at least once. */
  requires?: [StyleId, StyleId];
  /** Chi Tokens needed to unlock a hybrid style permanently. */
  chiUnlockCost?: number;
  /** Combat mechanics wired up in the engine. */
  abilities: StyleAbilities;
  /** Colours for the combat lane trail. Hybrids alternate between two trails. */
  hybridTrails?: TrailStyleDef[];
  /** Gold needed to unlock; 0 means owned from the start. */
  unlockCost: number;
  /** Stage milestone that unlocks the style for free; Infinity means none. */
  unlockWave: number;
  /** Strike distance from the hero hip to the enemy hip, in world px (spec). */
  reach: number;
  /** Base seconds between automatic attacks (spec interval). */
  baseInterval: number;
  trailColor: string;
  trailKind: TrailKind;
  trailLabel: string;
  attackDamageMult: number;
  /** Fraction of enemy shield/armor that is ignored (Muay Thai = 0.6). */
  armorPierce: number;
  /** Wing Chun only: parry chances. */
  parry?: { base: number; black: number };
  accent: string;
  passiveName: string;
  passiveText: string;
  perks: StylePerkTexts;
  idle: JointPose;
  /** Regular auto-attack cycle. */
  strikes: StrikeDef[];
  specials: {
    hook?: StrikeDef;
    tornado?: StrikeDef;
    flyingKnee?: StrikeDef;
    headbutt?: StrikeDef;
    /** Bajiquan: the AoE seismic stomp used every 3rd strike. */
    stomp?: StrikeDef;
    counter: StrikeDef;
  };
}

interface StrikeInput {
  id: string;
  name: string;
  windupMs: number;
  impactMs: number;
  recoveryMs: number;
  heavy?: boolean;
  damageMult: number;
  trailColor: string;
  trailKind: TrailKind;
  special?: StrikeSpecial;
  signatureBody?: boolean;
  windup: PoseInput;
  impact: PoseInput;
  recovery?: PoseInput;
}

/**
 * Build a strike with three fixed phases: 20% anticipation/chamber, 30% fast
 * extension with the hit frame at peak extension, and 50% snap recovery.
 */
export function makeStrike(input: StrikeInput): StrikeDef {
  const totalMs = input.windupMs + input.impactMs + input.recoveryMs;
  const windupEnd = 0.2;
  const impactEnd = 0.5;
  return {
    id: input.id,
    name: input.name,
    windupMs: totalMs * 0.2,
    impactMs: totalMs * 0.3,
    recoveryMs: totalMs * 0.5,
    duration: totalMs / 1000,
    windupEnd,
    impactEnd,
    hitAt: impactEnd,
    heavy: input.heavy ?? false,
    damageMult: input.damageMult,
    trailColor: input.trailColor,
    trailKind: input.trailKind,
    special: input.special,
    signatureBody: input.signatureBody,
    keyframes: [
      { t: 0, pose: {} },
      { t: windupEnd, pose: input.windup, ease: 'smooth' },
      { t: impactEnd, pose: input.impact, ease: 'out' },
      { t: 1, pose: input.recovery ?? {}, ease: 'out' },
    ],
  };
}

// ------------------------------------------------------------------ Boxing

const BOXING_IDLE = pose({
  torsoLean: 12,
  armFront: 45,
  elbowFront: 145,
  armBack: 35,
  elbowBack: 155,
  legFront: 25,
  kneeFront: 15,
  legBack: -20,
  kneeBack: 20,
});
// Four-punch chain: Jab -> Cross -> Lead Hook -> Rear Uppercut. Legs are solved
// from foot targets so every punch starts and snaps back to the tight guard.
const JAB_WINDUP = pose({ hipX: -0.3, hipY: 0, spin: 0, torsoLean: 8, head: 1, armFront: 62, elbowFront: -145, armBack: 68, elbowBack: -150, legFront: 30.7, kneeFront: -12.4, footFront: 12.4, legBack: 21.2, kneeBack: -36.4, footBack: 22.4 });
const JAB_IMPACT = pose({ hipX: 1.5, hipY: 0, spin: 0, torsoLean: 13, head: 0, armFront: 107, elbowFront: 107, armBack: 68, elbowBack: -150, legFront: 32.3, kneeFront: -13.3, footFront: 13.3, legBack: 19.7, kneeBack: -40.6, footBack: 23.6 });
const CROSS_WINDUP = pose({ hipX: -1.2, hipY: 0, spin: 0, torsoLean: 6, head: 1, armFront: 66, elbowFront: -146, armBack: 66, elbowBack: -152, legFront: 33.6, kneeFront: -12.5, footFront: 12.5, legBack: 24.3, kneeBack: -37, footBack: 23 });
const CROSS_IMPACT = pose({ hipX: 3, hipY: 0, spin: 0, torsoLean: 24, head: -1, armFront: 64, elbowFront: -146, armBack: 98, elbowBack: 98, legFront: 30.1, kneeFront: -20.8, footFront: 20.8, legBack: 23.2, kneeBack: -48.4, footBack: 16.4 });
const HOOK_WINDUP = pose({ hipX: -1.2, hipY: 0, spin: 0, torsoLean: 5, head: 1, armFront: 58, elbowFront: -155, armBack: 68, elbowBack: -150, legFront: 36.7, kneeFront: -15.2, footFront: 9.2, legBack: 24.3, kneeBack: -37, footBack: 23 });
const HOOK_IMPACT = pose({ hipX: 1.8, hipY: 0, spin: 0, torsoLean: 17, head: 0, armFront: 80, elbowFront: 170, armBack: 68, elbowBack: -150, legFront: 41.4, kneeFront: -25.2, footFront: 3.2, legBack: 18.6, kneeBack: -40.3, footBack: 26.3 });
const UPPERCUT_WINDUP = pose({ hipX: -1, hipY: 0, spin: 0, torsoLean: 20, head: 2, armFront: 66, elbowFront: -146, armBack: 35, elbowBack: 15, legFront: 44.8, kneeFront: -22.1, footFront: 22.1, legBack: 31.8, kneeBack: -46.6, footBack: 32.6 });
const UPPERCUT_IMPACT = pose({ hipX: 1.5, hipY: 0, spin: 0, torsoLean: 12, head: -1, armFront: 66, elbowFront: -146, armBack: 65, elbowBack: 155, legFront: 30.4, kneeFront: -17, footFront: 17, legBack: 23.1, kneeBack: -45, footBack: 17 });
const BOXING_TRAIL = { trailColor: '#FFD166', trailKind: 'jab-streaks' as const };
const BOXING_CROSS_TRAIL = { trailColor: '#FFD166', trailKind: 'cross-streaks' as const };
const BOXING_HOOK_TRAIL = { trailColor: '#FFD166', trailKind: 'hook-arc' as const };
const BOXING_UPPERCUT_TRAIL = { trailColor: '#FFD166', trailKind: 'uppercut-arc' as const };

const BOXING_JAB = makeStrike({
  id: 'jab',
  name: 'Jab',
  windupMs: 60,
  impactMs: 90,
  recoveryMs: 120,
  damageMult: 1,
  ...BOXING_TRAIL,
  windup: JAB_WINDUP,
  impact: JAB_IMPACT,
});

const BOXING_CROSS = makeStrike({
  id: 'cross',
  name: 'Cross',
  windupMs: 60,
  impactMs: 95,
  recoveryMs: 125,
  damageMult: 1.25,
  ...BOXING_CROSS_TRAIL,
  windup: CROSS_WINDUP,
  impact: CROSS_IMPACT,
});

const BOXING_LEAD_HOOK = makeStrike({
  id: 'lead-hook',
  name: 'Lead Hook',
  windupMs: 65,
  impactMs: 100,
  recoveryMs: 135,
  heavy: true,
  damageMult: 1.6,
  ...BOXING_HOOK_TRAIL,
  windup: HOOK_WINDUP,
  impact: HOOK_IMPACT,
});

/** Yellow belt / Brass Knuckles empowered Lead Hook (2.5x damage + micro-stun). */
const BOXING_HOOK = makeStrike({
  id: 'lead-hook',
  name: 'Lead Hook',
  windupMs: 65,
  impactMs: 100,
  recoveryMs: 135,
  heavy: true,
  damageMult: 2.5,
  special: 'lead-hook',
  ...BOXING_HOOK_TRAIL,
  windup: HOOK_WINDUP,
  impact: HOOK_IMPACT,
});

const BOXING_REAR_UPPERCUT = makeStrike({
  id: 'rear-uppercut',
  name: 'Rear Uppercut',
  windupMs: 85,
  impactMs: 105,
  recoveryMs: 165,
  heavy: true,
  damageMult: 1.7,
  ...BOXING_UPPERCUT_TRAIL,
  windup: UPPERCUT_WINDUP,
  impact: UPPERCUT_IMPACT,
});

// --------------------------------------------------------------- Taekwondo

const TKD_IDLE = pose({
  torsoLean: 5,
  armFront: 30,
  elbowFront: 120,
  armBack: 20,
  elbowBack: 130,
  legFront: 30,
  kneeFront: 10,
  legBack: -25,
  kneeBack: 15,
});
// Three-kick chain: Lead Roundhouse -> Side Kick -> Axe Kick. Each kick starts
// from a knee chamber, pivots the planted support foot and leans the torso back.
const ROUNDHOUSE_CHAMBER = pose({ hipX: -1.5, hipY: 0, spin: 0, torsoLean: -14, head: 0, armFront: 52, elbowFront: 148, armBack: 52, elbowBack: -168, legFront: 131.4, kneeFront: -16.9, footFront: -38.1, legBack: 24.6, kneeBack: -49.6, footBack: 21.6 });
const ROUNDHOUSE_IMPACT = pose({ hipX: 0.8, hipY: 0, spin: 0, torsoLean: -24, head: -4, armFront: 46, elbowFront: 150, armBack: 55, elbowBack: -162, legFront: 126.1, kneeFront: 149.9, footFront: -99.9, legBack: 18.5, kneeBack: -50.1, footBack: 16.1 });
const SIDE_CHAMBER = pose({ hipX: -1.2, hipY: 0, spin: 0, torsoLean: -10, head: 0, armFront: 50, elbowFront: 152, armBack: 52, elbowBack: -168, legFront: 109.5, kneeFront: -42.8, footFront: -2.2, legBack: 23.9, kneeBack: -49.8, footBack: 19.8 });
const SIDE_IMPACT = pose({ hipX: 1, hipY: 0, spin: 0, torsoLean: -26, head: -4, armFront: 46, elbowFront: 156, armBack: 55, elbowBack: -158, legFront: 102.4, kneeFront: 124.6, footFront: -124.6, legBack: 19.3, kneeBack: -52.2, footBack: 14.2 });
const AXE_CHAMBER = pose({ hipX: -1, hipY: 0, spin: 0, torsoLean: -12, head: 0, armFront: 54, elbowFront: 150, armBack: 50, elbowBack: -170, legFront: 125.1, kneeFront: -37.5, footFront: -17.5, legBack: 22.5, kneeBack: -48.7, footBack: 22.7 });
const AXE_IMPACT = pose({ hipX: 0.2, hipY: 0, spin: 0, torsoLean: -20, head: -2, armFront: 50, elbowFront: 150, armBack: 55, elbowBack: -162, legFront: 148.5, kneeFront: 167.1, footFront: -92.1, legBack: 19.2, kneeBack: -48.7, footBack: 18.7 });
const TKD_TRAIL = { trailColor: '#06D6A0', trailKind: 'crescent-arc' as const };
const TKD_SIDE_TRAIL = { trailColor: '#06D6A0', trailKind: 'side-arc' as const };
const TKD_AXE_TRAIL = { trailColor: '#06D6A0', trailKind: 'axe-arc' as const };

const TKD_LEAD_ROUNDHOUSE = makeStrike({
  id: 'lead-roundhouse',
  name: 'Lead Roundhouse',
  windupMs: 120,
  impactMs: 130,
  recoveryMs: 180,
  heavy: true,
  damageMult: 1.2,
  ...TKD_TRAIL,
  windup: ROUNDHOUSE_CHAMBER,
  impact: ROUNDHOUSE_IMPACT,
});

const TKD_SIDE_KICK = makeStrike({
  id: 'side-kick',
  name: 'Side Kick',
  windupMs: 130,
  impactMs: 120,
  recoveryMs: 180,
  heavy: true,
  damageMult: 1.35,
  ...TKD_SIDE_TRAIL,
  windup: SIDE_CHAMBER,
  impact: SIDE_IMPACT,
});

const TKD_AXE_KICK = makeStrike({
  id: 'axe-kick',
  name: 'Axe Kick',
  windupMs: 150,
  impactMs: 140,
  recoveryMs: 190,
  heavy: true,
  damageMult: 1.6,
  ...TKD_AXE_TRAIL,
  windup: AXE_CHAMBER,
  impact: AXE_IMPACT,
});

const TKD_TORNADO_WINDUP = pose({
  torsoLean: -8,
  armFront: 15,
  elbowFront: 135,
  armBack: 15,
  elbowBack: 135,
  legFront: 100,
  kneeFront: 40,
  footFront: -80,
  legBack: -5,
  kneeBack: 10,
});
const TKD_TORNADO_IMPACT = pose({
  torsoLean: -18,
  hipY: -4,
  spin: 360,
  armFront: -20,
  elbowFront: 90,
  armBack: -20,
  elbowBack: 90,
  legFront: 125,
  kneeFront: 125,
  footFront: -85,
  legBack: -10,
  kneeBack: 5,
});

const TKD_TORNADO = makeStrike({
  id: 'tornado-kick',
  name: 'Tornado Kick',
  windupMs: 140,
  impactMs: 200,
  recoveryMs: 180,
  heavy: true,
  damageMult: 1,
  special: 'tornado-kick',
  signatureBody: true,
  ...TKD_TRAIL,
  windup: TKD_TORNADO_WINDUP,
  impact: TKD_TORNADO_IMPACT,
  recovery: { spin: 360 },
});

// ------------------------------------------------------------ Pose authoring helper
// Strike keyframes specify feet, hands and hip height in ground space (ground
// = y 0, forward = +X, negative y = up). Two-bone IK with the same forward
// knee/elbow poles as the rig solves the limb angles, so authored keyframes
// keep support feet planted and knees bending naturally forward.

const POSE_DEG = Math.PI / 180;
const RIG_THIGH = 22;
const RIG_SHIN = 22;
const RIG_HIP_HALF = 2.4;
const RIG_FOOT = 9;
const RIG_UPPER_ARM = 16;
const RIG_FOREARM = 16;
const RIG_TORSO = 32;
const RIG_SHOULDER_T = 0.84;
const RIG_SHOULDER_WIDTH = 4.4;
const LEG_POLE = { x: 1, y: -0.2 };
const ARM_POLE = { x: 0, y: 1 };

export type FootTarget = [x: number, y: number, pitch: number];
export type HandTarget = [x: number, y: number];

function dirVec(deg: number): { x: number; y: number } {
  const r = deg * POSE_DEG;
  return { x: Math.sin(r), y: Math.cos(r) };
}

function addVec(a: { x: number; y: number }, b: { x: number; y: number }): { x: number; y: number } {
  return { x: a.x + b.x, y: a.y + b.y };
}

function angleOfVec(v: { x: number; y: number }): number {
  return Math.atan2(v.x, v.y) / POSE_DEG;
}

function solveBone(
  root: { x: number; y: number },
  target: { x: number; y: number },
  upper: number,
  lower: number,
  pole: { x: number; y: number },
): { mid: { x: number; y: number }; end: { x: number; y: number } } {
  const dx = target.x - root.x;
  const dy = target.y - root.y;
  const raw = Math.hypot(dx, dy);
  const minReach = Math.abs(upper - lower) + 0.5;
  const maxReach = upper + lower - 0.05;
  const dist = Math.min(maxReach, Math.max(minReach, raw));
  const ux = raw > 1e-6 ? dx / raw : 0;
  const uy = raw > 1e-6 ? dy / raw : 1;
  const along = (upper * upper - lower * lower + dist * dist) / (2 * dist);
  const height = Math.sqrt(Math.max(0, upper * upper - along * along));
  let px = -uy;
  let py = ux;
  if (px * pole.x + py * pole.y < 0) {
    px = -px;
    py = -py;
  }
  return {
    mid: { x: root.x + ux * along + px * height, y: root.y + uy * along + py * height },
    end: { x: root.x + ux * dist, y: root.y + uy * dist },
  };
}

/** A grounded foot target: the lowest point (toe for a raised heel) sits on y = 0. */
export function plantedFoot(x: number, pitch = 0): FootTarget {
  return [x, RIG_FOOT * Math.sin(Math.min(0, pitch) * POSE_DEG), pitch];
}

export interface KeyPoseInput {
  hipX?: number;
  torsoLean: number;
  head?: number;
  /** Actual height of the hip joint above the ground plane. */
  hipHeight: number;
  footFront: FootTarget;
  footBack: FootTarget;
  handFront?: HandTarget;
  handBack?: HandTarget;
  /** Explicit absolute arm angles (upper, lower) override hand IK for elbows/headbutts. */
  armFront?: [number, number];
  armBack?: [number, number];
}

export function keyPose(k: KeyPoseInput): JointPose {
  const hipX = k.hipX ?? 0;
  const lean = k.torsoLean;
  const torsoA = 180 - lean;
  const torso = dirVec(torsoA);
  const fwd = dirVec(90 - lean);
  const shoulderCenter = {
    x: torso.x * RIG_TORSO * RIG_SHOULDER_T,
    y: torso.y * RIG_TORSO * RIG_SHOULDER_T,
  };
  const shoulderFront = addVec(shoulderCenter, { x: fwd.x * RIG_SHOULDER_WIDTH, y: fwd.y * RIG_SHOULDER_WIDTH });
  const shoulderBack = addVec(shoulderCenter, { x: -fwd.x * RIG_SHOULDER_WIDTH, y: -fwd.y * RIG_SHOULDER_WIDTH });

  const solveLeg = (jointX: number, target: FootTarget) => {
    const root = { x: jointX, y: 0 };
    const localTarget = { x: target[0] - hipX, y: k.hipHeight + target[1] };
    const ik = solveBone(root, localTarget, RIG_THIGH, RIG_SHIN, LEG_POLE);
    const leg = angleOfVec({ x: ik.mid.x - root.x, y: ik.mid.y - root.y });
    const knee = angleOfVec({ x: ik.end.x - ik.mid.x, y: ik.end.y - ik.mid.y });
    const ankleLocalY = ik.end.y;
    const toeLocalY = ankleLocalY - RIG_FOOT * Math.sin(target[2] * POSE_DEG);
    return { leg, knee, foot: target[2] - knee, lowest: Math.max(ankleLocalY, toeLocalY) };
  };

  const solveArm = (
    shoulder: { x: number; y: number },
    target: HandTarget | undefined,
    fallback: [number, number] | undefined,
  ): [number, number] => {
    if (target) {
      const localTarget = { x: target[0] - hipX, y: k.hipHeight + target[1] };
      const ik = solveBone(shoulder, localTarget, RIG_UPPER_ARM, RIG_FOREARM, ARM_POLE);
      return [
        angleOfVec({ x: ik.mid.x - shoulder.x, y: ik.mid.y - shoulder.y }),
        angleOfVec({ x: ik.end.x - ik.mid.x, y: ik.end.y - ik.mid.y }),
      ];
    }
    return fallback ?? [45, 150];
  };

  const [armFront, elbowFront] = solveArm(shoulderFront, k.handFront, k.armFront);
  const [armBack, elbowBack] = solveArm(shoulderBack, k.handBack, k.armBack);
  const fl = solveLeg(RIG_HIP_HALF, k.footFront);
  const bl = solveLeg(-RIG_HIP_HALF, k.footBack);
  // Place the hip at `hipHeight` above the ground while keeping every foot at
  // its authored ground-space height (airborne poses simply use negative y).
  const anchorRaw = Math.max(fl.lowest, bl.lowest);
  const hipY = anchorRaw - k.hipHeight;

  return pose({
    hipX,
    hipY,
    spin: 0,
    torsoLean: lean,
    head: k.head ?? 0,
    armFront,
    elbowFront,
    armBack,
    elbowBack,
    legFront: fl.leg,
    kneeFront: fl.knee,
    footFront: fl.foot,
    legBack: bl.leg,
    kneeBack: bl.knee,
    footBack: bl.foot,
  });
}

// --------------------------------------------------------------- Muay Thai

const MT_IDLE = keyPose({ hipX: 0, hipHeight: 41.6, torsoLean: 3, head: 1, footFront: plantedFoot(9.4, -15), footBack: plantedFoot(-9.2, -17), handFront: [17, -76.5], handBack: [10.5, -78] });
const MT_TRAIL = { trailColor: '#EF476F', trailKind: 'slash-marks' as const };
const MT_TEEP = makeStrike({
  id: 'mt-teep',
  name: 'Teep (Push Kick)',
  windupMs: 95,
  impactMs: 90,
  recoveryMs: 155,
  damageMult: 1,
  trailColor: '#EF476F',
  trailKind: 'side-arc',
  windup: keyPose({ hipX: -0.5, hipHeight: 40.8, torsoLean: -4, head: 0, footFront: [13.5, -26, -25], footBack: plantedFoot(-9.2, -17), handFront: [16, -77], handBack: [10, -78] }),
  impact: keyPose({ hipX: 2.2, hipHeight: 40.5, torsoLean: -8, head: 0, footFront: [41.5, -27, -55], footBack: plantedFoot(-9.2, -17), handFront: [12, -72], handBack: [9, -79] }),
});
const MT_SWITCH_ROUNDHOUSE = makeStrike({
  id: 'mt-switch-roundhouse',
  name: 'Switch Roundhouse',
  windupMs: 110,
  impactMs: 100,
  recoveryMs: 175,
  heavy: true,
  damageMult: 1.35,
  trailColor: '#EF476F',
  trailKind: 'crescent-arc',
  windup: keyPose({ hipX: -1.5, hipHeight: 40.2, torsoLean: -12, head: 0, footFront: plantedFoot(9.4, -12), footBack: [6, -28, -20], handFront: [17, -72], handBack: [8, -76] }),
  impact: keyPose({ hipX: 0.8, hipHeight: 40.6, torsoLean: -22, head: -2, footFront: plantedFoot(9.4, -11), footBack: [36, -53, -78], handFront: [6, -48], handBack: [11, -72] }),
});
const MT_ELBOW_SLASH = makeStrike({
  id: 'mt-elbow-slash',
  name: 'Diagonal Elbow Slash',
  windupMs: 90,
  impactMs: 85,
  recoveryMs: 155,
  heavy: true,
  damageMult: 1.3,
  ...MT_TRAIL,
  windup: keyPose({ hipX: 0.8, hipHeight: 39.8, torsoLean: 10, head: 2, footFront: plantedFoot(12, -8), footBack: plantedFoot(-6.8, -18), armFront: [140, -30], armBack: [45, 150] }),
  impact: keyPose({ hipX: 2.4, hipHeight: 39.2, torsoLean: 24, head: -2, footFront: plantedFoot(14, -6), footBack: plantedFoot(-5.4, -20), armFront: [110, 45], armBack: [55, 150] }),
});
const MT_CLINCH_KNEE = makeStrike({
  id: 'mt-clinch-knee',
  name: 'Clinch Knee Strike',
  windupMs: 95,
  impactMs: 100,
  recoveryMs: 165,
  heavy: true,
  damageMult: 1.4,
  trailColor: '#EF476F',
  trailKind: 'knee-arc',
  windup: keyPose({ hipX: 0.8, hipHeight: 40.6, torsoLean: 8, head: 1, footFront: plantedFoot(10.5, -12), footBack: plantedFoot(-7.8, -18), handFront: [35, -71], handBack: [28, -67] }),
  impact: keyPose({ hipX: 1.6, hipHeight: 40.4, torsoLean: 16, head: 0, footFront: plantedFoot(10.5, -10), footBack: [20, -24, 20], handFront: [30, -60], handBack: [24, -58] }),
});
const MT_FLYING_KNEE = makeStrike({
  id: 'flying-knee',
  name: 'Flying Knee',
  windupMs: 110,
  impactMs: 120,
  recoveryMs: 160,
  heavy: true,
  damageMult: 3,
  special: 'flying-knee',
  signatureBody: true,
  trailColor: '#EF476F',
  trailKind: 'knee-arc',
  windup: keyPose({ hipX: -0.5, hipHeight: 39.2, torsoLean: 10, head: 2, footFront: plantedFoot(9.4, -15), footBack: plantedFoot(-9.2, -17), handFront: [16, -72], handBack: [10, -74] }),
  impact: keyPose({ hipX: 1.5, hipHeight: 42, torsoLean: 8, head: 0, footFront: [-3, -14, -20], footBack: [18, -26, 10], handFront: [15, -73], handBack: [9, -75] }),
});

// ---------------------------------------------------------------- Wing Chun

const WC_IDLE = keyPose({ hipX: 0, hipHeight: 37.4, torsoLean: 0, head: 0, footFront: plantedFoot(6.8, 0), footBack: plantedFoot(-6.2, -3), handFront: [23, -65], handBack: [8.5, -68.5] });
const WC_TRAIL = { trailColor: '#118AB2', trailKind: 'fist-afterimages' as const };
const WC_CHAIN_A = makeStrike({
  id: 'chain-punch-a',
  name: 'Chain Punch',
  windupMs: 40,
  impactMs: 60,
  recoveryMs: 80,
  damageMult: 1,
  ...WC_TRAIL,
  windup: keyPose({ hipX: -0.2, hipHeight: 37.4, torsoLean: 1, head: 0, footFront: plantedFoot(6.8, 0), footBack: plantedFoot(-6.2, -3), handFront: [17, -66], handBack: [10, -68] }),
  impact: keyPose({ hipX: 0.8, hipHeight: 37.4, torsoLean: 3, head: 0, footFront: plantedFoot(7.4, 0), footBack: plantedFoot(-6.2, -3), handFront: [36, -66], handBack: [9, -68.5] }),
});
const WC_CHAIN_B = makeStrike({
  id: 'chain-punch-b',
  name: 'Chain Punch',
  windupMs: 40,
  impactMs: 60,
  recoveryMs: 80,
  damageMult: 1,
  ...WC_TRAIL,
  windup: keyPose({ hipX: 0.2, hipHeight: 37.4, torsoLean: 1, head: 0, footFront: plantedFoot(7.4, 0), footBack: plantedFoot(-6.2, -3), handFront: [12, -66], handBack: [10, -68] }),
  impact: keyPose({ hipX: 1.5, hipHeight: 37.4, torsoLean: 4, head: 0, footFront: plantedFoot(8, 0), footBack: plantedFoot(-5.8, -4), handFront: [12, -66], handBack: [30.5, -67] }),
});
const WC_PAK_SAO_PALM = makeStrike({
  id: 'wc-pak-sao-palm',
  name: 'Pak Sao + Palm Strike',
  windupMs: 55,
  impactMs: 75,
  recoveryMs: 110,
  damageMult: 1.25,
  ...WC_TRAIL,
  windup: keyPose({ hipX: 0, hipHeight: 37.4, torsoLean: 2, head: 0, footFront: plantedFoot(6.8, 0), footBack: plantedFoot(-6.2, -3), handFront: [24, -66], handBack: [8, -60] }),
  impact: keyPose({ hipX: 1.4, hipHeight: 37.2, torsoLean: 8, head: 0, footFront: plantedFoot(8.4, 0), footBack: plantedFoot(-5.8, -4), handFront: [29, -60], handBack: [31.5, -68] }),
});
const WC_LOW_SIDE_KICK = makeStrike({
  id: 'wc-low-side-kick',
  name: 'Low Side Kick',
  windupMs: 80,
  impactMs: 75,
  recoveryMs: 140,
  damageMult: 1.3,
  trailColor: '#118AB2',
  trailKind: 'side-arc',
  windup: keyPose({ hipX: -0.6, hipHeight: 37.2, torsoLean: 0, head: 0, footFront: [7, -17, -10], footBack: plantedFoot(-6.8, -6), handFront: [22, -65], handBack: [9, -68.5] }),
  impact: keyPose({ hipX: 0.4, hipHeight: 37.2, torsoLean: -2, head: 0, footFront: [33, -14, -78], footBack: plantedFoot(-6.8, -6), handFront: [20, -65], handBack: [8, -68.5] }),
});
const WC_COUNTER = makeStrike({
  id: 'counter-punch',
  name: 'Chain Punch Counter',
  windupMs: 40,
  impactMs: 60,
  recoveryMs: 80,
  damageMult: 1.5,
  special: 'chain-punch',
  ...WC_TRAIL,
  windup: keyPose({ hipX: -0.2, hipHeight: 37.4, torsoLean: 1, head: 0, footFront: plantedFoot(6.8, 0), footBack: plantedFoot(-6.2, -3), handFront: [17, -66], handBack: [10, -68] }),
  impact: keyPose({ hipX: 0.8, hipHeight: 37.4, torsoLean: 3, head: 0, footFront: plantedFoot(7.4, 0), footBack: plantedFoot(-6.2, -3), handFront: [36, -66], handBack: [9, -68.5] }),
});

// ------------------------------------------------------- Hybrid styles

// Kickboxing (Boxing + Taekwondo): Dutch low kick, cross and high roundhouse.
const KB_IDLE = keyPose({ hipX: -1, hipHeight: 39.7, torsoLean: 6, head: 1, footFront: plantedFoot(12.4, -5), footBack: plantedFoot(-11, -18), handFront: [20, -70.5], handBack: [6.8, -74] });
const KB_LOW_KICK = makeStrike({
  id: 'kb-low-kick',
  name: 'Lead Low Kick',
  windupMs: 80,
  impactMs: 75,
  recoveryMs: 140,
  damageMult: 1,
  trailColor: '#06D6A0',
  trailKind: 'side-arc',
  windup: keyPose({ hipX: -1.2, hipHeight: 39.2, torsoLean: 4, head: 1, footFront: [10, -16, -15], footBack: plantedFoot(-11, -12), handFront: [19, -71], handBack: [7, -74] }),
  impact: keyPose({ hipX: 0.4, hipHeight: 39.2, torsoLean: 8, head: 0, footFront: [34, -11, -70], footBack: plantedFoot(-11, -12), handFront: [6, -58], handBack: [8, -72] }),
});
const KB_CROSS = makeStrike({
  id: 'kb-cross',
  name: 'Cross',
  windupMs: 60,
  impactMs: 90,
  recoveryMs: 120,
  damageMult: 1.15,
  trailColor: '#FFD166',
  trailKind: 'cross-streaks',
  windup: keyPose({ hipX: -1.2, hipHeight: 39.4, torsoLean: 5, head: 1, footFront: plantedFoot(12.4, -5), footBack: plantedFoot(-11, -18), handFront: [18, -71], handBack: [5, -73] }),
  impact: keyPose({ hipX: 3, hipHeight: 38.8, torsoLean: 22, head: -1, footFront: plantedFoot(12.4, -5), footBack: plantedFoot(-9.8, -22), handFront: [13, -68], handBack: [39, -67] }),
});
const KB_ROUNDHOUSE = makeStrike({
  id: 'kb-roundhouse',
  name: 'High Roundhouse',
  windupMs: 105,
  impactMs: 95,
  recoveryMs: 165,
  heavy: true,
  damageMult: 1.35,
  trailColor: '#06D6A0',
  trailKind: 'crescent-arc',
  windup: keyPose({ hipX: -1, hipHeight: 39.6, torsoLean: -8, head: 0, footFront: plantedFoot(12, -5), footBack: [10, -24, -15], handFront: [18, -70], handBack: [7, -73] }),
  impact: keyPose({ hipX: 0.8, hipHeight: 39.8, torsoLean: -24, head: -3, footFront: plantedFoot(12, -5), footBack: [35, -62, -80], handFront: [4, -50], handBack: [12, -72] }),
});

// Lethwei (Boxing + Muay Thai): bare-knuckle elbow, headbutt and overhand.
const LW_IDLE = keyPose({ hipX: -0.3, hipHeight: 39, torsoLean: 9, head: 4, footFront: plantedFoot(9.8, -8), footBack: plantedFoot(-8.4, -17), handFront: [18, -72], handBack: [9, -74.5] });
const LW_ELBOW = makeStrike({
  id: 'lw-elbow',
  name: 'Elbow Slash',
  windupMs: 90,
  impactMs: 85,
  recoveryMs: 140,
  heavy: true,
  damageMult: 1.1,
  trailColor: '#EF476F',
  trailKind: 'slash-marks',
  windup: keyPose({ hipX: 0, hipHeight: 39.2, torsoLean: 6, head: 2, footFront: plantedFoot(9.8, -8), footBack: plantedFoot(-8.4, -17), armFront: [140, -35], armBack: [45, 150] }),
  impact: keyPose({ hipX: 2.2, hipHeight: 38.6, torsoLean: 26, head: -2, footFront: plantedFoot(12, -6), footBack: plantedFoot(-7, -20), armFront: [105, 40], armBack: [55, 150] }),
});
const LW_HEADBUTT_WINDUP = keyPose({ hipX: -0.8, hipHeight: 39.2, torsoLean: 2, head: 12, footFront: plantedFoot(9.8, -8), footBack: plantedFoot(-8.4, -17), handFront: [17, -72], handBack: [9, -74] });
const LW_HEADBUTT_IMPACT = keyPose({ hipX: 2.6, hipHeight: 38.8, torsoLean: 30, head: -42, footFront: plantedFoot(12.2, -6), footBack: plantedFoot(-7.2, -20), handFront: [14, -66], handBack: [7, -68] });
const LW_HEADBUTT = makeStrike({
  id: 'lw-headbutt',
  name: 'Headbutt',
  windupMs: 100,
  impactMs: 95,
  recoveryMs: 150,
  heavy: true,
  damageMult: 1.2,
  signatureBody: true,
  trailColor: '#FFD166',
  trailKind: 'shockwave',
  windup: LW_HEADBUTT_WINDUP,
  impact: LW_HEADBUTT_IMPACT,
});
const LW_HEADBUTT_STUN = makeStrike({
  id: 'lw-headbutt-stun',
  name: 'Headbutt Stun',
  windupMs: 110,
  impactMs: 100,
  recoveryMs: 150,
  heavy: true,
  damageMult: 1,
  special: 'headbutt-stun',
  signatureBody: true,
  trailColor: '#FFD166',
  trailKind: 'shockwave',
  windup: LW_HEADBUTT_WINDUP,
  impact: LW_HEADBUTT_IMPACT,
});
const LW_OVERHAND = makeStrike({
  id: 'lw-overhand',
  name: 'Bare-Knuckle Overhand',
  windupMs: 85,
  impactMs: 90,
  recoveryMs: 140,
  heavy: true,
  damageMult: 1.25,
  trailColor: '#FFD166',
  trailKind: 'cross-streaks',
  windup: keyPose({ hipX: -0.6, hipHeight: 39.2, torsoLean: 6, head: 2, footFront: plantedFoot(9.8, -8), footBack: plantedFoot(-8.4, -17), handFront: [16, -70], handBack: [-2, -82] }),
  impact: keyPose({ hipX: 2.6, hipHeight: 38.4, torsoLean: 24, head: -2, footFront: plantedFoot(12, -6), footBack: plantedFoot(-7.4, -20), handFront: [12, -66], handBack: [40, -68] }),
});

// Jeet Kune Do (Wing Chun + Taekwondo): lead intercept, rear straight, oblique kick.
const JKD_IDLE = keyPose({ hipX: 0.4, hipHeight: 40.1, torsoLean: 4, head: 1, footFront: plantedFoot(10.6, -5), footBack: plantedFoot(-8.2, -13), handFront: [23.5, -66], handBack: [7, -70.5] });
const JKD_JAB = makeStrike({
  id: 'jkd-jab',
  name: 'Intercepting Fist',
  windupMs: 40,
  impactMs: 60,
  recoveryMs: 80,
  damageMult: 1,
  trailColor: '#118AB2',
  trailKind: 'fist-afterimages',
  windup: keyPose({ hipX: 0, hipHeight: 40.1, torsoLean: 3, head: 1, footFront: plantedFoot(10.6, -5), footBack: plantedFoot(-8.2, -13), handFront: [20, -67], handBack: [8, -70] }),
  impact: keyPose({ hipX: 1.2, hipHeight: 40, torsoLean: 6, head: 0, footFront: plantedFoot(11.4, -5), footBack: plantedFoot(-7.6, -13), handFront: [40, -68], handBack: [8, -70] }),
});
const JKD_CROSS = makeStrike({
  id: 'jkd-cross',
  name: 'Rear Straight',
  windupMs: 55,
  impactMs: 75,
  recoveryMs: 105,
  damageMult: 1.15,
  trailColor: '#118AB2',
  trailKind: 'cross-streaks',
  windup: keyPose({ hipX: -0.6, hipHeight: 40.1, torsoLean: 3, head: 1, footFront: plantedFoot(10.6, -5), footBack: plantedFoot(-8.2, -13), handFront: [21, -67], handBack: [9, -69] }),
  impact: keyPose({ hipX: 2.6, hipHeight: 39.5, torsoLean: 20, head: -1, footFront: plantedFoot(11.8, -5), footBack: plantedFoot(-7, -17), handFront: [11, -66], handBack: [39, -67] }),
});
const JKD_KICK = makeStrike({
  id: 'jkd-intercept-kick',
  name: 'Intercept Kick',
  windupMs: 95,
  impactMs: 85,
  recoveryMs: 155,
  heavy: true,
  damageMult: 1.3,
  trailColor: '#06D6A0',
  trailKind: 'side-arc',
  windup: keyPose({ hipX: -0.8, hipHeight: 40, torsoLean: -4, head: 0, footFront: [8, -24, -5], footBack: plantedFoot(-8.2, -13), handFront: [18, -69], handBack: [8, -70] }),
  impact: keyPose({ hipX: 0.6, hipHeight: 40, torsoLean: -22, head: -2, footFront: [43, -48, -78], footBack: plantedFoot(-8.2, -14), handFront: [8, -58], handBack: [8, -71] }),
});

// ------------------------------------------------------- Exotic styles

// Dambe (Nigerian Rope-Fist): shield lead arm, rope-wrapped rear fist.
const DAMBE_IDLE = keyPose({ hipX: 0.5, hipHeight: 40.2, torsoLean: 7, head: -3, footFront: plantedFoot(11, -4), footBack: plantedFoot(-10.2, -16), handFront: [25, -63], handBack: [-7.5, -51.5] });
const DAMBE_TRAIL = { trailColor: '#F77F00', trailKind: 'rope-fist' as const };
const DAMBE_ROPE_FIST = makeStrike({
  id: 'dambe-rope-fist',
  name: 'Rope-Fist Slam',
  windupMs: 200,
  impactMs: 120,
  recoveryMs: 360,
  heavy: true,
  damageMult: 1,
  ...DAMBE_TRAIL,
  windup: keyPose({ hipX: -0.4, hipHeight: 40.2, torsoLean: 0, head: -4, footFront: plantedFoot(11, -4), footBack: plantedFoot(-10.2, -16), handFront: [24, -64], handBack: [-3, -82] }),
  impact: keyPose({ hipX: 4, hipHeight: 39.4, torsoLean: 30, head: -1, footFront: plantedFoot(13, -4), footBack: plantedFoot(-8.8, -22), handFront: [18, -61], handBack: [42, -55] }),
});
const DAMBE_ROPE_HOOK = makeStrike({
  id: 'dambe-rope-hook',
  name: 'Rope-Fist Hook',
  windupMs: 180,
  impactMs: 110,
  recoveryMs: 380,
  heavy: true,
  damageMult: 1,
  ...DAMBE_TRAIL,
  windup: keyPose({ hipX: -0.5, hipHeight: 40.2, torsoLean: 2, head: -4, footFront: plantedFoot(11, -4), footBack: plantedFoot(-10.2, -16), handFront: [23, -63], handBack: [-8, -56] }),
  impact: keyPose({ hipX: 3.2, hipHeight: 39.8, torsoLean: 22, head: -2, footFront: plantedFoot(12.6, -4), footBack: plantedFoot(-9.2, -20), handFront: [17, -62], handBack: [39, -66] }),
});
const DAMBE_ROPE_RISING = makeStrike({
  id: 'dambe-rope-rising',
  name: 'Rope-Fist Rising',
  windupMs: 160,
  impactMs: 110,
  recoveryMs: 330,
  heavy: true,
  damageMult: 1.1,
  ...DAMBE_TRAIL,
  windup: keyPose({ hipX: -0.8, hipHeight: 37.8, torsoLean: 18, head: -2, footFront: plantedFoot(10.4, -4), footBack: plantedFoot(-10.2, -16), handFront: [21, -60], handBack: [-4, -42] }),
  impact: keyPose({ hipX: 2.8, hipHeight: 40, torsoLean: 8, head: -3, footFront: plantedFoot(12.4, -4), footBack: plantedFoot(-9, -20), handFront: [17, -62], handBack: [33, -73] }),
});

// Kalaripayattu (Indian Vital-Point Art): low snap kick, nerve palm, air split kick.
const KALARI_IDLE = keyPose({ hipX: 0, hipHeight: 36.6, torsoLean: 2, head: 0, footFront: plantedFoot(13.2, -7), footBack: plantedFoot(-12.2, -13), handFront: [19, -65], handBack: [5.5, -69] });
const KALARI_TRAIL = { trailColor: '#00F5D4', trailKind: 'nerve-sparks' as const };
const KALARI_LOW_KICK = makeStrike({
  id: 'kalari-low-kick',
  name: 'Low Front Snap Kick',
  windupMs: 85,
  impactMs: 75,
  recoveryMs: 140,
  damageMult: 1.05,
  trailColor: '#00F5D4',
  trailKind: 'side-arc',
  windup: keyPose({ hipX: -0.8, hipHeight: 36.6, torsoLean: 0, head: 0, footFront: [10, -20, -10], footBack: plantedFoot(-12.2, -13), handFront: [19, -65], handBack: [6, -69] }),
  impact: keyPose({ hipX: 0.8, hipHeight: 36.6, torsoLean: -8, head: 0, footFront: [36, -17, -70], footBack: plantedFoot(-12.2, -14), handFront: [13, -64], handBack: [6, -68] }),
});
const KALARI_NERVE_PALM = makeStrike({
  id: 'kalari-nerve-palm',
  name: 'Nerve-Point Palm',
  windupMs: 90,
  impactMs: 90,
  recoveryMs: 160,
  damageMult: 1.15,
  ...KALARI_TRAIL,
  windup: keyPose({ hipX: -0.6, hipHeight: 36, torsoLean: 4, head: 1, footFront: plantedFoot(13.2, -7), footBack: plantedFoot(-12.2, -13), handFront: [20, -64], handBack: [6, -60] }),
  impact: keyPose({ hipX: 2.2, hipHeight: 35.8, torsoLean: 14, head: -2, footFront: plantedFoot(14, -6), footBack: plantedFoot(-11, -18), handFront: [12, -64], handBack: [35, -70] }),
});
const KALARI_SPLIT_KICK = makeStrike({
  id: 'kalari-split-kick',
  name: 'Air Split Kick',
  windupMs: 130,
  impactMs: 115,
  recoveryMs: 210,
  heavy: true,
  damageMult: 1.45,
  ...KALARI_TRAIL,
  windup: keyPose({ hipX: -0.5, hipHeight: 34.5, torsoLean: 8, head: 2, footFront: plantedFoot(13.2, -7), footBack: plantedFoot(-12.2, -13), handFront: [17, -60], handBack: [5, -64] }),
  impact: keyPose({ hipX: 0.5, hipHeight: 36, torsoLean: -20, head: -2, footFront: [35, -40, -82], footBack: [-32, -34, 82], handFront: [14, -64], handBack: [0, -60] }),
});

// Bajiquan (Eight Extremes Fist): wide horse stance, iron fist, shoulder check, stomp.
const BAJI_IDLE = keyPose({ hipX: 0, hipHeight: 33.6, torsoLean: 4, head: 0, footFront: plantedFoot(16, 0), footBack: plantedFoot(-15.6, 0), handFront: [18, -61], handBack: [3.5, -54] });
const BAJI_TRAIL = { trailColor: '#E63946', trailKind: 'seismic-rings' as const };
const BAJI_IRON_FIST = makeStrike({
  id: 'baji-iron-fist',
  name: 'Iron Fist',
  windupMs: 90,
  impactMs: 85,
  recoveryMs: 150,
  damageMult: 1,
  ...BAJI_TRAIL,
  windup: keyPose({ hipX: -2, hipHeight: 33, torsoLean: 2, head: 0, footFront: plantedFoot(16, 0), footBack: plantedFoot(-15.6, 0), handFront: [8, -56], handBack: [2, -52] }),
  impact: keyPose({ hipX: 4, hipHeight: 32.8, torsoLean: 14, head: 0, footFront: plantedFoot(16, 0), footBack: plantedFoot(-15.6, 0), handFront: [43.5, -63], handBack: [2.5, -51] }),
});
const BAJI_SHOULDER_CHECK = makeStrike({
  id: 'baji-shoulder-check',
  name: 'Shoulder Check',
  windupMs: 100,
  impactMs: 95,
  recoveryMs: 165,
  heavy: true,
  damageMult: 1.25,
  ...BAJI_TRAIL,
  windup: keyPose({ hipX: -2.5, hipHeight: 32.4, torsoLean: 8, head: -2, footFront: plantedFoot(16, 0), footBack: plantedFoot(-15.6, 0), handFront: [13, -57], handBack: [4, -53] }),
  impact: keyPose({ hipX: 7.5, hipHeight: 31.8, torsoLean: 34, head: -8, footFront: plantedFoot(17.5, 0), footBack: plantedFoot(-14, 0), handFront: [30, -46], handBack: [20, -50] }),
});
const BAJI_SEISMIC_STOMP = makeStrike({
  id: 'baji-seismic-stomp',
  name: 'Seismic Stomp',
  windupMs: 120,
  impactMs: 130,
  recoveryMs: 170,
  heavy: true,
  damageMult: 1.1,
  special: 'seismic-stomp',
  signatureBody: true,
  ...BAJI_TRAIL,
  windup: keyPose({ hipX: 0, hipHeight: 35, torsoLean: -4, head: 0, footFront: plantedFoot(16, 0), footBack: plantedFoot(-15.6, 0), handFront: [18, -78], handBack: [10, -80] }),
  impact: keyPose({ hipX: 0, hipHeight: 30.6, torsoLean: 14, head: 4, footFront: plantedFoot(16.8, 0), footBack: plantedFoot(-16.4, 0), handFront: [24, -38], handBack: [17, -36] }),
});

// Savate (French Foot-Fighting): low sweep, fouette whip, chasse thrust.
const SAVATE_IDLE = keyPose({ hipX: -0.8, hipHeight: 41, torsoLean: -4, head: 4, footFront: plantedFoot(12, -8), footBack: plantedFoot(-11, -18), handFront: [20.5, -66], handBack: [7.5, -74] });
const SAVATE_TRAIL = { trailColor: '#3A86FF', trailKind: 'whip-arc' as const };
const SAVATE_COUP_BAS = makeStrike({
  id: 'savate-coup-bas',
  name: 'Coup de Pied Bas',
  windupMs: 80,
  impactMs: 75,
  recoveryMs: 140,
  damageMult: 1,
  trailColor: '#3A86FF',
  trailKind: 'side-arc',
  windup: keyPose({ hipX: -1.4, hipHeight: 40.8, torsoLean: -2, head: 3, footFront: [9.5, -6, -10], footBack: plantedFoot(-11, -18), handFront: [20, -65], handBack: [8, -73] }),
  impact: keyPose({ hipX: 0.4, hipHeight: 39.8, torsoLean: 8, head: 2, footFront: plantedFoot(26, -18), footBack: plantedFoot(-11, -18), handFront: [10, -58], handBack: [8, -72] }),
});
const SAVATE_FOUETTE = makeStrike({
  id: 'savate-fouette',
  name: 'Fouetté Whip Kick',
  windupMs: 95,
  impactMs: 85,
  recoveryMs: 155,
  damageMult: 1.25,
  ...SAVATE_TRAIL,
  windup: keyPose({ hipX: -0.5, hipHeight: 40.6, torsoLean: -10, head: 4, footFront: plantedFoot(12, -8), footBack: [7, -28, -15], handFront: [19, -64], handBack: [8, -73] }),
  impact: keyPose({ hipX: 0.6, hipHeight: 40.8, torsoLean: -24, head: 6, footFront: plantedFoot(12, -8), footBack: [38, -55, -85], handFront: [4, -52], handBack: [10, -71] }),
});
const SAVATE_CHASSE = makeStrike({
  id: 'savate-chasse',
  name: 'Chassé Kick',
  windupMs: 95,
  impactMs: 90,
  recoveryMs: 155,
  heavy: true,
  damageMult: 1.35,
  trailColor: '#3A86FF',
  trailKind: 'side-arc',
  windup: keyPose({ hipX: -0.8, hipHeight: 40.6, torsoLean: -6, head: 4, footFront: [10, -26, -10], footBack: plantedFoot(-11, -18), handFront: [20, -65], handBack: [8, -73] }),
  impact: keyPose({ hipX: 1.2, hipHeight: 40.6, torsoLean: -20, head: 3, footFront: [44, -42, -80], footBack: plantedFoot(-11, -18), handFront: [10, -64], handBack: [2, -54] }),
});

// Ditangquan (Ground-Tumbling Boxing): hand-plant drop, rolling sweep, scissor kick.
const DITANG_IDLE = keyPose({ hipX: -1, hipHeight: 31.2, torsoLean: 26, head: 4, footFront: plantedFoot(12.8, -4), footBack: plantedFoot(-11.2, -12), handFront: [18.5, -45.5], handBack: [8, -47] });
const DITANG_TRAIL = { trailColor: '#8338EC', trailKind: 'scissor-arcs' as const };
const DITANG_DROP = makeStrike({
  id: 'ditang-drop',
  name: 'Ground Drop',
  windupMs: 95,
  impactMs: 90,
  recoveryMs: 150,
  damageMult: 1.05,
  trailColor: '#8338EC',
  trailKind: 'seismic-rings',
  windup: keyPose({ hipX: -1, hipHeight: 29.5, torsoLean: 46, head: 12, footFront: plantedFoot(12.8, -4), footBack: plantedFoot(-11.2, -12), handFront: [24, -26], handBack: [17, -24] }),
  impact: keyPose({ hipX: 1.2, hipHeight: 28.5, torsoLean: 52, head: 14, footFront: [33, -8, -70], footBack: plantedFoot(-9.6, -10), handFront: [21, -26], handBack: [13, -24] }),
});
const DITANG_SWEEP = makeStrike({
  id: 'ditang-rolling-sweep',
  name: 'Tumbling Sweep',
  windupMs: 95,
  impactMs: 85,
  recoveryMs: 155,
  damageMult: 1.15,
  trailColor: '#8338EC',
  trailKind: 'side-arc',
  windup: keyPose({ hipX: -1, hipHeight: 29.5, torsoLean: 46, head: 12, footFront: plantedFoot(12.8, -4), footBack: [-4, -8, -10], handFront: [21, -28], handBack: [14, -27] }),
  impact: keyPose({ hipX: 0.8, hipHeight: 29.2, torsoLean: 40, head: 10, footFront: plantedFoot(12.8, -4), footBack: plantedFoot(28.5, -12), handFront: [20, -29], handBack: [12, -28] }),
});
const DITANG_SCISSOR = makeStrike({
  id: 'ditang-scissor',
  name: 'Dual Scissor Kick',
  windupMs: 100,
  impactMs: 120,
  recoveryMs: 175,
  heavy: true,
  damageMult: 1.4,
  ...DITANG_TRAIL,
  windup: keyPose({ hipX: 0, hipHeight: 26.5, torsoLean: 50, head: 12, footFront: plantedFoot(12.8, -4), footBack: plantedFoot(-11.2, -12), handFront: [20, -24], handBack: [12, -23] }),
  impact: keyPose({ hipX: 0.5, hipHeight: 26, torsoLean: -18, head: -4, footFront: [33, -26, -82], footBack: [-29, -22, 82], handFront: [12, -62], handBack: [-2, -64] }),
});

// Panantukan (Filipino Limb Destruction): hammer fist, elbow chop, low shin kick.
const PAN_IDLE = keyPose({ hipX: -0.6, hipHeight: 38.2, torsoLean: 13, head: -3, footFront: plantedFoot(9.6, -4), footBack: plantedFoot(-8.4, -13), handFront: [19.5, -65.5], handBack: [8.5, -65] });
const PAN_TRAIL = { trailColor: '#FFBE0B', trailKind: 'hammer-strikes' as const };
const PAN_HAMMER_FIST = makeStrike({
  id: 'pan-hammer-fist',
  name: 'Hammer Fist',
  windupMs: 45,
  impactMs: 70,
  recoveryMs: 95,
  damageMult: 1,
  ...PAN_TRAIL,
  windup: keyPose({ hipX: -0.8, hipHeight: 38, torsoLean: 8, head: -2, footFront: plantedFoot(9.6, -4), footBack: plantedFoot(-8.4, -13), handFront: [19, -64], handBack: [2, -80] }),
  impact: keyPose({ hipX: 2, hipHeight: 37.6, torsoLean: 24, head: -5, footFront: plantedFoot(10.6, -4), footBack: plantedFoot(-7.4, -16), handFront: [16, -62], handBack: [38, -59] }),
});
const PAN_ELBOW_CHOP = makeStrike({
  id: 'pan-elbow-chop',
  name: 'Elbow Chop',
  windupMs: 45,
  impactMs: 70,
  recoveryMs: 95,
  damageMult: 1,
  ...PAN_TRAIL,
  windup: keyPose({ hipX: 0, hipHeight: 38, torsoLean: 6, head: -2, footFront: plantedFoot(9.6, -4), footBack: plantedFoot(-8.4, -13), armFront: [145, -40], armBack: [45, 145] }),
  impact: keyPose({ hipX: 1.8, hipHeight: 37.2, torsoLean: 24, head: -6, footFront: plantedFoot(10.6, -4), footBack: plantedFoot(-7.6, -16), armFront: [105, 35], armBack: [55, 150] }),
});
const PAN_LOW_KICK = makeStrike({
  id: 'pan-low-kick',
  name: 'Low Shin Kick',
  windupMs: 70,
  impactMs: 70,
  recoveryMs: 130,
  damageMult: 1.15,
  trailColor: '#FFBE0B',
  trailKind: 'side-arc',
  windup: keyPose({ hipX: -0.8, hipHeight: 38, torsoLean: 10, head: -2, footFront: [8, -14, -10], footBack: plantedFoot(-8.4, -13), handFront: [19, -65], handBack: [8, -65] }),
  impact: keyPose({ hipX: 0.4, hipHeight: 37.8, torsoLean: 14, head: -2, footFront: [31, -11, -72], footBack: plantedFoot(-8.4, -13), handFront: [15, -64], handBack: [8, -65] }),
});

// --------------------------------------------------------------- Karate (Shotokan / Kyokushin Blitz)

const KARATE_IDLE = keyPose({ hipX: 0, hipHeight: 35.8, torsoLean: 5, head: 0, footFront: plantedFoot(15.2, 0), footBack: plantedFoot(-13.4, 0), handFront: [24.5, -63.5], handBack: [8.2, -51.5] });
const KARATE_OI_ZUKI = makeStrike({
  id: 'karate-oi-zuki',
  name: 'Lunging Jab (Oi-Zuki)',
  windupMs: 70,
  impactMs: 85,
  recoveryMs: 125,
  damageMult: 1,
  trailColor: '#F97316',
  trailKind: 'jab-streaks',
  windup: keyPose({ hipX: -1.2, hipHeight: 35.8, torsoLean: 4, head: 0, footFront: plantedFoot(14.2, 0), footBack: plantedFoot(-13.8, 0), handFront: [11, -58], handBack: [6.5, -52] }),
  impact: keyPose({ hipX: 3, hipHeight: 35.6, torsoLean: 8, head: 0, footFront: plantedFoot(17.5, 0), footBack: plantedFoot(-11, 0), handFront: [42, -65], handBack: [5, -51] }),
});
const KARATE_GYAKU_ZUKI = makeStrike({
  id: 'karate-gyaku-zuki',
  name: 'Reverse Punch (Gyaku-Zuki)',
  windupMs: 80,
  impactMs: 90,
  recoveryMs: 140,
  heavy: true,
  damageMult: 1.35,
  trailColor: '#F97316',
  trailKind: 'cross-streaks',
  windup: keyPose({ hipX: 0, hipHeight: 35.4, torsoLean: 4, head: 0, footFront: plantedFoot(14, 0), footBack: plantedFoot(-13, 0), handFront: [24, -64], handBack: [6, -52] }),
  impact: keyPose({ hipX: 2.4, hipHeight: 34.6, torsoLean: 16, head: 0, footFront: plantedFoot(15.2, -2), footBack: plantedFoot(-12, -10), handFront: [7, -58], handBack: [37, -67] }),
});
const KARATE_LOW_KICK = makeStrike({
  id: 'karate-low-kick',
  name: 'Low Inside Leg Kick',
  windupMs: 85,
  impactMs: 75,
  recoveryMs: 140,
  damageMult: 1.15,
  trailColor: '#F97316',
  trailKind: 'side-arc',
  windup: keyPose({ hipX: -0.5, hipHeight: 35.4, torsoLean: 4, head: 0, footFront: [11, -16, -15], footBack: plantedFoot(-13.4, 0), handFront: [22, -63], handBack: [7, -51] }),
  impact: keyPose({ hipX: 0.8, hipHeight: 35.4, torsoLean: -6, head: 0, footFront: [33.5, -13, -65], footBack: plantedFoot(-13.4, 0), handFront: [10, -64], handBack: [6, -58] }),
});
const KARATE_MAE_GERI = makeStrike({
  id: 'karate-mae-geri',
  name: 'Rising Front Kick (Mae-Geri)',
  windupMs: 100,
  impactMs: 95,
  recoveryMs: 165,
  heavy: true,
  damageMult: 1.5,
  trailColor: '#F97316',
  trailKind: 'knee-arc',
  windup: keyPose({ hipX: 0, hipHeight: 36, torsoLean: -2, head: 0, footFront: plantedFoot(15.2, 0), footBack: [10, -24, -10], handFront: [20, -64], handBack: [8, -56] }),
  impact: keyPose({ hipX: 1.2, hipHeight: 37, torsoLean: -8, head: 0, footFront: plantedFoot(15.2, 0), footBack: [35, -64, -35], handFront: [14, -66], handBack: [8, -58] }),
});

// --------------------------------------------------------------- Judo / Grappling

const JUDO_IDLE = keyPose({ hipX: -2.2, hipHeight: 32.8, torsoLean: 16, head: 2, footFront: plantedFoot(11.6, 0), footBack: plantedFoot(-9.8, 0), handFront: [21.5, -57], handBack: [15, -61] });
const JUDO_SNAP_DOWN = makeStrike({
  id: 'judo-snap-down',
  name: 'Collar-Tie Snap Down',
  windupMs: 70,
  impactMs: 85,
  recoveryMs: 140,
  damageMult: 1,
  trailColor: '#F15BB5',
  trailKind: 'fist-afterimages',
  windup: keyPose({ hipX: -0.5, hipHeight: 33.6, torsoLean: 10, head: 2, footFront: plantedFoot(11.6, 0), footBack: plantedFoot(-9.8, 0), handFront: [27, -75], handBack: [21, -78] }),
  impact: keyPose({ hipX: 2, hipHeight: 32.4, torsoLean: 28, head: 6, footFront: plantedFoot(12, -2), footBack: plantedFoot(-9, -6), handFront: [34, -55], handBack: [29, -53] }),
});
const JUDO_FOOT_SWEEP = makeStrike({
  id: 'judo-foot-sweep',
  name: 'Foot Sweep (De-Ashi-Barai)',
  windupMs: 80,
  impactMs: 80,
  recoveryMs: 150,
  damageMult: 1.15,
  trailColor: '#F15BB5',
  trailKind: 'side-arc',
  windup: keyPose({ hipX: -1.2, hipHeight: 32.8, torsoLean: 12, head: 2, footFront: [10.5, -5, -12], footBack: plantedFoot(-10.5, 0), handFront: [20, -64], handBack: [16, -67] }),
  impact: keyPose({ hipX: 0.8, hipHeight: 33, torsoLean: 20, head: 0, footFront: plantedFoot(31.5, -15), footBack: plantedFoot(-10.5, 0), handFront: [24, -62], handBack: [19, -65] }),
});
const JUDO_HIP_TOSS = makeStrike({
  id: 'judo-hip-toss',
  name: 'Hip Toss / Shoulder Throw',
  windupMs: 95,
  impactMs: 100,
  recoveryMs: 165,
  heavy: true,
  damageMult: 1.45,
  signatureBody: true,
  trailColor: '#F15BB5',
  trailKind: 'seismic-rings',
  windup: keyPose({ hipX: -0.5, hipHeight: 29, torsoLean: 22, head: 4, footFront: plantedFoot(11, -2), footBack: plantedFoot(-10, 0), handFront: [23, -65], handBack: [19, -68] }),
  impact: keyPose({ hipX: 2, hipHeight: 30, torsoLean: 42, head: 10, footFront: plantedFoot(12.5, -8), footBack: plantedFoot(-7, -12), handFront: [33, -42], handBack: [26, -47] }),
});

// ------------------------------------------------------------------ Styles

export const STYLES: MartialStyle[] = [
  {
    id: 'boxing',
    name: 'Boxing',
    tagline: 'Single-target combo ramp with fast jabs.',
    emblem: 'glove',
    abilities: { comboRamp: true },
    unlockCost: 0,
    unlockWave: 0,
    reach: 65,
    baseInterval: 0.45,
    trailColor: '#FFD166',
    trailKind: 'jab-streaks',
    trailLabel: 'Jab streaks',
    attackDamageMult: 1,
    armorPierce: 0,
    accent: '#FFD166',
    passiveName: 'Combo Ramp',
    passiveText:
      'Each consecutive hit on the same enemy grants +8% Attack Speed. Caps at +80% (+160% with Black Belt) and resets on a new enemy.',
    perks: {
      yellow: 'Yellow belt: Lead Hook in the combo deals 2.5x damage + micro-stun.',
      green: 'Green belt: +10% Global Attack Speed (permanent).',
      black: 'Black belt: max combo cap doubles to +160% Attack Speed.',
    },
    idle: BOXING_IDLE,
    strikes: [BOXING_JAB, BOXING_CROSS, BOXING_LEAD_HOOK, BOXING_REAR_UPPERCUT],
    specials: { hook: BOXING_HOOK, counter: BOXING_JAB },
  },
  {
    id: 'taekwondo',
    name: 'Taekwondo',
    tagline: 'Medium-range high kicks and spin attacks.',
    emblem: 'kick',
    abilities: { knockbackCleave: true },
    unlockCost: 400,
    unlockWave: 5,
    reach: 95,
    baseInterval: 0.75,
    trailColor: '#06D6A0',
    trailKind: 'crescent-arc',
    trailLabel: 'Crescent kick arcs',
    attackDamageMult: 1.3,
    armorPierce: 0,
    accent: '#06D6A0',
    passiveName: 'Knockback Cleave',
    passiveText:
      'Strikes knock the target back 25px and deal 60% splash damage to enemies within 40px behind the target.',
    perks: {
      yellow: 'Yellow belt: Lead Roundhouse crits deal +100% crit damage to knocked-back enemies.',
      green: 'Green belt: +15% Global Crit Damage (permanent).',
      black: 'Black belt: every 4th attack is a 360° Tornado Kick that hits twice.',
    },
    idle: TKD_IDLE,
    strikes: [TKD_LEAD_ROUNDHOUSE, TKD_SIDE_KICK, TKD_AXE_KICK],
    specials: { tornado: TKD_TORNADO, counter: TKD_LEAD_ROUNDHOUSE },
  },
  {
    id: 'muaythai',
    name: 'Muay Thai',
    tagline: 'Armor piercing elbows, knees and bleeding wounds.',
    emblem: 'elbow',
    abilities: { bleed: true },
    unlockCost: 1500,
    unlockWave: 12,
    reach: 70,
    baseInterval: 0.6,
    trailColor: '#EF476F',
    trailKind: 'slash-marks',
    trailLabel: 'Elbow/knee slashes',
    attackDamageMult: 1.15,
    armorPierce: 0.6,
    accent: '#EF476F',
    passiveName: 'Armor Pierce + Bleed',
    passiveText:
      'Ignores 60% of enemy armor/shields and applies a 3-second Bleed dealing 20% of hit damage per second.',
    perks: {
      yellow: 'Yellow belt: Flying Knee finisher (3x damage) when engaging a new enemy.',
      green: 'Green belt: +15% Global Base Attack Power (permanent).',
      black: 'Black belt: Bleed stacks without limit and can critically strike.',
    },
    idle: MT_IDLE,
    strikes: [MT_TEEP, MT_SWITCH_ROUNDHOUSE, MT_ELBOW_SLASH, MT_CLINCH_KNEE],
    specials: { flyingKnee: MT_FLYING_KNEE, counter: MT_ELBOW_SLASH },
  },
  {
    id: 'wingchun',
    name: 'Wing Chun',
    tagline: 'Rapid centerline punches, parries and counters.',
    emblem: 'palm',
    abilities: { parry: true },
    unlockCost: 4000,
    unlockWave: 20,
    reach: 60,
    baseInterval: 0.32,
    trailColor: '#118AB2',
    trailKind: 'fist-afterimages',
    trailLabel: 'Translucent fist afterimages',
    attackDamageMult: 1,
    armorPierce: 0,
    parry: { base: 0.35, black: 0.6 },
    accent: '#118AB2',
    passiveName: 'Parry Counter',
    passiveText:
      '35% chance (60% at Black Belt) to parry an enemy strike, take no flinch, and fire an instant 150% damage Chain Punch counter.',
    perks: {
      yellow: 'Yellow belt: successful parries trigger a 3-hit Chain Punch burst.',
      green: 'Green belt: +10% Global Evasion & Parry Chance (permanent).',
      black: 'Black belt: parry chance rises to 60% and counter-kills grant +50% Gold.',
    },
    idle: WC_IDLE,
    strikes: [WC_CHAIN_A, WC_CHAIN_B, WC_PAK_SAO_PALM, WC_LOW_SIDE_KICK],
    specials: { counter: WC_COUNTER },
  },
  {
    id: 'karate',
    name: 'Karate',
    tagline: 'Shotokan / Kyokushin blitz: rooted linear punches and snapping kicks.',
    emblem: 'palm',
    abilities: { comboRamp: true },
    unlockCost: 6500,
    unlockWave: 26,
    reach: 74,
    baseInterval: 0.48,
    trailColor: '#F97316',
    trailKind: 'jab-streaks',
    trailLabel: 'Linear blitz streaks',
    attackDamageMult: 1.2,
    armorPierce: 0,
    accent: '#F97316',
    passiveName: 'Blitz Combo Ramp',
    passiveText:
      'Each consecutive hit on the same enemy grants +8% Attack Speed. Caps at +80% (+160% with Black Belt) and resets on a new enemy.',
    perks: {
      yellow: 'Yellow belt: +10% crit chance with this style.',
      green: 'Green belt: +10% Global Base Attack Power (permanent).',
      black: 'Black belt: max combo cap doubles to +160% Attack Speed.',
    },
    idle: KARATE_IDLE,
    strikes: [KARATE_OI_ZUKI, KARATE_GYAKU_ZUKI, KARATE_LOW_KICK, KARATE_MAE_GERI],
    specials: { counter: KARATE_OI_ZUKI },
  },
  {
    id: 'judo',
    name: 'Judo',
    tagline: 'Grappling throws and sweeps that launch the target.',
    emblem: 'glove',
    abilities: { launch: { distance: 45 } },
    unlockCost: 9000,
    unlockWave: 34,
    reach: 50,
    baseInterval: 0.72,
    trailColor: '#F15BB5',
    trailKind: 'fist-afterimages',
    trailLabel: 'Pink grip streaks + throw rings',
    attackDamageMult: 1.45,
    armorPierce: 0,
    accent: '#F15BB5',
    passiveName: 'Throwing Launch',
    passiveText:
      'Throws, sweeps and grips launch the target 45px backward (72px at Black Belt), breaking their approach.',
    perks: {
      yellow: 'Yellow belt: +10% armor penetration with this style.',
      green: 'Green belt: +10% Global Base Attack Power (permanent).',
      black: 'Black belt: throw launch distance +60% (45px to 72px).',
    },
    idle: JUDO_IDLE,
    strikes: [JUDO_SNAP_DOWN, JUDO_FOOT_SWEEP, JUDO_HIP_TOSS],
    specials: { counter: JUDO_SNAP_DOWN },
  },
  // ------------------------------------------------------------ Hybrids
  {
    id: 'kickboxing',
    name: 'Kickboxing',
    tagline: 'Fists and feet: combo speed with knocking cleaves.',
    emblem: 'hybrid',
    hybrid: true,
    requires: ['boxing', 'taekwondo'],
    chiUnlockCost: 3,
    abilities: { comboRamp: true, knockbackCleave: true },
    hybridTrails: [
      { color: '#FFD166', kind: 'jab-streaks' },
      { color: '#06D6A0', kind: 'crescent-arc' },
    ],
    unlockCost: 0,
    unlockWave: Infinity,
    reach: 80,
    baseInterval: 0.58,
    trailColor: '#FFD166',
    trailKind: 'jab-streaks',
    trailLabel: 'Punch streaks + kick arcs',
    attackDamageMult: 1.2,
    armorPierce: 0,
    accent: '#FFD166',
    passiveName: 'Combo Ramp + Knockback Cleave',
    passiveText:
      'Each consecutive hit on the same enemy grants +8% Attack Speed (cap +80%, +160% at Black Belt). Strikes knock the target back 25px and deal 60% splash damage to enemies within 40px behind.',
    perks: {
      yellow: 'Yellow belt: crits deal +100% crit damage to knocked-back enemies.',
      green: 'Green belt: +10% Global Attack Speed (permanent).',
      black: 'Black belt: combo cap rises to +160% Attack Speed.',
    },
    idle: KB_IDLE,
    strikes: [KB_LOW_KICK, KB_CROSS, KB_ROUNDHOUSE],
    specials: { counter: KB_CROSS },
  },
  {
    id: 'lethwei',
    name: 'Lethwei',
    tagline: 'Elbows and headbutts that pierce armor and open wounds.',
    emblem: 'hybrid',
    hybrid: true,
    requires: ['boxing', 'muaythai'],
    chiUnlockCost: 3,
    abilities: { bleed: true, fifthHitStun: true },
    hybridTrails: [
      { color: '#EF476F', kind: 'slash-marks' },
      { color: '#FFD166', kind: 'shockwave' },
    ],
    unlockCost: 0,
    unlockWave: Infinity,
    reach: 68,
    baseInterval: 0.55,
    trailColor: '#EF476F',
    trailKind: 'slash-marks',
    trailLabel: 'Elbow slashes + gold shockwaves',
    attackDamageMult: 1.25,
    armorPierce: 0.6,
    accent: '#EF476F',
    passiveName: 'Armor Pierce + Bleed + Headbutt Stun',
    passiveText:
      'Ignores 60% of enemy armor/shields, applies a 3-second Bleed at 20% of hit damage per second, and every 5th consecutive hit stuns the target for 0.65s.',
    perks: {
      yellow: 'Yellow belt: every 5th hit is a Headbutt Stun (0.65s).',
      green: 'Green belt: +15% Global Attack Power (permanent).',
      black: 'Black belt: bleed stacks without limit and can critically strike.',
    },
    idle: LW_IDLE,
    strikes: [LW_ELBOW, LW_HEADBUTT, LW_OVERHAND],
    specials: { headbutt: LW_HEADBUTT_STUN, counter: LW_ELBOW },
  },
  {
    id: 'jeetkunedo',
    name: 'Jeet Kune Do',
    tagline: 'Intercepting fists, parries and long-range kicks.',
    emblem: 'hybrid',
    hybrid: true,
    requires: ['wingchun', 'taekwondo'],
    chiUnlockCost: 3,
    abilities: { parry: true },
    hybridTrails: [
      { color: '#118AB2', kind: 'fist-afterimages' },
      { color: '#06D6A0', kind: 'crescent-arc' },
    ],
    unlockCost: 0,
    unlockWave: Infinity,
    reach: 90,
    baseInterval: 0.42,
    trailColor: '#118AB2',
    trailKind: 'fist-afterimages',
    trailLabel: 'Fist afterimages + kick arcs',
    attackDamageMult: 1.08,
    armorPierce: 0,
    parry: { base: 0.35, black: 0.6 },
    accent: '#118AB2',
    passiveName: 'Parry Counter + Intercept Kicks',
    passiveText:
      '35% chance (60% at Black Belt) to parry an enemy strike, take no flinch, and fire an instant 150% damage Chain Punch counter. Strikes reach 90px.',
    perks: {
      yellow: 'Yellow belt: parries trigger a 3-hit Chain Punch burst.',
      green: 'Green belt: +10% Global Evasion & Parry Chance (permanent).',
      black: 'Black belt: parry chance rises to 60% and counter-kills grant +50% Gold.',
    },
    idle: JKD_IDLE,
    strikes: [JKD_JAB, JKD_CROSS, JKD_KICK],
    specials: { counter: JKD_JAB },
  },
  // ------------------------------------------------------------ Exotics
  {
    id: 'dambe',
    name: 'Dambe',
    tagline: 'Nigerian rope-fist: one shield arm, one crushing rear fist.',
    emblem: 'glove',
    exotic: true,
    abilities: { launch: { distance: 70 } },
    unlockCost: 0,
    unlockWave: Infinity,
    reach: 72,
    baseInterval: 0.95,
    trailColor: '#F77F00',
    trailKind: 'rope-fist',
    trailLabel: 'Glowing rope-fist impact rings',
    attackDamageMult: 4.5,
    armorPierce: 0.8,
    accent: '#F77F00',
    passiveName: 'Rope-Fist Launch',
    passiveText:
      'Slow 0.95s swings deal 4.5x damage, ignore 80% of armor, and launch the target 70px backward (112px at Black Belt).',
    perks: {
      yellow: 'Yellow belt: +10% armor penetration with this style.',
      green: 'Green belt: +5% Armor Pierce for every style (permanent).',
      black: 'Black belt: Rope-Fist launch distance +60% (70 px to 112 px).',
    },
    idle: DAMBE_IDLE,
    strikes: [DAMBE_ROPE_FIST, DAMBE_ROPE_HOOK, DAMBE_ROPE_RISING],
    specials: { counter: DAMBE_ROPE_FIST },
  },
  {
    id: 'kalaripayattu',
    name: 'Kalaripayattu',
    tagline: 'Indian vital-point art: airborne split kicks and nerve strikes.',
    emblem: 'kick',
    exotic: true,
    abilities: { nerveStrike: { paralyzeChance: 0.25, paralyzeSeconds: 1.5, vulnBonus: 0.4, vulnSeconds: 5 } },
    unlockCost: 0,
    unlockWave: Infinity,
    reach: 88,
    baseInterval: 0.62,
    trailColor: '#00F5D4',
    trailKind: 'nerve-sparks',
    trailLabel: 'Cyan nerve-strike sparks',
    attackDamageMult: 1.15,
    armorPierce: 0,
    accent: '#00F5D4',
    passiveName: 'Nerve-Point Strike',
    passiveText:
      'Crits have a 25% chance (40% at Black Belt) to paralyze the target for 1.5s and mark it to take +40% damage for 5s.',
    perks: {
      yellow: 'Yellow belt: +10% crit chance with this style.',
      green: 'Green belt: +5% Crit Chance for every style (permanent).',
      black: 'Black belt: nerve-strike paralysis chance rises to 40%.',
    },
    idle: KALARI_IDLE,
    strikes: [KALARI_LOW_KICK, KALARI_NERVE_PALM, KALARI_SPLIT_KICK],
    specials: { counter: KALARI_NERVE_PALM },
  },
  {
    id: 'bajiquan',
    name: 'Bajiquan',
    tagline: 'Eight Extremes Fist: horse-stance body checks that shake the ground.',
    emblem: 'palm',
    exotic: true,
    abilities: { seismicStomp: { every: 3, stunSeconds: 0.4 } },
    unlockCost: 0,
    unlockWave: Infinity,
    reach: 62,
    baseInterval: 0.66,
    trailColor: '#E63946',
    trailKind: 'seismic-rings',
    trailLabel: 'Expanding ground shockwave rings',
    attackDamageMult: 1.25,
    armorPierce: 0,
    accent: '#E63946',
    passiveName: 'Seismic Stomp',
    passiveText:
      'Every 3rd strike triggers an AoE seismic stomp that hits all enemies on screen for 100% damage (150% at Black Belt) and stuns them for 0.4s (0.55s at Yellow Belt).',
    perks: {
      yellow: 'Yellow belt: seismic stomp stun 0.4s becomes 0.55s.',
      green: 'Green belt: +10% Attack Power for every style (permanent).',
      black: 'Black belt: seismic stomp damage 100% becomes 150%.',
    },
    idle: BAJI_IDLE,
    strikes: [BAJI_IRON_FIST, BAJI_SHOULDER_CHECK, BAJI_SEISMIC_STOMP],
    specials: { stomp: BAJI_SEISMIC_STOMP, counter: BAJI_SHOULDER_CHECK },
  },
  {
    id: 'savate',
    name: 'Savate',
    tagline: 'French foot-fighting: long-range whip kicks with glowing boot tips.',
    emblem: 'kick',
    exotic: true,
    abilities: { savateBonus: { bonus: 1.5 } },
    unlockCost: 0,
    unlockWave: Infinity,
    reach: 110,
    baseInterval: 0.52,
    trailColor: '#3A86FF',
    trailKind: 'whip-arc',
    trailLabel: 'Blue whip-kick arcs',
    attackDamageMult: 1.1,
    armorPierce: 0,
    accent: '#3A86FF',
    passiveName: 'Fouetté Reach',
    passiveText:
      '110px reach and +150% bonus damage (+200% at Black Belt) against fast or rushing enemies (Shadow Assassins and charging Acrobats).',
    perks: {
      yellow: 'Yellow belt: +10 px reach with this style.',
      green: 'Green belt: +5 px Reach for every style (permanent).',
      black: 'Black belt: bonus damage vs fast enemies rises from +150% to +200%.',
    },
    idle: SAVATE_IDLE,
    strikes: [SAVATE_COUP_BAS, SAVATE_FOUETTE, SAVATE_CHASSE],
    specials: { counter: SAVATE_FOUETTE },
  },
  {
    id: 'ditangquan',
    name: 'Ditangquan',
    tagline: 'Ground-tumbling boxing: hand plants and rising dual scissor kicks.',
    emblem: 'kick',
    exotic: true,
    abilities: { tumbleEvade: true },
    unlockCost: 0,
    unlockWave: Infinity,
    reach: 58,
    baseInterval: 0.6,
    trailColor: '#8338EC',
    trailKind: 'scissor-arcs',
    trailLabel: 'Purple scissor-kick arcs',
    attackDamageMult: 1.15,
    armorPierce: 0,
    accent: '#8338EC',
    passiveName: 'Tumbling Evasion',
    passiveText:
      'Evades heavy enemy overhead strikes while striking. Every hit against a knocked-back, stunned or weakened target is a guaranteed critical (+50% crit damage at Black Belt).',
    perks: {
      yellow: 'Yellow belt: +10% evasion with this style.',
      green: 'Green belt: +5% Evasion for every style (permanent).',
      black: 'Black belt: guaranteed crits vs knocked or slowed targets deal +50% crit damage.',
    },
    idle: DITANG_IDLE,
    strikes: [DITANG_DROP, DITANG_SWEEP, DITANG_SCISSOR],
    specials: { counter: DITANG_DROP },
  },
  {
    id: 'panantukan',
    name: 'Panantukan',
    tagline: 'Filipino limb destruction: rapid hammer-fists and elbow chops that wear foes down.',
    emblem: 'elbow',
    exotic: true,
    abilities: { weaken: { perStack: 0.15, maxStacks: 5, seconds: 4 } },
    unlockCost: 0,
    unlockWave: Infinity,
    reach: 58,
    baseInterval: 0.36,
    trailColor: '#FFBE0B',
    trailKind: 'hammer-strikes',
    trailLabel: 'Amber hammer-fist chops',
    attackDamageMult: 0.95,
    armorPierce: 0,
    accent: '#FFBE0B',
    passiveName: 'Limb Destruction',
    passiveText:
      'Each hit weakens the target: -15% Attack Speed and damage per stack, up to 5 stacks (-75%), for 4s. Yellow Belt extends it to 6s; Black Belt makes each stack -20%.',
    perks: {
      yellow: 'Yellow belt: weaken lasts 6s instead of 4s.',
      green: 'Green belt: +10% Gold gain for every style (permanent).',
      black: 'Black belt: each weaken stack is -20% instead of -15%.',
    },
    idle: PAN_IDLE,
    strikes: [PAN_HAMMER_FIST, PAN_ELBOW_CHOP, PAN_LOW_KICK],
    specials: { counter: PAN_HAMMER_FIST },
  },
];

export const STYLE_BY_ID = Object.fromEntries(STYLES.map((style) => [style.id, style])) as Record<
  StyleId,
  MartialStyle
>;

export const BASE_STYLES = STYLES.filter((style) => !style.hybrid && !style.exotic);
export const HYBRID_STYLES = STYLES.filter((style) => style.hybrid);
export const EXOTIC_STYLES = STYLES.filter((style) => style.exotic);
