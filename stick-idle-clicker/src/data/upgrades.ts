export type UpgradeId = 'power' | 'speed' | 'crit' | 'gold';

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  description: string;
  baseCost: number;
  growthRate: number;
  /** Infinity means no level cap. */
  maxLevel: number;
  color: string;
}

/** Effect per level. */
export const UPGRADE_EFFECTS = {
  powerMult: 1.18,
  speedMult: 0.95,
  critChanceAdd: 0.015,
  critDamageAdd: 0.1,
  goldMultBase: 1.2,
} as const;

export const UPGRADES: UpgradeDef[] = [
  {
    id: 'power',
    name: 'Attack Power',
    description: '+18% base strike damage per level.',
    baseCost: 12,
    growthRate: 1.24,
    maxLevel: Infinity,
    color: '#fb7185',
  },
  {
    id: 'speed',
    name: 'Attack Speed',
    description: '5% faster auto-attacks per level. Minimum interval is 0.04s.',
    baseCost: 20,
    growthRate: 1.3,
    maxLevel: 30,
    color: '#facc15',
  },
  {
    id: 'crit',
    name: 'Critical Edge',
    description: '+1.5% crit chance and +0.10x crit damage per level.',
    baseCost: 30,
    growthRate: 1.32,
    maxLevel: 46,
    color: '#c084fc',
  },
  {
    id: 'gold',
    name: 'Gold Multiplier',
    description: '+20% gold from every defeated enemy per level.',
    baseCost: 35,
    growthRate: 1.33,
    maxLevel: Infinity,
    color: '#f5c451',
  },
];

export const UPGRADE_BY_ID = Object.fromEntries(UPGRADES.map((def) => [def.id, def])) as Record<
  UpgradeId,
  UpgradeDef
>;
