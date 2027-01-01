import { STYLES, type StyleId } from '../data/styles';
import type { UpgradeId } from '../data/upgrades';
import type { WeaponId } from '../data/weapons';
import type { MasteryRecord } from './mastery';
import type { ChiLevels, PeakMastery } from './prestige';
import type { ProgressionSaveData } from './progressionTracker';
import {
  deserializeState,
  hasLocalSave,
  loadLocal,
  readAudioSettingsSnapshot,
  saveLocal,
  type EngineState,
} from '../utils/saveManager';

/**
 * Engine-side save bridge.
 *
 * Serialization and localStorage persistence now live in
 * `src/utils/saveManager.ts` (the single source of truth):
 *   - storage envelope: `SerializedGameSave` (`saveVersion: 1`) under `shadow-stick.save.v1`
 *   - previous keys `stick_dojo_save_v1` and `stick-idle-clicker.save.v1` are migrated on first load
 *   - optional `CloudSyncAdapter` hook lives in saveManager (unset for offline play)
 *
 * This file keeps the engine's own `SaveData` (flat v7 shape) so `GameEngine`
 * does not change: `readSave()` maps the normalized EngineState into SaveData
 * and `writeSave()` maps SaveData back into the saveManager envelope.
 */

/** Engine SaveData shape version (v7 added `progression`). Envelope version lives in saveManager. */
export const SAVE_VERSION = 7;

export interface SaveData {
  version: typeof SAVE_VERSION;
  gold: string;
  levels: Record<UpgradeId, number>;
  wave: number;
  kills: number;
  unlockedStyles: StyleId[];
  activeStyle: StyleId;
  ownedWeapons: WeaponId[];
  activeWeapon: WeaponId;
  /** Weapon upgrade levels (weapons.ts ids). Missing ids default to 0. */
  weaponLevels: Partial<Record<WeaponId, number>>;
  /** Per-style mastery: total XP (as a string) and resolved level. */
  mastery: MasteryRecord;
  /** Dojo Dan rank (0 = unranked). */
  danRank: number;
  /** Chi Tokens (string for huge magnitudes). */
  chiTokens: string;
  /** Chi Token meta-upgrade levels. */
  chiLevels: Partial<ChiLevels>;
  /** Highest style level ever reached per style. Survives Dan Promotions. */
  peakMastery: Partial<PeakMastery>;
  /** Highest stage reached during the current run (basis for Chi Tokens). */
  runBestWave: number;
  /** Dojo Gems earned from Stage Boss drops, daily quests and chests (v5+). */
  dojoGems: number;
  /** Completed waves in a row with the same style without switching (v6+). */
  styleStreak: number;
  /** Style the current streak belongs to (v6+). */
  styleStreakStyle: StyleId;
  /** Quick-Swap dock favorites, max 4 (v6+). */
  favoriteStyles: StyleId[];
  /** Master's Instinct toggle: auto-switch to an advantaged style at Zone Shifts (v6+). */
  autoAdapt: boolean;
  /**
   * Daily quests, lifetime achievement counters and the quest boost timer (v7+).
   * `null` on older saves; saveManager/ProgressionTracker seed it from the legacy fields on load.
   */
  progression: ProgressionSaveData | null;
  /** Challenge Master ids defeated (1..15) and trophy ids earned. */
  defeatedMasterIds: number[];
  unlockedTrophyIds: string[];
  /** Unix time in milliseconds of the last save. */
  lastSaved: number;
  totalPlayTime: number;
  bestWave: number;
}

/** Convert the engine's SaveData into the live EngineState used by saveManager. */
function saveDataToState(data: SaveData): EngineState {
  // deserializeState merges with defaults, rebuilds Decimals, recomputes mastery
  // levels and seeds missing progression counters from the legacy fields.
  const state = deserializeState(data);
  // Audio settings always stay in sync with the audio module's own key.
  state.audio = readAudioSettingsSnapshot();
  return state;
}

/** Convert a normalized EngineState back into the engine's flat SaveData shape. */
function stateToSaveData(state: EngineState): SaveData {
  const mastery = {} as MasteryRecord;
  for (const style of STYLES) {
    const entry = state.mastery[style.id];
    mastery[style.id] = { xp: entry.xp.toString(), level: entry.level };
  }
  return {
    version: SAVE_VERSION,
    gold: state.gold.toString(),
    levels: { ...state.levels },
    wave: state.wave,
    kills: state.kills,
    unlockedStyles: [...state.unlockedStyles],
    activeStyle: state.activeStyle,
    ownedWeapons: [...state.ownedWeapons],
    activeWeapon: state.activeWeapon,
    weaponLevels: { ...state.weaponLevels },
    mastery,
    danRank: state.danRank,
    chiTokens: state.chiTokens.toString(),
    chiLevels: { ...state.chiLevels },
    peakMastery: { ...state.peakMastery },
    runBestWave: state.runBestWave,
    dojoGems: state.dojoGems,
    styleStreak: state.styleStreak,
    styleStreakStyle: state.styleStreakStyle,
    favoriteStyles: [...state.favoriteStyles],
    autoAdapt: state.autoAdapt,
    progression: state.progression,
    defeatedMasterIds: [...state.defeatedMasterIds],
    unlockedTrophyIds: [...state.unlockedTrophyIds],
    lastSaved: state.lastSaved,
    totalPlayTime: state.totalPlayTime,
    bestWave: state.bestWave,
  };
}

/**
 * Read the save for the engine. Returns null when no save exists yet. Old flat
 * saves (v1–v7) and the new envelope are both handled by saveManager.
 */
export function readSave(): SaveData | null {
  if (!hasLocalSave()) return null;
  return stateToSaveData(loadLocal());
}

/** Write the engine save through saveManager (envelope + cloud adapter hook + auto-save). */
export function writeSave(data: SaveData): void {
  saveLocal(saveDataToState(data));
}
