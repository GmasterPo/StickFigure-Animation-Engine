import Decimal from 'break_infinity.js';

export type BuyMode = 1 | 10 | 25 | 'max';

export interface BuyQuote {
  count: number;
  cost: Decimal;
  affordable: boolean;
}

/** Anything with an exponential cost curve: upgrades and weapon levels. */
export interface CostCurve {
  baseCost: number;
  growthRate: number;
  maxLevel: number;
}

/** Cost of a single level: baseCost * growthRate^level. */
export function costAt(def: CostCurve, level: number): Decimal {
  return new Decimal(def.baseCost).mul(Decimal.pow(def.growthRate, level));
}

/** Geometric series cost of buying `count` levels in one batch. */
export function totalCost(def: CostCurve, level: number, count: number): Decimal {
  if (count <= 0) return new Decimal(0);
  const r = def.growthRate;
  return costAt(def, level).mul(Decimal.pow(r, count).sub(1)).div(r - 1);
}

/** Largest number of levels (up to the cap) that `gold` can buy right now. */
export function maxAffordableCount(def: CostCurve, level: number, gold: Decimal): number {
  const remaining = def.maxLevel - level;
  if (remaining <= 0) return 0;
  const first = costAt(def, level);
  if (gold.lt(first)) return 0;
  const r = def.growthRate;
  const inside = gold.mul(r - 1).div(first).add(1);
  const cap = Math.max(1, Math.min(remaining, 100000));
  let n = Math.floor(inside.log10() / Math.log10(r));
  if (!Number.isFinite(n) || n < 1) n = 1;
  n = Math.min(n, cap);
  // The log estimate is normally within a level or two, but bound the
  // correction loop so a corrupt cost curve can never spin the main thread.
  let guard = 0;
  while (n > 1 && totalCost(def, level, n).gt(gold) && guard < 32) {
    n -= 1;
    guard += 1;
  }
  if (guard >= 32) {
    // Fallback: bounded binary search (level 1 is already known affordable).
    let lo = 1;
    let hi = n;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (totalCost(def, level, mid).lte(gold)) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  }
  for (let i = 0; i < 3 && n < cap; i += 1) {
    if (totalCost(def, level, n + 1).lte(gold)) n += 1;
    else break;
  }
  return n;
}

/** Quote a purchase for a fixed amount or for MAX. */
export function quotePurchase(
  def: CostCurve,
  level: number,
  gold: Decimal,
  mode: BuyMode,
): BuyQuote {
  const capacity = Math.max(0, def.maxLevel - level);
  let count: number;
  if (mode === 'max') count = maxAffordableCount(def, level, gold);
  else count = Math.min(mode, capacity);
  count = Math.max(0, count);
  const cost = totalCost(def, level, count);
  return { count, cost, affordable: count > 0 && gold.gte(cost) };
}
