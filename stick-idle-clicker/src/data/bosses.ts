import { makeStrike, pose, type JointPose, type StrikeDef } from './styles';
import type { EnemyEmblem, EnemyId } from './enemies';

/**
 * Stage Boss configuration (every 10th wave).
 *
 * Bosses cycle through three archetypes, one per boss stage:
 *   Wave 10 → Ironclad Juggernaut, Wave 20 → Phantom Blade Master,
 *   Wave 30 → Crimson Grandmaster, Wave 40 → Ironclad Juggernaut, ...
 *
 * All runtime logic (countdown, telegraphed heavy attack, counter window,
 * aura, rewards) lives in `src/engine/boss.ts`. This file holds data only.
 */

export type BossId = 'juggernaut' | 'phantom' | 'crimson';

export interface BossArchetype {
  id: BossId;
  name: string;
  short: string;
  /** Role line shown under the boss name. */
  title: string;
  /** Name of the telegraphed heavy attack. */
  heavyName: string;
  /** Base enemy archetype reused for chassis fields (approach speed, emblem fallback). */
  base: EnemyId;
  badge: string;
  emblem: EnemyEmblem;
  near: string;
  far: string;
  head: string;
  accent: string;
  glow: string;
  /** Extra HP multiplier on top of the boss HP curve. */
  hpMult: number;
  /** Extra Gold multiplier on top of the 5x boss reward. */
  goldMult: number;
  /** Juggernaut: flat damage reduction that armor pierce ignores (0.7 = 70%). */
  armor?: number;
  /** Phantom: bonus damage taken from counters and parries (0.5 = +50%). */
  counterVulnerability?: number;
  /** Crimson: toggles the Chi Reflection Aura. */
  chiAura?: boolean;
  description: string;
  idle: JointPose;
  knocked: JointPose;
  /** Telegraphed heavy attack (1.2s windup). Its windup pose is held during the telegraph. */
  heavy: StrikeDef;
}

const BOSS_KNOCKED = pose({
  torsoLean: -26,
  armFront: 150,
  elbowFront: 120,
  armBack: -30,
  elbowBack: 20,
  legFront: 64,
  kneeFront: 98,
  legBack: -38,
  kneeBack: -18,
});

// ------------------------------------------------------------------ tuning

/** A Stage Boss appears every N waves. */
export const BOSS_EVERY = 10;
/** Boss stick-figure scale (1.75x a normal figure). */
export const BOSS_SCALE = 1.75;
/** Thicker stroke weight for bosses. */
export const BOSS_STROKE_MULT = 2.2;

/** Seconds on the boss countdown before the Auto-Farm fallback starts. */
export const BOSS_TIMER_SECONDS = 35;
/** Seconds between telegraphed heavy attacks. */
export const BOSS_HEAVY_EVERY = 6;
/** Telegraphed windup duration in seconds. */
export const BOSS_HEAVY_WINDUP = 1.2;
/** Perfect Counter window (seconds before the heavy attack lands). */
export const BOSS_COUNTER_WINDOW = 0.35;
/** Hit-stop freeze on a Perfect Counter (60ms). */
export const BOSS_COUNTER_HITSTOP = 0.085;
/** Perfect Counter deals 5x damage as a guaranteed critical hit (Taekwondo uses TAEKWONDO_COUNTER_DAMAGE_MULT). */
export const BOSS_COUNTER_DAMAGE_MULT = 5;
/** Brief stagger applied to the boss after a Perfect Counter. */
export const BOSS_COUNTER_STAGGER = 0.6;
/** Seconds a Stage Boss is immune to stuns after recovering from a stun (poise). */
export const BOSS_STUN_IMMUNITY_SECONDS = 4.5;
/** An early tap halves the incoming stun duration. */
export const BOSS_EARLY_TAP_STUN_MULT = 0.5;
/** Hero stun when the heavy attack is not countered. */
export const BOSS_MISS_STUN_SECONDS = 1.5;

/** Defeating a boss awards 5x standard Gold and 3x Style XP. */
export const BOSS_REWARD_GOLD_MULT = 5;
export const BOSS_REWARD_XP_MULT = 3;
/** Chance that a defeated boss drops Dojo Gems. */
export const BOSS_GEM_DROP_CHANCE = 0.25;
/** Base number of Dojo Gems in one boss drop. */
export const BOSS_GEM_DROP_AMOUNT = 1;

