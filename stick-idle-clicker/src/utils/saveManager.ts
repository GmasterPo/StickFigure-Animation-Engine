import Decimal from 'break_infinity.js';
import type { AudioSettingsState } from '../audio/sfx';
import { CHALLENGE_MASTERS } from '../data/challengeMasters';
import { STYLES, type StyleId } from '../data/styles';
import { UPGRADES, type UpgradeId } from '../data/upgrades';
import { WEAPONS, WEAPON_MAX_LEVEL, type WeaponId } from '../data/weapons';
import { resolveXp } from '../engine/mastery';
import { BLACK_BELT_LEVEL, CHI_UPGRADES, type ChiUpgradeId } from '../engine/prestige';
import { ProgressionTracker, type ProgressionSaveData } from '../engine/progressionTracker';

/**
 * saveManager.ts — the single source of truth for game save serialization.
 *
 * Storage format (versioned envelope under SAVE_STORAGE_KEY):
 *   SerializedGameSave {
 *     saveVersion: 1,              // envelope schema version (SAVE_VERSION)
 *     updatedAt: Date.now(),       // stamped on every save
 *     summary: { highestStage, danRank, blackBeltsCount, dojoGems },
 *     state: SerializedEngineState // every Decimal stored as a string
 *   }
 *
 * The live game works with `EngineState` (Decimals, typed records).
 * `serializeState(engineState)` converts it to the JSON-safe envelope, and
 * `deserializeState(rawPayload)` parses JSON, merges the payload with
 * `DEFAULT_ENGINE_STATE` (so missing or new fields never break older saves)
 * and rebuilds every Decimal with guards against NaN and corrupted strings.
 *
 * Writes go through `saveLocal(engineState)`:
 *   1. serialize + validate
 *   2. write to localStorage (key `shadow-stick.save.v1`)
 *   3. invoke the optional CloudSyncAdapter (`cloudAdapter?.onSave?.(payload)`)
 *   4. arm the 10-second auto-save timer and the visibilitychange / pagehide flush
 * The cloud adapter is `undefined` by default: the game runs 100% offline and
 * makes zero network calls. `src/utils/cloudSync.ts` registers a Supabase
 * adapter with `setCloudAdapter` at startup when the build has a Supabase URL
 * and anon key; uploads are best-effort and never block local saves.
 *
 * Legacy saves (the previous `stick_dojo_save_v1` envelope and the old flat
 * `stick-idle-clicker.save.v1` JSON) are migrated on the first `loadLocal()`
 * call: fields are merged with defaults, progression is seeded if missing, then
 * the save is written under `SAVE_STORAGE_KEY` and the old key is removed.
 */

/** Envelope schema version for `SerializedGameSave.saveVersion`. */
export const SAVE_VERSION = 1;
/** Versioned localStorage key that holds the SerializedGameSave envelope. */
export const SAVE_STORAGE_KEY = 'shadow-stick.save.v1';
/** Previous envelope key (Stick Dojo era). Read once for migration, then removed. */
export const LEGACY_ENVELOPE_KEY = 'stick_dojo_save_v1';
/** Old flat engine save key (v1–v7). Read once for migration, then removed. */
export const LEGACY_SAVE_KEY = 'stick-idle-clicker.save.v1';
/** Audio settings key owned by `src/audio/sfx.ts` (snapshotted into state.audio). */
export const AUDIO_SETTINGS_KEY = 'shadow-stick.audio.v1';
/** Previous audio settings key (Stick Idle era). Read once for migration, then removed. */
export const LEGACY_AUDIO_SETTINGS_KEY = 'stick-idle-clicker.audio.v1';
/** Auto-save cadence in milliseconds. */
export const AUTO_SAVE_INTERVAL_MS = 10_000;

/** Upper bounds that keep corrupted saves from injecting absurd values. */
export const MAX_SAVE_WAVE = 1_000_000;
export const MAX_SAVE_KILLS = 1_000_000_000_000_000;
export const MAX_SAVE_DAN_RANK = 1_000;
export const MAX_SAVE_STYLE_STREAK = 1_000_000;
/** Timestamps before 2020 or far in the future are treated as corrupt. */
const MIN_SAVE_TIMESTAMP = Date.UTC(2020, 0, 1);
const MAX_FUTURE_SKEW_MS = 24 * 60 * 60 * 1000;

function sanitizeTimestamp(value: unknown): number {
  const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
  if (!Number.isFinite(n) || n < MIN_SAVE_TIMESTAMP) return 0;
  if (n > Date.now() + MAX_FUTURE_SKEW_MS) return 0;
  return Math.floor(n);
}

const DEFAULT_AUDIO_SETTINGS: AudioSettingsState = { sfxVolume: 0.7, musicVolume: 0.5, muted: false };

