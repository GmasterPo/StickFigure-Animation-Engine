import Decimal from 'break_infinity.js';

export type NumberLike = Decimal | number | string;

export function toDecimal(value: NumberLike): Decimal {
  return value instanceof Decimal ? value : new Decimal(value);
}

/**
 * Format a big number for display:
 *   999 -> "999", 1250 -> "1.25K", 4.8e6 -> "4.80M",
 *   9.15e9 -> "9.15B", 1.4e12 -> "1.40e12", 1.25e123 -> "1.25e123".
 */
export function formatDecimal(value: NumberLike): string {
  const d = toDecimal(value);
  if (!Number.isFinite(d.m)) return d.sign() < 0 ? '-∞' : '∞';
  if (d.sign() < 0) return `-${formatDecimal(d.neg())}`;
  if (d.lt(1000)) {
    const n = d.toNumber();
    if (n === 0) return '0';
    if (n < 10) return Number.isInteger(n) ? String(n) : n.toFixed(2);
    if (n < 100) return Number.isInteger(n) ? String(n) : n.toFixed(1);
    return String(Math.floor(n));
  }

  const exp = Math.floor(d.log10());
  if (exp >= 12) {
    let e = exp;
    let mantissa = d.div(Decimal.pow10(e)).toNumber();
    if (Number(mantissa.toFixed(2)) >= 10) {
      mantissa /= 10;
      e += 1;
    }
    return `${mantissa.toFixed(2)}e${e}`;
  }

  const tier = exp >= 9 ? 3 : exp >= 6 ? 2 : 1;
  const suffix = tier === 1 ? 'K' : tier === 2 ? 'M' : 'B';
  const mantissa = d.div(Decimal.pow10(tier * 3)).toNumber();
  if (Number(mantissa.toFixed(2)) >= 1000) {
    return `${d.div(1e12).toFixed(2)}e12`;
  }
  return `${mantissa.toFixed(2)}${suffix}`;
}

export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  if (s < 60) return `${s}s`;
  const minutes = Math.floor(s / 60);
  const seconds = s % 60;
  if (minutes < 60) return `${minutes}m ${seconds}s`;
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hours < 24) return `${hours}h ${mins}m`;
  const days = Math.floor(hours / 24);
  const hrs = hours % 24;
  return `${days}d ${hrs}h`;
}

export function formatPercent(fraction: number, digits = 0): string {
  return `${(fraction * 100).toFixed(digits)}%`;
}

/** "+25% speed", "-8% damage" style multiplier deltas. */
export function formatDeltaPercent(multiplier: number): string {
  const delta = Math.round((multiplier - 1) * 100);
  if (delta === 0) return '±0%';
  return `${delta > 0 ? '+' : '−'}${Math.abs(delta)}%`;
}

export function formatMultiplier(multiplier: number): string {
  return `×${multiplier.toFixed(2)}`;
}
