import type { StyleId } from './styles';
import type { WeaponId } from './weapons';

/**
 * Challenge Master framework data (15 placeholder Masters).
 *
 * Each entry is plain data so names, visuals, gates, combat stats and rewards
 * can be tuned without touching the duel engine. Unique behaviours can be
 * plugged in later through `customHookId` (nullable, currently unused).
 *
 * `strength` is the player's combat DPS (floor of `PlayerStats.dps`, shown as
 * Strength in the UI). `requiredStrength` is set near 55% of the DPS needed to
 * beat the Master's HP inside the 35s duel timer without counters, so players
 * unlock the duel early and are pushed to farm upgrades after a loss.
 */

export interface MasterVisualPreset {
  /** Placeholder rig id for future unique Master visuals. */
  rig: string;
  /** Main body tint colour (hex). */
  tint: string;
  /** Accent / trail highlight colour (hex). */
  accent: string;
  /** Figure scale relative to a normal enemy (Stage Boss is 1.75). */
  scale: number;
}

export interface ChallengeMasterDef {
  /** 1..15, index into the Master list. */
  id: number;
  /** Display name ("Master 01"–"Master 15"). */
  name: string;
  /** Display title ("Trial I"–"Trial XV"). */
  title: string;
  /** Placeholder martial arts style reference. */
  styleId: StyleId;
  /** Placeholder rig / tint / scale config. */
  visualPreset: MasterVisualPreset;
  /** Optional hook id for unique Master behaviours (null for now). */
  customHookId: string | null;
  /** Unlock gate: highest wave reached must be at least this value. */
  requiredWave: number;
  /** Unlock gate: player Strength (DPS) must be at least this value. */
  requiredStrength: number;
  /** Duel boss max HP. */
  maxHp: number;
  /** Placeholder light-strike damage (reserved for future hooks). */
  baseDamage: number;
  /** HP damage dealt by one un-countered telegraphed heavy attack. */
  heavyDamage: number;
  /** Seconds between telegraphed heavy attacks. */
  attackInterval: number;
  /** Seconds of stun immunity after recovering from a stun (poise). */
  stunPoise: number;
  /** Unique weapon awarded on first victory. */
  rewardWeaponId: WeaponId;
  /** Trophy id awarded on first victory. */
  trophyId: string;
  /** Trophy display name. */
  trophyName: string;
  /** Difficulty rating 1..5 (UI stars). */
  difficulty: number;
}

export const CHALLENGE_MASTER_COUNT = 15;

