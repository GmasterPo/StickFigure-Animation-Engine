import Decimal from 'break_infinity.js';
import { STYLES, type StyleId } from '../data/styles';

/**
 * Style mastery: independent XP and level per martial art, belt ranks and the
 * permanent (Green / Brown belt) global cross-style bonuses.
 */

export const MAX_STYLE_LEVEL = 200;
export const BASE_XP_PER_LEVEL = 30;
export const XP_LEVEL_GROWTH = 1.07;
export const BASE_XP_PER_KILL = 8;
export const XP_KILL_GROWTH = 1.15;

export type BeltId = 'white' | 'yellow' | 'green' | 'blue' | 'brown' | 'black';

export interface BeltDef {
  id: BeltId;
  name: string;
  level: number;
  /** Belt band colour. */
  color: string;
  /** Tie / edge colour. */
  edge: string;
  /** Text colour that reads on the belt colour. */
  ink: string;
}

export const BELTS: BeltDef[] = [
  { id: 'white', name: 'White', level: 1, color: '#f1f5f9', edge: '#94a3b8', ink: '#0f172a' },
  { id: 'yellow', name: 'Yellow', level: 10, color: '#facc15', edge: '#a16207', ink: '#1c1917' },
  { id: 'green', name: 'Green', level: 25, color: '#22c55e', edge: '#15803d', ink: '#052e16' },
  { id: 'blue', name: 'Blue', level: 50, color: '#3b82f6', edge: '#1d4ed8', ink: '#eff6ff' },
  { id: 'brown', name: 'Brown', level: 100, color: '#92400e', edge: '#451a03', ink: '#fef3c7' },
  { id: 'black', name: 'Black', level: 200, color: '#1f2937', edge: '#0b0f19', ink: '#f8fafc' },
];

export interface MasteryProgress {
  xp: string;
  level: number;
}

/** Current mastery per style (all base styles, hybrids and exotics). */
export type MasteryRecord = Record<StyleId, MasteryProgress>;

/** XP required to advance FROM `level` to `level + 1`. */
export function xpToNextLevel(level: number): Decimal {
  return new Decimal(BASE_XP_PER_LEVEL).mul(Decimal.pow(XP_LEVEL_GROWTH, Math.max(0, level - 1)));
}

/** Style XP granted for defeating one enemy on `wave`. */
export function xpForKill(wave: number): Decimal {
  return new Decimal(BASE_XP_PER_KILL).mul(Decimal.pow(XP_KILL_GROWTH, Math.max(0, wave - 1)));
}

/** Belt rank for a style level. */
export function beltForLevel(level: number): BeltDef {
  let belt = BELTS[0];
  for (const candidate of BELTS) {
    if (level >= candidate.level) belt = candidate;
  }
  return belt;
}

/** Belt index 0..5 for a style level. */
export function beltIndexForLevel(level: number): number {
  let index = 0;
  for (let i = 0; i < BELTS.length; i += 1) {
    if (level >= BELTS[i].level) index = i;
  }
  return index;
}

/** Resolve total XP to a level (1..MAX_STYLE_LEVEL) and progress into that level. */
export function resolveXp(xp: Decimal): { level: number; into: Decimal; need: Decimal } {
  let safeXp = xp;
  try {
    // Corrupt or non-finite XP is treated as zero so the loop always terminates.
    if (!xp || !Number.isFinite(xp.m) || !Number.isFinite(xp.e) || xp.lt(0)) safeXp = new Decimal(0);
  } catch {
    safeXp = new Decimal(0);
  }
  let level = 1;
  let spent = new Decimal(0);
  let need = xpToNextLevel(1);
  // Hard iteration bound: MAX_STYLE_LEVEL caps the loop even if the curve changes.
  let steps = 0;
  while (level < MAX_STYLE_LEVEL && steps < MAX_STYLE_LEVEL) {
    steps += 1;
    need = xpToNextLevel(level);
    const next = spent.add(need);
    if (safeXp.lt(next)) break;
    spent = next;
    level += 1;
  }
  if (level >= MAX_STYLE_LEVEL) return { level: MAX_STYLE_LEVEL, into: new Decimal(1), need: new Decimal(1) };
  return { level, into: safeXp.sub(spent), need };
}

/** Numeric cross-style bonuses a Green or Brown Belt can grant to every style. */
export interface MasteryModifiers {
  attackSpeedPct: number;
  attackPowerPct: number;
  critDamageAdd: number;
  critChanceAdd: number;
  evasionAdd: number;
  parryAdd: number;
  armorPierceAdd: number;
  reachAdd: number;
  goldPct: number;
  xpPct: number;
}

export interface StyleMasteryBonusDef {
  id: string;
  styleId: StyleId;
  tier: 'green' | 'brown';
  label: string;
  mods: Partial<MasteryModifiers>;
}

/**
 * Permanent cross-style mastery bonuses. A Green bonus is active once the
 * style has reached Green Belt (Lv. 25) at least once (peak level), a Brown
 * bonus once it has reached Brown Belt (Lv. 100) at least once. Both survive
 * Dan Promotions. Base styles keep their original Green bonuses; Hybrids have
 * none; Exotic styles have both a Green and a Brown bonus.
 */
