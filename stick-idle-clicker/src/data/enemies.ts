import { makeStrike, pose, type JointPose, type StrikeDef, type StyleId } from './styles';

export type EnemyId = 'brawler' | 'shielder' | 'assassin' | 'brute' | 'acrobat';

export type EnemyEmblem = 'fist' | 'shield' | 'dagger' | 'club' | 'bolt';
export type EnemyWeapon = 'none' | 'club' | 'daggers' | 'shield';

/** Pattern tags read by the engine's player-combat-data selection. */
export type EnemyPatternTag = 'combo' | 'finisher' | 'fast';

export interface EnemyAttackStep {
  /** Strike id inside the archetype's `strikes` list. */
  strike: string;
  /** Pause after the previous step ends before this step starts (seconds). */
  gap?: number;
}

export interface EnemyAttackPattern {
  id: string;
  name: string;
  steps: EnemyAttackStep[];
  /** Base weight when the random roll picks between patterns. */
  weight: number;
  /** `combo` breaks avoidance, `finisher` punishes low hero HP, `fast` pressures slow/committed heroes. */
  tags?: EnemyPatternTag[];
  /** Multiplier on the archetype attack interval after the full pattern resolves. */
  cooldownMult?: number;
}

export interface EnemyArchetype {
  id: EnemyId;
  name: string;
  short: string;
  /** Colored indicator shown above the enemy and used for its HP bar. */
  badge: string;
  emblem: EnemyEmblem;
  near: string;
  far: string;
  head: string;
  accent: string;
  /** Optional glow colour (Shadows / Acrobats). */
  glow?: string;
  hpMult: number;
  goldMult: number;
  speedMult: number;
  /** 1.4 for the Iron Brute. */
  scale: number;
  /** Stroke width multiplier. */
  strokeMult: number;
  /** Seconds between attacks. */
  attackInterval: number;
  minWave: number;
  weight: number;
  packMin: number;
  packMax: number;
  /** Riot Shielder: frontal damage reduction for non-armor-piercing hits (0.80). */
  shieldReduction?: number;
  /** Martial arts that counter this archetype: 1.5x damage and +50% Style XP. */
  counters: StyleId[];
  /** Acrobat: off-screen charge multiplier (2 = 2x speed). */
  chargeMult?: number;
  weapon: EnemyWeapon;
  idle: JointPose;
  knocked: JointPose;
  strikes: StrikeDef[];
  /** Attack sequences the archetype cycles through; each step picks one of `strikes`. */
  patterns: EnemyAttackPattern[];
}

/** Look up a strike by id inside an archetype (falls back to its first strike). */
export function enemyStrike(archetype: EnemyArchetype, id: string): StrikeDef {
  return archetype.strikes.find((strike) => strike.id === id) ?? archetype.strikes[0];
}

const BASE_KNOCKED = pose({
  torsoLean: -22,
  armFront: 150,
  elbowFront: 120,
  armBack: -30,
  elbowBack: 20,
  legFront: 60,
  kneeFront: 95,
  legBack: -35,
  kneeBack: -15,
});

const BRAWLER_TRAIL = { trailColor: '#fb923c', trailKind: 'jab-streaks' as const };
const SHIELDER_TRAIL = { trailColor: '#60a5fa', trailKind: 'jab-streaks' as const };
const ASSASSIN_STAB_TRAIL = { trailColor: '#c084fc', trailKind: 'jab-streaks' as const };
const ASSASSIN_SLASH_TRAIL = { trailColor: '#c084fc', trailKind: 'slash-marks' as const };
const BRUTE_TRAIL = { trailColor: '#ef4444', trailKind: 'jab-streaks' as const };
const ACROBAT_KICK_TRAIL = { trailColor: '#a3e635', trailKind: 'side-arc' as const };
const ACROBAT_SPIN_TRAIL = { trailColor: '#a3e635', trailKind: 'crescent-arc' as const };