export const CHALLENGE_MASTERS: ChallengeMasterDef[] = [
  {
    id: 1,
    name: 'Master 01',
    title: 'Trial I',
    styleId: 'boxing',
    visualPreset: { rig: 'master_rig_01', tint: '#f97316', accent: '#fde68a', scale: 1.75 },
    customHookId: null,
    requiredWave: 10,
    requiredStrength: 66,
    maxHp: 4200,
    baseDamage: 14,
    heavyDamage: 45,
    attackInterval: 5.5,
    stunPoise: 3,
    rewardWeaponId: 'master_weapon_01',
    trophyId: 'master_trophy_01',
    trophyName: 'Trial I Trophy',
    difficulty: 1,
  },
  {
    id: 2,
    name: 'Master 02',
    title: 'Trial II',
    styleId: 'taekwondo',
    visualPreset: { rig: 'master_rig_02', tint: '#f43f5e', accent: '#fecdd3', scale: 1.8 },
    customHookId: null,
    requiredWave: 20,
    requiredStrength: 100,
    maxHp: 6384,
    baseDamage: 18,
    heavyDamage: 55,
    attackInterval: 5.3,
    stunPoise: 3.4,
    rewardWeaponId: 'master_weapon_02',
    trophyId: 'master_trophy_02',
    trophyName: 'Trial II Trophy',
    difficulty: 1,
  },
  {
    id: 3,
    name: 'Master 03',
    title: 'Trial III',
    styleId: 'muaythai',
    visualPreset: { rig: 'master_rig_03', tint: '#a78bfa', accent: '#ddd6fe', scale: 1.85 },
    customHookId: null,
    requiredWave: 30,
    requiredStrength: 152,
    maxHp: 9704,
    baseDamage: 24,
    heavyDamage: 67,
    attackInterval: 5.1,
    stunPoise: 3.8,
    rewardWeaponId: 'master_weapon_03',
    trophyId: 'master_trophy_03',
    trophyName: 'Trial III Trophy',
    difficulty: 1,
  },
  {
    id: 4,
    name: 'Master 04',
    title: 'Trial IV',
    styleId: 'wingchun',
    visualPreset: { rig: 'master_rig_04', tint: '#38bdf8', accent: '#bae6fd', scale: 1.9 },
    customHookId: null,
    requiredWave: 40,
    requiredStrength: 232,
    maxHp: 14750,
    baseDamage: 32,
    heavyDamage: 82,
    attackInterval: 4.9,
    stunPoise: 4.2,
    rewardWeaponId: 'master_weapon_04',
    trophyId: 'master_trophy_04',
    trophyName: 'Trial IV Trophy',
    difficulty: 2,
  },
  {
    id: 5,
    name: 'Master 05',
    title: 'Trial V',
    styleId: 'karate',
    visualPreset: { rig: 'master_rig_05', tint: '#34d399', accent: '#a7f3d0', scale: 1.95 },
    customHookId: null,
    requiredWave: 50,
    requiredStrength: 352,
    maxHp: 22419,
    baseDamage: 43,
    heavyDamage: 100,
    attackInterval: 4.7,
    stunPoise: 4.6,
    rewardWeaponId: 'master_weapon_05',
    trophyId: 'master_trophy_05',
    trophyName: 'Trial V Trophy',
    difficulty: 2,
  },
  {
    id: 6,
    name: 'Master 06',
    title: 'Trial VI',
    styleId: 'judo',
    visualPreset: { rig: 'master_rig_06', tint: '#facc15', accent: '#fef08a', scale: 2 },
    customHookId: null,
    requiredWave: 60,
    requiredStrength: 535,
    maxHp: 34077,
    baseDamage: 56,
    heavyDamage: 122,
    attackInterval: 4.5,
    stunPoise: 5,
    rewardWeaponId: 'master_weapon_06',
    trophyId: 'master_trophy_06',
    trophyName: 'Trial VI Trophy',
    difficulty: 2,
  },
  {
    id: 7,
    name: 'Master 07',
    title: 'Trial VII',
    styleId: 'kickboxing',
    visualPreset: { rig: 'master_rig_07', tint: '#fb7185', accent: '#fecdd3', scale: 2.05 },
    customHookId: null,
    requiredWave: 70,
    requiredStrength: 814,
    maxHp: 51798,
    baseDamage: 74,
    heavyDamage: 148,
    attackInterval: 4.3,
    stunPoise: 5.4,
    rewardWeaponId: 'master_weapon_07',
    trophyId: 'master_trophy_07',
    trophyName: 'Trial VII Trophy',
    difficulty: 3,
  },
  {
    id: 8,
    name: 'Master 08',
    title: 'Trial VIII',
    styleId: 'lethwei',
    visualPreset: { rig: 'master_rig_08', tint: '#22d3ee', accent: '#cffafe', scale: 2.1 },
    customHookId: null,
    requiredWave: 80,
    requiredStrength: 1237,
    maxHp: 78733,
    baseDamage: 98,
    heavyDamage: 181,
    attackInterval: 4.1,
    stunPoise: 5.8,
    rewardWeaponId: 'master_weapon_08',
    trophyId: 'master_trophy_08',
    trophyName: 'Trial VIII Trophy',
    difficulty: 3,
  },
  {
    id: 9,
    name: 'Master 09',
    title: 'Trial IX',
    styleId: 'jeetkunedo',
    visualPreset: { rig: 'master_rig_09', tint: '#c084fc', accent: '#e9d5ff', scale: 2.15 },
    customHookId: null,
    requiredWave: 90,
    requiredStrength: 1881,
    maxHp: 119674,
    baseDamage: 129,
    heavyDamage: 221,
    attackInterval: 3.9,
    stunPoise: 6.2,
    rewardWeaponId: 'master_weapon_09',
    trophyId: 'master_trophy_09',
    trophyName: 'Trial IX Trophy',
    difficulty: 3,
  },
  {
    id: 10,
    name: 'Master 10',
    title: 'Trial X',
    styleId: 'dambe',
    visualPreset: { rig: 'master_rig_10', tint: '#f59e0b', accent: '#fde68a', scale: 2.2 },
    customHookId: null,
    requiredWave: 100,
    requiredStrength: 2858,
    maxHp: 181904,
    baseDamage: 170,
    heavyDamage: 269,
    attackInterval: 3.7,
    stunPoise: 6.6,
    rewardWeaponId: 'master_weapon_10',
    trophyId: 'master_trophy_10',
    trophyName: 'Trial X Trophy',
    difficulty: 4,
  },
  {
    id: 11,
    name: 'Master 11',
    title: 'Trial XI',
    styleId: 'kalaripayattu',
    visualPreset: { rig: 'master_rig_11', tint: '#10b981', accent: '#a7f3d0', scale: 2.25 },
    customHookId: null,
    requiredWave: 110,
    requiredStrength: 4345,
    maxHp: 276494,
    baseDamage: 225,
    heavyDamage: 329,
    attackInterval: 3.5,
    stunPoise: 7,
    rewardWeaponId: 'master_weapon_11',
    trophyId: 'master_trophy_11',
    trophyName: 'Trial XI Trophy',
    difficulty: 4,
  },
  {
    id: 12,
    name: 'Master 12',
    title: 'Trial XII',
    styleId: 'bajiquan',
    visualPreset: { rig: 'master_rig_12', tint: '#ef4444', accent: '#fecaca', scale: 2.3 },
    customHookId: null,
    requiredWave: 120,
    requiredStrength: 6604,
    maxHp: 420270,
    baseDamage: 297,
    heavyDamage: 401,
    attackInterval: 3.3,
    stunPoise: 7.4,
    rewardWeaponId: 'master_weapon_12',
    trophyId: 'master_trophy_12',
    trophyName: 'Trial XII Trophy',
    difficulty: 4,
  },
  {
    id: 13,
    name: 'Master 13',
    title: 'Trial XIII',
    styleId: 'savate',
    visualPreset: { rig: 'master_rig_13', tint: '#8b5cf6', accent: '#ddd6fe', scale: 2.35 },
    customHookId: null,
    requiredWave: 130,
    requiredStrength: 10038,
    maxHp: 638811,
    baseDamage: 392,
    heavyDamage: 489,
    attackInterval: 3.1,
    stunPoise: 7.8,
    rewardWeaponId: 'master_weapon_13',
    trophyId: 'master_trophy_13',
    trophyName: 'Trial XIII Trophy',
    difficulty: 5,
  },
  {
    id: 14,
    name: 'Master 14',
    title: 'Trial XIV',
    styleId: 'ditangquan',
    visualPreset: { rig: 'master_rig_14', tint: '#0ea5e9', accent: '#bae6fd', scale: 2.4 },
    customHookId: null,
    requiredWave: 140,
    requiredStrength: 15258,
    maxHp: 970993,
    baseDamage: 517,
    heavyDamage: 597,
    attackInterval: 2.9,
    stunPoise: 8.2,
    rewardWeaponId: 'master_weapon_14',
    trophyId: 'master_trophy_14',
    trophyName: 'Trial XIV Trophy',
    difficulty: 5,
  },
  {
    id: 15,
    name: 'Master 15',
    title: 'Trial XV',
    styleId: 'panantukan',
    visualPreset: { rig: 'master_rig_15', tint: '#eab308', accent: '#fef08a', scale: 2.45 },
    customHookId: null,
    requiredWave: 150,
    requiredStrength: 23193,
    maxHp: 1475909,
    baseDamage: 683,
    heavyDamage: 728,
    attackInterval: 2.7,
    stunPoise: 8.6,
    rewardWeaponId: 'master_weapon_15',
    trophyId: 'master_trophy_15',
    trophyName: 'Trial XV Trophy',
    difficulty: 5,
  },
];

export const CHALLENGE_MASTER_BY_ID = Object.fromEntries(
  CHALLENGE_MASTERS.map((master) => [master.id, master]),
) as Record<number, ChallengeMasterDef>;

/** True when both the Wave gate and the Strength gate are met. */
export function isChallengeMasterUnlocked(def: ChallengeMasterDef, bestWave: number, strength: number): boolean {
  return bestWave >= def.requiredWave && strength >= def.requiredStrength;
}

/** Trophy id for a Master (1..15). */
export function trophyIdForMaster(id: number): string {
  return `master_trophy_${String(id).padStart(2, '0')}`;
}
