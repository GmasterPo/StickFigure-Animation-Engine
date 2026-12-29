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
  ...TKD_TRAIL,
  windup: TKD_TORNADO_WINDUP,
  impact: TKD_TORNADO_IMPACT,
  recovery: { spin: 360 },
});

// --------------------------------------------------------------- Muay Thai

const MT_IDLE = pose({
  torsoLean: 10,
  armFront: 65,
  elbowFront: 155,
  armBack: 55,
  elbowBack: 160,
  legFront: 20,
  kneeFront: 15,
  legBack: -20,
  kneeBack: 15,
});
const MT_WINDUP = pose({
  torsoLean: -10,
  armFront: 50,
  elbowFront: 140,
  armBack: 135,
  elbowBack: 170,
  legFront: 20,
  kneeFront: 15,
  legBack: -20,
  kneeBack: 15,
});
const MT_IMPACT = pose({
  torsoLean: 30,
  armFront: 50,
  elbowFront: 140,
  armBack: 105,
  elbowBack: 165,
  legFront: 95,
  kneeFront: 20,
  legBack: -10,
  kneeBack: 10,
});
const MT_TRAIL = { trailColor: '#EF476F', trailKind: 'slash-marks' as const };

const MT_ELBOW_KNEE = makeStrike({
  id: 'elbow-knee',
  name: 'Elbow & Knee',
  windupMs: 100,
  impactMs: 100,
  recoveryMs: 150,
  heavy: true,
  damageMult: 1.2,
  ...MT_TRAIL,
  windup: MT_WINDUP,
  impact: MT_IMPACT,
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
  ...MT_TRAIL,
  windup: {
    torsoLean: 15,
    armFront: 45,
    elbowFront: 130,
    armBack: 40,
    elbowBack: 140,
    legFront: 70,
    kneeFront: 60,
    legBack: -5,
    kneeBack: 10,
    hipY: -2,
  },
  impact: {
    torsoLean: 18,
    armFront: 20,
    elbowFront: 80,
    armBack: 15,
    elbowBack: 70,
    legFront: 95,
    kneeFront: 20,
    legBack: -20,
    kneeBack: 30,
    hipY: -7,
  },
});

// ---------------------------------------------------------------- Wing Chun

const WC_IDLE = pose({
  torsoLean: 0,
  armFront: 75,
  elbowFront: 115,
  armBack: 45,
  elbowBack: 135,
  legFront: 15,
  kneeFront: 20,
  legBack: -15,
  kneeBack: 20,
});
const WC_WINDUP = pose({
  torsoLean: 4,
  armFront: 80,
  elbowFront: 110,
  armBack: 65,
  elbowBack: 120,
  legFront: 15,
  kneeFront: 20,
  legBack: -15,
  kneeBack: 20,
});
const WC_IMPACT_A = pose({
  torsoLean: 8,
  armFront: 90,
  elbowFront: 92,
  armBack: 65,
  elbowBack: 120,
  legFront: 18,
  kneeFront: 18,
  legBack: -15,
  kneeBack: 20,
});
const WC_IMPACT_B = pose({
  torsoLean: 8,
  armFront: 75,
  elbowFront: 115,
  armBack: 88,
  elbowBack: 95,
  legFront: 18,
  kneeFront: 18,
  legBack: -15,
  kneeBack: 20,
});
const WC_TRAIL = { trailColor: '#118AB2', trailKind: 'fist-afterimages' as const };

/** Spec IMPACT lists alternating vertical fists 90/92 and 88/95: two alternating punches. */
const WC_CHAIN_A = makeStrike({
  id: 'chain-punch-a',
  name: 'Chain Punch',
  windupMs: 40,
  impactMs: 60,
  recoveryMs: 80,
  damageMult: 1,
  ...WC_TRAIL,
  windup: WC_WINDUP,
  impact: WC_IMPACT_A,
});
const WC_CHAIN_B = makeStrike({
  id: 'chain-punch-b',
  name: 'Chain Punch',
  windupMs: 40,
  impactMs: 60,
  recoveryMs: 80,
  damageMult: 1,
  ...WC_TRAIL,
  windup: { ...WC_WINDUP, armBack: 70, elbowBack: 110 },
  impact: WC_IMPACT_B,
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
  windup: WC_WINDUP,
  impact: WC_IMPACT_A,
});

