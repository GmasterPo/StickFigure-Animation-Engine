import Decimal from 'break_infinity.js';
import { BALANCE } from '../data/balance';
import { UPGRADE_EFFECTS, type UpgradeId } from '../data/upgrades';
import { STYLE_BY_ID, type MartialStyle, type StyleId } from '../data/styles';
import {
  WEAPON_BY_ID,
  synergyMatches,
  weaponStatMult,
  type WeaponDef,
  type WeaponId,
  type WeaponSynergy,
} from '../data/weapons';
import {
  beltForLevel,
  beltIndexForLevel,
  globalMasteryBonuses,
  type BeltDef,
  type GlobalMasteryBonuses,
  type MasteryRecord,
} from './mastery';
import {
  innerChiMult,
  merchantsFavorMult,
  weaponMasteryMult,
  type ChiLevels,
  type PeakMastery,
} from './prestige';
import { NEUTRAL_ACHIEVEMENT_BONUSES, type AchievementBonuses } from './progressionTracker';

export type UpgradeLevels = Record<UpgradeId, number>;
export type WeaponLevels = Record<WeaponId, number>;

/** Meta progression passed into the stat calculation: Chi upgrades + peak mastery + achievement tiers. */
export interface PrestigeMeta {
  chi: ChiLevels;
  peak: PeakMastery;
  /** Permanent bonuses from tiered lifetime achievements (optional; neutral when omitted). */
  achievements?: AchievementBonuses;
}

/** Bo Staff + Taekwondo synergy: extra reach in world px at Weapon Mastery 0. */
export const BO_TKD_REACH_BONUS = 35;
/** Bo Staff + Taekwondo synergy: splash radius at Weapon Mastery 0 (40px -> 80px). */
export const BO_TKD_SPLASH_MULT = 2;
/** Nunchucks + Wing Chun synergy: added parry chance at Weapon Mastery 0. */
export const NUNCHUCKS_PARRY_BONUS = 0.1;
/** Canne de Combat + Savate synergy: added evasion at Weapon Mastery 0. */
export const CANNE_EVASION_BONUS = 0.25;

export interface PlayerStats {
  style: MartialStyle;
  weapon: WeaponDef;
  /** Upgrade level of the equipped weapon. */
  weaponLevel: number;
  /** Effective weapon stat multiplier including weapon levels (1.18^level). */
  weaponMult: number;
  /** Active weapon + style synergy, or null when the pair does not match. */
  synergy: WeaponSynergy | null;
  /** Weapon Mastery multiplier applied to active synergy bonuses (1 + 0.10/level). */
  synergyMult: number;
  /** Belt rank of the equipped style. */
  belt: BeltDef;
  /** 0 (White) .. 5 (Black). */
  beltIndex: number;
  global: GlobalMasteryBonuses;
  /** Damage of one normal (non-crit) strike before the strike's own multiplier. */
  damage: Decimal;
  /** Seconds between automatic attacks (before the Boxing combo ramp). */
  interval: number;
  critChance: number;
  critDamage: number;
  goldMult: Decimal;
  /** Permanent Style XP multiplier from the Eternal Disciple achievement track. */
  styleXpMult: number;
  dps: Decimal;
  /** Strike distance from the hero hip to the enemy hip, in world px. */
  reach: number;
  /** Taekwondo splash radius behind the target, in world px. */
  splashRadius: number;
  /** Wing Chun parry chance (including belt, green belt and synergy bonuses). */
  parryChance: number;
  /** Fraction of enemy shield ignored by this style (Muay Thai 0.6). */
  armorPierce: number;
  /** Fractional chance to evade an enemy strike (Wing Chun green belt). */
  evasionChance: number;
}

export function defaultLevels(): UpgradeLevels {
  return { power: 0, speed: 0, crit: 0, gold: 0 };
}

/** Upgrade levels after a Dan Promotion: Gold upgrade levels reset to 1. */
export function promotedLevels(): UpgradeLevels {
  return { power: 1, speed: 1, crit: 1, gold: 1 };
}

export function defaultWeaponLevels(): WeaponLevels {
  return {
    fists: 0,
    brass: 0,
    bo: 0,
    nunchucks: 0,
    tonfas: 0,
    katana: 0,
    takoba: 0,
    urumi: 0,
    pudao: 0,
    canne: 0,
    meteorhammer: 0,
    karambit: 0,
  };
}

/** Weapon levels after a Dan Promotion: all weapon upgrade levels reset to 1. */
export function promotedWeaponLevels(): WeaponLevels {
  return {
    fists: 1,
    brass: 1,
    bo: 1,
    nunchucks: 1,
    tonfas: 1,
    katana: 1,
    takoba: 1,
    urumi: 1,
    pudao: 1,
    canne: 1,
    meteorhammer: 1,
    karambit: 1,
  };
}