// ------------------------------------------------------------------ types

/** JSON-safe mastery entry (Decimal XP stored as a string). */
export interface SerializedMasteryEntry {
  xp: string;
  level: number;
}

/** Live mastery entry: Decimal XP + resolved level. */
export interface EngineMasteryEntry {
  xp: Decimal;
  level: number;
}

/** JSON-safe persistent player state stored inside `SerializedGameSave.state`. */
export interface SerializedEngineState {
  // Currencies (break_infinity.js Decimals as strings).
  gold: string;
  chiTokens: string;
  dojoGems: number;
  // Upgrade levels.
  levels: Record<UpgradeId, number>;
  weaponLevels: Record<WeaponId, number>;
  // Stage, combat and prestige.
  wave: number;
  bestWave: number;
  runBestWave: number;
  kills: number;
  danRank: number;
  // Styles, mastery and belt ranks.
  unlockedStyles: StyleId[];
  activeStyle: StyleId;
  ownedWeapons: WeaponId[];
  activeWeapon: WeaponId;
  mastery: Record<StyleId, SerializedMasteryEntry>;
  peakMastery: Record<StyleId, number>;
  chiLevels: Record<ChiUpgradeId, number>;
  // 5-wave zones / adaptation / Quick-Swap state.
  styleStreak: number;
  styleStreakStyle: StyleId;
  favoriteStyles: StyleId[];
  autoAdapt: boolean;
  // Daily quests, lifetime achievement counters and the quest boost timer.
  progression: ProgressionSaveData;
  // Challenge Master progress.
  defeatedMasterIds: number[];
  unlockedTrophyIds: string[];
  // Audio settings snapshot.
  audio: AudioSettingsState;
  // Misc bookkeeping.
  totalPlayTime: number;
  lastSaved: number;
}

/** Live game state with `Decimal` instances reconstructed. */
export interface EngineState {
  gold: Decimal;
  chiTokens: Decimal;
  dojoGems: number;
  levels: Record<UpgradeId, number>;
  weaponLevels: Record<WeaponId, number>;
  wave: number;
  bestWave: number;
  runBestWave: number;
  kills: number;
  danRank: number;
  unlockedStyles: StyleId[];
  activeStyle: StyleId;
  ownedWeapons: WeaponId[];
  activeWeapon: WeaponId;
  mastery: Record<StyleId, EngineMasteryEntry>;
  peakMastery: Record<StyleId, number>;
  chiLevels: Record<ChiUpgradeId, number>;
  styleStreak: number;
  styleStreakStyle: StyleId;
  favoriteStyles: StyleId[];
  autoAdapt: boolean;
  progression: ProgressionSaveData;
  defeatedMasterIds: number[];
  unlockedTrophyIds: string[];
  audio: AudioSettingsState;
  totalPlayTime: number;
  lastSaved: number;
}

/** Lightweight metadata for future leaderboard / conflict checks. */
export interface SaveSummary {
  highestStage: number;
  danRank: number;
  blackBeltsCount: number;
  dojoGems: number;
}

/** Versioned, JSON-safe save envelope. */
export interface SerializedGameSave {
  saveVersion: number;
  updatedAt: number;
  summary: SaveSummary;
  state: SerializedEngineState;
}

/**
 * Optional cloud sync hook. `saveLocal` calls `onSave(payload)` after the
 * localStorage write. It stays unset (`undefined`) when the build has no
 * Supabase URL/key; `registerSupabaseCloudSync()` in `src/utils/cloudSync.ts`
 * sets the Supabase adapter when configured.
 */
export interface CloudSyncAdapter {
  onSave?: (payload: SerializedGameSave) => void;
}

// -------------------------------------------------------------- defaults

const STYLE_ID_SET = new Set<string>(STYLES.map((style) => style.id));
const WEAPON_ID_SET = new Set<string>(WEAPONS.map((weapon) => weapon.id));

function defaultLevels(): Record<UpgradeId, number> {
  const out = {} as Record<UpgradeId, number>;
  for (const def of UPGRADES) out[def.id] = 0;
  return out;
}

function defaultWeaponLevels(): Record<WeaponId, number> {
  const out = {} as Record<WeaponId, number>;
  for (const weapon of WEAPONS) out[weapon.id] = 0;
  return out;
}

function defaultMasteryEntries(): Record<StyleId, EngineMasteryEntry> {
  const out = {} as Record<StyleId, EngineMasteryEntry>;
  for (const style of STYLES) out[style.id] = { xp: new Decimal(0), level: 1 };
  return out;
}

function defaultPeakMastery(): Record<StyleId, number> {
  const out = {} as Record<StyleId, number>;
  for (const style of STYLES) out[style.id] = 1;
  return out;
}