// ------------------------------------------------------- Hybrid styles

// Kickboxing (Boxing + Taekwondo): punch streaks and kick arcs.
const KB_PUNCH = makeStrike({
  id: 'kb-cross',
  name: 'Cross',
  windupMs: 60,
  impactMs: 90,
  recoveryMs: 120,
  damageMult: 1,
  trailColor: '#FFD166',
  trailKind: 'cross-streaks',
  windup: CROSS_WINDUP,
  impact: CROSS_IMPACT,
});
const KB_KICK = makeStrike({
  id: 'kb-roundhouse',
  name: 'Roundhouse',
  windupMs: 120,
  impactMs: 100,
  recoveryMs: 160,
  heavy: true,
  damageMult: 1.2,
  trailColor: '#06D6A0',
  trailKind: 'crescent-arc',
  windup: {
    torsoLean: -8,
    armFront: 25,
    elbowFront: 125,
    armBack: 20,
    elbowBack: 130,
    legFront: 100,
    kneeFront: 35,
    footFront: -70,
    legBack: -10,
    kneeBack: 12,
  },
  impact: {
    torsoLean: -26,
    armFront: -15,
    elbowFront: 95,
    armBack: -15,
    elbowBack: 95,
    legFront: 115,
    kneeFront: 110,
    footFront: -82,
    legBack: -12,
    kneeBack: 8,
  },
});

// Lethwei (Boxing + Muay Thai): elbow slashes and gold headbutt shockwaves.
const LW_ELBOW = makeStrike({
  id: 'lw-elbow',
  name: 'Elbow Slash',
  windupMs: 100,
  impactMs: 90,
  recoveryMs: 140,
  heavy: true,
  damageMult: 1.1,
  trailColor: '#EF476F',
  trailKind: 'slash-marks',
  windup: MT_WINDUP,
  impact: MT_IMPACT,
});
const LW_BUTT_POSES = {
  windup: pose({
    torsoLean: 4,
    head: 12,
    armFront: 60,
    elbowFront: 150,
    armBack: 45,
    elbowBack: 150,
    legFront: 22,
    kneeFront: 16,
    legBack: -22,
    kneeBack: 16,
  }),
  impact: pose({
    torsoLean: 32,
    head: -52,
    armFront: 40,
    elbowFront: 150,
    armBack: 30,
    elbowBack: 150,
    legFront: 30,
    kneeFront: 14,
    legBack: -28,
    kneeBack: 24,
  }),
};
const LW_HEADBUTT = makeStrike({
  id: 'lw-headbutt',
  name: 'Headbutt',
  windupMs: 110,
  impactMs: 100,
  recoveryMs: 150,
  heavy: true,
  damageMult: 1.15,
  trailColor: '#FFD166',
  trailKind: 'shockwave',
  windup: LW_BUTT_POSES.windup,
  impact: LW_BUTT_POSES.impact,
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
  trailColor: '#FFD166',
  trailKind: 'shockwave',
  windup: LW_BUTT_POSES.windup,
  impact: LW_BUTT_POSES.impact,
});

