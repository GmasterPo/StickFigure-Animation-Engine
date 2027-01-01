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

const ENEMY_TRAIL = { trailColor: '#f87171', trailKind: 'jab-streaks' as const };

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
        ...ENEMY_TRAIL,
        windup: {
          torsoLean: 2,
          armFront: 35,
          elbowFront: 150,
          armBack: 25,
          elbowBack: 155,
          legFront: 22,
          kneeFront: 12,
          legBack: -18,
          kneeBack: 16,
        },
        impact: {
          torsoLean: 18,
          armFront: 92,
          elbowFront: 95,
          armBack: 30,
          elbowBack: 150,
          legFront: 26,
          kneeFront: 10,
          legBack: -22,
          kneeBack: 20,
        },
      }, 'authored'),
      makeStrike({
        id: 'brawler-jab',
        name: 'Quick Jab',
        windupMs: 140,
        impactMs: 110,
        recoveryMs: 140,
        damageMult: 0.7,
        ...ENEMY_TRAIL,
        windup: {
          torsoLean: 6,
          armFront: 45,
          elbowFront: 140,
          armBack: 35,
          elbowBack: 150,
          legFront: 22,
          kneeFront: 12,
          legBack: -18,
          kneeBack: 16,
        },
        impact: {
          torsoLean: 12,
          armFront: 95,
          elbowFront: 100,
          armBack: 35,
          elbowBack: 148,
          legFront: 24,
          kneeFront: 10,
          legBack: -20,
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
        ...ENEMY_TRAIL,
        windup: {
          torsoLean: 2,
          armFront: 60,
          elbowFront: 95,
          armBack: 35,
          elbowBack: 145,
          legFront: 20,
          kneeFront: 8,
          legBack: -18,
          kneeBack: 14,
        },
        impact: {
          torsoLean: 16,
          armFront: 82,
          elbowFront: 80,
          armBack: 30,
          elbowBack: 150,
          legFront: 24,
          kneeFront: 10,
          legBack: -22,
          kneeBack: 18,
        },
      }, 'authored'),
      makeStrike({
        id: 'shield-shove',
        name: 'Shield Shove',
        windupMs: 220,
        impactMs: 140,
        recoveryMs: 200,
        damageMult: 0.6,
        ...ENEMY_TRAIL,
        windup: {
          torsoLean: 4,
          armFront: 65,
          elbowFront: 98,
          armBack: 38,
          elbowBack: 142,
          legFront: 20,
          kneeFront: 8,
          legBack: -18,
          kneeBack: 14,
        },
        impact: {
          torsoLean: 12,
          armFront: 80,
          elbowFront: 84,
          armBack: 32,
          elbowBack: 148,
          legFront: 24,
          kneeFront: 10,
          legBack: -22,
          kneeBack: 18,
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
        ...ENEMY_TRAIL,
        windup: {
          torsoLean: 10,
          armFront: 60,
          elbowFront: 110,
          armBack: 45,
          elbowBack: 130,
          legFront: 26,
          kneeFront: 12,
          legBack: -22,
          kneeBack: 18,
        },
        impact: {
          torsoLean: 20,
          armFront: 92,
          elbowFront: 96,
          armBack: 30,
          elbowBack: 140,
          legFront: 28,
          kneeFront: 8,
          legBack: -24,
          kneeBack: 20,
        },
      }, 'authored'),
      makeStrike({
        id: 'shadow-slash',
        name: 'Shadow Slash',
        windupMs: 200,
        impactMs: 110,
        recoveryMs: 170,
        damageMult: 1.35,
        ...ENEMY_TRAIL,
        windup: {
          torsoLean: 8,
          armFront: 50,
          elbowFront: 115,
          armBack: 40,
          elbowBack: 135,
          legFront: 26,
          kneeFront: 10,
          legBack: -22,
          kneeBack: 18,
        },
        impact: {
          torsoLean: 24,
          armFront: 100,
          elbowFront: 86,
          armBack: 25,
          elbowBack: 145,
          legFront: 28,
          kneeFront: 8,
          legBack: -24,
          kneeBack: 20,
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
        ...ENEMY_TRAIL,
        windup: {
          torsoLean: -6,
          armFront: 165,
          elbowFront: 170,
          armBack: 30,
          elbowBack: 140,
          legFront: 20,
          kneeFront: 14,
          legBack: -20,
          kneeBack: 16,
        },
        impact: {
          torsoLean: 30,
          armFront: 70,
          elbowFront: 80,
          armBack: 60,
          elbowBack: 110,
          legFront: 26,
          kneeFront: 8,
          legBack: -24,
          kneeBack: 24,
        },
      }, 'authored'),
      makeStrike({
        id: 'club-sweep',
        name: 'Club Sweep',
        windupMs: 340,
        impactMs: 170,
        recoveryMs: 280,
        damageMult: 0.85,
        ...ENEMY_TRAIL,
        windup: {
          torsoLean: 4,
          armFront: 120,
          elbowFront: 150,
          armBack: 20,
          elbowBack: 120,
          legFront: 26,
          kneeFront: 14,
          legBack: -22,
          kneeBack: 16,
        },
        impact: {
          torsoLean: 22,
          armFront: 55,
          elbowFront: 95,
          armBack: 70,
          elbowBack: 120,
          legFront: 26,
          kneeFront: 10,
          legBack: -24,
          kneeBack: 20,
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
        ...ENEMY_TRAIL,
        windup: {
          torsoLean: 0,
          armFront: 20,
          elbowFront: 90,
          armBack: 10,
          elbowBack: 80,
          legFront: 100,
          kneeFront: 40,
          legBack: -5,
          kneeBack: 12,
        },
        impact: {
          torsoLean: -20,
          armFront: -10,
          elbowFront: 70,
          armBack: -20,
          elbowBack: 80,
          legFront: 120,
          kneeFront: 120,
          legBack: -8,
          kneeBack: 6,
        },
      }, 'authored'),
      makeStrike({
        id: 'spin-kick',
        name: 'Spin Kick',
        windupMs: 190,
        impactMs: 120,
        recoveryMs: 210,
        damageMult: 1.15,
        ...ENEMY_TRAIL,
        windup: {
          torsoLean: 10,
          armFront: 35,
          elbowFront: 95,
          armBack: 25,
          elbowBack: 85,
          legFront: 80,
          kneeFront: 30,
          legBack: -10,
          kneeBack: 14,
        },
        impact: {
          torsoLean: -10,
          armFront: 10,
          elbowFront: 80,
          armBack: -5,
          elbowBack: 75,
          legFront: 115,
          kneeFront: 110,
          legBack: -12,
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