function defaultChiLevels(): Record<ChiUpgradeId, number> {
  const out = {} as Record<ChiUpgradeId, number>;
  for (const def of CHI_UPGRADES) out[def.id] = 0;
  return out;
}

/** Fresh default state used for new games and as the merge base for old saves. */
export function createDefaultEngineState(): EngineState {
  return {
    gold: new Decimal(0),
    chiTokens: new Decimal(0),
    dojoGems: 0,
    levels: defaultLevels(),
    weaponLevels: defaultWeaponLevels(),
    wave: 1,
    bestWave: 1,
    runBestWave: 1,
    kills: 0,
    danRank: 0,
    unlockedStyles: ['boxing'],
    activeStyle: 'boxing',
    ownedWeapons: ['fists'],
    activeWeapon: 'fists',
    mastery: defaultMasteryEntries(),
    peakMastery: defaultPeakMastery(),
    chiLevels: defaultChiLevels(),
    styleStreak: 0,
    styleStreakStyle: 'boxing',
    favoriteStyles: [],
    autoAdapt: true,
    progression: new ProgressionTracker().serialize(),
    defeatedMasterIds: [],
    unlockedTrophyIds: [],
    audio: { ...DEFAULT_AUDIO_SETTINGS },
    totalPlayTime: 0,
    lastSaved: 0,
  };
}

/** Merge base for `deserializeState`. Treat it as read-only; use `cloneEngineState`. */
export const DEFAULT_ENGINE_STATE: EngineState = createDefaultEngineState();

function cloneProgression(source: ProgressionSaveData): ProgressionSaveData {
  return {
    version: source.version,
    counters: { ...source.counters },
    notifiedTiers: { ...source.notifiedTiers },
    daily: {
      date: source.daily.date,
      progress: { ...source.daily.progress },
      claimed: [...source.daily.claimed],
      chestClaimed: source.daily.chestClaimed,
      completedNotified: [...source.daily.completedNotified],
    },
    boostSeconds: source.boostSeconds,
  };
}

/** Deep copy of an EngineState (Decimals are cloned, arrays/records copied). */
export function cloneEngineState(source: EngineState): EngineState {
  const mastery = {} as Record<StyleId, EngineMasteryEntry>;
  for (const style of STYLES) {
    const entry = source.mastery?.[style.id];
    mastery[style.id] = { xp: new Decimal(entry?.xp ?? 0), level: entry?.level ?? 1 };
  }
  return {
    ...source,
    gold: new Decimal(source.gold),
    chiTokens: new Decimal(source.chiTokens),
    levels: { ...source.levels },
    weaponLevels: { ...source.weaponLevels },
    unlockedStyles: [...source.unlockedStyles],
    ownedWeapons: [...source.ownedWeapons],
    mastery,
    peakMastery: { ...source.peakMastery },
    chiLevels: { ...source.chiLevels },
    favoriteStyles: [...source.favoriteStyles],
    progression: cloneProgression(source.progression),
    defeatedMasterIds: [...source.defeatedMasterIds],
    unlockedTrophyIds: [...source.unlockedTrophyIds],
    audio: { ...source.audio },
  };
}

// ------------------------------------------------------------- guards

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

/**
 * Convert any stored value into a non-negative Decimal. Returns a copy of
 * `fallback` for NaN, Infinity, negatives, empty strings, corrupted strings or
 * unexpected types. Never throws.
 */
export function toSafeDecimal(value: unknown, fallback: Decimal = new Decimal(0)): Decimal {
  const fallbackCopy = (): Decimal => {
    try {
      return new Decimal(fallback);
    } catch {
      return new Decimal(0);
    }
  };
  const accept = (candidate: Decimal): Decimal | null => {
    try {
      if (!Number.isFinite(candidate.m) || !Number.isFinite(candidate.e) || candidate.lt(0)) return null;
      // break_infinity stores overflow (e.g. new Decimal('Infinity')) as m=1, e=9e15,
      // so finite m/e is not enough: reject anything that stringifies as non-finite.
      const text = candidate.toString();
      if (!text || text === 'NaN' || text === 'Infinity' || text === '-Infinity') return null;
      return candidate;
    } catch {
      // Fall through to the fallback below.
    }
    return null;
  };
  try {
    if (value instanceof Decimal) return accept(value) ?? fallbackCopy();
    if (typeof value === 'number') {
      if (!Number.isFinite(value) || value < 0) return fallbackCopy();
      return accept(new Decimal(value)) ?? fallbackCopy();
    }
    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (!trimmed) return fallbackCopy();
      return accept(new Decimal(trimmed)) ?? fallbackCopy();
    }
    if (value && typeof value === 'object') {
      const text = String(value).trim();
      if (!text || text === '[object Object]') return fallbackCopy();
      return accept(new Decimal(text)) ?? fallbackCopy();
    }
  } catch {
    // Corrupted numeric value: use the fallback.
  }
  return fallbackCopy();
}