// Jeet Kune Do (Wing Chun + Taekwondo): blue fist afterimages and teal kick arcs.
const JKD_JAB = makeStrike({
  id: 'jkd-jab',
  name: 'Intercepting Fist',
  windupMs: 40,
  impactMs: 60,
  recoveryMs: 80,
  damageMult: 1,
  trailColor: '#118AB2',
  trailKind: 'fist-afterimages',
  windup: WC_WINDUP,
  impact: WC_IMPACT_A,
});
const JKD_KICK = makeStrike({
  id: 'jkd-intercept-kick',
  name: 'Intercept Kick',
  windupMs: 120,
  impactMs: 100,
  recoveryMs: 160,
  heavy: true,
  damageMult: 1.25,
  trailColor: '#06D6A0',
  trailKind: 'crescent-arc',
  windup: {
    torsoLean: -10,
    armFront: 20,
    elbowFront: 120,
    armBack: 15,
    elbowBack: 125,
    legFront: 105,
    kneeFront: 30,
    footFront: -75,
    legBack: -8,
    kneeBack: 10,
  },
  impact: {
    torsoLean: -30,
    armFront: -15,
    elbowFront: 90,
    armBack: -15,
    elbowBack: 90,
    legFront: 122,
    kneeFront: 122,
    footFront: -85,
    legBack: -10,
    kneeBack: 6,
  },
});

// ------------------------------------------------------------------ Styles

// ------------------------------------------------------- Exotic styles
// Premium styles behind the paywall in src/data/monetization.ts.

// Dambe (Nigerian Rope-Fist): glowing rope-wrapped rear fist, lead arm as a shield.
const DAMBE_IDLE = pose({
  torsoLean: 6,
  head: -4,
  armFront: 88,
  elbowFront: 92,
  armBack: -55,
  elbowBack: 20,
  legFront: 28,
  kneeFront: 12,
  legBack: -26,
  kneeBack: 22,
});
const DAMBE_WINDUP = pose({
  torsoLean: 2,
  head: -5,
  armFront: 84,
  elbowFront: 90,
  armBack: -100,
  elbowBack: -35,
  legFront: 24,
  kneeFront: 14,
  legBack: -30,
  kneeBack: 26,
});
const DAMBE_IMPACT = pose({
  torsoLean: 28,
  head: -2,
  hipX: 6,
  armFront: 55,
  elbowFront: 115,
  armBack: 96,
  elbowBack: 92,
  legFront: 38,
  kneeFront: 8,
  legBack: -34,
  kneeBack: 28,
});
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
  windup: DAMBE_WINDUP,
  impact: DAMBE_IMPACT,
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
  windup: DAMBE_WINDUP,
  impact: { ...DAMBE_IMPACT, armBack: 72, elbowBack: 128, torsoLean: 24 },
});

// Kalaripayattu (Indian Vital-Point Art): high-flying mid-air split kicks.
const KALARI_IDLE = pose({
  torsoLean: 0,
  armFront: 62,
  elbowFront: 140,
  armBack: 42,
  elbowBack: 152,
  legFront: 22,
  kneeFront: 14,
  legBack: -22,
  kneeBack: 16,
});
const KALARI_WINDUP = pose({
  torsoLean: -8,
  hipY: -4,
  armFront: 20,
  elbowFront: 110,
  armBack: 10,
  elbowBack: 110,
  legFront: 70,
  kneeFront: 110,
  footFront: -40,
  legBack: -30,
  kneeBack: 30,
});
const KALARI_SPLIT_IMPACT = pose({
  torsoLean: -28,
  hipY: -14,
  armFront: -30,
  elbowFront: 70,
  armBack: -45,
  elbowBack: 60,
  legFront: 118,
  kneeFront: 122,
  footFront: -85,
  legBack: -112,
  kneeBack: -116,
  footBack: 80,
});
const KALARI_HEEL_IMPACT = pose({
  torsoLean: 20,
  hipY: -8,
  armFront: 96,
  elbowFront: 96,
  armBack: 15,
  elbowBack: 130,
  legFront: 88,
  kneeFront: 96,
  footFront: -60,
  legBack: -40,
  kneeBack: 40,
});
const KALARI_TRAIL = { trailColor: '#00F5D4', trailKind: 'nerve-sparks' as const };
const KALARI_SPLIT_KICK = makeStrike({
  id: 'kalari-split-kick',
  name: 'Air Split Kick',
  windupMs: 140,
  impactMs: 120,
  recoveryMs: 220,
  heavy: true,
  damageMult: 1,
  ...KALARI_TRAIL,
  windup: KALARI_WINDUP,
  impact: KALARI_SPLIT_IMPACT,
});
const KALARI_NERVE_PALM = makeStrike({
  id: 'kalari-nerve-palm',
  name: 'Nerve-Point Palm',
  windupMs: 90,
  impactMs: 90,
  recoveryMs: 160,
  damageMult: 1,
  ...KALARI_TRAIL,
  windup: { ...KALARI_WINDUP, hipY: -2, legFront: 40, kneeFront: 70, legBack: -22, kneeBack: 24 },
  impact: KALARI_HEEL_IMPACT,
});

