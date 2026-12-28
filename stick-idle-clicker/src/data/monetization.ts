/**
 * Central monetization / paywall configuration.
 *
 * Premium currency and real-money pricing are NOT wired to a store yet.
 * Everything is configurable here:
 *  - DOJO_GEMS is the premium currency. `placeholderBalance` is the demo wallet
 *    balance; keep it `null` until a real store balance is connected.
 *  - EXOTIC_UNLOCK_PRICES maps each Exotic Style to a Dojo Gem price, or `null`
 *    for "price not decided yet" (the UI shows "LOCKED — PRICE TBD").
 *  - DEV_MODE_UNLOCK_ALL unlocks every Exotic Style in the engine for testing.
 */

export interface PremiumCurrencyDef {
  id: string;
  name: string;
  /** Short glyph shown next to prices. */
  symbol: string;
  color: string;
  /** Placeholder wallet balance; `null` = no real wallet connected yet. */
  placeholderBalance: number | null;
}

export const DOJO_GEMS: PremiumCurrencyDef = {
  id: 'dojo_gems',
  name: 'Dojo Gems',
  symbol: '◆',
  color: '#FFD166',
  placeholderBalance: null,
};

/** Testing switch: when true, every Exotic Style is unlocked without payment. */
export const DEV_MODE_UNLOCK_ALL: boolean = false;

export type ExoticStyleId = 'dambe' | 'kalaripayattu' | 'bajiquan' | 'savate' | 'ditangquan' | 'panantukan';

/** Exotic style ids in display order. */
export const EXOTIC_STYLE_IDS: ExoticStyleId[] = [
  'dambe',
  'kalaripayattu',
  'bajiquan',
  'savate',
  'ditangquan',
  'panantukan',
];

/** Configured Dojo Gem price per Exotic Style. `null` means "price TBD". */
export const EXOTIC_UNLOCK_PRICES: Record<ExoticStyleId, number | null> = {
  dambe: null,
  kalaripayattu: null,
  bajiquan: null,
  savate: null,
  ditangquan: null,
  panantukan: null,
};

/** Paywall state: is this exotic style free to unlock in dev mode? */
export function isDevUnlockAll(): boolean {
  return DEV_MODE_UNLOCK_ALL === true;
}

/** Configured price for an exotic style (`null` = TBD). */
export function getExoticPrice(id: ExoticStyleId): number | null {
  const price = EXOTIC_UNLOCK_PRICES[id];
  return typeof price === 'number' && price > 0 ? price : null;
}

/**
 * Dojo Gems earned in-game (Stage Boss drops). The engine persists the total
 * (`SaveData.dojoGems`) and restores it here with `setEarnedDojoGems`.
 */
let earnedGems = 0;

/** Credit Dojo Gems to the paywall currency. Returns the new earned total. */
export function creditDojoGems(amount: number): number {
  if (Number.isFinite(amount) && amount > 0) earnedGems += Math.floor(amount);
  return earnedGems;
}

/** Restore the earned Dojo Gem total (called when a save is loaded). */
export function setEarnedDojoGems(total: number): void {
  earnedGems = Number.isFinite(total) && total > 0 ? Math.floor(total) : 0;
}

/** Dojo Gems earned in-game so far. */
export function getEarnedDojoGems(): number {
  return earnedGems;
}

/**
 * Current premium balance: the configured placeholder wallet (if any) plus
 * Dojo Gems earned in-game. `null` when no wallet is connected and none earned.
 */
export function getPremiumBalance(): number | null {
  if (DOJO_GEMS.placeholderBalance !== null) return DOJO_GEMS.placeholderBalance + earnedGems;
  return earnedGems > 0 ? earnedGems : null;
}

/** Short price caption for badges: "LOCKED — PRICE TBD" or "120 ◆ Dojo Gems". */
export function formatExoticPrice(id: ExoticStyleId): string {
  const price = getExoticPrice(id);
  if (price === null) return 'LOCKED — PRICE TBD';
  return `${price} ${DOJO_GEMS.symbol} ${DOJO_GEMS.name}`;
}

/** True when the placeholder wallet can pay the configured price for this style. */
export function canAffordExotic(id: ExoticStyleId): boolean {
  const price = getExoticPrice(id);
  const balance = getPremiumBalance();
  return price !== null && balance !== null && balance >= price;
}

// ---------------------------------------------------------- Exotic Weapons

export type ExoticWeaponId = 'takoba' | 'urumi' | 'pudao' | 'canne' | 'meteorhammer' | 'karambit';

/** Exotic weapon ids in display order (Forbidden Armory). */
export const EXOTIC_WEAPON_IDS: ExoticWeaponId[] = [
  'takoba',
  'urumi',
  'pudao',
  'canne',
  'meteorhammer',
  'karambit',
];

/** Configured Dojo Gem price per Exotic Weapon. `null` means "price TBD". */
export const EXOTIC_WEAPON_PRICES: Record<ExoticWeaponId, number | null> = {
  takoba: null,
  urumi: null,
  pudao: null,
  canne: null,
  meteorhammer: null,
  karambit: null,
};

/** Configured price for an exotic weapon (`null` = TBD). */
export function getExoticWeaponPrice(id: ExoticWeaponId): number | null {
  const price = EXOTIC_WEAPON_PRICES[id];
  return typeof price === 'number' && price > 0 ? price : null;
}

/** Short price caption for weapon badges: "LOCKED — PRICE TBD" or "120 ◆ Dojo Gems". */
export function formatExoticWeaponPrice(id: ExoticWeaponId): string {
  const price = getExoticWeaponPrice(id);
  if (price === null) return 'LOCKED — PRICE TBD';
  return `${price} ${DOJO_GEMS.symbol} ${DOJO_GEMS.name}`;
}

/** True when the placeholder wallet can pay the configured price for this weapon. */
export function canAffordExoticWeapon(id: ExoticWeaponId): boolean {
  const price = getExoticWeaponPrice(id);
  const balance = getPremiumBalance();
  return price !== null && balance !== null && balance >= price;
}