/** Durable Decimal -> string conversion (always a valid non-negative Decimal string). */
function decimalToString(value: unknown, fallback: Decimal = new Decimal(0)): string {
  const safe = toSafeDecimal(value, fallback);
  try {
    const text = safe.toString();
    return text && text !== 'NaN' && text !== 'Infinity' ? text : fallback.toString();
  } catch {
    return '0';
  }
}

function safeInt(value: unknown, fallback: number, min = 0, max = Number.MAX_SAFE_INTEGER): number {
  const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
  if (!Number.isFinite(n)) return fallback;
  const floored = Math.floor(n);
  return Math.max(min, Math.min(max, floored));
}

function safeFloat(value: unknown, fallback: number, min = 0): number {
  const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, n);
}

function clampUnit(value: unknown, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(1, n));
}

function filterIds<T extends string>(value: unknown, allowed: Set<string>, limit?: number): T[] {
  const out: T[] = [];
  if (!Array.isArray(value)) return out;
  for (const raw of value) {
    if (typeof raw !== 'string' || !allowed.has(raw)) continue;
    const id = raw as T;
    if (out.includes(id)) continue;
    out.push(id);
    if (limit !== undefined && out.length >= limit) break;
  }
  return out;
}

// ------------------------------------------------------------- audio helpers

function parseAudioSettings(raw: string | null): AudioSettingsState | null {
  if (!raw) return null;
  try {
    const data = asRecord(JSON.parse(raw));
    if (!data) return null;
    return {
      sfxVolume: clampUnit(data.sfxVolume, DEFAULT_AUDIO_SETTINGS.sfxVolume),
      musicVolume: clampUnit(data.musicVolume, DEFAULT_AUDIO_SETTINGS.musicVolume),
      muted: data.muted === true,
    };
  } catch {
    // Corrupt audio settings: treat as missing.
    return null;
  }
}

/**
 * Read the current audio settings snapshot from their own localStorage key.
 * A value under the old `stick-idle-clicker.audio.v1` key is migrated to the
 * new key once, so players keep their volume and mute settings.
 */
export function readAudioSettingsSnapshot(): AudioSettingsState {
  const current = parseAudioSettings(readStorage(AUDIO_SETTINGS_KEY));
  if (current) return current;
  const legacy = parseAudioSettings(readStorage(LEGACY_AUDIO_SETTINGS_KEY));
  if (legacy) {
    writeStorage(AUDIO_SETTINGS_KEY, JSON.stringify(legacy));
    removeStorage(LEGACY_AUDIO_SETTINGS_KEY);
    return legacy;
  }
  return { ...DEFAULT_AUDIO_SETTINGS };
}

/** Write audio settings back to their own localStorage key (used by importSaveCode). */
function writeAudioSettingsSnapshot(audio: AudioSettingsState): void {
  writeStorage(
    AUDIO_SETTINGS_KEY,
    JSON.stringify({
      sfxVolume: clampUnit(audio.sfxVolume, DEFAULT_AUDIO_SETTINGS.sfxVolume),
      musicVolume: clampUnit(audio.musicVolume, DEFAULT_AUDIO_SETTINGS.musicVolume),
      muted: audio.muted === true,
    }),
  );
}

// ------------------------------------------------------------- storage helpers

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