// Bajiquan (Eight Extremes Fist): deep horse stance, shoulder checks, seismic stomp.
const BAJI_IDLE = pose({
  hipY: 6,
  torsoLean: 4,
  armFront: 50,
  elbowFront: 130,
  armBack: 30,
  elbowBack: 140,
  legFront: 52,
  kneeFront: 6,
  legBack: -52,
  kneeBack: -6,
});
const BAJI_WINDUP = pose({
  hipY: 8,
  hipX: -4,
  torsoLean: -4,
  armFront: 40,
  elbowFront: 150,
  armBack: 25,
  elbowBack: 150,
  legFront: 50,
  kneeFront: 10,
  legBack: -55,
  kneeBack: -8,
});
const BAJI_CHECK_IMPACT = pose({
  hipY: 4,
  hipX: 12,
  torsoLean: 34,
  head: -8,
  armFront: 28,
  elbowFront: 160,
  armBack: 20,
  elbowBack: 160,
  legFront: 62,
  kneeFront: 4,
  legBack: -46,
  kneeBack: -12,
});
const BAJI_FIST_IMPACT = pose({
  hipY: 4,
  hipX: 10,
  torsoLean: 22,
  armFront: 96,
  elbowFront: 96,
  armBack: 25,
  elbowBack: 150,
  legFront: 60,
  kneeFront: 6,
  legBack: -48,
  kneeBack: -10,
});
const BAJI_STOMP_IMPACT = pose({
  hipY: 12,
  torsoLean: 10,
  armFront: 20,
  elbowFront: 60,
  armBack: 20,
  elbowBack: 60,
  legFront: 70,
  kneeFront: 10,
  legBack: -70,
  kneeBack: -10,
});
const BAJI_TRAIL = { trailColor: '#E63946', trailKind: 'seismic-rings' as const };
const BAJI_SHOULDER_CHECK = makeStrike({
  id: 'baji-shoulder-check',
  name: 'Shoulder Check',
  windupMs: 120,
  impactMs: 110,
  recoveryMs: 180,
  heavy: true,
  damageMult: 1.25,
  ...BAJI_TRAIL,
  windup: BAJI_WINDUP,
  impact: BAJI_CHECK_IMPACT,
});
const BAJI_IRON_FIST = makeStrike({
  id: 'baji-iron-fist',
  name: 'Iron Fist',
  windupMs: 100,
  impactMs: 90,
  recoveryMs: 160,
  damageMult: 1,
  ...BAJI_TRAIL,
  windup: BAJI_WINDUP,
  impact: BAJI_FIST_IMPACT,
});
const BAJI_SEISMIC_STOMP = makeStrike({
  id: 'baji-seismic-stomp',
  name: 'Seismic Stomp',
  windupMs: 140,
  impactMs: 140,
  recoveryMs: 180,
  heavy: true,
  damageMult: 1,
  special: 'seismic-stomp',
  ...BAJI_TRAIL,
  windup: { ...BAJI_WINDUP, hipY: 2, torsoLean: -6 },
  impact: BAJI_STOMP_IMPACT,
});

