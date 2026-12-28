import Decimal from 'break_infinity.js';
import { STYLES, type StyleId } from '../data/styles';
import type { CostCurve } from './upgrades';

/**
 * Dojo Prestige ("Dan Promotion") rules and Chi Token meta-upgrades.
 * Pure data + math; the engine applies the effects in stats.ts / game.ts.
 */

/** Stage needed to open the Dojo tab. */
export const DOJO_UNLOCK_STAGE = 25;
/** Black Belts (Lv. 200) ever reached needed to open the Dojo tab. */
export const DOJO_UNLOCK_BLACK_BELTS = 2;
/** Style level of a Black Belt. */
export const BLACK_BELT_LEVEL = 200;
/** Style level where the permanent Green Belt mastery bonus starts. */
export const GREEN_BELT_LEVEL = 25;
/** Style level where the permanent Brown Belt mastery tier starts. */
export const BROWN_BELT_LEVEL = 100;

/** Chi upgrade cost growth: cost = baseCost * 1.35^level. */
export const CHI_COST_GROWTH = 1.35;

export type ChiUpgradeId = 'innerchi' | 'flowstate' | 'merchantsfavor' | 'weaponmastery' | 'mastersinstinct';

export type ChiLevels = Record<ChiUpgradeId, number>;
export type PeakMastery = Record<StyleId, number>;

export interface ChiUpgradeDef {
  id: ChiUpgradeId;
  name: string;
  tagline: string;
  description: string;
  /** Cost of the first level (0 -> 1). Each level costs x1.35. */
  baseCost: number;
  growthRate: number;
  maxLevel: number;
  color: string;
  /** Human-readable current effect at a given level. */
  effectText: (level: number) => string;
}

export const CHI_UPGRADES: ChiUpgradeDef[] = [
  {
    id: 'innerchi',
    name: 'Inner Chi',
    tagline: '+25% Attack Power per level.',
    description: 'Multiplies global Attack Power by 1.25 per level. Survives every Dan Promotion.',
    baseCost: 2,
    growthRate: CHI_COST_GROWTH,
    maxLevel: Infinity,
    color: '#f87171',
    effectText: (level) => `Global Attack Power ×${Math.pow(1.25, level).toFixed(2)}`,
  },
  {
    id: 'flowstate',
    name: 'Flow State',
    tagline: '+30% Style XP per level.',
    description: 'Multiplies Style XP earned from every defeat by 1.30 per level so Belt ranks unlock faster each run.',
    baseCost: 2,
    growthRate: CHI_COST_GROWTH,
    maxLevel: Infinity,
    color: '#38bdf8',
    effectText: (level) => `Style XP gain ×${Math.pow(1.3, level).toFixed(2)}`,
  },
  {
    id: 'merchantsfavor',
    name: "Merchant's Favor",
    tagline: '+25% Gold drops and offline gold per level.',
    description: 'Multiplies Gold from every defeated enemy and offline progress by 1.25 per level.',
    baseCost: 3,
    growthRate: CHI_COST_GROWTH,
    maxLevel: Infinity,
    color: '#f5c451',
    effectText: (level) => `Gold gain ×${Math.pow(1.25, level).toFixed(2)}`,
  },
  {
    id: 'weaponmastery',
    name: 'Weapon Mastery',
    tagline: '+10% Weapon + Style synergy power per level.',
    description:
      'Amplifies every active Weapon + Style synergy bonus by +10% per level (reach, splash, Bleed, reflect, Heavy Hook, counters, execution threshold and synergy Style XP).',
    baseCost: 3,
    growthRate: CHI_COST_GROWTH,
    maxLevel: Infinity,
    color: '#c084fc',
    effectText: (level) => `Synergy bonuses ×${(1 + 0.1 * level).toFixed(2)}`,
  },
  {
    id: 'mastersinstinct',
    name: "Master's Instinct",
    tagline: 'Unlocks Auto-Adapt: switch to an advantaged style at every Zone Shift.',
    description:
      'One-time unlock. Adds an Auto-Adapt toggle to the Dojo. While ON, the hero switches to an advantaged unlocked style automatically when a new 5-wave Combat Zone begins.',
    baseCost: 5,
    growthRate: CHI_COST_GROWTH,
    maxLevel: 1,
    color: '#34d399',
    effectText: (level) => (level >= 1 ? 'Auto-Adapt unlocked' : 'Auto-Adapt locked'),
  },
];

export const CHI_UPGRADE_BY_ID = Object.fromEntries(CHI_UPGRADES.map((def) => [def.id, def])) as Record<
  ChiUpgradeId,
  ChiUpgradeDef
>;

export function defaultChiLevels(): ChiLevels {
  return { innerchi: 0, flowstate: 0, merchantsfavor: 0, weaponmastery: 0, mastersinstinct: 0 };
}

export function defaultPeakMastery(): PeakMastery {
  const peak = {} as PeakMastery;
  for (const style of STYLES) peak[style.id] = 1;
  return peak;
}

/** Exponential cost curve for a Chi Token upgrade. */
export function chiUpgradeCurve(def: ChiUpgradeDef): CostCurve {
  return { baseCost: def.baseCost, growthRate: def.growthRate, maxLevel: def.maxLevel };
}

/** Inner Chi: multiplicative global Attack Power per level. */
export function innerChiMult(level: number): number {
  return Math.pow(1.25, Math.max(0, level));
}

/** Flow State: Style XP gain multiplier per level. */
export function flowStateMult(level: number): number {
  return Math.pow(1.3, Math.max(0, level));
}

/** Merchant's Favor: Gold drop + offline multiplier per level. */
export function merchantsFavorMult(level: number): number {
  return Math.pow(1.25, Math.max(0, level));
}

/** Weapon Mastery: multiplier applied to active synergy bonus magnitudes (1 + 0.10/level). */
export function weaponMasteryMult(level: number): number {
  return 1 + 0.1 * Math.max(0, level);
}

/**
 * Claimable Chi Tokens for a Dan Promotion:
 *   floor((bestStage / 10) ^ 1.5) * (1 + blackBelts * 0.5)
 */
export function chiTokensForPrestige(bestStage: number, blackBelts: number): Decimal {
  const stage = Math.max(0, Number(bestStage) || 0);
  const belts = Math.max(0, Math.floor(Number(blackBelts) || 0));
  if (stage <= 0) return new Decimal(0);
  const base = new Decimal(stage).div(10).pow(1.5).floor();
  return base.mul(1 + belts * 0.5);
}

/** Dojo tab availability: reached Stage 25 or earned 2 Black Belts, or already promoted. */
export function isDojoUnlocked(danRank: number, highestStageReached: number, blackBeltsEver: number): boolean {
  return danRank >= 1 || highestStageReached >= DOJO_UNLOCK_STAGE || blackBeltsEver >= DOJO_UNLOCK_BLACK_BELTS;
}

/** Ordinal Dan title: 0 -> "Unranked", 1 -> "1st Dan", 2 -> "2nd Dan", 3 -> "3rd Dan", 11 -> "11th Dan". */
export function danTitle(rank: number): string {
  const r = Math.max(0, Math.floor(Number(rank) || 0));
  if (r <= 0) return 'Unranked';
  const mod100 = r % 100;
  const mod10 = r % 10;
  let suffix = 'th';
  if (mod100 < 11 || mod100 > 13) {
    if (mod10 === 1) suffix = 'st';
    else if (mod10 === 2) suffix = 'nd';
    else if (mod10 === 3) suffix = 'rd';
  }
  return `${r}${suffix} Dan`;
}