function readStorage(key: string): string | null {
  try {
    return storage()?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): boolean {
  try {
    const store = storage();
    if (!store) return false;
    store.setItem(key, value);
    return true;
  } catch {
    // Storage can be blocked or full; the game keeps running in memory.
    return false;
  }
}

function removeStorage(key: string): void {
  try {
    storage()?.removeItem(key);
  } catch {
    // Ignore.
  }
}

function parseJsonSafely(raw: unknown): unknown {
  if (typeof raw !== 'string') return raw ?? null;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

function looksLikeLegacyState(record: Record<string, unknown>): boolean {
  return (
    'gold' in record ||
    'levels' in record ||
    'mastery' in record ||
    'wave' in record ||
    'chiTokens' in record ||
    'unlockedStyles' in record ||
    'progression' in record ||
    'bestWave' in record
  );
}

// ------------------------------------------------------------- normalization

/**
 * Merge an untrusted source record with defaults and return a complete,
 * validated EngineState. Missing fields take DEFAULT_ENGINE_STATE values;
 * corrupted values are clamped, filtered or replaced by their fallback.
 */
function normalizeState(source: Record<string, unknown> | null, saveTimestamp: number): EngineState {
  if (!source) return cloneEngineState(DEFAULT_ENGINE_STATE);
  const defaults = DEFAULT_ENGINE_STATE;

  // Currencies.
  const gold = toSafeDecimal(source.gold, defaults.gold);
  const chiTokens = toSafeDecimal(source.chiTokens, defaults.chiTokens);
  const dojoGems = safeInt(source.dojoGems, defaults.dojoGems, 0);

  // Upgrade levels.
  const levels = defaultLevels();
  const rawLevels = asRecord(source.levels);
  for (const def of UPGRADES) {
    const max = Number.isFinite(def.maxLevel) ? def.maxLevel : Number.MAX_SAFE_INTEGER;
    levels[def.id] = safeInt(rawLevels?.[def.id], defaults.levels[def.id] ?? 0, 0, max);
  }
  const weaponLevels = defaultWeaponLevels();
  const rawWeaponLevels = asRecord(source.weaponLevels);
  for (const weapon of WEAPONS) {
    weaponLevels[weapon.id] = safeInt(rawWeaponLevels?.[weapon.id], 0, 0, WEAPON_MAX_LEVEL);
  }

  // Stage, combat and prestige bookkeeping.
  const wave = safeInt(source.wave, 1, 1, MAX_SAVE_WAVE);
  const bestWave = Math.max(wave, safeInt(source.bestWave, wave, 1, MAX_SAVE_WAVE));
  const runBestWave = Math.max(wave, safeInt(source.runBestWave, wave, 1, MAX_SAVE_WAVE));
  const kills = safeInt(source.kills, 0, 0, MAX_SAVE_KILLS);
  const danRank = safeInt(source.danRank, 0, 0, MAX_SAVE_DAN_RANK);

  // Styles, weapons and active loadout.
  const unlockedStyles = filterIds<StyleId>(source.unlockedStyles, STYLE_ID_SET);
  if (!unlockedStyles.includes('boxing')) unlockedStyles.unshift('boxing');
  const activeStyleRaw =
    typeof source.activeStyle === 'string' && STYLE_ID_SET.has(source.activeStyle) ? (source.activeStyle as StyleId) : 'boxing';
  const activeStyle = unlockedStyles.includes(activeStyleRaw) ? activeStyleRaw : 'boxing';

  const ownedWeapons = filterIds<WeaponId>(source.ownedWeapons, WEAPON_ID_SET);
  if (!ownedWeapons.includes('fists')) ownedWeapons.unshift('fists');
  const activeWeaponRaw =
    typeof source.activeWeapon === 'string' && WEAPON_ID_SET.has(source.activeWeapon) ? (source.activeWeapon as WeaponId) : 'fists';
  const activeWeapon = ownedWeapons.includes(activeWeaponRaw) ? activeWeaponRaw : 'fists';

  // Style mastery (XP Decimals + resolved belt level).
  const mastery = {} as Record<StyleId, EngineMasteryEntry>;
  const rawMastery = asRecord(source.mastery);
  for (const style of STYLES) {
    const entry = rawMastery?.[style.id];
    const entryRecord = asRecord(entry);
    const xpRaw = entryRecord ? (entryRecord.xp ?? entry) : entry;
    const xp = toSafeDecimal(xpRaw, new Decimal(0));
    let level: number;
    const rawLevel = entryRecord?.level;
    if (rawLevel !== undefined && rawLevel !== null && Number.isFinite(Number(rawLevel))) {
      level = Math.max(1, Math.min(200, Math.floor(Number(rawLevel))));
    } else {
      try {
        level = Math.max(1, Math.min(200, resolveXp(xp).level));
      } catch {
        level = 1;
      }
    }
    mastery[style.id] = { xp, level };
  }

  // Peak mastery (highest level ever; never below the current level).
  const peakMastery = defaultPeakMastery();
  const rawPeak = asRecord(source.peakMastery);
  for (const style of STYLES) {
    const saved = Number(rawPeak?.[style.id]);
    // Peak level is a style level (1..200): clamp corrupted huge values to Black Belt.
    const peak = Number.isFinite(saved) ? Math.min(BLACK_BELT_LEVEL, Math.max(1, Math.floor(saved))) : 1;
    peakMastery[style.id] = Math.max(peak, mastery[style.id].level);
  }

  // Chi Token meta-upgrades.
  const chiLevels = defaultChiLevels();
  const rawChi = asRecord(source.chiLevels);
  for (const def of CHI_UPGRADES) {
    const max = Number.isFinite(def.maxLevel) ? def.maxLevel : Number.MAX_SAFE_INTEGER;
    chiLevels[def.id] = safeInt(rawChi?.[def.id], 0, 0, max);
  }

  // 5-wave zones / adaptation / Quick-Swap state.
  const styleStreak = safeInt(source.styleStreak, 0, 0, MAX_SAVE_STYLE_STREAK);
  const styleStreakStyle =
    typeof source.styleStreakStyle === 'string' && STYLE_ID_SET.has(source.styleStreakStyle)
      ? (source.styleStreakStyle as StyleId)
      : activeStyle;
  const favoriteStyles = filterIds<StyleId>(source.favoriteStyles, STYLE_ID_SET, 4);
  const autoAdapt = source.autoAdapt !== false;

  // Daily quests, achievements and boost timer. ProgressionTracker.load()
  // validates the saved block; when it is missing (older saves) it seeds the
  // lifetime counters from the fields above.
  const tracker = new ProgressionTracker();
  const blackBeltsEver = STYLES.reduce(
    (count, style) => count + (peakMastery[style.id] >= BLACK_BELT_LEVEL ? 1 : 0),
    0,
  );
  tracker.load(asRecord(source.progression), {
    blackBelts: blackBeltsEver,
    highestStage: bestWave,
    prestiges: danRank,
    kills,
  });
  const progression = tracker.serialize();

  // Challenge Master progress. Defeated master ids must exist (1..15) and each
  // defeated Master also restores its trophy id.
  const masterIdSet = new Set(CHALLENGE_MASTERS.map((master) => master.id));
  const trophyIdSet = new Set(CHALLENGE_MASTERS.map((master) => master.trophyId));
  const defeatedMasterIds: number[] = [];
  if (Array.isArray(source.defeatedMasterIds)) {
    for (const raw of source.defeatedMasterIds) {
      const id = Math.floor(Number(raw));
      if (Number.isFinite(id) && masterIdSet.has(id) && !defeatedMasterIds.includes(id)) defeatedMasterIds.push(id);
    }
  }
  const unlockedTrophyIds = filterIds<string>(source.unlockedTrophyIds, trophyIdSet);
  for (const master of CHALLENGE_MASTERS) {
    if (defeatedMasterIds.includes(master.id) && !unlockedTrophyIds.includes(master.trophyId)) {
      unlockedTrophyIds.push(master.trophyId);
    }
  }

  // Audio settings snapshot.
  const rawAudio = asRecord(source.audio);
  const audio: AudioSettingsState = {
    sfxVolume: clampUnit(rawAudio?.sfxVolume, DEFAULT_AUDIO_SETTINGS.sfxVolume),
    musicVolume: clampUnit(rawAudio?.musicVolume, DEFAULT_AUDIO_SETTINGS.musicVolume),
    muted: rawAudio?.muted === true,
  };

  // Bookkeeping. Missing/absurd timestamps become 0 so the engine falls back
  // to "now" and grants no offline reward instead of minting huge payouts.
  const sourceSaved = sanitizeTimestamp(source.lastSaved);
  const envelopeSaved = sanitizeTimestamp(saveTimestamp);
  const lastSaved = envelopeSaved > 0 ? envelopeSaved : sourceSaved;
  const totalPlayTime = safeFloat(source.totalPlayTime, 0, 0);

  return {
    gold,
    chiTokens,
    dojoGems,
    levels,
    weaponLevels,
    wave,
    bestWave,
    runBestWave,
    kills,
    danRank,
    unlockedStyles,
    activeStyle,
    ownedWeapons,
    activeWeapon,
    mastery,
    peakMastery,
    chiLevels,
    styleStreak,
    styleStreakStyle,
    favoriteStyles,
    autoAdapt,
    progression,
    defeatedMasterIds,
    unlockedTrophyIds,
    audio,
    totalPlayTime,
    lastSaved,
  };
}

function toSerializedState(state: EngineState, updatedAt: number): SerializedEngineState {
  const mastery = {} as Record<StyleId, SerializedMasteryEntry>;
  for (const style of STYLES) {
    const entry = state.mastery[style.id];
    mastery[style.id] = { xp: decimalToString(entry.xp), level: entry.level };
  }
  return {
    gold: decimalToString(state.gold),
    chiTokens: decimalToString(state.chiTokens),
    dojoGems: state.dojoGems,
    levels: { ...state.levels },
    weaponLevels: { ...state.weaponLevels },
    wave: state.wave,
    bestWave: state.bestWave,
    runBestWave: state.runBestWave,
    kills: state.kills,
    danRank: state.danRank,
    unlockedStyles: [...state.unlockedStyles],
    activeStyle: state.activeStyle,
    ownedWeapons: [...state.ownedWeapons],
    activeWeapon: state.activeWeapon,
    mastery,
    peakMastery: { ...state.peakMastery },
    chiLevels: { ...state.chiLevels },
    styleStreak: state.styleStreak,
    styleStreakStyle: state.styleStreakStyle,
    favoriteStyles: [...state.favoriteStyles],
    autoAdapt: state.autoAdapt,
    progression: cloneProgression(state.progression),
    defeatedMasterIds: [...state.defeatedMasterIds],
    unlockedTrophyIds: [...state.unlockedTrophyIds],
    audio: { ...state.audio },
    totalPlayTime: state.totalPlayTime,
    lastSaved: updatedAt,
  };
}

function buildSummary(state: SerializedEngineState): SaveSummary {
  const highestStage = Math.max(state.bestWave, state.wave, state.progression.counters.highestStage);
  const blackBeltsCount = STYLES.reduce(
    (count, style) => count + ((state.peakMastery[style.id] ?? 1) >= BLACK_BELT_LEVEL ? 1 : 0),
    0,
  );
  return {
    highestStage,
    danRank: state.danRank,
    blackBeltsCount,
    dojoGems: state.dojoGems,
  };
}

// ------------------------------------------------------------- serialize / deserialize

/**
 * Convert the live engine state into a JSON-safe, versioned save envelope.
 * Every `Decimal` (gold, chiTokens, mastery XP) becomes a `.toString()` string;
 * `updatedAt` is stamped with `Date.now()` and `summary` is derived from the
 * normalized state. Corrupted live values fall back to defaults instead of
 * writing NaN into storage.
 */
export function serializeState(engineState: EngineState): SerializedGameSave {
  const updatedAt = Date.now();
  const source = asRecord(engineState) ?? {};
  const clean = normalizeState(source, 0);
  const state = toSerializedState(clean, updatedAt);
  return {
    saveVersion: SAVE_VERSION,
    updatedAt,
    summary: buildSummary(state),
    state,
  };
}

/**
 * Safely parse a stored save (JSON string or object) and rebuild an EngineState.
 * Accepts the `SerializedGameSave` envelope, a bare serialized state object or
 * an old flat engine save (v1–v7). Missing fields merge with
 * `DEFAULT_ENGINE_STATE`; Decimals are rebuilt with `new Decimal(...)` inside
 * fallback guards so NaN and corrupted strings never reach the engine.
 */
export function deserializeState(rawPayload: unknown): EngineState {
  const parsed = parseJsonSafely(rawPayload);
  const outer = asRecord(parsed);
  if (!outer) return cloneEngineState(DEFAULT_ENGINE_STATE);

  const stateRecord = asRecord(outer.state);
  const updatedAt = sanitizeTimestamp(outer.updatedAt);
  if (stateRecord) return normalizeState(stateRecord, updatedAt);
  if (looksLikeLegacyState(outer)) return normalizeState(outer, updatedAt);
  return cloneEngineState(DEFAULT_ENGINE_STATE);
}

// ------------------------------------------------------------- local save / load

/** True when the current key or either legacy save key exists in localStorage. */
export function hasLocalSave(): boolean {
  return (
    readStorage(SAVE_STORAGE_KEY) !== null ||
    readStorage(LEGACY_ENVELOPE_KEY) !== null ||
    readStorage(LEGACY_SAVE_KEY) !== null
  );
}

/**
 * Read the local save and return an EngineState. Order:
 *   1. `shadow-stick.save.v1` (current SerializedGameSave envelope)
 *   2. `stick_dojo_save_v1` (previous envelope → migrated + rewritten, old key removed)
 *   3. `stick-idle-clicker.save.v1` (legacy flat save → migrated + rewritten, old key removed)
 *   4. DEFAULT_ENGINE_STATE clone (fresh game)
 */
export function loadLocal(): EngineState {
  const rawNew = readStorage(SAVE_STORAGE_KEY);
  if (rawNew !== null) {
    const parsed = parseJsonSafely(rawNew);
    if (asRecord(parsed)) return deserializeState(parsed);
  }

  const rawDojo = readStorage(LEGACY_ENVELOPE_KEY);
  if (rawDojo !== null) {
    const parsed = parseJsonSafely(rawDojo);
    if (asRecord(parsed)) {
      const migrated = deserializeState(parsed);
      const payload = serializeState(migrated);
      writeStorage(SAVE_STORAGE_KEY, JSON.stringify(payload));
      notifyCloudAdapter(payload);
      removeStorage(LEGACY_ENVELOPE_KEY);
      return migrated;
    }
  }

  const rawLegacy = readStorage(LEGACY_SAVE_KEY);
  if (rawLegacy !== null) {
    const parsed = parseJsonSafely(rawLegacy);
    if (asRecord(parsed)) {
      const migrated = deserializeState(parsed);
      // Keep the player's current audio settings (stored under their own key).
      migrated.audio = readAudioSettingsSnapshot();
      const payload = serializeState(migrated);
      writeStorage(SAVE_STORAGE_KEY, JSON.stringify(payload));
      notifyCloudAdapter(payload);
      removeStorage(LEGACY_SAVE_KEY);
      return migrated;
    }
  }

  return cloneEngineState(DEFAULT_ENGINE_STATE);
}

// ------------------------------------------------------------- cloud adapter

let cloudAdapter: CloudSyncAdapter | undefined;

/**
 * Register (or clear) the optional cloud sync adapter. Unset by default: the
 * game runs fully offline with zero network calls until a Supabase adapter is
 * plugged in here. The adapter must never be required for local saves.
 */
export function setCloudAdapter(adapter: CloudSyncAdapter | undefined): void {
  cloudAdapter = adapter ?? undefined;
}

export function getCloudAdapter(): CloudSyncAdapter | undefined {
  return cloudAdapter;
}

function notifyCloudAdapter(payload: SerializedGameSave): void {
  const adapter = cloudAdapter;
  if (!adapter || typeof adapter.onSave !== 'function') return;
  try {
    adapter.onSave(payload);
  } catch {
    // Cloud sync is best-effort and must never break the local save path.
  }
}

// ------------------------------------------------------------- auto-save

let lastSavedState: EngineState | null = null;
let autoSaveTimer: number | null = null;
let autoSaveListening = false;

function flushAutoSave(): void {
  if (lastSavedState) saveLocal(lastSavedState);
}

function handleVisibilityChange(): void {
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') flushAutoSave();
}

function armAutoSave(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (autoSaveTimer === null) {
    autoSaveTimer = window.setInterval(flushAutoSave, AUTO_SAVE_INTERVAL_MS);
  }
  if (autoSaveListening) return;
  autoSaveListening = true;
  document.addEventListener('visibilitychange', handleVisibilityChange);
  window.addEventListener('pagehide', flushAutoSave);
}

/** Stop the auto-save timer and listeners (used by tests and teardown). */
export function stopAutoSave(): void {
  if (autoSaveTimer !== null && typeof window !== 'undefined') {
    window.clearInterval(autoSaveTimer);
    autoSaveTimer = null;
  }
  if (autoSaveListening) {
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', handleVisibilityChange);
    if (typeof window !== 'undefined') window.removeEventListener('pagehide', flushAutoSave);
    autoSaveListening = false;
  }
}

// Vite HMR: clear the interval and listeners before this module is replaced so
// hot-reloads cannot leave a second auto-save loop behind.
if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    stopAutoSave();
  });
}