// Savate (French Foot-Fighting): upright fencer lean, fast horizontal whip kicks.
const SAVATE_IDLE = pose({
  torsoLean: -2,
  head: 4,
  armFront: 25,
  elbowFront: 72,
  armBack: 58,
  elbowBack: 118,
  legFront: 30,
  kneeFront: 22,
  legBack: -24,
  kneeBack: 10,
});
const SAVATE_WINDUP = pose({
  torsoLean: -10,
  armFront: 10,
  elbowFront: 60,
  armBack: 70,
  elbowBack: 125,
  legFront: 72,
  kneeFront: 112,
  footFront: -30,
  legBack: -18,
  kneeBack: 8,
});
const SAVATE_FOUETTE_IMPACT = pose({
  torsoLean: -22,
  head: 6,
  armFront: -15,
  elbowFront: 50,
  armBack: -40,
  elbowBack: 55,
  legFront: 100,
  kneeFront: 100,
  footFront: -88,
  legBack: -14,
  kneeBack: 6,
});
const SAVATE_CHASSE_IMPACT = pose({
  torsoLean: -26,
  head: 8,
  armFront: 5,
  elbowFront: 55,
  armBack: 45,
  elbowBack: 110,
  legFront: 92,
  kneeFront: 92,
  footFront: -90,
  legBack: -12,
  kneeBack: 5,
});
const SAVATE_TRAIL = { trailColor: '#3A86FF', trailKind: 'whip-arc' as const };
const SAVATE_FOUETTE = makeStrike({
  id: 'savate-fouette',
  name: 'Fouetté Whip Kick',
  windupMs: 100,
  impactMs: 80,
  recoveryMs: 150,
  damageMult: 1,
  ...SAVATE_TRAIL,
  windup: SAVATE_WINDUP,
  impact: SAVATE_FOUETTE_IMPACT,
});
const SAVATE_CHASSE = makeStrike({
  id: 'savate-chasse',
  name: 'Chassé Kick',
  windupMs: 110,
  impactMs: 100,
  recoveryMs: 160,
  heavy: true,
  damageMult: 1.15,
  ...SAVATE_TRAIL,
  windup: SAVATE_WINDUP,
  impact: SAVATE_CHASSE_IMPACT,
});

// Ditangquan (Ground-Tumbling Boxing): drops onto the hands, then dual scissor kicks.
const DITANG_IDLE = pose({
  hipY: 6,
  torsoLean: 24,
  armFront: 62,
  elbowFront: 100,
  armBack: 42,
  elbowBack: 100,
  legFront: 64,
  kneeFront: 16,
  legBack: -46,
  kneeBack: 10,
});
const DITANG_DROP_WINDUP = pose({
  hipY: 20,
  torsoLean: 62,
  head: 20,
  armFront: 18,
  elbowFront: 4,
  armBack: 14,
  elbowBack: 2,
  legFront: 86,
  kneeFront: 70,
  legBack: -70,
  kneeBack: -60,
});
const DITANG_DROP_IMPACT = pose({
  hipY: 14,
  torsoLean: 46,
  head: 12,
  armFront: 16,
  elbowFront: 6,
  armBack: 12,
  elbowBack: 4,
  legFront: 108,
  kneeFront: 112,
  footFront: -80,
  legBack: -84,
  kneeBack: -84,
});
const DITANG_SCISSOR_WINDUP = pose({
  hipY: 18,
  torsoLean: 58,
  head: 16,
  armFront: 16,
  elbowFront: 5,
  armBack: 12,
  elbowBack: 3,
  legFront: 70,
  kneeFront: 88,
  legBack: -58,
  kneeBack: -80,
});
const DITANG_SCISSOR_IMPACT = pose({
  hipY: -10,
  torsoLean: -18,
  head: -4,
  armFront: -30,
  elbowFront: 80,
  armBack: -40,
  elbowBack: 75,
  legFront: 122,
  kneeFront: 126,
  footFront: -85,
  legBack: -108,
  kneeBack: -112,
  footBack: 80,
});
const DITANG_TRAIL = { trailColor: '#8338EC', trailKind: 'scissor-arcs' as const };
const DITANG_DROP = makeStrike({
  id: 'ditang-drop',
  name: 'Ground Drop',
  windupMs: 110,
  impactMs: 100,
  recoveryMs: 170,
  damageMult: 1,
  ...DITANG_TRAIL,
  windup: DITANG_DROP_WINDUP,
  impact: DITANG_DROP_IMPACT,
});
const DITANG_SCISSOR = makeStrike({
  id: 'ditang-scissor',
  name: 'Dual Scissor Kick',
  windupMs: 110,
  impactMs: 130,
  recoveryMs: 190,
  heavy: true,
  damageMult: 1.15,
  ...DITANG_TRAIL,
  windup: DITANG_SCISSOR_WINDUP,
  impact: DITANG_SCISSOR_IMPACT,
});