/** Compute every derived combat stat from upgrades, style, weapon, weapon level, mastery and prestige. */
export function computeStats(
  levels: UpgradeLevels,
  styleId: StyleId,
  weaponId: WeaponId,
  mastery: MasteryRecord,
  weaponLevels: WeaponLevels,
  meta: PrestigeMeta,
): PlayerStats {
  const style = STYLE_BY_ID[styleId];
  const weapon = WEAPON_BY_ID[weaponId];
  const chi = meta?.chi ?? { innerchi: 0, flowstate: 0, merchantsfavor: 0, weaponmastery: 0, mastersinstinct: 0 };
  const peak = meta?.peak ?? {};
  const achievements = meta?.achievements ?? NEUTRAL_ACHIEVEMENT_BONUSES;
  const global = globalMasteryBonuses(mastery, peak);
  const level = Math.max(1, Number(mastery[styleId]?.level) || 1);
  const beltIndex = beltIndexForLevel(level);
  const belt = beltForLevel(level);

  const weaponLevel = Math.max(0, Math.floor(Number(weaponLevels?.[weaponId]) || 0));
  // Weapon Virtuoso achievement: permanent multiplicative boost to the weapon stat.
  const weaponMult = weaponStatMult(weapon, weaponLevel) * achievements.weaponStatMult;
  const synergy = synergyMatches(weapon, styleId) ? weapon.synergy : null;
  const synergyMult = weaponMasteryMult(chi.weaponmastery);

  const damage = new Decimal(BALANCE.baseDamage)
    .mul(Decimal.pow(UPGRADE_EFFECTS.powerMult, levels.power))
    .mul(style.attackDamageMult)
    .mul(weaponMult)
    .mul(1 + global.attackPowerPct)
    .mul(achievements.attackPowerMult)
    .mul(innerChiMult(chi.innerchi));

  const rawInterval =
    (style.baseInterval * Math.pow(UPGRADE_EFFECTS.speedMult, levels.speed)) /
    Math.max(0.1, weapon.speedMult) /
    (1 + global.attackSpeedPct);
  const interval = Math.max(BALANCE.minInterval, rawInterval);

  // Karate Yellow Belt adds +10% crit chance with this style.
  const karateYellowCrit = style.id === 'karate' && beltIndex >= 1 ? 0.1 : 0;
  const critChance = Math.min(
    BALANCE.maxCritChance,
    BALANCE.baseCritChance + levels.crit * UPGRADE_EFFECTS.critChanceAdd + weapon.critBonus + global.critChanceAdd + karateYellowCrit,
  );
  const critDamage =
    BALANCE.baseCritDamage +
    levels.crit * UPGRADE_EFFECTS.critDamageAdd +
    global.critDamageAdd +
    achievements.critDamageAdd;
  const goldMult = Decimal.pow(UPGRADE_EFFECTS.goldMultBase, levels.gold)
    .mul(merchantsFavorMult(chi.merchantsfavor))
    .mul(1 + global.goldPct)
    .mul(achievements.goldMult);

  const expectedCrit = 1 + critChance * (critDamage - 1);
  const dps = damage.mul(expectedCrit).div(interval);

  const boSynergy = synergy !== null && weapon.id === 'bo';
  const nunchucksSynergy = synergy !== null && weapon.id === 'nunchucks';
  const canneSynergy = synergy !== null && weapon.id === 'canne';
  // Weapon Mastery amplifies the synergy bonus magnitudes (not the base value).
  // Cross-style Green/Brown mastery may add flat reach; Savate Yellow Belt adds +10px.
  const savateYellowReach = style.abilities.savateBonus && beltIndex >= 1 ? 10 : 0;
  const reach =
    style.reach + weapon.reachBonus + global.reachAdd + savateYellowReach + (boSynergy ? BO_TKD_REACH_BONUS * synergyMult : 0);
  const splashRadius = BALANCE.splashRange * (boSynergy ? 1 + (BO_TKD_SPLASH_MULT - 1) * synergyMult : 1);

  const parryChance = style.parry
    ? Math.min(
        0.95,
        (beltIndex >= 5 ? style.parry.black : style.parry.base) +
          global.parryAdd +
          (nunchucksSynergy ? NUNCHUCKS_PARRY_BONUS * synergyMult : 0),
      )
    : 0;
  // Canne de Combat + Savate synergy adds +25% evasion (amplified by Weapon Mastery).
  const evasionChance = Math.min(
    0.75,
    global.evasionAdd +
      (style.abilities.tumbleEvade && beltIndex >= 1 ? 0.1 : 0) +
      (canneSynergy ? CANNE_EVASION_BONUS * synergyMult : 0),
  );
  // Global mastery Armor Pierce + Dambe Yellow Belt (+10% with this style).
  const armorPierce = Math.min(
    0.95,
    style.armorPierce + global.armorPierceAdd + ((style.id === 'dambe' || style.id === 'judo') && beltIndex >= 1 ? 0.1 : 0),
  );

  return {
    style,
    weapon,
    weaponLevel,
    weaponMult,
    synergy,
    synergyMult,
    belt,
    beltIndex,
    global,
    damage,
    interval,
    critChance,
    critDamage,
    goldMult,
    styleXpMult: achievements.styleXpMult,
    dps,
    reach,
    splashRadius,
    parryChance,
    armorPierce,
    evasionChance,
  };
}