/** Boss HP = standard wave HP x BOSS_HP_MULT x BOSS_HP_GROWTH^tier x archetype.hpMult. */
export const BOSS_HP_MULT = 16;
/** Exponential HP growth per boss tier (Wave 10 → tier 0, Wave 20 → tier 1, ...). */
export const BOSS_HP_GROWTH = 1.3;
/** Exponential Gold reward growth per boss tier. */
export const BOSS_REWARD_GROWTH = 1.4;
/** Exponential Style XP reward growth per boss tier. */
export const BOSS_XP_GROWTH = 1.25;

/** Crimson Grandmaster: Chi Reflection Aura duration in seconds. */
export const BOSS_AURA_DURATION = 3;
/** Seconds between aura activations. */
export const BOSS_AURA_PERIOD = 8;
/** Seconds into the fight when the first aura activates. */
export const BOSS_AURA_FIRST_DELAY = 2.5;
/** While the aura is active, passive auto-attack damage is multiplied by this. */
export const BOSS_AURA_AUTO_MULT = 0.5;

/** Juggernaut armor: 70% damage reduction unless pierced. */
export const BOSS_JUGGERNAUT_ARMOR = 0.7;
/** Phantom Blade Master: +50% damage taken from counters and parries. */
export const BOSS_PHANTOM_COUNTER_VULN = 0.5;

/** Gold Counter Zone radius in world px (fixed circle around the hero). */
export const BOSS_COUNTER_ZONE_RADIUS = 36;

// -------------------------------------------------------------- archetypes

export const BOSS_IDS: BossId[] = ['juggernaut', 'phantom', 'crimson'];