// Panantukan (Filipino Limb Destruction): rapid low-centerline hammer-fists and elbow chops.
const PAN_IDLE = pose({
  torsoLean: 14,
  head: -4,
  armFront: 58,
  elbowFront: 120,
  armBack: 50,
  elbowBack: 118,
  legFront: 22,
  kneeFront: 18,
  legBack: -20,
  kneeBack: 18,
});
const PAN_HAMMER_WINDUP = pose({
  torsoLean: 8,
  armFront: 60,
  elbowFront: 120,
  armBack: 128,
  elbowBack: 168,
  legFront: 22,
  kneeFront: 18,
  legBack: -20,
  kneeBack: 18,
});
const PAN_HAMMER_IMPACT = pose({
  torsoLean: 24,
  head: -6,
  armFront: 62,
  elbowFront: 118,
  armBack: 48,
  elbowBack: 12,
  legFront: 28,
  kneeFront: 12,
  legBack: -26,
  kneeBack: 22,
});
const PAN_ELBOW_WINDUP = pose({
  torsoLean: 10,
  armFront: 96,
  elbowFront: 164,
  armBack: 52,
  elbowBack: 120,
  legFront: 22,
  kneeFront: 18,
  legBack: -20,
  kneeBack: 18,
});
const PAN_ELBOW_IMPACT = pose({
  torsoLean: 26,
  head: -8,
  armFront: 82,
  elbowFront: 24,
  armBack: 44,
  elbowBack: 118,
  legFront: 30,
  kneeFront: 10,
  legBack: -26,
  kneeBack: 22,
});
const PAN_TRAIL = { trailColor: '#FFBE0B', trailKind: 'hammer-strikes' as const };
const PAN_HAMMER_FIST = makeStrike({
  id: 'pan-hammer-fist',
  name: 'Hammer Fist',
  windupMs: 45,
  impactMs: 70,
  recoveryMs: 95,
  damageMult: 1,
  ...PAN_TRAIL,
  windup: PAN_HAMMER_WINDUP,
  impact: PAN_HAMMER_IMPACT,
});
const PAN_ELBOW_CHOP = makeStrike({
  id: 'pan-elbow-chop',
  name: 'Elbow Chop',
  windupMs: 45,
  impactMs: 70,
  recoveryMs: 95,
  damageMult: 1,
  ...PAN_TRAIL,
  windup: PAN_ELBOW_WINDUP,
  impact: PAN_ELBOW_IMPACT,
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
    strikes: [MT_ELBOW_KNEE],
    specials: { flyingKnee: MT_FLYING_KNEE, counter: MT_ELBOW_KNEE },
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
    strikes: [WC_CHAIN_A, WC_CHAIN_B],
    specials: { counter: WC_COUNTER },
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
    idle: BOXING_IDLE,
    strikes: [KB_PUNCH, KB_KICK],
    specials: { counter: KB_PUNCH },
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
    idle: MT_IDLE,
    strikes: [LW_ELBOW, LW_HEADBUTT],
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
    idle: WC_IDLE,
    strikes: [JKD_JAB, JKD_KICK],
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
    strikes: [DAMBE_ROPE_FIST, DAMBE_ROPE_HOOK],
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
    strikes: [KALARI_SPLIT_KICK, KALARI_NERVE_PALM],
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
    strikes: [BAJI_SHOULDER_CHECK, BAJI_IRON_FIST],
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
    strikes: [SAVATE_FOUETTE, SAVATE_CHASSE],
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
    strikes: [DITANG_DROP, DITANG_SCISSOR],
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
    strikes: [PAN_HAMMER_FIST, PAN_ELBOW_CHOP],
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
