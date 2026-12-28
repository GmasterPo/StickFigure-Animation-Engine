import Decimal from 'break_infinity.js';
import { BALANCE } from '../data/balance';

/** Enemy HP for a wave. Grows exponentially so waves never stop scaling. */
export function enemyHpForWave(wave: number): Decimal {
  return new Decimal(BALANCE.baseEnemyHp).mul(Decimal.pow(BALANCE.enemyHpGrowth, Math.max(0, wave - 1)));
}

/** Gold dropped by one defeated enemy on this wave. */
export function goldForWave(wave: number, goldMult: Decimal): Decimal {
  return new Decimal(BALANCE.baseGold)
    .mul(Decimal.pow(BALANCE.goldGrowth, Math.max(0, wave - 1)))
    .mul(goldMult);
}

export function enemyApproachSpeedForWave(wave: number): number {
  return Math.min(
    BALANCE.maxApproachSpeed,
    BALANCE.enemyApproachSpeed + Math.max(0, wave - 1) * BALANCE.enemyApproachPerWave,
  );
}

/**
 * Fraction of a hit that survives the Riot Shielder's frontal guard.
 * `armorPierce` is the fraction of the shield ignored (Muay Thai = 0.6).
 */
export function shieldDamageFactor(reduction: number, armorPierce: number): number {
  return Math.max(0, 1 - reduction * (1 - armorPierce));
}

/**
 * True when a Decimal is a real, non-negative, finite value (never NaN, never
 * negative and never break_infinity's overflow form that prints as "Infinity").
 */
export function isFiniteDecimal(value: Decimal | null | undefined): boolean {
  if (!value) return false;
  try {
    if (!Number.isFinite(value.m) || !Number.isFinite(value.e) || value.lt(0)) return false;
    const text = value.toString();
    return Boolean(text) && text !== 'NaN' && text !== 'Infinity' && text !== '-Infinity';
  } catch {
    return false;
  }
}

/**
 * Estimate offline gold: current DPS kills enemies at the current wave while
 * the app is closed. Rounded down to whole gold. Any non-finite input or
 * result (NaN / Infinity) falls back to 0 so offline progress can never
 * corrupt the gold balance.
 */
export function offlineGoldFor(
  elapsedSeconds: number,
  dps: Decimal,
  wave: number,
  goldMult: Decimal,
): Decimal {
  if (!Number.isFinite(elapsedSeconds) || elapsedSeconds <= 0) return new Decimal(0);
  if (!Number.isFinite(wave) || wave <= 0) return new Decimal(0);
  if (!isFiniteDecimal(dps) || dps.lte(0) || !isFiniteDecimal(goldMult)) return new Decimal(0);
  const hp = enemyHpForWave(wave);
  if (!isFiniteDecimal(hp) || hp.lte(0)) return new Decimal(0);
  const kills = dps.mul(elapsedSeconds).div(hp);
  if (!isFiniteDecimal(kills)) return new Decimal(0);
  const gold = kills.mul(goldForWave(wave, goldMult)).floor();
  return isFiniteDecimal(gold) ? gold : new Decimal(0);
}