export const ENEMIES: EnemyArchetype[] = [
  {
    id: 'brawler',
    name: 'Street Brawler',
    short: 'Brawler',
    badge: '#fb923c',
    emblem: 'fist',
    near: '#fdba74',
    far: '#b45309',
    head: '#fed7aa',
    accent: '#fb923c',
    hpMult: 1,
    goldMult: 0.55,
    speedMult: 1,
    scale: 1,
    strokeMult: 1,
    attackInterval: 1.5,
    minWave: 1,
    weight: 30,
    packMin: 3,
    packMax: 5,
    counters: ['taekwondo', 'bajiquan', 'kickboxing'],
    weapon: 'none',
    idle: pose({
      torsoLean: 9,
      armFront: 45,
      elbowFront: 140,
      armBack: 35,
      elbowBack: 150,
      legFront: 22,
      kneeFront: 12,
      legBack: -18,
      kneeBack: 16,
    }),
    knocked: BASE_KNOCKED,
    strikes: [
      makeStrike({
        id: 'haymaker',
        name: 'Haymaker',
        windupMs: 260,
        impactMs: 200,
        recoveryMs: 200,
        heavy: true,
        damageMult: 1,
        ...BRAWLER_TRAIL,
        windup: {
          hipX: -2,
          torsoLean: -4,
          head: 2,
          armFront: 28,
          elbowFront: 155,
          armBack: 55,
          elbowBack: 160,
          legFront: 18,
          kneeFront: 18,
          legBack: -14,
          kneeBack: 20,
        },
        impact: {
          hipX: 5,
          torsoLean: 26,
          head: -3,
          armFront: 96,
          elbowFront: 92,
          armBack: -18,
          elbowBack: 118,
          legFront: 36,
          kneeFront: 16,
          legBack: -32,
          kneeBack: 12,
        },
      }, 'authored'),
      makeStrike({
        id: 'brawler-jab',
        name: 'Quick Jab',
        windupMs: 140,
        impactMs: 110,
        recoveryMs: 140,
        damageMult: 0.7,
        ...BRAWLER_TRAIL,
        windup: {
          hipX: -1.5,
          torsoLean: 8,
          armFront: 40,
          elbowFront: 145,
          armBack: 42,
          elbowBack: 152,
          legFront: 20,
          kneeFront: 14,
          legBack: -16,
          kneeBack: 18,
        },
        impact: {
          hipX: 3.5,
          torsoLean: 16,
          armFront: 102,
          elbowFront: 98,
          armBack: 20,
          elbowBack: 150,
          legFront: 28,
          kneeFront: 12,
          legBack: -24,
          kneeBack: 18,
        },
      }, 'authored'),
    ],
    patterns: [
      {
        id: 'brawler-haymaker',
        name: 'Haymaker',
        steps: [{ strike: 'haymaker' }],
        weight: 3,
        tags: ['finisher'],
      },
      {
        id: 'brawler-jab-haymaker',
        name: 'Jab, Haymaker',
        steps: [{ strike: 'brawler-jab' }, { strike: 'haymaker', gap: 0.16 }],
        weight: 2,
        tags: ['combo'],
        cooldownMult: 1.15,
      },
      {
        id: 'brawler-jab-jab',
        name: 'Double Jab',
        steps: [{ strike: 'brawler-jab' }, { strike: 'brawler-jab', gap: 0.12 }],
        weight: 2,
        tags: ['combo', 'fast'],
      },
    ],
  },
  {
    id: 'shielder',
    name: 'Riot Shielder',
    short: 'Shielder',
    badge: '#60a5fa',
    emblem: 'shield',
    near: '#bfdbfe',
    far: '#3b82f6',
    head: '#dbeafe',
    accent: '#60a5fa',
    hpMult: 1.4,
    goldMult: 1.35,
    speedMult: 0.85,
    scale: 1.02,
    strokeMult: 1.1,
    attackInterval: 2.1,
    minWave: 2,
    weight: 20,
    packMin: 1,
    packMax: 1,
    shieldReduction: 0.8,
    counters: ['muaythai', 'dambe', 'lethwei'],
    weapon: 'shield',
    idle: pose({
      torsoLean: 6,
      armFront: 70,
      elbowFront: 100,
      armBack: 40,
      elbowBack: 140,
      legFront: 20,
      kneeFront: 8,
      legBack: -18,
      kneeBack: 14,
    }),
    knocked: BASE_KNOCKED,
    strikes: [
      makeStrike({
        id: 'shield-bash',
        name: 'Shield Bash',
        windupMs: 300,
        impactMs: 180,
        recoveryMs: 260,
        heavy: true,
        damageMult: 1,
        ...SHIELDER_TRAIL,
        windup: {
          hipX: -2.5,
          torsoLean: -4,
          armFront: 58,
          elbowFront: 104,
          armBack: 50,
          elbowBack: 148,
          legFront: 18,
          kneeFront: 14,
          legBack: -16,
          kneeBack: 20,
        },
        impact: {
          hipX: 5,
          torsoLean: 20,
          armFront: 92,
          elbowFront: 78,
          armBack: 15,
          elbowBack: 140,
          legFront: 34,
          kneeFront: 14,
          legBack: -30,
          kneeBack: 12,
        },
      }, 'authored'),
      makeStrike({
        id: 'shield-shove',
        name: 'Shield Shove',
        windupMs: 220,
        impactMs: 140,
        recoveryMs: 200,
        damageMult: 0.6,
        ...SHIELDER_TRAIL,
        windup: {
          hipX: -1.5,
          torsoLean: 2,
          armFront: 66,
          elbowFront: 102,
          armBack: 44,
          elbowBack: 144,
          legFront: 20,
          kneeFront: 10,
          legBack: -18,
          kneeBack: 16,
        },
        impact: {
          hipX: 4,
          torsoLean: 14,
          armFront: 88,
          elbowFront: 82,
          armBack: 24,
          elbowBack: 146,
          legFront: 30,
          kneeFront: 12,
          legBack: -26,
          kneeBack: 14,
        },
      }, 'authored'),
    ],
    patterns: [
      {
        id: 'shielder-bash',
        name: 'Shield Bash',
        steps: [{ strike: 'shield-bash' }],
        weight: 3,
        tags: ['finisher'],
      },
      {
        id: 'shielder-shove-bash',
        name: 'Shove, Bash',
        steps: [{ strike: 'shield-shove' }, { strike: 'shield-bash', gap: 0.28 }],
        weight: 2,
        tags: ['combo'],
        cooldownMult: 1.15,
      },
      {
        id: 'shielder-shove',
        name: 'Shield Shove',
        steps: [{ strike: 'shield-shove' }],
        weight: 2,
        tags: ['fast'],
        cooldownMult: 0.9,
      },
    ],
  },
  {
    id: 'assassin',
    name: 'Shadow Assassin',
    short: 'Assassin',
    badge: '#c084fc',
    emblem: 'dagger',
    near: '#3b3558',
    far: '#221d3d',
    head: '#3b3558',
    accent: '#c084fc',
    glow: '#7c3aed',
    hpMult: 0.8,
    goldMult: 1,
    speedMult: 1.7,
    scale: 0.94,
    strokeMult: 0.95,
    attackInterval: 0.8,
    minWave: 3,
    weight: 18,
    packMin: 1,
    packMax: 2,
    counters: ['wingchun', 'savate', 'jeetkunedo'],
    weapon: 'daggers',
    idle: pose({
      torsoLean: 16,
      armFront: 55,
      elbowFront: 120,
      armBack: 45,
      elbowBack: 130,
      legFront: 28,
      kneeFront: 8,
      legBack: -24,
      kneeBack: 18,
    }),
    knocked: BASE_KNOCKED,
    strikes: [
      makeStrike({
        id: 'quick-stab',
        name: 'Quick Stab',
        windupMs: 110,
        impactMs: 90,
        recoveryMs: 120,
        damageMult: 1,
        ...ASSASSIN_STAB_TRAIL,
        windup: {
          hipX: -2,
          torsoLean: 8,
          head: 2,
          armFront: 46,
          elbowFront: 125,
          armBack: 62,
          elbowBack: 112,
          legFront: 22,
          kneeFront: 16,
          legBack: -18,
          kneeBack: 22,
        },
        impact: {
          hipX: 5,
          torsoLean: 24,
          head: -2,
          armFront: 100,
          elbowFront: 96,
          armBack: 8,
          elbowBack: 145,
          legFront: 36,
          kneeFront: 12,
          legBack: -30,
          kneeBack: 12,
        },
      }, 'authored'),
      makeStrike({
        id: 'shadow-slash',
        name: 'Shadow Slash',
        windupMs: 200,
        impactMs: 110,
        recoveryMs: 170,
        damageMult: 1.35,
        ...ASSASSIN_SLASH_TRAIL,
        windup: {
          hipX: -2.5,
          spin: -8,
          torsoLean: 6,
          armFront: 36,
          elbowFront: 132,
          armBack: 66,
          elbowBack: 108,
          legFront: 24,
          kneeFront: 16,
          legBack: -20,
          kneeBack: 20,
        },
        impact: {
          hipX: 5,
          spin: -12,
          torsoLean: 28,
          armFront: 108,
          elbowFront: 74,
          armBack: -12,
          elbowBack: 150,
          legFront: 38,
          kneeFront: 14,
          legBack: -32,
          kneeBack: 10,
        },
      }, 'authored'),
    ],
    patterns: [
      {
        id: 'assassin-stab',
        name: 'Quick Stab',
        steps: [{ strike: 'quick-stab' }],
        weight: 3,
        tags: ['fast'],
        cooldownMult: 0.85,
      },
      {
        id: 'assassin-flurry',
        name: 'Triple Stab',
        steps: [
          { strike: 'quick-stab' },
          { strike: 'quick-stab', gap: 0.1 },
          { strike: 'quick-stab', gap: 0.12 },
        ],
        weight: 2,
        tags: ['combo', 'fast'],
        cooldownMult: 1.2,
      },
      {
        id: 'assassin-slash',
        name: 'Shadow Slash',
        steps: [{ strike: 'shadow-slash' }],
        weight: 2,
        tags: ['finisher'],
        cooldownMult: 1.05,
      },
    ],
  },
  {
    id: 'brute',
    name: 'Iron Brute',
    short: 'Brute',
    badge: '#ef4444',
    emblem: 'club',
    near: '#e7d9c4',
    far: '#8a7f70',
    head: '#f0e6d6',
    accent: '#ef4444',
    hpMult: 2.7,
    goldMult: 2.3,
    speedMult: 0.6,
    scale: 1.4,
    strokeMult: 1.55,
    attackInterval: 2.8,
    minWave: 4,
    weight: 14,
    packMin: 1,
    packMax: 1,
    counters: ['boxing', 'ditangquan', 'panantukan'],
    weapon: 'club',
    idle: pose({
      torsoLean: 8,
      armFront: 35,
      elbowFront: 120,
      armBack: 30,
      elbowBack: 130,
      legFront: 26,
      kneeFront: 14,
      legBack: -22,
      kneeBack: 16,
    }),
    knocked: BASE_KNOCKED,
    strikes: [
      makeStrike({
        id: 'club-smash',
        name: 'Club Smash',
        windupMs: 520,
        impactMs: 180,
        recoveryMs: 420,
        heavy: true,
        damageMult: 1,
        ...BRUTE_TRAIL,
        windup: {
          hipX: -3,
          spin: -6,
          torsoLean: -12,
          head: 4,
          armFront: 166,
          elbowFront: 172,
          armBack: 28,
          elbowBack: 140,
          legFront: 20,
          kneeFront: 18,
          legBack: -16,
          kneeBack: 22,
        },
        impact: {
          hipX: 6,
          spin: 4,
          torsoLean: 34,
          head: -4,
          armFront: 74,
          elbowFront: 78,
          armBack: 58,
          elbowBack: 112,
          legFront: 38,
          kneeFront: 16,
          legBack: -34,
          kneeBack: 10,
        },
      }, 'authored'),
      makeStrike({
        id: 'club-sweep',
        name: 'Club Sweep',
        windupMs: 340,
        impactMs: 170,
        recoveryMs: 280,
        damageMult: 0.85,
        ...BRUTE_TRAIL,
        windup: {
          hipX: -2,
          torsoLean: 2,
          armFront: 124,
          elbowFront: 150,
          armBack: 18,
          elbowBack: 118,
          legFront: 24,
          kneeFront: 16,
          legBack: -20,
          kneeBack: 18,
        },
        impact: {
          hipX: 5,
          spin: -15,
          torsoLean: 26,
          armFront: 54,
          elbowFront: 92,
          armBack: 74,
          elbowBack: 120,
          legFront: 36,
          kneeFront: 14,
          legBack: -30,
          kneeBack: 12,
        },
      }, 'authored'),
    ],
    patterns: [
      {
        id: 'brute-smash',
        name: 'Club Smash',
        steps: [{ strike: 'club-smash' }],
        weight: 3,
        tags: ['finisher'],
      },
      {
        id: 'brute-sweep-smash',
        name: 'Sweep, Smash',
        steps: [{ strike: 'club-sweep' }, { strike: 'club-smash', gap: 0.3 }],
        weight: 2,
        tags: ['combo', 'fast'],
        cooldownMult: 1.15,
      },
    ],
  },
  {
    id: 'acrobat',
    name: 'Acrobat Vaulter',
    short: 'Acrobat',
    badge: '#a3e635',
    emblem: 'bolt',
    near: '#d9f99d',
    far: '#65a30d',
    head: '#ecfccb',
    accent: '#a3e635',
    glow: '#a3e635',
    hpMult: 0.75,
    goldMult: 0.9,
    speedMult: 1,
    scale: 0.96,
    strokeMult: 1,
    attackInterval: 1.2,
    minWave: 5,
    weight: 18,
    packMin: 1,
    packMax: 2,
    chargeMult: 2,
    counters: ['savate', 'wingchun', 'jeetkunedo'],
    weapon: 'none',
    idle: pose({
      torsoLean: 26,
      armFront: 25,
      elbowFront: 80,
      armBack: 15,
      elbowBack: 70,
      legFront: 30,
      kneeFront: 20,
      legBack: -30,
      kneeBack: 25,
    }),
    knocked: BASE_KNOCKED,
    strikes: [
      makeStrike({
        id: 'flying-kick',
        name: 'Flying Kick',
        windupMs: 140,
        impactMs: 110,
        recoveryMs: 180,
        damageMult: 1,
        ...ACROBAT_KICK_TRAIL,
        windup: {
          hipX: -2,
          torsoLean: 12,
          armFront: 18,
          elbowFront: 84,
          armBack: 8,
          elbowBack: 74,
          legFront: 86,
          kneeFront: 56,
          legBack: -10,
          kneeBack: 12,
        },
        impact: {
          hipX: 6,
          hipY: -7,
          torsoLean: -24,
          head: 4,
          armFront: -16,
          elbowFront: 62,
          armBack: -28,
          elbowBack: 72,
          legFront: 114,
          kneeFront: 118,
          legBack: -18,
          kneeBack: 8,
        },
      }, 'authored'),
      makeStrike({
        id: 'spin-kick',
        name: 'Spin Kick',
        windupMs: 190,
        impactMs: 120,
        recoveryMs: 210,
        damageMult: 1.15,
        ...ACROBAT_SPIN_TRAIL,
        windup: {
          hipX: -2,
          spin: 12,
          torsoLean: 8,
          armFront: 32,
          elbowFront: 92,
          armBack: 22,
          elbowBack: 82,
          legFront: 76,
          kneeFront: 36,
          legBack: -12,
          kneeBack: 14,
        },
        impact: {
          hipX: 6,
          hipY: -6,
          spin: -52,
          torsoLean: -10,
          armFront: 8,
          elbowFront: 80,
          armBack: -8,
          elbowBack: 74,
          legFront: 116,
          kneeFront: 112,
          legBack: -16,
          kneeBack: 10,
        },
      }, 'authored'),
    ],
    patterns: [
      {
        id: 'acrobat-flying-kick',
        name: 'Flying Kick',
        steps: [{ strike: 'flying-kick' }],
        weight: 3,
        tags: ['fast'],
      },
      {
        id: 'acrobat-double-kick',
        name: 'Kick, Spin Kick',
        steps: [{ strike: 'flying-kick' }, { strike: 'spin-kick', gap: 0.16 }],
        weight: 2,
        tags: ['combo', 'finisher'],
        cooldownMult: 1.15,
      },
      {
        id: 'acrobat-spin-kick',
        name: 'Spin Kick',
        steps: [{ strike: 'spin-kick' }],
        weight: 1,
        tags: ['finisher'],
      },
    ],
  },
];

export const ENEMY_BY_ID = Object.fromEntries(ENEMIES.map((enemy) => [enemy.id, enemy])) as Record<
  EnemyId,
  EnemyArchetype
>;