export const STYLE_MASTERY_BONUSES: StyleMasteryBonusDef[] = [
  { id: 'boxing-green', styleId: 'boxing', tier: 'green', label: 'Attack Speed +10%', mods: { attackSpeedPct: 0.1 } },
  { id: 'taekwondo-green', styleId: 'taekwondo', tier: 'green', label: 'Crit Damage +15%', mods: { critDamageAdd: 0.15 } },
  { id: 'muaythai-green', styleId: 'muaythai', tier: 'green', label: 'Attack Power +15%', mods: { attackPowerPct: 0.15 } },
  { id: 'wingchun-green', styleId: 'wingchun', tier: 'green', label: 'Evasion & Parry +10%', mods: { evasionAdd: 0.1, parryAdd: 0.1 } },
  { id: 'karate-green', styleId: 'karate', tier: 'green', label: 'Attack Power +10%', mods: { attackPowerPct: 0.1 } },
  { id: 'judo-green', styleId: 'judo', tier: 'green', label: 'Attack Power +10%', mods: { attackPowerPct: 0.1 } },
  // Exotic styles: Green (Lv. 25) and Brown (Lv. 100) permanent bonuses.
  { id: 'dambe-green', styleId: 'dambe', tier: 'green', label: 'Armor Pierce +5%', mods: { armorPierceAdd: 0.05 } },
  { id: 'dambe-brown', styleId: 'dambe', tier: 'brown', label: 'Attack Power +10%', mods: { attackPowerPct: 0.1 } },
  { id: 'kalaripayattu-green', styleId: 'kalaripayattu', tier: 'green', label: 'Crit Chance +5%', mods: { critChanceAdd: 0.05 } },
  { id: 'kalaripayattu-brown', styleId: 'kalaripayattu', tier: 'brown', label: 'Crit Damage +20%', mods: { critDamageAdd: 0.2 } },
  { id: 'bajiquan-green', styleId: 'bajiquan', tier: 'green', label: 'Attack Power +10%', mods: { attackPowerPct: 0.1 } },
  { id: 'bajiquan-brown', styleId: 'bajiquan', tier: 'brown', label: 'Reach +10 px', mods: { reachAdd: 10 } },
  { id: 'savate-green', styleId: 'savate', tier: 'green', label: 'Reach +5 px', mods: { reachAdd: 5 } },
  { id: 'savate-brown', styleId: 'savate', tier: 'brown', label: 'Attack Speed +10%', mods: { attackSpeedPct: 0.1 } },
  { id: 'ditangquan-green', styleId: 'ditangquan', tier: 'green', label: 'Evasion +5%', mods: { evasionAdd: 0.05 } },
  { id: 'ditangquan-brown', styleId: 'ditangquan', tier: 'brown', label: 'Gold Gain +10%', mods: { goldPct: 0.1 } },
  { id: 'panantukan-green', styleId: 'panantukan', tier: 'green', label: 'Gold Gain +10%', mods: { goldPct: 0.1 } },
  { id: 'panantukan-brown', styleId: 'panantukan', tier: 'brown', label: 'Style XP +10%', mods: { xpPct: 0.1 } },
];

/** Style level required for a mastery bonus tier. */
export function masteryTierLevel(tier: 'green' | 'brown'): number {
  return tier === 'green' ? BELTS[2].level : BELTS[4].level;
}

export type GlobalMasteryBonuses = MasteryModifiers & {
  /** Whether any Green Belt (or higher) is owned. */
  anyGreen: boolean;
  /** Styles whose peak level has reached Green Belt (Lv. 25) at least once. */
  greenStyles: StyleId[];
  /** Styles whose peak level has reached Brown Belt (Lv. 100) at least once. */
  brownStyles: StyleId[];
};

/**
 * Permanent bonuses from Green and Brown Belt mastery. These apply to every
 * style, even the ones that are not equipped, and stay active after a Dan
 * Promotion because they use the peak (all-time highest) level per style.
 */
export function globalMasteryBonuses(
  mastery: Record<string, MasteryProgress>,
  peak: Record<string, number> = {},
): GlobalMasteryBonuses {
  const effectiveLevel = (id: string): number =>
    Math.max(Number(mastery?.[id]?.level) || 1, Number(peak?.[id]) || 1);
  const mods: MasteryModifiers = {
    attackSpeedPct: 0,
    attackPowerPct: 0,
    critDamageAdd: 0,
    critChanceAdd: 0,
    evasionAdd: 0,
    parryAdd: 0,
    armorPierceAdd: 0,
    reachAdd: 0,
    goldPct: 0,
    xpPct: 0,
  };
  for (const def of STYLE_MASTERY_BONUSES) {
    if (effectiveLevel(def.styleId) < masteryTierLevel(def.tier)) continue;
    for (const key of Object.keys(def.mods) as (keyof MasteryModifiers)[]) {
      mods[key] += def.mods[key] ?? 0;
    }
  }
  const greenStyles = STYLES.filter((style) => !style.hybrid && effectiveLevel(style.id) >= BELTS[2].level).map(
    (style) => style.id,
  );
  const brownStyles = STYLES.filter((style) => !style.hybrid && effectiveLevel(style.id) >= BELTS[4].level).map(
    (style) => style.id,
  );
  return {
    ...mods,
    anyGreen: greenStyles.length > 0,
    greenStyles,
    brownStyles,
  };
}

/** Fresh White Belt Lv. 1 mastery entry for every style (base, hybrid and exotic). */
export function defaultMastery(): MasteryRecord {
  const record = {} as MasteryRecord;
  for (const style of STYLES) record[style.id] = { xp: '0', level: 1 };
  return record;
}