export const BOSSES: BossArchetype[] = [
  {
    id: 'juggernaut',
    name: 'Ironclad Juggernaut',
    short: 'Juggernaut',
    title: 'Fortress of Iron · Stage 10, 40, 70...',
    heavyName: 'Earth-Shatter Slam',
    base: 'brute',
    badge: '#f97316',
    emblem: 'shield',
    near: '#e2d3b8',
    far: '#7b6a52',
    head: '#f1e5cf',
    accent: '#ef4444',
    glow: '#f97316',
    hpMult: 1,
    goldMult: 1.2,
    armor: BOSS_JUGGERNAUT_ARMOR,
    description: 'Heavy shield and warhammer. 70% armor reduces damage unless pierced.',
    idle: pose({
      torsoLean: 7,
      armFront: 62,
      elbowFront: 112,
      armBack: 38,
      elbowBack: 118,
      legFront: 26,
      kneeFront: 14,
      legBack: -22,
      kneeBack: 16,
    }),
    knocked: BOSS_KNOCKED,
    heavy: makeStrike({
      id: 'earth-shatter-slam',
      name: 'Earth-Shatter Slam',
      windupMs: 1200,
      impactMs: 240,
      recoveryMs: 420,
      heavy: true,
      damageMult: 1,
      trailColor: '#ef4444',
      trailKind: 'shockwave',
      windup: {
        torsoLean: -12,
        head: -8,
        armFront: 44,
        elbowFront: 108,
        armBack: 160,
        elbowBack: 170,
        legFront: 16,
        kneeFront: 12,
        legBack: -26,
        kneeBack: 20,
      },
      impact: {
        torsoLean: 32,
        head: 10,
        armFront: 70,
        elbowFront: 80,
        armBack: 58,
        elbowBack: 96,
        legFront: 30,
        kneeFront: 8,
        legBack: -28,
        kneeBack: 26,
      },
    }, 'authored'),
  },
  {
    id: 'phantom',
    name: 'Phantom Blade Master',
    short: 'Phantom',
    title: 'Iaido Ghost · Stage 20, 50, 80...',
    heavyName: 'Iaido Quick-Draw',
    base: 'assassin',
    badge: '#a78bfa',
    emblem: 'dagger',
    near: '#d8ccff',
    far: '#4a3a86',
    head: '#ece5ff',
    accent: '#c4b5fd',
    glow: '#8b5cf6',
    hpMult: 0.85,
    goldMult: 1.1,
    counterVulnerability: BOSS_PHANTOM_COUNTER_VULN,
    description: 'Fast dash attacks and an Iaido quick-draw. Takes +50% from counters and parries.',
    idle: pose({
      torsoLean: 15,
      armFront: 52,
      elbowFront: 108,
      armBack: 42,
      elbowBack: 120,
      legFront: 26,
      kneeFront: 10,
      legBack: -22,
      kneeBack: 18,
    }),
    knocked: BOSS_KNOCKED,
    heavy: makeStrike({
      id: 'iaido-quick-draw',
      name: 'Iaido Quick-Draw',
      windupMs: 1200,
      impactMs: 200,
      recoveryMs: 380,
      heavy: true,
      damageMult: 1,
      trailColor: '#c4b5fd',
      trailKind: 'slash-marks',
      windup: {
        torsoLean: 20,
        head: 6,
        armFront: 150,
        elbowFront: 168,
        armBack: 8,
        elbowBack: 66,
        legFront: 34,
        kneeFront: 46,
        legBack: -30,
        kneeBack: 22,
        hipY: -2,
      },
      impact: {
        torsoLean: 28,
        head: -6,
        armFront: 86,
        elbowFront: 38,
        armBack: 20,
        elbowBack: 100,
        legFront: 46,
        kneeFront: 30,
        legBack: -38,
        kneeBack: 14,
        hipY: 0,
      },
    }, 'authored'),
  },
  {
    id: 'crimson',
    name: 'Crimson Grandmaster',
    short: 'Crimson',
    title: 'Temple of the Red Lotus · Stage 30, 60, 90...',
    heavyName: 'Crimson Chi Palm',
    base: 'brawler',
    badge: '#f43f5e',
    emblem: 'fist',
    near: '#fda4af',
    far: '#7f1d1d',
    head: '#ffe4e6',
    accent: '#ef4444',
    glow: '#ef4444',
    hpMult: 0.95,
    goldMult: 1.3,
    chiAura: true,
    description: 'Raises a 3s Chi Reflection Aura that halves auto-attack damage. Shatter it with a Perfect Counter.',
    idle: pose({
      torsoLean: 8,
      armFront: 55,
      elbowFront: 100,
      armBack: 45,
      elbowBack: 110,
      legFront: 24,
      kneeFront: 12,
      legBack: -20,
      kneeBack: 16,
    }),
    knocked: BOSS_KNOCKED,
    heavy: makeStrike({
      id: 'crimson-chi-palm',
      name: 'Crimson Chi Palm',
      windupMs: 1200,
      impactMs: 220,
      recoveryMs: 400,
      heavy: true,
      damageMult: 1,
      trailColor: '#ef4444',
      trailKind: 'shockwave',
      windup: {
        torsoLean: -8,
        head: -6,
        armFront: -18,
        elbowFront: 46,
        armBack: -26,
        elbowBack: 48,
        legFront: 20,
        kneeFront: 20,
        legBack: -22,
        kneeBack: 22,
      },
      impact: {
        torsoLean: 18,
        head: 8,
        armFront: 90,
        elbowFront: 18,
        armBack: 82,
        elbowBack: 28,
        legFront: 30,
        kneeFront: 12,
        legBack: -24,
        kneeBack: 18,
      },
    }, 'authored'),
  },
];

export const BOSS_BY_ID = Object.fromEntries(BOSSES.map((boss) => [boss.id, boss])) as Record<
  BossId,
  BossArchetype
>;

/** True on boss stages: Wave 10, 20, 30, ... */
export function isBossWave(wave: number): boolean {
  const w = Math.floor(wave);
  return w > 0 && w % BOSS_EVERY === 0;
}

/** Boss tier: 0 at Wave 10, 1 at Wave 20, 2 at Wave 30, ... */
export function bossTierForWave(wave: number): number {
  return Math.max(0, Math.floor(Math.floor(wave) / BOSS_EVERY) - 1);
}

/** Boss archetype for a wave (cycles every 10 stages). */
export function bossIdForWave(wave: number): BossId {
  return BOSS_IDS[bossTierForWave(wave) % BOSS_IDS.length];
}

export function bossArchetypeForWave(wave: number): BossArchetype {
  return BOSS_BY_ID[bossIdForWave(wave)];
}