/**
 * Persist the live engine state to localStorage under `shadow-stick.save.v1`.
 * Steps: serialize → write → invoke `cloudAdapter.onSave` (if registered) →
 * arm the 10-second auto-save and the visibilitychange / pagehide flush.
 * Returns the written envelope (useful for tests and cloud upload).
 */
export function saveLocal(engineState: EngineState): SerializedGameSave {
  lastSavedState = engineState;
  const payload = serializeState(engineState);
  writeStorage(SAVE_STORAGE_KEY, JSON.stringify(payload));
  notifyCloudAdapter(payload);
  armAutoSave();
  return payload;
}

/** Remove the stored game save (current and all legacy keys) and clear auto-save state. */
export function clearLocal(): void {
  removeStorage(SAVE_STORAGE_KEY);
  removeStorage(LEGACY_ENVELOPE_KEY);
  removeStorage(LEGACY_SAVE_KEY);
  lastSavedState = null;
}

// ------------------------------------------------------------- base64 export / import

function encodeBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function decodeBase64(code: string): string {
  const binary = atob(code);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

/**
 * Manual backup helper: returns the current local save as a Base64-encoded
 * JSON envelope. Works without a cloud connection.
 */
export function exportSaveCode(): string {
  const state = hasLocalSave() ? loadLocal() : cloneEngineState(DEFAULT_ENGINE_STATE);
  const payload = serializeState(state);
  return encodeBase64(JSON.stringify(payload));
}

/**
 * Manual restore helper: decodes a Base64 save code, merges it with defaults,
 * writes it as the active local save (audio settings snapshot included) and
 * returns the restored EngineState. Throws `Error('Invalid save code')` when
 * the code cannot be decoded or does not contain a save payload.
 */
export function importSaveCode(base64String: string): EngineState {
  let json: string;
  try {
    json = decodeBase64(String(base64String ?? '').replace(/\s+/g, ''));
  } catch {
    throw new Error('Invalid save code');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(json) as unknown;
  } catch {
    throw new Error('Invalid save code');
  }
  const outer = asRecord(parsed);
  if (!outer) throw new Error('Invalid save code');
  if (!asRecord(outer.state) && !looksLikeLegacyState(outer)) throw new Error('Invalid save code');

  const state = deserializeState(outer);
  writeAudioSettingsSnapshot(state.audio);
  saveLocal(state);
  return state;
}
