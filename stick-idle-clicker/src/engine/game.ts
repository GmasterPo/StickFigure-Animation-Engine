import Decimal from 'break_infinity.js';
import { BALANCE } from '../data/balance';
import {
  BOSS_AURA_AUTO_MULT,
  BOSS_BY_ID,
  BOSS_COUNTER_STAGGER,
  BOSS_SCALE,
  BOSS_TIMER_SECONDS,
  bossIdForWave,
  isBossWave,
  type BossId,
} from '../data/bosses';
import { CHALLENGE_MASTER_BY_ID, CHALLENGE_MASTERS, isChallengeMasterUnlocked } from '../data/challengeMasters';
import { ENEMY_BY_ID, enemyStrike, type EnemyArchetype, type EnemyAttackPattern, type EnemyId } from '../data/enemies';
import {
  DOJO_GEMS,
  canAffordExotic,
  canAffordExoticWeapon,
  creditDojoGems,
  getPremiumBalance as getPremiumWalletBalance,
  isDevUnlockAll,
  setEarnedDojoGems,
  type ExoticStyleId,
  type ExoticWeaponId,
} from '../data/monetization';
import { STYLES, STYLE_BY_ID, type StrikeDef, type StyleId } from '../data/styles';
import { UPGRADES, UPGRADE_BY_ID, type UpgradeId } from '../data/upgrades';
import {
  WEAPONS,
  WEAPON_BY_ID,
  WEAPON_MAX_LEVEL,
  weaponLevelGrowth,
  weaponStatMult,
  type WeaponId,
} from '../data/weapons';
import { formatDecimal, formatPercent } from '../utils/format';
import {
  autoFarmWaveFor,
  bossCounterDamage,
  bossGoldForWave,
  bossHpForWave,
  bossXpForWave,
  createBossEncounter,
  inCounterWindow,
  resolveCounterTap,
  rollBossGemDrop,
  telegraphProgress,
  tickBossEncounter,
  type BossEncounter,
} from './boss';
import { enemyApproachSpeedForWave, enemyHpForWave, goldForWave, isFiniteDecimal, offlineGoldFor, shieldDamageFactor } from './combat';
import {
  BELTS,
  beltForLevel,
  beltIndexForLevel,
  defaultMastery,
  globalMasteryBonuses,
  resolveXp,
  xpForKill,
  xpToNextLevel,
  type GlobalMasteryBonuses,
  type MasteryRecord,
} from './mastery';
import {
  BLACK_BELT_LEVEL,
  CHI_UPGRADE_BY_ID,
  chiTokensForPrestige,
  chiUpgradeCurve,
  danTitle,
  defaultChiLevels,
  defaultPeakMastery,
  flowStateMult,
  isDojoUnlocked,
  type ChiLevels,
  type ChiUpgradeId,
  type PeakMastery,
} from './prestige';
import {
  ProgressionTracker,
  type ProgressionNotice,
  type QuestClaimResult,
} from './progressionTracker';
import { readSave, writeSave, SAVE_VERSION, type SaveData } from './save';
import {
  computeStats,
  defaultLevels,
  defaultWeaponLevels,
  promotedLevels,
  promotedWeaponLevels,
  type PlayerStats,
  type PrestigeMeta,
  type UpgradeLevels,
  type WeaponLevels,
} from './stats';
import { quotePurchase, type BuyMode, type BuyQuote } from './upgrades';
import {
  ADAPT_DAMAGE_MULT,
  ADAPT_STREAK_LIMIT,
  ADVANTAGE_DAMAGE_MULT,
  ADVANTAGE_XP_MULT,
  FRESH_STANCE_SECONDS,
  FRESH_STANCE_SPEED_BONUS,
  ZONE_BY_ID,
  ZONE_TINT_SECONDS,
  buildSquad,
  isZoneStart,
  styleCountersArchetype,
  zoneForWave,
  type CombatZone,
  type ZoneId,
} from './waves';
import type {
  BannerView,
  BossView,
  EnemyView,
  FloatKind,
  FloatTextView,
  GameEvent,
  GamePhase,
  GameView,
  HitHeight,
  MasterDuelSummary,
  OfflineReport,
  ParticleView,
} from './types';

export const HERO_TAP_DURATION = 0.2;
const COUNTER_ANIM_DURATION = 0.34;
const BLEED_DURATION = 3;
const BLEED_TICK = 0.5;
/** Hard cap on bleed ticks resolved in one frame (guards against corrupt timers). */
const MAX_BLEED_TICKS_PER_FRAME = 8;
/** React store notifications are coalesced to at most one update per 100ms. */
const UI_NOTIFY_INTERVAL_MS = 100;
/** Save timestamps before 2020 are treated as corrupt, not as a huge offline absence. */
const MIN_VALID_SAVE_TIMESTAMP = Date.UTC(2020, 0, 1);
const HOOK_STUN = 0.65;
const KNOCKBACK_TIME = 1.0;
// Additive hit-flinch and visual knockback recovery tuning.
const FLINCH_MIN_SECONDS = 0.18;
const FLINCH_MAX_SECONDS = 0.28;
const KNOCKBACK_FRICTION = 7.5;
const KNOCKBACK_RECOVERY = 4.2;
const KNOCKBACK_STEP_THRESHOLD = 10;
const KNOCKBACK_STEP_DURATION = 0.34;
const KNOCKBACK_STEP_VELOCITY = 150;

// Weapon + style synergy tuning (src/data/weapons.ts holds the texts).
/** Bare Fists + any style: bonus Style XP fraction (1 + 0.5 x synergyMult). */
const FISTS_XP_BONUS = 0.5;
/** Brass Knuckles + Boxing: Heavy Hook cadence, damage bonus and stun. */
const BRASS_HOOK_EVERY = 3;
const BRASS_HOOK_BONUS = 0.8;
const BRASS_HOOK_STUN = 0.3;
/** Twin Tonfas + Muay Thai: bleed bonus (1 + 1.5 x synergyMult) and reflection (0.25 x synergyMult). */
const TONFA_BLEED_BONUS = 1.5;
const TONFA_REFLECT = 0.25;
/** Nominal enemy melee hit as a fraction of the attacker's max HP (heavy strikes x1.5). */
const TONFA_HIT_FRACTION = 0.12;
/** Katana + any style: execution threshold and slash effect duration. */
const KATANA_EXECUTE = 0.15;
const KATANA_EXECUTE_CAP = 0.5;
const EXECUTE_FLASH = 0.42;

// Exotic style tuning (src/data/styles.ts holds the texts).
/** Kalaripayattu nerve mark: extra damage taken while vulnerable. */
const VULN_BONUS = 0.4;
/** Dambe launch: knockback settle time in seconds. */
const LAUNCH_TIME = 1.2;
/** Dambe Black Belt: launch distance multiplier. */
const LAUNCH_BLACK_MULT = 1.6;
/** Panantukan weaken: per-stack reduction at base and at Black Belt. */
const WEAKEN_STACK_BASE = 0.15;
const WEAKEN_STACK_BLACK = 0.2;
const WEAKEN_MIN_MULT = 0.25;
/** Bajiquan stomp upgrades by belt. */
const STOMP_YELLOW_STUN = 0.55;
const STOMP_BLACK_MULT = 1.5;
/** Savate Black Belt bonus damage fraction vs fast enemies. */
const SAVATE_BLACK_BONUS = 2;
/** Ditangquan Black Belt: extra crit damage on guaranteed crits. */
const DITANG_BLACK_CRIT_BONUS = 0.5;

// Exotic weapon + Exotic style synergy tuning (src/data/weapons.ts holds the texts).
/** Takoba + Dambe: Meteor Haymaker cleave radius and splash fraction. */
const TAKOBA_CLEAVE_RADIUS = 90;
const TAKOBA_CLEAVE = 0.7;
/** Urumi + Kalaripayattu: extra hits per swing, their damage fraction and arc radius. */
const URUMI_EXTRA_HITS = 2;
const URUMI_EXTRA_MULT = 0.55;
const URUMI_ARC_RADIUS = 46;
/** Canne de Combat + Savate: effective hit rate bonus (+50%). */
const CANNE_HIT_RATE = 0.5;
/** Meteor Hammer + Ditangquan: orbit tick interval, damage fraction and extra radius. */
const METEOR_ORBIT_TICK = 0.2;
const METEOR_ORBIT_DMG = 0.35;
const METEOR_ORBIT_EXTRA = 80;
/** Karambit + Panantukan: extra weaken stacks per hit and max-stack Bleed fraction. */
const KARAMBIT_EXTRA_STACKS = 2;
const KARAMBIT_BLEED = 0.4;
/** Styles whose strikes use the sharper 900Hz kick resonance in the SFX engine. */
const KICK_STYLE_IDS = new Set<StyleId>([
  'taekwondo',
  'kickboxing',
  'savate',
  'ditangquan',
  'kalaripayattu',
  'karate',
  'muaythai',
  'lethwei',
  'jeetkunedo',
]);

export interface MasteryInfo {
  styleId: StyleId;
  level: number;
  belt: ReturnType<typeof beltForLevel>;
  beltIndex: number;
  xpTotal: Decimal;
  xpInto: Decimal;
  xpNeed: Decimal;
  /** 0..1 progress into the current level (1 at max level). */
  ratio: number;
}

interface EnemyAttackState {
  pattern: EnemyAttackPattern;
  stepIndex: number;
  strike: StrikeDef;
  elapsed: number;
  progress: number;
  hit: boolean;
  /** Whether the windup -> impact whoosh has already fired for this step. */
  whoosh: boolean;
  /** Delay before the next pattern step starts (seconds). */
  gap: number;
}

interface FlinchKnockbackState {
  /** Additive hit-flinch layer; the renderer layers it on top of the active pose. */
  flinchIntensity: number;
  flinchTimer: number;
  flinchDuration: number;
  hitHeight: HitHeight;
  /** Screen-space world-px/s knockback velocity and accumulated visual slide offset. */
  knockbackVx: number;
  knockbackOffset: number;
  /** Rear-foot step-back window; 0 when idle. */
  stepBackTimer: number;
  stepBackDuration: number;
}

interface EnemyState extends FlinchKnockbackState {
  uid: number;
  archetype: EnemyArchetype;
  hp: Decimal;
  hpMax: Decimal;
  distance: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  rotVel: number;
  hitFlash: number;
  recoil: number;
  dying: boolean;
  dyingTime: number;
  attack: EnemyAttackState | null;
  attackCooldown: number;
  approachSpeed: number;
  walkCycle: number;
  stunTimer: number;
  knockbackTimer: number;
  bleedDps: Decimal;
  bleedTime: number;
  bleedTick: number;
  /** Kalaripayattu nerve mark: takes +40% damage while > 0. */
  vulnTimer: number;
  /** Panantukan weaken stacks (0..5), value per stack and remaining time. */
  weakenStacks: number;
  weakenStackValue: number;
  weakenTimer: number;
  /** Takoba + Dambe: shatters the shield for the rest of the enemy's life. */
  shieldBroken: boolean;
  engaged: boolean;
  charging: boolean;
  /** Formation index inside the current squad (0 = lead). */
  slot: number;
  /** Stage Boss id when this enemy is a boss, else null. */
  boss: BossId | null;
  /** Challenge Master id when this enemy is a Master duel opponent, else null. */
  masterId: number | null;
  /** Impact hitstop seconds left: pose progression pauses while > 0. */
  hitstopTimer: number;
  hitstopDuration: number;
  /** Defender micro-jitter seconds left after being struck. */
  hitJitterTimer: number;
  hitJitterDuration: number;
}

interface HeroState extends FlinchKnockbackState {
  attack: {
    strike: StrikeDef;
    elapsed: number;
    progress: number;
    hit: boolean;
    /** Whether the windup -> impact whoosh has already fired for this attack. */
    whoosh: boolean;
    index: number;
  } | null;
  tapAnim: number;
  flinch: number;
  counterAnim: number;
  strikeIndex: number;
  /** Impact hitstop seconds left: pose progression pauses while > 0. */
  hitstopTimer: number;
  hitstopDuration: number;
  /** Defender micro-jitter seconds left after being struck. */
  hitJitterTimer: number;
  hitJitterDuration: number;
}

function createHeroState(): HeroState {
  return {
    attack: null,
    tapAnim: 0,
    flinch: 0,
    counterAnim: 0,
    strikeIndex: 0,
    flinchIntensity: 0,
    flinchTimer: 0,
    flinchDuration: 0,
    hitHeight: 'body',
    knockbackVx: 0,
    knockbackOffset: 0,
    stepBackTimer: 0,
    stepBackDuration: 0,
    hitstopTimer: 0,
    hitstopDuration: 0,
    hitJitterTimer: 0,
    hitJitterDuration: 0,
  };
}

/** Damage context passed through the hit pipeline. */
interface HitOptions {
  kind: 'auto' | 'tap' | 'counter' | 'splash' | 'bleed' | 'tornado' | 'reflect';
  isCrit?: boolean;
  stun?: boolean;
  /** Stun duration in seconds when `stun` is true. */
  stunSeconds?: number;
  /** Skip on-hit passives (splash, bleed, tornado follow-ups). */
  passive?: boolean;
  /** Counter kill window (Wing Chun Black Belt +50% gold). */
  counterKill?: boolean;
  /** Strike that caused the hit, used for flinch height/severity classification. */
  strike?: StrikeDef;
  /** Explicit heavy-hit flag for flinch scale/step-back. */
  heavy?: boolean;
  hitHeight?: HitHeight;
  flinchIntensity?: number;
  knockbackVx?: number;
}

/** Fast light strikes (jabs/taps/short stabs) get the smallest flinch pulse. */
function isLightStrike(strike: StrikeDef | null | undefined): boolean {
  if (!strike) return false;
  if (strike.damageMult <= 0.8) return true;
  const id = strike.id.toLowerCase();
  return id.includes('jab') || id.includes('quick-stab');
}

function flinchDurationFor(intensity: number): number {
  const t = Math.max(0, Math.min(1, (intensity - 0.55) / 0.75));
  return FLINCH_MIN_SECONDS + (FLINCH_MAX_SECONDS - FLINCH_MIN_SECONDS) * t;
}

/** Classify a strike as a high/head hit or a body/low hit. */
function hitHeightForStrike(strike: StrikeDef | null | undefined): HitHeight {
  if (!strike) return 'body';
  if (strike.special === 'headbutt-stun' || strike.special === 'lead-hook') return 'high';
  if (
    strike.trailKind === 'hook-arc' ||
    strike.trailKind === 'uppercut-arc' ||
    strike.trailKind === 'slash-marks' ||
    strike.trailKind === 'shockwave' ||
    strike.trailKind === 'rope-fist' ||
    strike.trailKind === 'hammer-strikes'
  ) {
    return 'high';
  }
  const id = strike.id.toLowerCase();
  if (
    id.includes('headbutt') ||
    id.includes('hook') ||
    id.includes('haymaker') ||
    id.includes('elbow') ||
    id.includes('overhand') ||
    id.includes('uppercut') ||
    id.includes('jab') ||
    id.includes('cross') ||
    id.includes('punch') ||
    id.includes('palm') ||
    id.includes('slash') ||
    id.includes('stab')
  ) {
    return 'high';
  }
  return 'body';
}

/**
 * The Shadow Stick game engine. Pure TypeScript: no React, no DOM and no canvas.
 * The React panel reads its public state, the canvas renderer reads getView(),
 * and both are driven by update(dt) from the render loop.
 */
export class GameEngine {
  gold = new Decimal(0);
  levels: UpgradeLevels = defaultLevels();
  wave: number = BALANCE.startWave;
  kills = 0;

  unlockedStyles = new Set<StyleId>(['boxing']);
  activeStyle: StyleId = 'boxing';
  ownedWeapons = new Set<WeaponId>(['fists']);
  activeWeapon: WeaponId = 'fists';
  weaponLevels: WeaponLevels = defaultWeaponLevels();
  mastery: MasteryRecord = defaultMastery();

  // Dojo prestige (permanent meta progression).
  danRank = 0;
  chiTokens = new Decimal(0);
  chiLevels: ChiLevels = defaultChiLevels();
  peakMastery: PeakMastery = defaultPeakMastery();
  runBestWave: number = BALANCE.startWave;

  // Daily quests + lifetime achievement counters (event-driven, persisted in the save).
  readonly progression = new ProgressionTracker();

  phase: GamePhase = 'RUNNING';
  time = 0;
  scroll = 0;
  pendingOffline: OfflineReport | null = null;

  private enemies: EnemyState[] = [];
  private corpses: EnemyState[] = [];
  private primaryCorpse: EnemyState | null = null;
  private nextEnemyUid = 1;
  private hero: HeroState = createHeroState();
  /** Current hero health (enemy hits deal a share of BALANCE.baseHeroHp). */
  private heroHp: number = BALANCE.baseHeroHp;

  private attackCooldown = 0;
  private spawnTimer = 0.2;
  private floats: FloatTextView[] = [];
  private particles: ParticleView[] = [];
  private shake = 0;
  private executeFlash = 0;
  private banner: BannerView | null = null;
  private nextEffectId = 1;
  private cachedStats: PlayerStats;

  // Style state.
  private boxingCombo = 0;
  private comboUid = 0;
  private boxingHitCount = 0;
  private tkdAttackCounter = 0;
  private counterBurstLeft = 0;
  private counterBurstTimer = 0;
  private tornadoSecondTimer = 0;
  private tornadoPending = false;
  /** Meteor Hammer + Ditangquan orbit tick timer. */
  private meteorOrbitTimer = 0;

  // Stage Boss state.
  /** Dojo Gems earned from Stage Boss drops (persisted in the save). */
  dojoGems = 0;
  /** Active Stage Boss encounter while a boss is on the lane. */
  private bossRuntime: BossEncounter | null = null;
  /** Auto-Farm fallback after the boss timer expires. */
  private bossFallback: { farmWave: number; bossWave: number } | null = null;

  // Challenge Master progress (persisted) and active duel state (transient).
  defeatedMasterIds = new Set<number>();
  unlockedTrophyIds = new Set<string>();
  /** Active Challenge Master duel, or null when none is running. */
  private masterDuel: { masterId: number } | null = null;
  /** Last duel result shown in the Challenge Master tab, or null. */
  private masterSummary: MasterDuelSummary | null = null;

  // 5-Wave Combat Zones & style adaptation.
  /** Quick-Swap dock favorites (persisted, max 4). */
  favoriteStyles: StyleId[] = [];
  /** Master's Instinct Auto-Adapt toggle (persisted; needs the Chi upgrade). */
  private autoAdapt = true;
  /** Consecutive completed waves with the same style (persisted). */
  private styleStreak = 0;
  private styleStreakStyle: StyleId = 'boxing';
  /** Seconds left on the Fresh Stance attack-speed burst. */
  private freshStanceTimer = 0;
  /** Zone whose tint the background is blending away from. */
  private zoneTintFrom: ZoneId = 'street';
  /** 0..1 blend from zoneTintFrom to the current zone tint. */
  private zoneBlend = 1;

  private listeners = new Set<() => void>();
  /** Audio/UI event subscribers. The engine never imports audio code itself. */
  private eventListeners = new Set<(event: GameEvent) => void>();
  private version = 0;
  private uiAccumulator = 0;
  private notifyTimer: ReturnType<typeof setTimeout> | null = null;
  private lastNotifyAt = 0;
  private saveAccumulator = 0;
  private lastSavedAt: number;
  private totalPlayTime = 0;
  private bestWave: number = BALANCE.startWave;

  constructor(now = Date.now()) {
    this.lastSavedAt = now;
    const save = readSave();
    if (save) this.restore(save);
    this.zoneTintFrom = zoneForWave(this.wave).id;
    this.zoneBlend = 1;
    this.bestWave = Math.max(this.bestWave, this.wave);
    this.applyWaveUnlocks(false);
    this.cachedStats = computeStats(
      this.levels,
      this.activeStyle,
      this.activeWeapon,
      this.mastery,
      this.weaponLevels,
      this.prestigeMeta(),
    );
    this.claimOfflineAt(now);
    this.banner = { text: `WAVE ${this.wave}`, time: 0, duration: BALANCE.waveBannerSeconds };
    this.spawnTimer = 0.2;
  }

  // ---------------------------------------------------------------- store API

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getVersion = (): number => this.version;

  /** Subscribe to transient combat events (hit, shield, parry, belt-up, boss alerts). */
  onGameEvent(listener: (event: GameEvent) => void): () => void {
    this.eventListeners.add(listener);
    return () => {
      this.eventListeners.delete(listener);
    };
  }

  /** Emit a transient event to subscribers (e.g. the SFX engine). Never throws into the simulation. */
  private emitEvent(event: GameEvent): void {
    for (const listener of [...this.eventListeners]) {
      try {
        listener(event);
      } catch {
        // Audio feedback must never break the simulation loop.
      }
    }
  }

  /**
   * Notify React subscribers, coalescing bursts to at most one update per
   * 100ms. The 60fps rAF loop only reaches this through update()'s 10Hz
   * accumulator, and discrete actions (buy, tap, wave clear) share the same
   * throttle so they cannot cause extra full re-renders.
   */
  private notify(): void {
    const now = Date.now();
    const sinceLast = now - this.lastNotifyAt;
    if (sinceLast >= UI_NOTIFY_INTERVAL_MS) {
      this.flushNotify(now);
      return;
    }
    if (this.notifyTimer !== null) return;
    this.notifyTimer = setTimeout(() => {
      this.notifyTimer = null;
      this.flushNotify(Date.now());
    }, UI_NOTIFY_INTERVAL_MS - Math.max(0, sinceLast));
  }

  private flushNotify(now: number): void {
    if (this.notifyTimer !== null) {
      clearTimeout(this.notifyTimer);
      this.notifyTimer = null;
    }
    this.lastNotifyAt = now;
    this.version += 1;
    for (const listener of [...this.listeners]) listener();
  }

  getStats(): PlayerStats {
    return this.cachedStats;
  }

  private refreshStats(): void {
    this.cachedStats = computeStats(
      this.levels,
      this.activeStyle,
      this.activeWeapon,
      this.mastery,
      this.weaponLevels,
      this.prestigeMeta(),
    );
  }

  // ------------------------------------------------------------- persistence

  private restore(save: SaveData): void {
    try {
      const restored = new Decimal(save.gold);
      if (isFiniteDecimal(restored)) this.gold = restored;
    } catch {
      this.gold = new Decimal(0);
    }

    const savedLevels =
      save.levels && typeof save.levels === 'object' ? (save.levels as unknown as Record<string, unknown>) : {};
    for (const def of UPGRADES) {
      const level = Math.floor(Number(savedLevels[def.id]) || 0);
      this.levels[def.id] = level > 0 ? Math.min(level, def.maxLevel) : 0;
    }

    this.wave = Math.max(1, Math.floor(Number(save.wave) || 1));
    this.kills = Math.max(0, Math.floor(Number(save.kills) || 0));

    this.unlockedStyles = new Set<StyleId>(['boxing']);
    if (Array.isArray(save.unlockedStyles)) {
      for (const id of save.unlockedStyles) {
        if (typeof id === 'string' && id in STYLE_BY_ID) this.unlockedStyles.add(id as StyleId);
      }
    }
    this.activeStyle =
      save.activeStyle &&
      save.activeStyle in STYLE_BY_ID &&
      (this.unlockedStyles.has(save.activeStyle) ||
        (isDevUnlockAll() && Boolean(STYLE_BY_ID[save.activeStyle as StyleId]?.exotic)))
        ? save.activeStyle
        : 'boxing';

    this.ownedWeapons = new Set<WeaponId>(['fists']);
    if (Array.isArray(save.ownedWeapons)) {
      for (const id of save.ownedWeapons) {
        if (typeof id === 'string' && id in WEAPON_BY_ID) this.ownedWeapons.add(id as WeaponId);
      }
    }
    this.activeWeapon =
      save.activeWeapon &&
      save.activeWeapon in WEAPON_BY_ID &&
      (this.ownedWeapons.has(save.activeWeapon) ||
        (isDevUnlockAll() && Boolean(WEAPON_BY_ID[save.activeWeapon as WeaponId]?.exotic)))
        ? save.activeWeapon
        : 'fists';

    this.weaponLevels = defaultWeaponLevels();
    const savedWeaponLevels =
      save.weaponLevels && typeof save.weaponLevels === 'object' ? save.weaponLevels : {};
    for (const def of WEAPONS) {
      const lvl = Math.floor(Number(savedWeaponLevels[def.id]) || 0);
      this.weaponLevels[def.id] = lvl > 0 ? Math.min(lvl, WEAPON_MAX_LEVEL) : 0;
    }

    this.mastery = defaultMastery();
    if (save.mastery && typeof save.mastery === 'object') {
      for (const key of Object.keys(this.mastery) as StyleId[]) {
        const entry = save.mastery[key];
        if (!entry) continue;
        try {
          const xp = new Decimal(entry.xp);
          if (isFiniteDecimal(xp)) {
            this.mastery[key] = { xp: xp.toString(), level: resolveXp(xp).level };
          }
        } catch {
          // Keep default.
        }
      }
    }

    // Dojo prestige data (v4+). Older saves start unranked with no Chi upgrades.
    this.danRank = Math.max(0, Math.floor(Number(save.danRank) || 0));
    try {
      const tokens = new Decimal(save.chiTokens ?? 0);
      this.chiTokens = isFiniteDecimal(tokens) ? tokens : new Decimal(0);
    } catch {
      this.chiTokens = new Decimal(0);
    }
    this.chiLevels = defaultChiLevels();
    for (const id of Object.keys(this.chiLevels) as ChiUpgradeId[]) {
      const level = Math.floor(Number(save.chiLevels?.[id]) || 0);
      this.chiLevels[id] = level > 0 ? level : 0;
    }
    this.peakMastery = defaultPeakMastery();
    for (const style of STYLES) {
      const savedPeak = Math.floor(Number(save.peakMastery?.[style.id]) || 1);
      this.peakMastery[style.id] = Math.max(1, savedPeak, this.mastery[style.id]?.level || 1);
    }
    this.runBestWave = Math.max(this.wave, Math.floor(Number(save.runBestWave) || this.wave));
    this.dojoGems = Math.max(0, Math.floor(Number(save.dojoGems) || 0));
    setEarnedDojoGems(this.dojoGems);
    this.bossRuntime = null;
    this.bossFallback = null;
    // Challenge Master progress: defeated Master ids and earned trophies persist.
    this.defeatedMasterIds = new Set<number>();
    if (Array.isArray(save.defeatedMasterIds)) {
      for (const raw of save.defeatedMasterIds) {
        const id = Math.floor(Number(raw));
        if (id >= 1 && id <= CHALLENGE_MASTERS.length) this.defeatedMasterIds.add(id);
      }
    }
    const validTrophyIds = new Set(CHALLENGE_MASTERS.map((master) => master.trophyId));
    this.unlockedTrophyIds = new Set<string>();
    if (Array.isArray(save.unlockedTrophyIds)) {
      for (const raw of save.unlockedTrophyIds) {
        if (typeof raw === 'string' && validTrophyIds.has(raw)) this.unlockedTrophyIds.add(raw);
      }
    }
    for (const master of CHALLENGE_MASTERS) {
      if (this.defeatedMasterIds.has(master.id)) this.unlockedTrophyIds.add(master.trophyId);
    }
    this.masterDuel = null;
    this.masterSummary = null;

    // 5-Wave Combat Zones & style adaptation (v6+). Older saves start fresh.
    this.zoneTintFrom = zoneForWave(this.wave).id;
    this.zoneBlend = 1;
    this.freshStanceTimer = 0;
    this.favoriteStyles = Array.isArray(save.favoriteStyles)
      ? save.favoriteStyles.filter((id) => typeof id === 'string' && id in STYLE_BY_ID).slice(0, 4)
      : [];
    this.autoAdapt = save.autoAdapt !== false;
    this.styleStreakStyle =
      save.styleStreakStyle && save.styleStreakStyle in STYLE_BY_ID ? save.styleStreakStyle : this.activeStyle;
    this.styleStreak =
      this.styleStreakStyle === this.activeStyle ? Math.max(0, Math.floor(Number(save.styleStreak) || 0)) : 0;

    const savedAt = Number(save.lastSaved);
    const nowMs = Date.now();
    // A missing, ancient or future timestamp must not mint offline rewards.
    this.lastSavedAt =
      Number.isFinite(savedAt) && savedAt >= MIN_VALID_SAVE_TIMESTAMP && savedAt <= nowMs + 60_000
        ? savedAt
        : nowMs;
    const playTime = Number(save.totalPlayTime);
    this.totalPlayTime = Number.isFinite(playTime) && playTime > 0 ? playTime : 0;
    const best = Math.floor(Number(save.bestWave) || this.wave);
    this.bestWave = Math.max(this.wave, best);

    // Daily quests & achievements (v7+). Older saves have no progression block: seed
    // lifetime counters from the legacy fields so past progress counts toward tiers.
    const legacyBlackBelts = STYLES.filter((style) => (this.peakMastery[style.id] ?? 1) >= BLACK_BELT_LEVEL).length;
    this.progression.load(save.progression, {
      blackBelts: legacyBlackBelts,
      highestStage: this.bestWave,
      prestiges: this.danRank,
      kills: this.kills,
    });
  }

  private toSaveData(now: number): SaveData {
    return {
      version: SAVE_VERSION,
      gold: this.gold.toString(),
      levels: { ...this.levels },
      wave: this.wave,
      kills: this.kills,
      unlockedStyles: [...this.unlockedStyles],
      activeStyle: this.activeStyle,
      ownedWeapons: [...this.ownedWeapons],
      activeWeapon: this.activeWeapon,
      weaponLevels: { ...this.weaponLevels },
      mastery: { ...this.mastery },
      danRank: this.danRank,
      chiTokens: this.chiTokens.toString(),
      chiLevels: { ...this.chiLevels },
      peakMastery: { ...this.peakMastery },
      runBestWave: this.runBestWave,
      dojoGems: this.dojoGems,
      styleStreak: this.styleStreak,
      styleStreakStyle: this.styleStreakStyle,
      favoriteStyles: [...this.favoriteStyles],
      autoAdapt: this.autoAdapt,
      progression: this.progression.serialize(),
      defeatedMasterIds: [...this.defeatedMasterIds].sort((a, b) => a - b),
      unlockedTrophyIds: [...this.unlockedTrophyIds],
      lastSaved: now,
      totalPlayTime: this.totalPlayTime,
      bestWave: this.bestWave,
    };
  }

  private writeSaveNow(now: number): void {
    this.lastSavedAt = now;
    this.saveAccumulator = 0;
    writeSave(this.toSaveData(now));
  }

  /** Save immediately (called every 10s and when the app is hidden). */
  saveNow(): void {
    this.writeSaveNow(Date.now());
  }

  /** Grant offline gold when enough time passed since the last save. */
  private claimOfflineAt(now: number): void {
    const rawElapsed = (now - this.lastSavedAt) / 1000;
    this.lastSavedAt = now;
    if (!Number.isFinite(rawElapsed) || rawElapsed <= 0) return;
    // Cap the payout window so corrupt or very old timestamps cannot mint
    // runaway offline gold or show a bogus duration in the offline modal.
    const elapsed = Math.min(rawElapsed, BALANCE.maxOfflineSeconds);
    // The daily 2x boost runs on real time: remember whether it was active, then decay it
    // by the time away. Offline gold also counts the boost if it was active.
    const boostMult = this.progression.getBoostMult();
    this.progression.consumeOffline(elapsed);
    if (elapsed < BALANCE.offlineMinSeconds) return;

    const stats = computeStats(
      this.levels,
      this.activeStyle,
      this.activeWeapon,
      this.mastery,
      this.weaponLevels,
      this.prestigeMeta(),
    );
    const gold = offlineGoldFor(elapsed, stats.dps, this.wave, stats.goldMult.mul(boostMult));
    if (!isFiniteDecimal(gold) || gold.lte(0)) return;

    const nextGold = this.gold.add(gold);
    // Never let an overflow corrupt the live balance (NaN / Infinity guard).
    if (!isFiniteDecimal(nextGold)) return;
    this.gold = nextGold;
    const rawKills = stats.dps.mul(elapsed).div(enemyHpForWave(this.wave));
    const kills = isFiniteDecimal(rawKills) ? rawKills : new Decimal(0);
    this.pendingOffline = { gold, seconds: elapsed, kills };
    this.writeSaveNow(now);
    this.notify();
  }

  handleVisibility(hidden: boolean, now = Date.now()): void {
    if (hidden) this.saveNow();
    else this.claimOfflineAt(now);
  }

  dismissOffline(): void {
    this.pendingOffline = null;
    this.notify();
  }

  // ------------------------------------------------------------- frame loop

  update(rawDt: number): void {
    // Guard against NaN/undefined deltas: one bad dt would poison every timer.
    const safeDt = Number.isFinite(rawDt) ? rawDt : 0;
    const dt = Math.min(Math.max(safeDt, 0), 0.05);
    if (!(dt > 0)) return;
    this.totalPlayTime += dt;
    // One cheap call: counts down the 2x quest boost and checks the local date once per second.
    this.progression.tick(dt, Date.now());

    this.time += dt;
    this.updateEffects(dt);
    this.tickTimers(dt);

    if (this.phase === 'RUNNING') this.updateRunning(dt);
    else if (this.phase === 'COMBAT') this.updateCombat(dt);
    else this.updateDying(dt);

    this.updateCorpses(dt);

    this.uiAccumulator += dt;
    if (this.uiAccumulator >= 0.1) {
      this.uiAccumulator = 0;
      this.notify();
    }
    this.saveAccumulator += dt;
    if (this.saveAccumulator >= BALANCE.saveIntervalSeconds) {
      this.writeSaveNow(Date.now());
    }
  }

  private tickTimers(dt: number): void {
    this.shake = Math.max(0, this.shake - dt * 2.6);
    this.executeFlash = Math.max(0, this.executeFlash - dt);
    this.freshStanceTimer = Math.max(0, this.freshStanceTimer - dt);
    if (this.zoneBlend < 1) this.zoneBlend = Math.min(1, this.zoneBlend + dt / ZONE_TINT_SECONDS);
    for (const enemy of [...this.enemies, ...this.corpses]) {
      enemy.stunTimer = Math.max(0, enemy.stunTimer - dt);
      enemy.knockbackTimer = Math.max(0, enemy.knockbackTimer - dt);
      enemy.vulnTimer = Math.max(0, enemy.vulnTimer - dt);
      if (enemy.weakenTimer > 0) {
        enemy.weakenTimer = Math.max(0, enemy.weakenTimer - dt);
        if (enemy.weakenTimer <= 0) enemy.weakenStacks = 0;
      }
      enemy.hitstopTimer = Math.max(0, enemy.hitstopTimer - dt);
      if (enemy.hitstopTimer <= 0) enemy.hitstopDuration = 0;
      // Pose, flinch and knockback timers pause on hitstop so the struck pose
      // holds during the freeze frame and releases cleanly afterwards.
      if (enemy.hitstopTimer <= 0) {
        enemy.hitFlash = Math.max(0, enemy.hitFlash - dt * 8);
        enemy.recoil *= Math.exp(-dt * 14);
        if (enemy.recoil < 0.01) enemy.recoil = 0;
        this.advanceHitReaction(enemy, dt);
      }
      enemy.hitJitterTimer = Math.max(0, enemy.hitJitterTimer - dt);
      if (enemy.hitJitterTimer <= 0) enemy.hitJitterDuration = 0;
    }
    // Per-fighter impact hitstop timers pause pose interpolation, not the render loop.
    this.hero.hitstopTimer = Math.max(0, this.hero.hitstopTimer - dt);
    if (this.hero.hitstopTimer <= 0) this.hero.hitstopDuration = 0;
    this.hero.hitJitterTimer = Math.max(0, this.hero.hitJitterTimer - dt);
    if (this.hero.hitJitterTimer <= 0) this.hero.hitJitterDuration = 0;
    if (this.hero.hitstopTimer <= 0) {
      this.hero.flinch = Math.max(0, this.hero.flinch - dt * 3.4);
      this.hero.tapAnim = Math.max(0, this.hero.tapAnim - dt);
      this.hero.counterAnim = Math.max(0, this.hero.counterAnim - dt);
      this.advanceHitReaction(this.hero, dt);
    }
    if (this.banner) {
      this.banner.time += dt;
      if (this.banner.time >= this.banner.duration) this.banner = null;
    }
  }

  /** Start the procedural rear-foot step-back window. */
  private startStepBack(target: FlinchKnockbackState): void {
    target.stepBackTimer = Math.max(target.stepBackTimer, KNOCKBACK_STEP_DURATION);
    target.stepBackDuration = KNOCKBACK_STEP_DURATION;
  }

  /** Add horizontal knockback velocity and arm the step-back when the hit is heavy/fast enough. */
  private addKnockback(target: FlinchKnockbackState, vx: number, heavy: boolean): void {
    target.knockbackVx += vx;
    if (
      heavy ||
      Math.abs(target.knockbackOffset) >= KNOCKBACK_STEP_THRESHOLD ||
      Math.abs(target.knockbackVx) >= KNOCKBACK_STEP_VELOCITY
    ) {
      this.startStepBack(target);
    }
  }

  /** Trigger the additive hit-flinch layer without touching attack or combat state. */
  private triggerFlinch(
    target: FlinchKnockbackState,
    intensity: number,
    hitHeight: HitHeight,
    heavy: boolean,
    knockbackVx: number,
  ): void {
    const clamped = Math.max(0.25, Math.min(1.35, intensity));
    target.flinchIntensity = target.flinchTimer > 0 ? Math.max(target.flinchIntensity, clamped) : clamped;
    target.flinchDuration = flinchDurationFor(clamped);
    target.flinchTimer = target.flinchDuration;
    target.hitHeight = hitHeight;
    this.addKnockback(target, knockbackVx, heavy);
  }

  /** Advance flinch, knockback slide friction and step-back timers while not in hitstop. */
  private advanceHitReaction(target: FlinchKnockbackState, dt: number): void {
    if (target.flinchTimer > 0) {
      target.flinchTimer = Math.max(0, target.flinchTimer - dt);
      if (target.flinchTimer <= 0) target.flinchIntensity = 0;
    }
    target.knockbackVx *= Math.exp(-KNOCKBACK_FRICTION * dt);
    target.knockbackOffset += target.knockbackVx * dt;
    target.knockbackOffset *= Math.exp(-KNOCKBACK_RECOVERY * dt);
    if (Math.abs(target.knockbackOffset) < 0.01 && Math.abs(target.knockbackVx) < 0.01) {
      target.knockbackOffset = 0;
      target.knockbackVx = 0;
    }
    if (
      Math.abs(target.knockbackOffset) >= KNOCKBACK_STEP_THRESHOLD &&
      Math.abs(target.knockbackVx) > 25 &&
      target.stepBackTimer <= 0
    ) {
      this.startStepBack(target);
    }
    if (target.stepBackTimer > 0) {
      target.stepBackTimer = Math.max(0, target.stepBackTimer - dt);
    }
  }

  private clearHitReaction(target: FlinchKnockbackState): void {
    target.flinchIntensity = 0;
    target.flinchTimer = 0;
    target.flinchDuration = 0;
    target.hitHeight = 'body';
    target.knockbackVx = 0;
    target.knockbackOffset = 0;
    target.stepBackTimer = 0;
    target.stepBackDuration = 0;
  }

  /** Clear all hero procedural pose/reaction timers on lifecycle resets. */
  private resetHeroProceduralState(): void {
    this.hero.flinch = 0;
    this.clearHitReaction(this.hero);
    this.hero.tapAnim = 0;
    this.hero.counterAnim = 0;
    this.hero.hitstopTimer = 0;
    this.hero.hitstopDuration = 0;
    this.hero.hitJitterTimer = 0;
    this.hero.hitJitterDuration = 0;
  }

  private updateEffects(dt: number): void {
    for (const f of this.floats) {
      f.life -= dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.vy *= Math.exp(-dt * 1.6);
    }
    if (this.floats.some((f) => f.life <= 0)) this.floats = this.floats.filter((f) => f.life > 0);

    for (const p of this.particles) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 700 * dt;
    }
    if (this.particles.some((p) => p.life <= 0)) {
      this.particles = this.particles.filter((p) => p.life > 0);
    }
  }

  // ---------------------------------------------------------------- phases

  private slotFor(index: number): number {
    return this.cachedStats.reach + index * BALANCE.queueSpacing;
  }

  private updateRunning(dt: number): void {
    this.scroll += BALANCE.scrollSpeed * dt;
    // Out-of-combat recovery between waves.
    this.heroHp = Math.min(
      BALANCE.baseHeroHp,
      this.heroHp + BALANCE.baseHeroHp * BALANCE.heroRunRegenPerSecond * dt,
    );
    if (this.enemies.length === 0) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) this.spawnSquad();
      return;
    }
    for (let i = 0; i < this.enemies.length; i += 1) {
      const enemy = this.enemies[i];
      enemy.walkCycle += dt * (8 + enemy.approachSpeed * 0.02);
      if (enemy.stunTimer > 0) continue;
      const slot = this.slotFor(i);
      const ahead = enemy.distance > slot + 24;
      enemy.charging = enemy.archetype.chargeMult !== undefined && ahead;
      const charge = enemy.charging ? (enemy.archetype.chargeMult ?? 1) : 1;
      const speed = enemy.approachSpeed * enemy.archetype.speedMult * charge;
      enemy.distance = Math.max(slot, enemy.distance - speed * dt);
    }
    const primary = this.enemies[0];
    if (primary && primary.distance <= this.cachedStats.reach + 0.75) {
      primary.distance = this.cachedStats.reach;
      this.enterCombat();
    }
  }

  private enterCombat(): void {
    this.phase = 'COMBAT';
    this.hero.strikeIndex = 0;
    this.hero.attack = null;
    this.resetHeroProceduralState();
    this.attackCooldown = Math.min(0.2, this.cachedStats.interval * 0.4);
    this.tornadoSecondTimer = 0;
    this.tornadoPending = false;
    this.counterBurstLeft = 0;
    const primary = this.enemies[0];
    if (!primary) return;
    for (let i = 0; i < this.enemies.length; i += 1) {
      const enemy = this.enemies[i];
      if (enemy.boss) continue;
      if (i === 0) {
        enemy.attack = null;
        enemy.attackCooldown = 0.9 + Math.random() * 0.5;
      } else if (enemy.attack === null && enemy.attackCooldown <= 0) {
        // Queued pack members get staggered first attacks so they join the fight.
        enemy.attackCooldown = 1.0 + i * 0.35 + Math.random() * 0.6;
      }
    }
    if (primary.uid !== this.comboUid) {
      this.comboUid = primary.uid;
      this.boxingCombo = 0;
      this.boxingHitCount = 0;
    }
    // Stage Boss / Challenge Master: start (or resume) the encounter when it reaches the hero.
    if (primary.boss) {
      const masterId = primary.masterId;
      if (
        !this.bossRuntime ||
        this.bossRuntime.id !== primary.boss ||
        this.bossRuntime.wave !== this.wave ||
        (this.bossRuntime.masterId ?? null) !== masterId
      ) {
        this.bossRuntime = createBossEncounter(primary.boss, this.wave, masterId);
        const master = masterId !== null ? CHALLENGE_MASTER_BY_ID[masterId] ?? null : null;
        this.banner = {
          text: master ? `CHALLENGE MASTER · ${master.name.toUpperCase()}` : `STAGE BOSS · ${BOSS_BY_ID[primary.boss].name.toUpperCase()}`,
          time: 0,
          duration: BALANCE.waveBannerSeconds * 1.5,
        };
      }
    }
    // Muay Thai Yellow Belt: Flying Knee when engaging a new enemy.
    if (
      this.activeStyle === 'muaythai' &&
      this.cachedStats.beltIndex >= 1 &&
      !primary.engaged &&
      STYLE_BY_ID.muaythai.specials.flyingKnee
    ) {
      primary.engaged = true;
      const knee = STYLE_BY_ID.muaythai.specials.flyingKnee;
      this.hero.attack = { strike: knee, elapsed: 0, progress: 0, hit: false, whoosh: false, index: 0 };
      this.attackCooldown = this.effectiveInterval();
    } else {
      primary.engaged = true;
    }
    this.notify();
  }

  /** Current seconds between attacks, including the combo attack-speed ramp (Boxing, Kickboxing). */
  effectiveInterval(): number {
    const stats = this.cachedStats;
    let factor = 1;
    if (stats.style.abilities.comboRamp) {
      const cap = stats.beltIndex >= 5 ? 1.6 : 0.8;
      factor = 1 + Math.min(cap, this.boxingCombo * 0.08);
    }
    // Canne de Combat + Savate: rapid cane thrusts between kicks (+50% effective hit rate).
    if (stats.synergy !== null && stats.weapon.id === 'canne') {
      factor *= 1 + CANNE_HIT_RATE * stats.synergyMult;
    }
    // Fresh Stance: +25% Attack Speed for 5s after switching style.
    if (this.freshStanceTimer > 0) factor *= 1 + FRESH_STANCE_SPEED_BONUS;
    return Math.max(BALANCE.minInterval, stats.interval / factor);
  }

  /** Combo ramp state for the UI and tests. */
  getComboInfo(): { stacks: number; cap: number; bonus: number } {
    const ramp = this.cachedStats.style.abilities.comboRamp;
    const cap = this.cachedStats.beltIndex >= 5 ? 1.6 : 0.8;
    const bonus = ramp ? Math.min(cap, this.boxingCombo * 0.08) : 0;
    return { stacks: ramp ? this.boxingCombo : 0, cap, bonus };
  }

  private updateCombat(dt: number): void {
    const primary = this.enemies[0];
    if (!primary) {
      this.finishWave();
      return;
    }

    this.scroll += BALANCE.scrollSpeed * dt * 0.35;

    // Formation: primary settles at reach (or closes its knockback), others queue behind.
    const primarySpeed = primary.approachSpeed * primary.archetype.speedMult;
    if (primary.stunTimer <= 0) {
      if (primary.knockbackTimer > 0) {
        primary.distance = Math.max(this.cachedStats.reach, primary.distance - primarySpeed * dt);
      } else {
        primary.distance += (this.cachedStats.reach - primary.distance) * Math.min(1, dt * 6);
      }
    }
    for (let i = 0; i < this.enemies.length; i += 1) {
      const enemy = this.enemies[i];
      enemy.walkCycle += dt * (8 + enemy.approachSpeed * 0.02);
      if (i === 0 || enemy.stunTimer > 0) continue;
      const slot = primary.distance + i * BALANCE.queueSpacing;
      const ahead = enemy.distance > slot + 24;
      enemy.charging = enemy.archetype.chargeMult !== undefined && ahead;
      const charge = enemy.charging ? (enemy.archetype.chargeMult ?? 1) : 1;
      const speed = enemy.approachSpeed * enemy.archetype.speedMult * charge;
      enemy.distance = Math.max(slot, enemy.distance - speed * dt);
    }

    this.updateBleed(dt);

    // Tornado Kick second hit.
    if (this.tornadoPending) {
      this.tornadoSecondTimer -= dt;
      if (this.tornadoSecondTimer <= 0) {
        this.tornadoPending = false;
        this.resolveTornado();
      }
    }

    // Delayed Chain Punch counter burst hits.
    if (this.counterBurstLeft > 0) {
      this.counterBurstTimer -= dt;
      if (this.counterBurstTimer <= 0) {
        this.fireCounterHit();
        this.counterBurstLeft -= 1;
        this.counterBurstTimer = 0.09;
      }
    }

    if (this.enemies.length === 0 || this.phase !== 'COMBAT') return;
    const target = this.enemies[0];
    if (!target) return;

    // Hero auto-attacks (blocked while stunned by a missed boss counter or in hitstop).
    this.attackCooldown -= dt;
    if (!this.hero.attack && this.attackCooldown <= 0 && !this.heroStunned && this.hero.hitstopTimer <= 0) {
      this.startAutoStrike();
    }
    const attack = this.hero.attack;
    if (attack) {
      // Impact hitstop: hold the hero's pose on the hit frame before recovery begins.
      if (this.hero.hitstopTimer <= 0) {
        attack.elapsed += dt;
        const interval = this.effectiveInterval();
        const animationDuration = Math.max(0.05, Math.min(attack.strike.duration, interval * 0.95));
        attack.progress = Math.min(1, attack.elapsed / animationDuration);
        if (!attack.whoosh && attack.progress >= attack.strike.windupEnd) {
          attack.whoosh = true;
          const impactSec = Math.max(0.05, attack.strike.impactMs / 1000);
          const speed = Math.min(1, ((this.cachedStats.reach + 24) / impactSec) / 1200);
          this.emitEvent({ type: 'whoosh', speed, heavy: attack.strike.heavy });
        }
        if (!attack.hit && attack.progress >= attack.strike.hitAt) {
          attack.hit = true;
          this.resolveHeroStrike(attack.strike, 'auto');
        }
        if (attack.progress >= 1 || !this.hero.attack) this.hero.attack = null;
      }
    }

    if (this.enemies.length === 0 || this.phase !== 'COMBAT') return;

    // Meteor Hammer + Ditangquan: a damaging orbit around the hero during tumbling frames,
    // hitting every enemy in range (ground enemies and rushing ones).
    if (
      this.hero.attack &&
      this.cachedStats.synergy !== null &&
      this.cachedStats.weapon.id === 'meteorhammer' &&
      this.cachedStats.style.abilities.tumbleEvade &&
      this.cachedStats.style.id === 'ditangquan'
    ) {
      this.meteorOrbitTimer -= dt;
      if (this.meteorOrbitTimer <= 0) {
        this.meteorOrbitTimer = METEOR_ORBIT_TICK;
        const orbitDamage = this.cachedStats.damage.mul(METEOR_ORBIT_DMG * this.cachedStats.synergyMult);
        const orbitReach = this.cachedStats.reach + METEOR_ORBIT_EXTRA;
        let orbitHits = 0;
        for (const enemy of [...this.enemies]) {
          if (enemy.dying || enemy.hp.lte(0) || enemy.distance > orbitReach) continue;
          this.applyDamage(enemy, orbitDamage, { kind: 'splash', passive: true });
          orbitHits += 1;
        }
        if (orbitHits > 0) this.spawnFloat(Math.max(18, this.cachedStats.reach - 16), -26, 'ORBIT', 'splash');
      }
    } else {
      this.meteorOrbitTimer = 0;
    }

    const attacker = this.enemies[0];

    // Stage Boss: countdown, telegraphed heavy attacks and the Auto-Farm fallback.
    if (attacker.boss) {
      this.updateBossCombat(dt, attacker);
      return;
    }

    // Every living enemy in the pack runs its own attack pattern on its own
    // cooldown, so queued pack members attack too instead of only the lead one.
    for (const enemy of [...this.enemies]) {
      if (this.phase !== 'COMBAT') break;
      if (enemy.boss || enemy.dying || !this.enemies.includes(enemy)) continue;
      this.updateEnemyAttack(dt, enemy);
    }
  }

  /** Advance one non-boss enemy's attack: cooldown, windup, hit, combo gap and recovery. */
  private updateEnemyAttack(dt: number, enemy: EnemyState): void {
    if (enemy.stunTimer > 0) return;
    if (enemy.hitstopTimer > 0) return;
    if (!enemy.attack) {
      enemy.attackCooldown -= dt;
      if (enemy.attackCooldown <= 0) {
        const pattern = this.chooseEnemyPattern(enemy);
        enemy.attack = {
          pattern,
          stepIndex: 0,
          strike: enemyStrike(enemy.archetype, pattern.steps[0].strike),
          elapsed: 0,
          progress: 0,
          hit: false,
          whoosh: false,
          gap: 0,
        };
      }
      return;
    }
    const a = enemy.attack;
    if (a.gap > 0) {
      // Between combo steps: hold the recovery pose, then start the next strike.
      a.gap = Math.max(0, a.gap - dt);
      if (a.gap <= 0) {
        a.strike = enemyStrike(enemy.archetype, a.pattern.steps[a.stepIndex].strike);
        a.elapsed = 0;
        a.progress = 0;
        a.hit = false;
        a.whoosh = false;
      }
      return;
    }
    a.elapsed += dt;
    a.progress = Math.min(1, a.elapsed / Math.max(0.05, a.strike.duration));
    if (!a.whoosh && a.progress >= a.strike.windupEnd) {
      a.whoosh = true;
      const impactSec = Math.max(0.05, a.strike.impactMs / 1000);
      const speed = Math.min(1, ((Math.max(50, enemy.distance) + 24) / impactSec) / 1200);
      this.emitEvent({ type: 'whoosh', speed, heavy: a.strike.heavy });
    }
    if (!a.hit && a.progress >= a.strike.hitAt) {
      a.hit = true;
      this.enemyStrikeLands(enemy, a.strike);
      // A knockout clears the lane and returns to RUNNING; stop this attack loop.
      if (this.phase !== 'COMBAT' || enemy.dying) return;
    }
    if (a.progress >= 1) {
      const nextIndex = a.stepIndex + 1;
      if (nextIndex < a.pattern.steps.length) {
        const nextGap = Math.max(0, a.pattern.steps[nextIndex].gap ?? 0.16);
        a.stepIndex = nextIndex;
        if (nextGap > 0) {
          a.gap = nextGap;
          a.progress = 1;
        } else {
          a.gap = 0;
          a.strike = enemyStrike(enemy.archetype, a.pattern.steps[nextIndex].strike);
          a.elapsed = 0;
          a.progress = 0;
          a.hit = false;
          a.whoosh = false;
        }
      } else {
        // Panantukan weaken slows enemy attacks: interval grows with each stack.
        enemy.attack = null;
        enemy.attackCooldown =
          enemy.archetype.attackInterval *
          (a.pattern.cooldownMult ?? 1) *
          (1 + enemy.weakenStackValue * enemy.weakenStacks) *
          (0.85 + Math.random() * 0.35);
      }
    }
  }

  private updateBleed(dt: number): void {
    for (const enemy of [...this.enemies]) {
      if (enemy.bleedTime <= 0) continue;
      enemy.bleedTime = Math.max(0, enemy.bleedTime - dt);
      enemy.bleedTick -= dt;
      let ticks = 0;
      while (enemy.bleedTick <= 0 && enemy.bleedTime > 0 && !enemy.dying && ticks < MAX_BLEED_TICKS_PER_FRAME) {
        ticks += 1;
        enemy.bleedTick += BLEED_TICK;
        let dmg = enemy.bleedDps.mul(BLEED_TICK);
        if (this.cachedStats.style.abilities.bleed && this.cachedStats.beltIndex >= 5) {
          if (Math.random() < this.cachedStats.critChance) dmg = dmg.mul(this.cachedStats.critDamage);
        }
        if (dmg.gt(0)) {
          this.spawnFloat(enemy.distance + (Math.random() - 0.5) * 10, -52, formatDecimal(dmg), 'bleed');
          this.applyDamage(enemy, dmg, { kind: 'bleed', passive: true });
        }
      }
      // If the cap was hit, re-align the tick timer so the loop cannot spin next frame.
      if (ticks >= MAX_BLEED_TICKS_PER_FRAME && enemy.bleedTick <= 0) enemy.bleedTick = BLEED_TICK;
      if (enemy.bleedTime <= 0) {
        enemy.bleedDps = new Decimal(0);
        enemy.bleedTick = 0;
      }
    }
  }

  private updateDying(_dt: number): void {
    const corpse = this.primaryCorpse;
    if (!corpse || corpse.distance >= BALANCE.offscreenDistance || corpse.dyingTime > 1.8) {
      if (corpse) this.corpses = this.corpses.filter((c) => c !== corpse);
      this.primaryCorpse = null;
      if (this.enemies.length > 0) this.enterCombat();
      else this.finishWave();
    }
  }

  private updateCorpses(dt: number): void {
    for (const c of this.corpses) {
      if (!c.dying) continue;
      c.dyingTime += dt;
      c.vx += 260 * dt;
      c.distance += c.vx * dt;
      c.vy += 1500 * dt;
      c.y += c.vy * dt;
      c.rot += c.rotVel * dt;
    }
    if (this.corpses.some((c) => c.distance > BALANCE.offscreenDistance + 80 || c.dyingTime > 2.2)) {
      this.corpses = this.corpses.filter((c) => !(c.distance > BALANCE.offscreenDistance + 80 || c.dyingTime > 2.2));
    }
  }

  /** True while a missed boss counter stuns the hero (blocks taps and auto-attacks). */
  private get heroStunned(): boolean {
    return this.bossRuntime !== null && this.bossRuntime.heroStun > 0;
  }

  /** Stage Boss combat tick: countdown, telegraphed heavies and parry/evade checks on a miss. */
  private updateBossCombat(dt: number, bossEnemy: EnemyState): void {
    const enc = this.bossRuntime;
    if (!enc || enc.id !== bossEnemy.boss) return;
    // The boss has no normal attacks: every attack is a telegraphed heavy.
    bossEnemy.attack = null;
    // Stage Boss poise: a stun cannot refresh while active, and recovering from
    // any stun (including a Perfect Counter stagger) grants a short immunity
    // window so micro-stuns cannot lock the heavy attack out.
    if (bossEnemy.stunTimer > 0) {
      enc.wasStunned = true;
    } else if (enc.wasStunned) {
      enc.wasStunned = false;
      enc.stunCooldown = enc.stunImmunity;
    } else {
      enc.stunCooldown = Math.max(0, enc.stunCooldown - dt);
    }
    const stats = this.cachedStats;
    const events = tickBossEncounter(enc, dt, bossEnemy.stunTimer <= 0 && enc.heroStun <= 0);

    if (enc.heroStun > 0) this.hero.flinch = Math.max(this.hero.flinch, 0.4);

    if (events.auraStarted) {
      this.spawnFloat(Math.max(30, bossEnemy.distance - 24), -108, 'CHI REFLECTION AURA', 'info');
      this.spawnSparks(bossEnemy.distance, -58, 12, '#ef4444', 160);
    }

    if (events.missed) {
      // The heavy attack lands: shake, then parry or evade it, otherwise stun the hero.
      this.shake = Math.min(1, this.shake + 0.6);
      const parried = stats.parryChance > 0 && Math.random() < stats.parryChance;
      const evaded = !parried && stats.evasionChance > 0 && Math.random() < stats.evasionChance;
      const hitX = Math.max(24, stats.reach * 0.5);
      this.spawnSparks(Math.max(12, bossEnemy.distance - 14), -60, 10, events.earlyTap ? '#fbbf24' : '#f87171', 170);
      if (parried) {
        enc.heroStun = 0;
        this.resetHeroProceduralState();
        this.hero.counterAnim = COUNTER_ANIM_DURATION;
        this.emitEvent({ type: 'parry' });
        this.spawnFloat(hitX, -104, 'PARRY!', 'parry');
        this.counterBurstLeft = stats.beltIndex >= 1 ? 3 : 1;
        this.counterBurstTimer = 0;
      } else if (evaded) {
        enc.heroStun = 0;
        this.spawnFloat(hitX, -104, 'DODGE', 'info');
      } else {
        this.spawnFloat(hitX, -104, events.earlyTap ? 'GRAZED · STUN -50%' : 'STUNNED!', 'info');
        const bossHeavy = bossEnemy.boss ? BOSS_BY_ID[bossEnemy.boss].heavy : null;
        this.damageHero(enc.heavyDamage, {
          intensity: 1.2,
          hitHeight: hitHeightForStrike(bossHeavy),
          heavy: true,
          knockbackVx: -220,
        });
        this.emitEvent({ type: 'enemyHit', heavy: true, kick: false, master: bossEnemy.masterId !== null });
        if (this.phase !== 'COMBAT') return;
        const heavyStop = this.hitstopDuration(true, false);
        this.freezeEnemyPose(bossEnemy, heavyStop, false);
        this.freezeHeroPose(heavyStop, true);
      }
    }

    if (events.timerExpired && !bossEnemy.dying && bossEnemy.hp.gt(0)) {
      this.expireBossTimer();
    }
  }

  /** Boss timer ran out: the boss escapes and the lane auto-farms Wave - 1 until challenged again. */
  private expireBossTimer(): void {
    if (this.masterDuel) {
      this.finishMasterDuelDefeat('timeout');
      return;
    }
    const bossWave = this.wave;
    this.bossRuntime = null;
    this.emitEvent({ type: 'bossEnd' });
    this.enemies = [];
    this.hero.attack = null;
    this.resetHeroProceduralState();
    this.tornadoPending = false;
    this.counterBurstLeft = 0;
    this.bossFallback = { farmWave: autoFarmWaveFor(bossWave), bossWave };
    this.phase = 'RUNNING';
    this.spawnTimer = 0.35;
    this.banner = {
      text: `BOSS ESCAPED · AUTO-FARM WAVE ${this.bossFallback.farmWave}`,
      time: 0,
      duration: BALANCE.waveBannerSeconds * 1.5,
    };
    this.notify();
  }

  // ---------------------------------------------------- Challenge Masters

  /** Player Strength: combat DPS rounded down (used by the Master unlock gate). */
  getPlayerStrength(): number {
    try {
      const value = this.cachedStats.dps.toNumber();
      if (!Number.isFinite(value)) return Number.MAX_SAFE_INTEGER;
      return Math.max(0, Math.min(Number.MAX_SAFE_INTEGER, Math.floor(value)));
    } catch {
      return 0;
    }
  }

  /** Highest wave reached (drives the Master Wave gate and UI). */
  getHighestWave(): number {
    return this.bestWave;
  }

  /** True when both the Wave and Strength gates of a Master are met. */
  isMasterUnlocked(id: number): boolean {
    const def = CHALLENGE_MASTER_BY_ID[id];
    if (!def) return false;
    return isChallengeMasterUnlocked(def, this.bestWave, this.getPlayerStrength());
  }

  isMasterDefeated(id: number): boolean {
    return this.defeatedMasterIds.has(id);
  }

  isTrophyUnlocked(trophyId: string): boolean {
    return this.unlockedTrophyIds.has(trophyId);
  }

  getDefeatedMasterIds(): number[] {
    return [...this.defeatedMasterIds].sort((a, b) => a - b);
  }

  getUnlockedTrophyIds(): string[] {
    return [...this.unlockedTrophyIds];
  }

  isMasterDuelActive(): boolean {
    return this.masterDuel !== null;
  }

  /** Live state of the running Master duel for the Challenge Master tab. */
  getActiveMasterDuel(): { masterId: number; timeLeft: number; damageDealt: Decimal; hpLeft: Decimal; hpMax: Decimal } | null {
    if (!this.masterDuel || !this.bossRuntime) return null;
    const def = CHALLENGE_MASTER_BY_ID[this.masterDuel.masterId];
    if (!def) return null;
    const enemy = this.enemies[0];
    const hpMax = enemy ? enemy.hpMax : new Decimal(def.maxHp);
    const hpLeft = enemy ? Decimal.max(0, enemy.hp) : hpMax;
    return {
      masterId: def.id,
      timeLeft: this.bossRuntime.timeLeft,
      damageDealt: hpMax.sub(hpLeft),
      hpLeft,
      hpMax,
    };
  }

  getMasterDuelSummary(): MasterDuelSummary | null {
    return this.masterSummary;
  }

  /** Close the duel result card and stay on the Challenge Master screen. */
  dismissMasterDuelSummary(): void {
    if (!this.masterSummary) return;
    this.masterSummary = null;
    this.notify();
  }

  /**
   * Start a Challenge Master duel using the Stage Boss loop.
   * The hero enters at 100% HP; the main wave does not advance and no
   * auto-farm fallback is armed on loss.
   */
  startChallengeMaster(id: number): boolean {
    const def = CHALLENGE_MASTER_BY_ID[id];
    if (!def) return false;
    if (this.masterDuel || this.isBossActive() || this.bossFallback) return false;
    if (!this.isMasterUnlocked(id)) return false;

    this.masterSummary = null;
    this.heroHp = BALANCE.baseHeroHp;
    this.enemies = [];
    this.corpses = [];
    this.primaryCorpse = null;
    this.floats = [];
    this.particles = [];
    this.hero.attack = null;
    this.resetHeroProceduralState();
    this.hero.strikeIndex = 0;
    this.bossRuntime = null;
    this.bossFallback = null;
    this.masterDuel = { masterId: id };

    // Reuse the Ironclad Juggernaut chassis as the placeholder Master rig.
    const enemy = this.createEnemy(BOSS_BY_ID.juggernaut.base, 0, this.wave, 'juggernaut', id);
    enemy.hp = new Decimal(def.maxHp);
    enemy.hpMax = new Decimal(def.maxHp);
    enemy.distance = this.cachedStats.reach;
    enemy.approachSpeed = enemyApproachSpeedForWave(this.wave);
    this.enemies = [enemy];
    this.enterCombat();
    return true;
  }

  /** Abandon an active Challenge Master duel without a reward and save immediately. */
  forfeitMasterDuel(): boolean {
    if (!this.masterDuel) return false;
    this.finishMasterDuelDefeat('forfeit');
    this.writeSaveNow(Date.now());
    return true;
  }

  private finishMasterDuelVictory(enemy: EnemyState): void {
    const def = enemy.masterId !== null ? CHALLENGE_MASTER_BY_ID[enemy.masterId] ?? null : null;
    if (!def) return;
    // Mark the enemy dead first so follow-up hits in the same strike cannot re-run victory.
    enemy.dying = true;
    enemy.hp = new Decimal(0);
    const enc = this.bossRuntime;
    const timeLeft = enc ? enc.timeLeft : 0;
    const elapsed = Math.max(0, BOSS_TIMER_SECONDS - timeLeft);
    const hpMax = enemy.hpMax;
    const hpLeft = Decimal.max(0, enemy.hp);
    const damageDealt = hpMax.sub(hpLeft);
    let awarded = false;
    if (!this.defeatedMasterIds.has(def.id)) {
      this.defeatedMasterIds = new Set(this.defeatedMasterIds).add(def.id);
      this.unlockedTrophyIds = new Set(this.unlockedTrophyIds).add(def.trophyId);
      this.ownedWeapons = new Set(this.ownedWeapons).add(def.rewardWeaponId);
      awarded = true;
    }
    this.masterSummary = {
      masterId: def.id,
      result: 'victory',
      reason: 'defeated',
      timeLeft,
      elapsed,
      damageDealt,
      masterHpMax: hpMax,
      rewardWeaponId: def.rewardWeaponId,
      trophyId: def.trophyId,
      awarded,
      replay: !awarded,
    };
    this.masterDuel = null;
    this.bossRuntime = null;
    this.bossFallback = null;
    this.enemies = [];
    this.corpses = [];
    this.primaryCorpse = null;
    this.hero.attack = null;
    this.resetHeroProceduralState();
    this.heroHp = BALANCE.baseHeroHp;
    this.phase = 'RUNNING';
    this.spawnTimer = 0.35;
    this.emitEvent({ type: 'bossEnd' });
    this.emitEvent({ type: 'victory', kind: 'master' });
    this.banner = {
      text: awarded ? `MASTER DEFEATED · ${def.name.toUpperCase()} REWARD UNLOCKED!` : `MASTER DEFEATED · ${def.name.toUpperCase()}`,
      time: 0,
      duration: BALANCE.waveBannerSeconds * 1.5,
    };
    this.writeSaveNow(Date.now());
    this.notify();
  }

  private finishMasterDuelDefeat(reason: 'knockout' | 'timeout' | 'forfeit'): void {
    const def = this.masterDuel ? CHALLENGE_MASTER_BY_ID[this.masterDuel.masterId] ?? null : null;
    if (!def) return;
    const enc = this.bossRuntime;
    const enemy = this.enemies[0];
    const hpMax = enemy ? enemy.hpMax : new Decimal(def.maxHp);
    const hpLeft = enemy ? Decimal.max(0, enemy.hp) : hpMax;
    const damageDealt = hpMax.sub(hpLeft);
    const timeLeft = reason === 'timeout' ? 0 : enc ? enc.timeLeft : 0;
    const elapsed = enc ? Math.max(0, BOSS_TIMER_SECONDS - enc.timeLeft) : 0;
    this.masterSummary = {
      masterId: def.id,
      result: 'defeat',
      reason,
      timeLeft,
      elapsed,
      damageDealt,
      masterHpMax: hpMax,
      rewardWeaponId: def.rewardWeaponId,
      trophyId: def.trophyId,
      awarded: false,
      replay: false,
    };
    this.masterDuel = null;
    this.bossRuntime = null;
    // A duel loss never triggers main-wave auto-farm.
    this.bossFallback = null;
    this.enemies = [];
    this.corpses = [];
    this.primaryCorpse = null;
    this.hero.attack = null;
    this.resetHeroProceduralState();
    this.heroHp = BALANCE.baseHeroHp;
    this.phase = 'RUNNING';
    this.spawnTimer = 0.35;
    this.emitEvent({ type: 'bossEnd' });
    this.banner = {
      text:
        reason === 'timeout'
          ? 'MASTER TRIAL FAILED · TIME UP'
          : reason === 'forfeit'
            ? 'MASTER TRIAL LEFT · RETREATED'
            : 'MASTER TRIAL FAILED · K.O.',
      time: 0,
      duration: BALANCE.waveBannerSeconds * 1.5,
    };
    this.notify();
  }

  /** Auto-Farm state for the "Challenge Boss" button (`null` when no fallback is active). */
  getBossFarm(): { farmWave: number; bossWave: number; challengeAvailable: boolean } | null {
    return this.bossFallback
      ? { farmWave: this.bossFallback.farmWave, bossWave: this.bossFallback.bossWave, challengeAvailable: true }
      : null;
  }

  /** True while a Stage Boss is on the lane. */
  isBossActive(): boolean {
    return this.enemies.some((enemy) => enemy.boss !== null);
  }

  /** Leave Auto-Farm and challenge the Stage Boss again with a fresh timer. */
  challengeBoss(): boolean {
    if (!this.bossFallback) return false;
    const bossWave = this.bossFallback.bossWave;
    this.bossFallback = null;
    this.bossRuntime = null;
    this.enemies = [];
    this.corpses = [];
    this.primaryCorpse = null;
    this.hero.attack = null;
    this.resetHeroProceduralState();
    this.tornadoPending = false;
    this.counterBurstLeft = 0;
    this.wave = bossWave;
    this.phase = 'RUNNING';
    this.spawnTimer = 0.2;
    this.banner = {
      text: `CHALLENGE · STAGE ${bossWave} BOSS`,
      time: 0,
      duration: BALANCE.waveBannerSeconds * 1.3,
    };
    this.notify();
    return true;
  }

  private finishWave(): void {
    // Clearing a wave heals a share of hero HP.
    this.heroHp = Math.min(
      BALANCE.baseHeroHp,
      this.heroHp + BALANCE.baseHeroHp * BALANCE.heroWaveHealFraction,
    );
    this.enemies = [];
    this.hero.attack = null;
    this.resetHeroProceduralState();
    this.tornadoPending = false;
    this.counterBurstLeft = 0;
    if (this.bossFallback) {
      // Auto-Farm loop: keep the stage on the boss wave and farm Wave - 1 again.
      this.phase = 'RUNNING';
      this.spawnTimer = 0.35;
      this.banner = {
        text: `WAVE ${this.bossFallback.farmWave} · AUTO-FARM`,
        time: 0,
        duration: BALANCE.waveBannerSeconds,
      };
      this.notify();
      return;
    }
    this.wave += 1;
    this.emitEvent({ type: 'victory', kind: 'wave' });
    this.bestWave = Math.max(this.bestWave, this.wave);
    this.runBestWave = Math.max(this.runBestWave, this.wave);
    this.applyWaveUnlocks(true);
    // Daily quest "Clear N waves" + Zone Conqueror stage milestones.
    this.applyProgression(this.progression.onWaveCleared(this.wave));
    this.phase = 'RUNNING';
    this.spawnTimer = 0.35;

    // Enemy Adaptation: every completed wave on the same style grows the streak.
    const wasAdapted = this.isAdapted();
    this.advanceStyleStreak();
    if (this.isAdapted() && !wasAdapted) {
      this.spawnFloat(Math.max(30, this.cachedStats.reach * 0.3), -104, 'ENEMIES ADAPT!', 'info');
    }

    if (isZoneStart(this.wave)) {
      // 5-Wave Combat Zone shift: blend the tint, show the banner, maybe Auto-Adapt.
      const zone = zoneForWave(this.wave);
      this.zoneTintFrom = zoneForWave(this.wave - 1).id;
      this.zoneBlend = 0;
      this.banner = {
        text: `ZONE SHIFT: ${zone.name.toUpperCase()}`,
        time: 0,
        duration: BALANCE.waveBannerSeconds * 1.35,
      };
      this.tryAutoAdapt(zone);
    } else {
      this.banner = { text: `WAVE ${this.wave}`, time: 0, duration: BALANCE.waveBannerSeconds };
    }
    this.notify();
  }

  // -------------------------------------- zones, advantage & style adaptation

  /** True when the equipped style has Counter Advantage against this regular enemy (never bosses). */
  hasAdvantageAgainst(enemy: EnemyState): boolean {
    if (enemy.boss !== null) return false;
    return styleCountersArchetype(this.activeStyle, enemy.archetype.id);
  }

  /** True when the player stayed on one style too long and enemies adapted (-20% hero damage). */
  isAdapted(): boolean {
    return this.styleStreak >= ADAPT_STREAK_LIMIT;
  }

  /** Adaptation state for the UI, canvas and tests. */
  getAdaptationInfo(): { streak: number; threshold: number; adapted: boolean } {
    return { streak: this.styleStreak, threshold: ADAPT_STREAK_LIMIT, adapted: this.isAdapted() };
  }

  /** Seconds left on the Fresh Stance attack-speed burst. */
  getFreshStanceLeft(): number {
    return this.freshStanceTimer;
  }

  /** Combat Zone that is active on the current wave. */
  getZone(): CombatZone {
    return zoneForWave(this.wave);
  }

  /** Count one completed wave with the current style (called from finishWave). */
  private advanceStyleStreak(): void {
    if (this.activeStyle === this.styleStreakStyle) {
      this.styleStreak += 1;
    } else {
      this.styleStreakStyle = this.activeStyle;
      this.styleStreak = 1;
    }
  }

  /** Master's Instinct: switch to a favored unlocked style when a new zone begins. */
  private tryAutoAdapt(zone: CombatZone): void {
    if (!this.getAutoAdapt()) return;
    const pick = zone.favored.find((id) => id in STYLE_BY_ID && this.isStyleUnlocked(id));
    if (!pick || pick === this.activeStyle) return;
    this.selectStyle(pick);
    this.spawnFloat(Math.max(44, this.cachedStats.reach + 30), -132, `AUTO-ADAPT · ${STYLE_BY_ID[pick].name.toUpperCase()}`, 'info');
  }

  // ------------------------------------------------- Quick-Swap dock & Auto-Adapt

  /** Pin or unpin an unlocked style in the Quick-Swap dock (favorites, max 4; the oldest drops out). */
  toggleFavoriteStyle(id: StyleId): boolean {
    if (!STYLE_BY_ID[id] || !this.isStyleUnlocked(id)) return false;
    if (this.favoriteStyles.includes(id)) {
      this.favoriteStyles = this.favoriteStyles.filter((x) => x !== id);
    } else if (this.favoriteStyles.length >= 4) {
      this.favoriteStyles = [...this.favoriteStyles.slice(1), id];
    } else {
      this.favoriteStyles = [...this.favoriteStyles, id];
    }
    this.writeSaveNow(Date.now());
    this.notify();
    return true;
  }

  isFavoriteStyle(id: StyleId): boolean {
    return this.favoriteStyles.includes(id);
  }

  /** Up to 4 unlocked styles for the thumb Quick-Swap dock: favorites first, then other unlocked styles. */
  getQuickSwapStyles(): StyleId[] {
    const out = this.favoriteStyles.filter((id) => this.isStyleUnlocked(id)).slice(0, 4);
    for (const style of STYLES) {
      if (out.length >= 4) break;
      if (this.isStyleUnlocked(style.id) && !out.includes(style.id)) out.push(style.id);
    }
    return out;
  }

  /** Master's Instinct: whether Auto-Adapt is unlocked in the Dojo. */
  isAutoAdaptUnlocked(): boolean {
    return this.getChiLevel('mastersinstinct') >= 1;
  }

  /** Auto-Adapt is ON when Master's Instinct is unlocked and the toggle is on. */
  getAutoAdapt(): boolean {
    return this.isAutoAdaptUnlocked() && this.autoAdapt;
  }

  setAutoAdapt(on: boolean): boolean {
    if (!this.isAutoAdaptUnlocked()) return false;
    this.autoAdapt = on;
    this.writeSaveNow(Date.now());
    this.notify();
    return true;
  }

  toggleAutoAdapt(): boolean {
    return this.setAutoAdapt(!this.autoAdapt);
  }

  /** Unlock styles whose stage milestone has been reached. */
  private applyWaveUnlocks(announce: boolean): void {
    for (const id of Object.keys(STYLE_BY_ID) as StyleId[]) {
      const style = STYLE_BY_ID[id];
      if (this.unlockedStyles.has(id)) continue;
      if (Number.isFinite(style.unlockWave) && this.wave >= style.unlockWave) {
        this.unlockedStyles = new Set(this.unlockedStyles).add(id);
        if (announce) {
          this.banner = { text: `${style.name.toUpperCase()} UNLOCKED!`, time: 0, duration: BALANCE.waveBannerSeconds };
        }
      }
    }
    for (const weapon of WEAPONS) {
      if (this.ownedWeapons.has(weapon.id)) continue;
      if (Number.isFinite(weapon.unlockWave) && this.wave >= weapon.unlockWave) {
        this.ownedWeapons = new Set(this.ownedWeapons).add(weapon.id);
      }
    }
  }

  private spawnSquad(): void {
    // Every 10th wave: pause regular spawns and slide in the Stage Boss.
    if (isBossWave(this.wave) && !this.bossFallback) {
      const bossId = bossIdForWave(this.wave);
      this.enemies = [this.createEnemy(BOSS_BY_ID[bossId].base, 0, this.wave, bossId)];
      this.primaryCorpse = null;
      this.emitEvent({ type: 'bossAppear', boss: bossId });
      return;
    }
    // While in Auto-Farm, regular squads use the fallback wave (Wave - 1).
    const farmWave = this.bossFallback ? this.bossFallback.farmWave : this.wave;
    const squad: EnemyId[] = buildSquad(farmWave);
    this.enemies = squad.map((id, index) => this.createEnemy(id, index, farmWave));
    this.primaryCorpse = null;
  }

  private createEnemy(
    id: EnemyId,
    slot: number,
    wave: number = this.wave,
    bossId: BossId | null = null,
    masterId: number | null = null,
  ): EnemyState {
    const archetype = bossId ? ENEMY_BY_ID[BOSS_BY_ID[bossId].base] : ENEMY_BY_ID[id];
    const hpMax = bossId
      ? bossHpForWave(wave)
      : enemyHpForWave(wave).mul(archetype.hpMult).mul(zoneForWave(wave).hpMult);
    const baseDistance = BALANCE.spawnDistance + slot * BALANCE.queueSpacing;
    // Acrobats enter from off-screen and sprint in at 2x speed.
    const distance =
      archetype.chargeMult !== undefined ? Math.max(baseDistance, BALANCE.offscreenDistance + 60 + slot * BALANCE.queueSpacing) : baseDistance;
    return {
      uid: this.nextEnemyUid++,
      archetype,
      hp: hpMax,
      hpMax,
      distance,
      y: 0,
      vx: 0,
      vy: 0,
      rot: 0,
      rotVel: 0,
      hitFlash: 0,
      recoil: 0,
      flinchIntensity: 0,
      flinchTimer: 0,
      flinchDuration: 0,
      hitHeight: 'body',
      knockbackVx: 0,
      knockbackOffset: 0,
      stepBackTimer: 0,
      stepBackDuration: 0,
      dying: false,
      dyingTime: 0,
      attack: null,
      attackCooldown: 0,
      approachSpeed: enemyApproachSpeedForWave(wave),
      walkCycle: Math.random() * Math.PI * 2,
      stunTimer: 0,
      knockbackTimer: 0,
      bleedDps: new Decimal(0),
      bleedTime: 0,
      bleedTick: 0,
      vulnTimer: 0,
      weakenStacks: 0,
      weakenStackValue: WEAKEN_STACK_BASE,
      weakenTimer: 0,
      shieldBroken: false,
      engaged: false,
      charging: bossId === null && archetype.chargeMult !== undefined,
      slot,
      boss: bossId,
      masterId,
      hitstopTimer: 0,
      hitstopDuration: 0,
      hitJitterTimer: 0,
      hitJitterDuration: 0,
    };
  }

  // ---------------------------------------------------------------- actions

  private startAutoStrike(): void {
    const primary = this.enemies[0];
    if (!primary) return;
    const style = this.cachedStats.style;
    const comboIndex = this.hero.strikeIndex % style.strikes.length;
    let strike = style.strikes[comboIndex];
    this.hero.strikeIndex += 1;

    const stats = this.cachedStats;
    const brassSynergy = stats.synergy !== null && stats.weapon.id === 'brass';
    const nextHit = this.boxingHitCount + 1;
    const chainHasHook = style.strikes.some((s) => s.id === 'lead-hook');
    if (style.abilities.comboRamp && brassSynergy && style.specials.hook) {
      // Brass Knuckles + Boxing/Kickboxing: every 3rd consecutive hit is a Heavy Hook shockwave.
      if (nextHit % BRASS_HOOK_EVERY === 0) {
        strike = {
          ...style.specials.hook,
          id: 'heavy-hook',
          name: 'Heavy Hook',
          damageMult: 1 + BRASS_HOOK_BONUS * stats.synergyMult,
          special: 'lead-hook',
        };
      }
    } else if (style.abilities.comboRamp && stats.beltIndex >= 1 && style.specials.hook) {
      if (chainHasHook) {
        // Boxing's combo chain already includes the Lead Hook; Yellow Belt empowers that punch.
        if (strike.id === 'lead-hook') {
          strike = { ...style.specials.hook, id: 'lead-hook', name: 'Lead Hook' };
        }
      } else if (nextHit % 5 === 0) {
        // Other combo-ramp styles: every 5th consecutive hit on the same target is the Lead Hook.
        strike = style.specials.hook;
      }
    } else if (style.abilities.fifthHitStun && style.specials.headbutt) {
      // Lethwei: every 5th consecutive hit is a Headbutt Stun.
      if (nextHit % 5 === 0) strike = style.specials.headbutt;
    } else if (style.abilities.seismicStomp && style.specials.stomp) {
      // Bajiquan: every 3rd strike is the AoE Seismic Stomp.
      if (nextHit % style.abilities.seismicStomp.every === 0) strike = style.specials.stomp;
    }
    if (style.specials.tornado && stats.beltIndex >= 5) {
      this.tkdAttackCounter += 1;
      if (this.tkdAttackCounter % 4 === 0) strike = style.specials.tornado;
    }

    this.hero.attack = { strike, elapsed: 0, progress: 0, hit: false, whoosh: false, index: comboIndex };
    this.attackCooldown = this.effectiveInterval();
  }

  /**
   * Manual bonus strike. Deals immediate damage while fighting, independent of
   * the auto-attack cooldown.
   */
  /** Dev diagnostic: trigger an additive hero flinch without cancelling the active attack. */
  debugTriggerFlinch(height: HitHeight): void {
    const intensity = height === 'high' ? 1.0 : 0.75;
    this.triggerFlinch(this.hero, intensity, height, false, height === 'high' ? -70 : -40);
  }

  tapAssist(): void {
    const enemy = this.enemies[0];
    // Stage Boss telegraph: the tap becomes a counter attempt.
    if (this.phase === 'COMBAT' && enemy && enemy.boss && !enemy.dying && this.bossRuntime) {
      const enc = this.bossRuntime;
      if (enc.heroStun > 0) {
        // Stunned: taps do nothing until the stun runs out.
        this.notify();
        return;
      }
      if (enc.telegraphElapsed !== null) {
        const outcome = resolveCounterTap(enc);
        this.hero.tapAnim = Math.max(this.hero.tapAnim, HERO_TAP_DURATION);
        // A boss telegraph tap is also a manual canvas tap for the Tap-to-Assist quest.
        this.applyProgression(this.progression.onTapAssist());
        if (outcome.result === 'perfect') {
          // Perfect Counter: 60ms hit-stop, screen shake, style counter multiplier as a guaranteed crit, cancels the attack.
          this.hero.attack = null;
          this.resetHeroProceduralState();
          this.hero.counterAnim = COUNTER_ANIM_DURATION;
          const counterStop = BALANCE.hitStopCounterSeconds;
          this.freezeHeroPose(counterStop, false);
          this.freezeEnemyPose(enemy, counterStop, true);
          this.shake = Math.min(1, this.shake + 0.85);
          const hitX = Math.max(30, enemy.distance * 0.55);
          this.spawnFloat(hitX, -116, 'PERFECT COUNTER!', 'counter');
          this.spawnSparks(Math.max(14, enemy.distance - 10), -64, 18, '#ffd166', 260);
          if (outcome.auraShattered) {
            this.spawnFloat(enemy.distance, -144, 'CHI AURA SHATTERED!', 'counter');
            this.spawnSparks(enemy.distance, -58, 16, '#ef4444', 220);
          }
          enemy.stunTimer = Math.max(enemy.stunTimer, BOSS_COUNTER_STAGGER);
          this.emitEvent({ type: 'perfectCounter' });
          // Daily quest + Untouchable Counter achievement: Perfect Counters landed.
          this.applyProgression(this.progression.onBossCounter());
          this.applyDamage(enemy, bossCounterDamage(this.cachedStats), {
            kind: 'counter',
            isCrit: true,
            passive: true,
            flinchIntensity: 1.35,
            hitHeight: 'high',
            heavy: true,
            knockbackVx: 220,
          });
        } else if (outcome.result === 'early') {
          // Early tap: no counter strike, but the incoming stun is halved.
          this.spawnFloat(Math.max(24, this.cachedStats.reach * 0.45), -98, 'TOO EARLY!', 'info');
          this.spawnSparks(Math.max(12, enemy.distance - 16), -62, 6, '#fbbf24', 120);
        }
        this.notify();
        return;
      }
    }
    if (this.phase === 'COMBAT' && enemy && !enemy.dying && !this.heroStunned) {
      this.hero.tapAnim = HERO_TAP_DURATION;
      this.emitEvent({ type: 'whoosh', speed: 0.85, heavy: false });
      this.resolveHeroStrike(this.cachedStats.style.strikes[0], 'tap');
    } else {
      this.hero.tapAnim = Math.max(this.hero.tapAnim, HERO_TAP_DURATION * 0.9);
    }
    // Manual canvas tap (Tap-to-Assist daily quest).
    this.applyProgression(this.progression.onTapAssist());
    this.notify();
  }

  /** Resolve the hero's strike against the primary target (plus style passives). */
  private resolveHeroStrike(strike: StrikeDef, source: 'auto' | 'tap' | 'counter'): void {
    const target = this.enemies[0];
    if (!target || target.dying || target.hp.lte(0)) return;
    const stats = this.cachedStats;
    const style = stats.style;

    if (target.uid !== this.comboUid) {
      this.comboUid = target.uid;
      this.boxingCombo = 0;
      this.boxingHitCount = 0;
    }

    const isTornado = strike.special === 'tornado-kick';
    const isCounter = source === 'counter';

    if (isTornado) {
      this.resolveTornado();
      if (this.enemies.length > 0) {
        this.tornadoPending = true;
        this.tornadoSecondTimer = 0.14;
      }
      return;
    }

    // Ditangquan: guaranteed crits against knocked-back, stunned or weakened targets.
    const targetOffBalance = target.knockbackTimer > 0 || target.stunTimer > 0 || target.weakenTimer > 0;
    const guaranteedCrit = Boolean(style.abilities.tumbleEvade) && targetOffBalance;
    const isCrit = Math.random() < stats.critChance || guaranteedCrit;
    let critMul = stats.critDamage;
    // Taekwondo / Kickboxing Yellow Belt: +100% crit damage against knocked-back enemies.
    if (style.abilities.knockbackCleave && stats.beltIndex >= 1 && target.knockbackTimer > 0) critMul += 1;
    if (guaranteedCrit && stats.beltIndex >= 5) critMul += DITANG_BLACK_CRIT_BONUS;
    // Savate: bonus damage against fast or rushing enemies (Assassins, charging Acrobats).
    let bonusMult = 1;
    if (style.abilities.savateBonus) {
      const fast = target.charging || target.archetype.chargeMult !== undefined || target.archetype.speedMult > 1.15;
      if (fast) bonusMult = 1 + (stats.beltIndex >= 5 ? SAVATE_BLACK_BONUS : style.abilities.savateBonus.bonus);
    }
    const base = stats.damage.mul(strike.damageMult).mul(bonusMult);
    const damage = isCrit ? base.mul(critMul) : base;

    const isHeavyHook = strike.id === 'heavy-hook';
    const isLeadHook = strike.special === 'lead-hook';
    const isHeadbutt = strike.special === 'headbutt-stun';
    const stunSeconds = isHeavyHook
      ? BRASS_HOOK_STUN * stats.synergyMult
      : isLeadHook || isHeadbutt
        ? HOOK_STUN
        : 0;
    const hitDistance = target.distance;
    const heavyImpact = isCrit || isHeavyHook || isLeadHook || isHeadbutt || strike.heavy;
    const dealtToTarget = this.applyDamage(target, damage, {
      kind: source,
      isCrit,
      stun: stunSeconds > 0,
      stunSeconds,
      passive: false,
      counterKill: isCounter,
      strike,
      heavy: heavyImpact,
    });
    // Impact hitstop fires at the hit frame: freeze the attacker and jitter the defender.
    if (dealtToTarget.gt(0)) {
      this.heroImpactHitstop(target, strike, heavyImpact, isCounter);
      const kick = KICK_STYLE_IDS.has(style.id) || strike.id.toLowerCase().includes('kick');
      this.emitEvent({
        type: 'hit',
        weapon: stats.weapon.id,
        style: style.id,
        crit: isCrit,
        heavy: heavyImpact,
        master: target.masterId !== null,
        kick,
      });
    }
    // Daily quests + Weapon Virtuoso: strikes landed while a Weapon + Style Synergy is active.
    if (stats.synergy !== null) this.applyProgression(this.progression.onSynergyHit());
    if (isHeavyHook) this.spawnFloat(hitDistance + 14, -104, 'SHOCKWAVE', 'info');
    // Bajiquan: every 3rd strike triggers the AoE seismic stomp.
    // Pudao + Bajiquan: the seismic stomp triggers on every single strike.
    if (strike.special === 'seismic-stomp' || (style.abilities.seismicStomp && stats.synergy !== null && stats.weapon.id === 'pudao')) {
      this.resolveSeismicStomp();
    }

    // ---- Style passives on hit ----
    if (source === 'auto' || source === 'tap') {
      if (style.abilities.comboRamp) this.boxingCombo += 1;
      if (style.abilities.comboRamp || style.abilities.fifthHitStun || style.abilities.seismicStomp) this.boxingHitCount += 1;
      if (style.abilities.knockbackCleave) {
        // Knockback 25px (only meaningful against the surviving primary) and 60% splash to enemies within 40px behind.
        const preDistance = target.distance;
        if (!target.dying && !target.boss) {
          target.distance = preDistance + BALANCE.knockbackPx;
          target.knockbackTimer = KNOCKBACK_TIME;
          this.addKnockback(target, 240, false);
        }
        const splash = damage.mul(0.6);
        const victims = this.enemies.filter(
          (e) => e !== target && !e.dying && e.distance > preDistance - 0.01 && e.distance <= preDistance + stats.splashRadius,
        );
        for (const victim of victims) {
          this.spawnFloat(victim.distance, -74, 'SPLASH', 'splash');
          this.applyDamage(victim, splash, { kind: 'splash', passive: true });
        }
      }
      if (style.abilities.bleed && !target.dying) {
        // 3-second bleed at 20% of hit damage per second; Black Belt stacks without limit and lets bleed crit.
        // Twin Tonfas + Muay Thai synergy amplifies bleed damage by (1 + 1.5 x Weapon Mastery).
        const bleedMult = stats.synergy !== null && stats.weapon.id === 'tonfas' ? 1 + TONFA_BLEED_BONUS * stats.synergyMult : 1;
        const bleedDps = dealtToTarget.mul(0.2).mul(bleedMult);
        if (stats.beltIndex >= 5) target.bleedDps = target.bleedDps.add(bleedDps);
        else target.bleedDps = Decimal.max(target.bleedDps, bleedDps);
        target.bleedTime = BLEED_DURATION;
        if (target.bleedTick <= 0) target.bleedTick = BLEED_TICK;
      }

      // Dambe: every hit launches the target backward.
      if (style.abilities.launch && !target.dying) {
        const launch = style.abilities.launch.distance * (stats.beltIndex >= 5 ? LAUNCH_BLACK_MULT : 1);
        // Stage Bosses are too heavy to launch far.
        target.distance += launch * (target.boss ? 0.2 : 1);
        target.knockbackTimer = LAUNCH_TIME;
        this.addKnockback(target, 320 * (target.boss ? 0.2 : 1), !target.boss);
        this.spawnFloat(Math.max(20, target.distance - 12), -86, 'LAUNCH!', 'info');
        this.spawnSparks(target.distance, -56, 8, style.trailColor, 150);
      }

      // Kalaripayattu: critical hits can paralyze the target and mark it to take +40% damage.
      if (style.abilities.nerveStrike && isCrit && !target.dying) this.tryNerveStrike(target);
    }

    // ---- Exotic weapon + Exotic style synergies ----
    if (stats.synergy !== null) {
      // Takoba + Dambe: Meteor Haymaker cleaves enemies within 90px and shatters shields.
      if (stats.weapon.id === 'takoba' && style.id === 'dambe') {
        const cleave = damage.mul(TAKOBA_CLEAVE * stats.synergyMult);
        // Anchor at the pre-hit strike position (Dambe's launch moves the target first).
        const origin = hitDistance;
        for (const enemy of [...this.enemies]) {
          if (enemy.dying || enemy.hp.lte(0)) continue;
          if (enemy !== target) {
            if (Math.abs(enemy.distance - origin) > TAKOBA_CLEAVE_RADIUS) continue;
            this.spawnFloat(enemy.distance, -74, 'HAYMAKER', 'splash');
            this.applyDamage(enemy, cleave, { kind: 'splash', passive: true });
          }
          if (!enemy.dying && enemy.archetype.shieldReduction && !enemy.shieldBroken) {
            enemy.shieldBroken = true;
            this.emitEvent({ type: 'armorBreak' });
            this.spawnFloat(enemy.distance, -96, 'SHIELD BREAK!', 'info');
            this.spawnSparks(enemy.distance, -60, 10, '#F77F00', 200);
          }
        }
      }
      // Urumi + Kalaripayattu: 3 strikes per swing; each extra hit can crit and roll nerve paralysis.
      if (stats.weapon.id === 'urumi' && style.abilities.nerveStrike && style.id === 'kalaripayattu') {
        for (let i = 0; i < URUMI_EXTRA_HITS; i += 1) this.resolveUrumiExtraHit(strike);
      }
    }

    // Panantukan: each hit weakens the target (-15% Attack Speed and damage per stack, max 5).
    // Karambit + Panantukan: doubles stacking (-30% per stack) and bleeds targets at max stacks.
    if (style.abilities.weaken && !target.dying && dealtToTarget.gt(0)) {
      const weaken = style.abilities.weaken;
      const karambit = stats.synergy !== null && stats.weapon.id === 'karambit';
      target.weakenStacks = Math.min(weaken.maxStacks, target.weakenStacks + (karambit ? KARAMBIT_EXTRA_STACKS : 1));
      const baseValue = stats.beltIndex >= 5 ? WEAKEN_STACK_BLACK : WEAKEN_STACK_BASE;
      target.weakenStackValue = Math.min(0.5, baseValue * (karambit ? 2 : 1));
      target.weakenTimer = stats.beltIndex >= 1 ? weaken.seconds + 2 : weaken.seconds;
      if (karambit && target.weakenStacks >= weaken.maxStacks) {
        const bleedDps = dealtToTarget.mul(KARAMBIT_BLEED * stats.synergyMult);
        target.bleedDps = Decimal.max(target.bleedDps, bleedDps);
        target.bleedTime = BLEED_DURATION;
        if (target.bleedTick <= 0) target.bleedTick = BLEED_TICK;
        this.spawnFloat(target.distance, -84, 'TALON BLEED!', 'bleed');
      }
    }
  }

  /** Kalaripayattu: critical hits have a chance to paralyze the target for 1.5s and mark it (+40% damage taken). */
  private tryNerveStrike(target: EnemyState): void {
    const stats = this.cachedStats;
    const nerve = stats.style.abilities.nerveStrike;
    if (!nerve || target.dying) return;
    const chance = stats.beltIndex >= 5 ? Math.min(0.95, nerve.paralyzeChance + 0.15) : nerve.paralyzeChance;
    if (Math.random() >= chance) return;
    target.stunTimer = Math.max(target.stunTimer, nerve.paralyzeSeconds);
    target.attack = null;
    target.vulnTimer = Math.max(target.vulnTimer, nerve.vulnSeconds);
    this.spawnFloat(target.distance, -98, 'PARALYZED', 'parry');
    this.spawnSparks(target.distance, -62, 12, '#00F5D4', 180);
  }

  /** Urumi + Kalaripayattu: one extra arc hit of the swing (3 hits total, wide arc, own crit roll). */
  private resolveUrumiExtraHit(strike: StrikeDef): void {
    const stats = this.cachedStats;
    const target = this.enemies[0];
    if (!target || target.dying) return;
    const crit = Math.random() < stats.critChance;
    const base = stats.damage.mul(strike.damageMult).mul(URUMI_EXTRA_MULT * stats.synergyMult);
    const hit = crit ? base.mul(stats.critDamage) : base;
    const origin = target.distance;
    for (const enemy of [...this.enemies]) {
      if (enemy.dying || enemy.hp.lte(0)) continue;
      if (enemy !== target && Math.abs(enemy.distance - origin) > URUMI_ARC_RADIUS) continue;
      this.applyDamage(enemy, hit, { kind: 'splash', isCrit: crit, passive: true });
    }
    if (crit && !target.dying) this.tryNerveStrike(target);
  }

  /** Bajiquan: AoE stomp that hits every enemy on screen with 100% damage and a stun. */
  private resolveSeismicStomp(): void {
    const stats = this.cachedStats;
    const stomp = stats.style.abilities.seismicStomp;
    if (!stomp) return;
    const damage = stats.damage.mul(stats.beltIndex >= 5 ? STOMP_BLACK_MULT : 1);
    const stunSeconds = stats.beltIndex >= 1 ? STOMP_YELLOW_STUN : stomp.stunSeconds;
    this.shake = Math.min(1, this.shake + 0.45);
    this.spawnFloat(Math.max(24, stats.reach * 0.65), -38, 'SEISMIC STOMP', 'splash');
    for (const enemy of [...this.enemies]) {
      if (enemy.dying || enemy.hp.lte(0)) continue;
      this.applyDamage(enemy, damage, {
        kind: 'splash',
        isCrit: false,
        stun: true,
        stunSeconds,
        passive: true,
        heavy: true,
        hitHeight: 'body',
      });
    }
  }

  /** Impact freeze duration: counter > heavy > standard. */
  private hitstopDuration(heavy: boolean, counter: boolean): number {
    if (counter) return BALANCE.hitStopCounterSeconds;
    return heavy ? BALANCE.hitStopHeavySeconds : BALANCE.hitStopSeconds;
  }

  /** Freeze the hero's pose timers (attacker or defender) during an impact hitstop. */
  private freezeHeroPose(duration: number, jitter: boolean): void {
    this.hero.hitstopTimer = Math.max(this.hero.hitstopTimer, duration);
    this.hero.hitstopDuration = Math.max(this.hero.hitstopDuration, duration);
    if (jitter) {
      this.hero.hitJitterTimer = Math.max(this.hero.hitJitterTimer, duration);
      this.hero.hitJitterDuration = Math.max(this.hero.hitJitterDuration, duration);
    }
  }

  /** Freeze one enemy's pose timers (attacker or defender) during an impact hitstop. */
  private freezeEnemyPose(enemy: EnemyState, duration: number, jitter: boolean): void {
    if (enemy.dying) return;
    enemy.hitstopTimer = Math.max(enemy.hitstopTimer, duration);
    enemy.hitstopDuration = Math.max(enemy.hitstopDuration, duration);
    if (jitter) {
      enemy.hitJitterTimer = Math.max(enemy.hitJitterTimer, duration);
      enemy.hitJitterDuration = Math.max(enemy.hitJitterDuration, duration);
    }
  }

  /** Hero lands a hit: freeze the hero strike pose and jitter/freeze the struck enemy. */
  private heroImpactHitstop(target: EnemyState | null, strike: StrikeDef, heavy: boolean, counter: boolean): void {
    const duration = this.hitstopDuration(heavy || strike.heavy, counter);
    this.freezeHeroPose(duration, false);
    if (target && !target.dying) this.freezeEnemyPose(target, duration, true);
  }

  /** Enemy lands a hit: freeze the enemy strike pose and freeze/jitter the hero defender. */
  private enemyImpactHitstop(enemy: EnemyState, strike: StrikeDef): void {
    const duration = this.hitstopDuration(strike.heavy, false);
    this.freezeEnemyPose(enemy, duration, false);
    this.freezeHeroPose(duration, true);
  }

  /** 360-degree Tornado Kick: hits every living enemy in one sweep. */
  private resolveTornado(): void {
    const stats = this.cachedStats;
    const strike = stats.style.specials.tornado ?? stats.style.strikes[0];
    const targets = [...this.enemies];
    let hitAny = false;
    for (const target of targets) {
      if (target.dying || target.hp.lte(0)) continue;
      const isCrit = Math.random() < stats.critChance;
      const base = stats.damage.mul(strike.damageMult);
      const damage = isCrit ? base.mul(stats.critDamage) : base;
      this.applyDamage(target, damage, { kind: 'tornado', isCrit, passive: true, strike, heavy: true });
      hitAny = true;
    }
    if (hitAny) {
      this.emitEvent({
        type: 'hit',
        weapon: stats.weapon.id,
        style: stats.style.id,
        crit: false,
        heavy: true,
        master: targets.some((t) => t.masterId !== null),
        kick: true,
      });
      const duration = this.hitstopDuration(true, false);
      this.freezeHeroPose(duration, false);
      for (const target of targets) this.freezeEnemyPose(target, duration, true);
    }
    // Tornado's second hit is the same sweep one beat later; this call is it.
  }

  /** Enemy strike connects with the hero: evasion, Wing Chun parry/counter, or flinch. */
  private enemyStrikeLands(enemy: EnemyState, strike: StrikeDef): void {
    const stats = this.cachedStats;
    const hitX = Math.max(8, enemy.distance - 10);
    const hitY = -58;

    // Ditangquan: tumbles under heavy enemy strikes during the hero's own strike.
    if (stats.style.abilities.tumbleEvade && strike.heavy && this.hero.attack) {
      const heroAttack = this.hero.attack;
      if (heroAttack.progress >= heroAttack.strike.windupEnd && heroAttack.progress <= heroAttack.strike.impactEnd) {
        this.spawnFloat(hitX, hitY - 14, 'TUMBLE DODGE', 'info');
        this.spawnSparks(hitX, hitY, 6, stats.style.trailColor, 110);
        return;
      }
    }

    // Wing Chun Green Belt: global evasion.
    if (stats.evasionChance > 0 && Math.random() < stats.evasionChance) {
      this.spawnFloat(hitX, hitY - 14, 'DODGE', 'info');
      this.spawnSparks(hitX, hitY, 4, '#a5f3fc', 80);
      return;
    }

    // Wing Chun: parry chance negates the hit and fires an instant Chain Punch counter.
    if (stats.parryChance > 0 && Math.random() < stats.parryChance) {
      this.hero.counterAnim = COUNTER_ANIM_DURATION;
      this.emitEvent({ type: 'parry' });
      this.spawnFloat(hitX, hitY - 14, 'PARRY!', 'parry');
      this.spawnSparks(hitX, hitY, 8, stats.style.trailColor, 130);
      const burst = stats.beltIndex >= 1 ? 3 : 1;
      this.counterBurstLeft = burst;
      this.counterBurstTimer = 0;
      this.notify();
      return;
    }

    this.shake = Math.min(1, this.shake + 0.18);
    this.spawnSparks(hitX, hitY, 4, '#f87171', 90);

    // Panantukan weaken reduces the attacker's damage per stack (down to 25%).
    const weakenMult = Math.max(WEAKEN_MIN_MULT, 1 - enemy.weakenStackValue * enemy.weakenStacks);
    // Enemy hit damage is a share of hero max HP, scaled by the strike's own
    // damage data, the heavy flag and weaken. Parry/evasion already avoided the hit above.
    const heavyMult = strike.heavy ? BALANCE.enemyHeavyHitMult : 1;
    const damage = BALANCE.baseHeroHp * BALANCE.enemyHitFraction * strike.damageMult * heavyMult * weakenMult;
    const isHeavy = strike.heavy;
    const light = isLightStrike(strike);
    const intensity = isHeavy ? 1.05 : light ? 0.55 : 0.75;
    const knockback = isHeavy ? -190 : light ? -45 : -45 - Math.min(55, 40 * strike.damageMult);
    this.damageHero(damage, {
      intensity,
      hitHeight: hitHeightForStrike(strike),
      heavy: isHeavy,
      knockbackVx: knockback,
    });
    this.emitEvent({
      type: 'enemyHit',
      heavy: isHeavy,
      kick: strike.id.toLowerCase().includes('kick'),
      master: enemy.masterId !== null,
    });
    if (this.phase === 'COMBAT') this.enemyImpactHitstop(enemy, strike);

    // Twin Tonfas + Muay Thai: reflect 25% of a nominal melee hit based on the
    // attacker's max HP (12%, 18% for heavy strikes) back to the attacker.
    if (stats.synergy !== null && stats.weapon.id === 'tonfas' && !enemy.dying) {
      const nominal = enemy.hpMax
        .mul(TONFA_HIT_FRACTION)
        .mul(strike.heavy ? 1.5 : 1)
        .mul(weakenMult);
      const reflected = nominal.mul(TONFA_REFLECT * stats.synergyMult);
      this.spawnFloat(Math.max(14, enemy.distance - 4), -92, 'REFLECT', 'reflect');
      this.applyDamage(enemy, reflected, { kind: 'reflect', passive: true });
    }
  }

  /**
   * Pick the next attack pattern from the archetype's list using the hero's
   * relevant combat data: high parry/evasion favors multi-hit combos, low hero
   * HP favors finishers, and a slow or mid-strike hero favors fast patterns.
   */
  private chooseEnemyPattern(enemy: EnemyState): EnemyAttackPattern {
    const patterns = enemy.archetype.patterns;
    if (patterns.length <= 1) return patterns[0];
    const stats = this.cachedStats;
    const avoidance = stats.parryChance + stats.evasionChance;
    const hpRatio = this.heroHp / Math.max(1, BALANCE.baseHeroHp);
    const heroCommitted = this.hero.attack !== null;
    const slowHero = this.effectiveInterval() >= 0.7 || heroCommitted;
    const scored = patterns.map((pattern) => {
      let weight = pattern.weight;
      const tags = pattern.tags ?? [];
      if (avoidance >= 0.35 && tags.includes('combo')) weight *= 2;
      if (hpRatio <= 0.4 && tags.includes('finisher')) weight *= 2;
      if (slowHero && tags.includes('fast')) weight *= 1.6;
      return { pattern, weight };
    });
    const total = scored.reduce((sum, item) => sum + item.weight, 0);
    let roll = Math.random() * total;
    for (const item of scored) {
      roll -= item.weight;
      if (roll <= 0) return item.pattern;
    }
    return scored[scored.length - 1].pattern;
  }

  /** Apply enemy hit damage to the hero's HP pool (flinch, number and knockout). */
  private damageHero(
    rawDamage: number,
    opts: { intensity?: number; hitHeight?: HitHeight; heavy?: boolean; knockbackVx?: number } = {},
  ): void {
    if (this.phase !== 'COMBAT' || rawDamage <= 0) return;
    const damage = Math.max(1, Math.round(rawDamage));
    this.heroHp = Math.max(0, this.heroHp - damage);
    this.hero.flinch = 1;
    const heavy = opts.heavy ?? false;
    const intensity = opts.intensity ?? (heavy ? 1.05 : 0.7);
    const height = opts.hitHeight ?? 'body';
    const knockbackVx = opts.knockbackVx ?? (heavy ? -180 : -70);
    this.triggerFlinch(this.hero, intensity, height, heavy, knockbackVx);
    this.spawnFloat(16, -108, `-${damage}`, 'hurt');
    this.spawnSparks(0, -58, 5, '#fb7185', 120);
    if (this.heroHp <= 0) this.knockoutHero();
  }

  /** Hero HP reached 0: heal up, clear the lane and retry the wave (or auto-farm after a boss KO). */
  private knockoutHero(): void {
    if (this.masterDuel) {
      this.finishMasterDuelDefeat('knockout');
      return;
    }
    const hadBoss = this.bossRuntime !== null || this.isBossActive();
    this.heroHp = BALANCE.baseHeroHp;
    this.enemies = [];
    this.corpses = [];
    this.primaryCorpse = null;
    this.hero.attack = null;
    this.resetHeroProceduralState();
    this.tornadoPending = false;
    this.counterBurstLeft = 0;
    this.bossRuntime = null;
    this.phase = 'RUNNING';
    this.spawnTimer = 0.8;
    this.shake = Math.min(1, this.shake + 0.5);
    if (hadBoss) {
      // A Stage Boss knockout drops the lane into Auto-Farm on the previous wave
      // so an AFK hero never loops on a boss it cannot counter.
      this.emitEvent({ type: 'bossEnd' });
      this.bossFallback = { farmWave: autoFarmWaveFor(this.wave), bossWave: this.wave };
      this.banner = {
        text: `K.O. · AUTO-FARM WAVE ${this.bossFallback.farmWave}`,
        time: 0,
        duration: BALANCE.waveBannerSeconds * 1.5,
      };
    } else {
      this.banner = { text: `K.O. · WAVE ${this.wave} RETRY`, time: 0, duration: BALANCE.waveBannerSeconds };
    }
    this.notify();
  }

  private fireCounterHit(): void {
    if (this.enemies.length === 0) {
      this.counterBurstLeft = 0;
      return;
    }
    const stats = this.cachedStats;
    const counter = stats.style.specials.counter;
    // Nunchucks + Wing Chun: every Chain Punch counter hits twice (+1 per 10 Weapon Mastery levels).
    const hits =
      stats.synergy !== null && stats.weapon.id === 'nunchucks'
        ? 2 + Math.floor(this.chiLevels.weaponmastery / 10)
        : 1;
    this.hero.attack = null;
    for (let i = 0; i < hits; i += 1) {
      if (this.enemies.length === 0) break;
      this.resolveHeroStrike(counter, 'counter');
    }
  }

  /**
   * Apply damage to one enemy with shield mitigation. Returns the damage dealt.
   * Handles hit feedback and defeat.
   */
  private applyDamage(enemy: EnemyState, rawDamage: Decimal, opts: HitOptions): Decimal {
    if (enemy.dying) return new Decimal(0);
    const stats = this.cachedStats;
    let damage = rawDamage;
    // Kalaripayattu nerve mark: +40% damage taken while vulnerable.
    if (enemy.vulnTimer > 0) damage = damage.mul(1 + VULN_BONUS);
    // Counter Advantage: a favored style vs. its countered archetype deals 1.5x damage.
    const advantage = this.hasAdvantageAgainst(enemy);
    if (advantage) damage = damage.mul(ADVANTAGE_DAMAGE_MULT);
    // Enemy Adaptation: -20% hero damage after more than 10 consecutive waves on one style.
    if (this.isAdapted()) damage = damage.mul(ADAPT_DAMAGE_MULT);
    // Challenge Masters use the Juggernaut chassis for visuals only, not its armor.
    const bossArch = enemy.masterId === null && enemy.boss ? BOSS_BY_ID[enemy.boss] : null;
    // Crimson Grandmaster: the Chi Reflection Aura halves passive auto-attack damage.
    if (enemy.boss === 'crimson' && this.bossRuntime && this.bossRuntime.auraLeft > 0 && opts.kind === 'auto') {
      damage = damage.mul(BOSS_AURA_AUTO_MULT);
    }
    // Phantom Blade Master: takes +50% bonus damage from counters and parries.
    if (bossArch?.counterVulnerability && opts.kind === 'counter') {
      damage = damage.mul(1 + bossArch.counterVulnerability);
    }
    const shield = enemy.shieldBroken ? 0 : enemy.archetype.shieldReduction;
    if (shield && shield > 0) {
      damage = damage.mul(shieldDamageFactor(shield, stats.armorPierce));
      // SFX cue: dull metallic clank vs. resonant crunch when the armor is pierced.
      if (opts.kind === 'auto' || opts.kind === 'tap' || opts.kind === 'counter') {
        this.emitEvent({ type: stats.armorPierce >= 0.5 ? 'armorBreak' : 'shieldBlock' });
      }
    }
    // Ironclad Juggernaut armor: 70% damage reduction unless pierced.
    if (bossArch?.armor) {
      damage = damage.mul(shieldDamageFactor(bossArch.armor, stats.armorPierce));
    }

    enemy.hp = enemy.hp.sub(damage);
    if (enemy.hp.lt(0)) enemy.hp = new Decimal(0);
    enemy.hitFlash = 1;
    const isCrit = opts.isCrit ?? false;

    // Katana + any style: execute non-boss enemies that drop below 15% HP (amplified by Weapon Mastery, cap 50%).
    if (
      !enemy.boss &&
      enemy.hp.gt(0) &&
      enemy.hp.lt(enemy.hpMax.mul(Math.min(KATANA_EXECUTE_CAP, KATANA_EXECUTE * stats.synergyMult))) &&
      stats.synergy !== null &&
      stats.weapon.id === 'katana'
    ) {
      enemy.hp = new Decimal(0);
      this.executeFlash = EXECUTE_FLASH;
      this.spawnFloat(enemy.distance, -106, 'EXECUTE!', 'execute');
      this.shake = Math.min(1, this.shake + 0.4);
    }
    enemy.recoil = Math.min(16, enemy.recoil + (isCrit ? 9 : 4) + (opts.stun ? 6 : 0));

    const strike = opts.strike;
    const isHeavyHit = Boolean(opts.heavy ?? (strike?.heavy || isCrit || opts.stun || opts.kind === 'tornado'));
    const isCounter = opts.kind === 'counter';
    const isBleed = opts.kind === 'bleed';
    let intensity = opts.flinchIntensity;
    if (intensity === undefined) {
      if (isCounter) intensity = isCrit ? 1.3 : 1.1;
      else if (isHeavyHit) intensity = 1.0;
      else if (isBleed) intensity = 0.35;
      else if (opts.kind === 'splash' || opts.kind === 'reflect') intensity = 0.45;
      else if (opts.kind === 'tap' || isLightStrike(strike)) intensity = 0.55;
      else intensity = 0.7;
    }
    const hitHeight = opts.hitHeight ?? hitHeightForStrike(strike);
    const knockback = opts.knockbackVx ?? (isBleed ? 0 : isCounter ? (isCrit ? 220 : 185) : isHeavyHit ? 185 : intensity <= 0.55 ? 35 : 65);
    this.triggerFlinch(enemy, intensity, hitHeight, isHeavyHit || isCounter, knockback);

    if (opts.kind !== 'bleed') {
      const slot = this.floats.length % 3;
      const hitX = enemy.distance + (Math.random() - 0.5) * 10;
      const hitY = -62 - slot * 8 + (Math.random() - 0.5) * 6;
      const kind: FloatKind = isCrit
        ? 'crit'
        : advantage
          ? 'advantage'
          : opts.kind === 'splash' || opts.kind === 'tornado'
            ? 'splash'
            : 'damage';
      this.spawnFloat(hitX, hitY, `${isCrit ? '★ ' : ''}${formatDecimal(damage)}`, kind, advantage ? 'ADVANTAGE' : undefined);
      const sparkColor =
        opts.kind === 'tap' ? '#7dd3fc' : isCrit ? '#ffd166' : stats.style.trailColor;
      this.spawnSparks(hitX, hitY, isCrit || opts.stun ? 9 : 5, sparkColor);
    }

    if (isCrit || opts.stun) {
      this.shake = Math.min(1, this.shake + (isCrit ? 0.55 : 0.28));
    }
    if (opts.stun) {
      // Stage Boss poise: ignore stuns while stunned, during the post-stun
      // immunity window, or during a heavy telegraph. Normal enemies are unchanged.
      const bossLocked =
        enemy.boss !== null &&
        (enemy.stunTimer > 0 ||
          (this.bossRuntime !== null &&
            (this.bossRuntime.stunCooldown > 0 || this.bossRuntime.telegraphElapsed !== null)));
      if (!bossLocked) {
        enemy.stunTimer = opts.stunSeconds ?? HOOK_STUN;
        enemy.attack = null;
        enemy.attackCooldown = Math.max(enemy.attackCooldown, 0.75);
        this.spawnFloat(enemy.distance, -88, 'STUN', 'info');
      }
    }

    if (enemy.hp.lte(0)) this.defeatEnemy(enemy, Boolean(opts.counterKill));
    return damage;
  }

  private defeatEnemy(enemy: EnemyState, counterKill: boolean): void {
    if (enemy.dying) return;
    if (enemy.masterId !== null) {
      this.finishMasterDuelVictory(enemy);
      return;
    }
    const bossId = enemy.boss;
    // Stage Boss: 5x standard Gold (exponential per boss tier, x archetype bonus).
    let drop = bossId
      ? bossGoldForWave(this.wave, this.cachedStats.goldMult, bossId)
      : goldForWave(this.wave, this.cachedStats.goldMult).mul(enemy.archetype.goldMult);
    // Wing Chun / Jeet Kune Do Black Belt: +50% gold on counter-kills.
    if (counterKill && this.cachedStats.style.abilities.parry && this.cachedStats.beltIndex >= 5) {
      drop = drop.mul(1.5);
    }
    // Daily quest reward: 2x Gold & Style XP while the stackable 15-minute boost is active.
    const questBoost = this.progression.getBoostMult();
    drop = drop.mul(questBoost);
    this.gold = this.gold.add(drop);
    this.kills += 1;

    // Progress tracker hooks: kills, Style Advantage kills, unarmed/boss kills, stage milestones.
    const advantage = this.hasAdvantageAgainst(enemy);
    this.applyProgression(
      this.progression.onEnemyDefeated({
        stage: this.wave,
        advantage,
        weaponId: this.cachedStats.weapon.id,
        boss: bossId !== null,
      }),
    );

    // Style XP goes to the equipped style. Bare Fists synergy +50%, Flow State x1.3/level.
    // Stage Boss: 3x standard kill XP (exponential per boss tier). Achievements + the daily boost multiply it.
    const synergyMult = this.cachedStats.synergyMult;
    const fistsBonus =
      this.cachedStats.synergy !== null && this.cachedStats.weapon.id === 'fists' ? 1 + FISTS_XP_BONUS * synergyMult : 1;
    const xpMult =
      fistsBonus *
      flowStateMult(this.chiLevels.flowstate) *
      (1 + this.cachedStats.global.xpPct) *
      this.cachedStats.styleXpMult *
      questBoost;
    // Counter Advantage on the defeated enemy grants +50% Style XP.
    const xpGain = (bossId ? bossXpForWave(this.wave).mul(xpMult) : xpForKill(this.wave).mul(xpMult)).mul(
      advantage ? ADVANTAGE_XP_MULT : 1,
    );
    this.addStyleXp(this.activeStyle, xpGain);

    if (bossId) {
      // Boss defeated: end the encounter and roll the 25% Dojo Gem drop.
      this.bossRuntime = null;
      this.bossFallback = null;
      this.emitEvent({ type: 'bossEnd' });
      const gems = rollBossGemDrop(this.wave);
      if (gems > 0) {
        this.dojoGems += gems;
        creditDojoGems(gems);
        this.spawnFloat(Math.max(40, enemy.distance * 0.6), -128, `+${gems} ${DOJO_GEMS.symbol} DOJO GEM${gems > 1 ? 'S' : ''}!`, 'gem');
      }
      this.banner = {
        text: gems > 0 ? 'BOSS DEFEATED · DOJO GEM DROP!' : 'BOSS DEFEATED!',
        time: 0,
        duration: BALANCE.waveBannerSeconds * 1.5,
      };
    }

    enemy.hp = new Decimal(0);
    enemy.dying = true;
    enemy.dyingTime = 0;
    enemy.attack = null;
    enemy.vx = 640 + Math.random() * 100;
    enemy.vy = -430 - Math.random() * 70;
    enemy.rotVel = (Math.random() < 0.5 ? -1 : 1) * (460 + Math.random() * 180);

    const wasPrimary = this.enemies[0] === enemy;
    this.enemies = this.enemies.filter((e) => e !== enemy);
    this.corpses.push(enemy);
    this.spawnFloat(enemy.distance + 8, -84, `+${formatDecimal(drop)}`, 'gold');

    if (wasPrimary) {
      this.primaryCorpse = enemy;
      this.hero.attack = null;
      this.phase = 'DYING';
    }
  }

  // -------------------------------------------------------------- mastery

  /** Add Style XP to one style and handle level/belt ups. */
  addStyleXp(styleId: StyleId, amount: Decimal): void {
    const current = this.mastery[styleId];
    const prevLevel = current.level;
    const xp = new Decimal(current.xp).add(amount);
    const resolved = resolveXp(xp);
    const prevBelt = beltIndexForLevel(current.level);
    this.mastery = { ...this.mastery, [styleId]: { xp: xp.toString(), level: resolved.level } };
    // Peak mastery is never reduced by a Dan Promotion.
    if (resolved.level > (this.peakMastery[styleId] || 1)) {
      this.peakMastery = { ...this.peakMastery, [styleId]: resolved.level };
    }
    const newBelt = beltIndexForLevel(resolved.level);
    if (newBelt > prevBelt) {
      const style = STYLE_BY_ID[styleId];
      const belt = BELTS[newBelt];
      this.emitEvent({ type: 'beltUp', style: styleId });
      this.banner = {
        text: `${style.name.toUpperCase()} · ${belt.name.toUpperCase()} BELT!`,
        time: 0,
        duration: BALANCE.waveBannerSeconds * 1.25,
      };
      this.refreshStats();
    }
    // Belt level-ups feed the daily "Gain N Belt levels" quest; reaching Lv. 200 earns a Black Belt.
    if (resolved.level > prevLevel) {
      this.applyProgression(
        this.progression.onBeltLevelUp({
          levels: resolved.level - prevLevel,
          blackBelt: prevLevel < BLACK_BELT_LEVEL && resolved.level >= BLACK_BELT_LEVEL,
        }),
      );
    }
  }

  /** Mastery info for one style (for the Styles tab and tests). */
  getMastery(styleId: StyleId): MasteryInfo {
    const entry = this.mastery[styleId];
    const xpTotal = new Decimal(entry.xp);
    const resolved = resolveXp(xpTotal);
    const beltIndex = beltIndexForLevel(resolved.level);
    const ratio = resolved.need.gt(0) ? Math.min(1, resolved.into.div(resolved.need).toNumber()) : 1;
    return {
      styleId,
      level: resolved.level,
      belt: beltForLevel(resolved.level),
      beltIndex,
      xpTotal,
      xpInto: resolved.into,
      xpNeed: resolved.need,
      ratio: resolved.level >= 200 ? 1 : ratio,
    };
  }

  /** Permanent global bonuses from Green+ belts (apply to every style). */
  getGlobalMastery(): GlobalMasteryBonuses {
    return globalMasteryBonuses(this.mastery, this.peakMastery);
  }

  /** Direct mastery setter used by tests and save restore checks. */
  setMasteryLevel(styleId: StyleId, level: number): void {
    const target = Math.max(1, Math.min(200, Math.floor(level)));
    const prevLevel = this.mastery[styleId]?.level ?? 1;
    let xp = new Decimal(0);
    for (let l = 1; l < target; l += 1) {
      xp = xp.add(xpToNextLevel(l));
    }
    this.mastery = { ...this.mastery, [styleId]: { xp: xp.toString(), level: target } };
    this.peakMastery = { ...this.peakMastery, [styleId]: Math.max(this.peakMastery[styleId] || 1, target) };
    this.refreshStats();
    if (target > prevLevel) {
      this.applyProgression(
        this.progression.onBeltLevelUp({
          levels: target - prevLevel,
          blackBelt: prevLevel < BLACK_BELT_LEVEL && target >= BLACK_BELT_LEVEL,
        }),
      );
    }
    this.notify();
  }

  // ------------------------------------------------------------- upgrades

  previewUpgrade(id: UpgradeId, mode: BuyMode): BuyQuote {
    const def = UPGRADE_BY_ID[id];
    return quotePurchase(def, this.levels[id], this.gold, mode);
  }

  /** Buy a fixed batch or MAX. Returns the number of levels bought. */
  buyUpgrade(id: UpgradeId, mode: BuyMode): number {
    const def = UPGRADE_BY_ID[id];
    if (!def) return 0;
    const quote = quotePurchase(def, this.levels[id], this.gold, mode);
    if (!quote.affordable || quote.count <= 0) return 0;
    this.gold = this.gold.sub(quote.cost);
    this.levels = { ...this.levels, [id]: this.levels[id] + quote.count };
    this.refreshStats();
    this.notify();
    return quote.count;
  }

  describeUpgrade(id: UpgradeId): string {
    const stats = this.cachedStats;
    switch (id) {
      case 'power':
        return `Damage ×${formatDecimal(stats.damage)} per strike`;
      case 'speed':
        return `Attack interval ${stats.interval.toFixed(2)}s`;
      case 'crit':
        return `Crit ${formatPercent(stats.critChance)} · ×${stats.critDamage.toFixed(2)}`;
      case 'gold':
        return `Gold gain ×${formatDecimal(stats.goldMult)}`;
    }
  }

  // --------------------------------------------------- styles and weapons

  /** Owned styles (including hybrids and bought exotics), plus dev-mode exotics. */
  isStyleUnlocked(id: StyleId): boolean {
    if (this.unlockedStyles.has(id)) return true;
    return isDevUnlockAll() && Boolean(STYLE_BY_ID[id]?.exotic);
  }

  /** Placeholder Dojo Gem balance from monetization.ts (`null` = no wallet connected). */
  getPremiumBalance(): number | null {
    return getPremiumWalletBalance();
  }

  /** Unlock an Exotic Style through the paywall (or DEV_MODE_UNLOCK_ALL), then equip it. */
  unlockExotic(id: StyleId): boolean {
    const style = STYLE_BY_ID[id];
    if (!style || !style.exotic) return false;
    if (this.isStyleUnlocked(id)) return this.selectStyle(id);
    if (isDevUnlockAll() || canAffordExotic(id as ExoticStyleId)) {
      this.unlockedStyles = new Set(this.unlockedStyles).add(id);
      this.writeSaveNow(Date.now());
      return this.selectStyle(id);
    }
    return false;
  }

  unlockStyle(id: StyleId): boolean {
    const style = STYLE_BY_ID[id];
    if (!style) return false;
    if (style.hybrid) return this.unlockHybrid(id);
    if (style.exotic) return this.unlockExotic(id);
    if (this.unlockedStyles.has(id)) {
      return this.selectStyle(id);
    }
    // Free when the stage milestone has been reached.
    if (Number.isFinite(style.unlockWave) && this.wave >= style.unlockWave) {
      this.unlockedStyles = new Set(this.unlockedStyles).add(id);
      return this.selectStyle(id);
    }
    if (this.gold.lt(style.unlockCost)) return false;
    this.gold = this.gold.sub(style.unlockCost);
    this.unlockedStyles = new Set(this.unlockedStyles).add(id);
    return this.selectStyle(id);
  }

  /** Switch the equipped style. Works mid-wave; combat state resets cleanly. */
  selectStyle(id: StyleId): boolean {
    if (!STYLE_BY_ID[id] || !this.isStyleUnlocked(id)) return false;
    if (this.activeStyle !== id) {
      this.activeStyle = id;
      this.hero.strikeIndex = 0;
      this.hero.attack = null;
      this.resetHeroProceduralState();
      this.boxingCombo = 0;
      this.boxingHitCount = 0;
      this.tkdAttackCounter = 0;
      this.tornadoPending = false;
      this.counterBurstLeft = 0;
      // Switching style clears Enemy Adaptation and grants a 5s Fresh Stance burst.
      this.styleStreak = 0;
      this.styleStreakStyle = id;
      this.freshStanceTimer = FRESH_STANCE_SECONDS;
      this.refreshStats();
      this.spawnFloat(Math.max(26, this.cachedStats.reach * 0.35), -112, 'FRESH STANCE!', 'info');
      this.notify();
    }
    return true;
  }

  /** Owned weapons (including exotic ones) plus dev-mode exotic weapons. */
  isWeaponUnlocked(id: WeaponId): boolean {
    if (this.ownedWeapons.has(id)) return true;
    return isDevUnlockAll() && Boolean(WEAPON_BY_ID[id]?.exotic);
  }

  /** Unlock an Exotic Weapon through the paywall (or DEV_MODE_UNLOCK_ALL), then equip it. */
  unlockExoticWeapon(id: WeaponId): boolean {
    const weapon = WEAPON_BY_ID[id];
    if (!weapon || !weapon.exotic) return false;
    if (this.isWeaponUnlocked(id)) return this.equipWeapon(id);
    if (isDevUnlockAll() || canAffordExoticWeapon(id as ExoticWeaponId)) {
      this.ownedWeapons = new Set(this.ownedWeapons).add(id);
      this.writeSaveNow(Date.now());
      return this.equipWeapon(id);
    }
    return false;
  }

  /** Unlock a weapon with Gold or a reached stage milestone, then equip it. */
  unlockWeapon(id: WeaponId): boolean {
    const weapon = WEAPON_BY_ID[id];
    if (!weapon) return false;
    if (weapon.exotic) return this.unlockExoticWeapon(id);
    // Challenge weapons can only be earned by defeating their Master.
    if (weapon.challenge) return this.ownedWeapons.has(id) ? this.equipWeapon(id) : false;
    if (this.ownedWeapons.has(id)) return this.equipWeapon(id);
    // Free when the stage milestone has been reached.
    if (Number.isFinite(weapon.unlockWave) && this.wave >= weapon.unlockWave) {
      this.ownedWeapons = new Set(this.ownedWeapons).add(id);
      return this.equipWeapon(id);
    }
    if (this.gold.lt(weapon.cost)) return false;
    this.gold = this.gold.sub(weapon.cost);
    this.ownedWeapons = new Set(this.ownedWeapons).add(id);
    return this.equipWeapon(id);
  }

  /** Alias of unlockWeapon kept for callers of the old API. */
  buyWeapon(id: WeaponId): boolean {
    return this.unlockWeapon(id);
  }

  equipWeapon(id: WeaponId): boolean {
    if (!WEAPON_BY_ID[id] || !this.isWeaponUnlocked(id)) return false;
    if (this.activeWeapon !== id) {
      this.activeWeapon = id;
      this.resetHeroProceduralState();
      this.refreshStats();
      this.notify();
    }
    return true;
  }

  getWeaponLevel(id: WeaponId): number {
    return this.weaponLevels[id] ?? 0;
  }

  private weaponCurve(id: WeaponId): { baseCost: number; growthRate: number; maxLevel: number } {
    const weapon = WEAPON_BY_ID[id];
    // Exotic weapons grow at 1.20^level (base weapons at 1.18^level).
    return { baseCost: weapon.upgradeCost, growthRate: weaponLevelGrowth(weapon), maxLevel: WEAPON_MAX_LEVEL };
  }

  /** Quote the gold cost of upgrading a weapon by 1x, 10x or MAX. */
  previewWeaponUpgrade(id: WeaponId, mode: BuyMode): BuyQuote {
    if (!WEAPON_BY_ID[id]) return { count: 0, cost: new Decimal(0), affordable: false };
    return quotePurchase(this.weaponCurve(id), this.weaponLevels[id] ?? 0, this.gold, mode);
  }

  /**
   * Buy weapon levels with Gold. Each level costs upgradeCost * 1.18^level and
   * multiplies the weapon's stat multiplier by 1.18. Returns levels bought.
   */
  upgradeWeapon(id: WeaponId, mode: BuyMode): number {
    if (!WEAPON_BY_ID[id] || !this.isWeaponUnlocked(id)) return 0;
    const quote = this.previewWeaponUpgrade(id, mode);
    if (!quote.affordable || quote.count <= 0) return 0;
    this.gold = this.gold.sub(quote.cost);
    this.weaponLevels = { ...this.weaponLevels, [id]: (this.weaponLevels[id] ?? 0) + quote.count };
    this.refreshStats();
    this.notify();
    return quote.count;
  }

  describeWeapon(id: WeaponId): string {
    const weapon = WEAPON_BY_ID[id];
    const level = this.weaponLevels[id] ?? 0;
    return `Damage x${weaponStatMult(weapon, level).toFixed(2)} at level ${level}`;
  }

  hasAffordableUnlock(tab: 'styles' | 'weapons'): boolean {
    if (tab === 'weapons') {
      return Object.values(WEAPON_BY_ID).some(
        (weapon) =>
          !weapon.exotic &&
          !weapon.challenge &&
          !this.ownedWeapons.has(weapon.id) &&
          !(Number.isFinite(weapon.unlockWave) && this.wave >= weapon.unlockWave) &&
          this.gold.gte(weapon.cost),
      );
    }
    return Object.values(STYLE_BY_ID).some((style) => {
      if (this.unlockedStyles.has(style.id)) return false;
      if (style.hybrid) return this.isHybridPrereqMet(style.id) && this.chiTokens.gte(style.chiUnlockCost ?? 0);
      // Exotic styles sit behind the premium paywall, not the gold shop.
      if (style.exotic) return false;
      return !(Number.isFinite(style.unlockWave) && this.wave >= style.unlockWave) && this.gold.gte(style.unlockCost);
    });
  }

  // ------------------------------------------------------- dojo prestige

  private prestigeMeta(): PrestigeMeta {
    return { chi: this.chiLevels, peak: this.peakMastery, achievements: this.progression.getBonuses() };
  }

  /** Black Belts owned across styles this run (current levels). */
  blackBeltsInRun(): number {
    return STYLES.filter((style) => (this.mastery[style.id]?.level ?? 1) >= BLACK_BELT_LEVEL).length;
  }

  /** Black Belts ever earned (peak level), used for Dojo unlock and hybrids. */
  blackBeltsEver(): number {
    return STYLES.filter((style) => (this.peakMastery[style.id] ?? 1) >= BLACK_BELT_LEVEL).length;
  }

  /** Dojo tab availability: Stage 25 reached or 2 Black Belts ever (or already promoted). */
  isDojoUnlocked(): boolean {
    return isDojoUnlocked(this.danRank, this.bestWave, this.blackBeltsEver());
  }

  /** Current rank title ("Unranked", "1st Dan", ...). */
  getDanTitle(): string {
    return danTitle(this.danRank);
  }

  /** Chi Tokens that a Dan Promotion right now would grant. */
  claimableChiTokens(): Decimal {
    return chiTokensForPrestige(this.runBestWave, this.blackBeltsInRun());
  }

  /** Preview of the next promotion (shown in the confirmation modal). */
  previewPrestige(): { currentTitle: string; nextTitle: string; tokens: Decimal; stage: number; blackBelts: number } {
    return {
      currentTitle: danTitle(this.danRank),
      nextTitle: danTitle(this.danRank + 1),
      tokens: this.claimableChiTokens(),
      stage: this.runBestWave,
      blackBelts: this.blackBeltsInRun(),
    };
  }

  /**
   * Dan Promotion: rank +1, claim Chi Tokens, reset run progress (stage, gold,
   * upgrade levels, weapon levels, style levels/XP) and keep permanents
   * (unlocked weapons, unlocked hybrids, Chi upgrades, Green/Brown mastery).
   */
  promote(): boolean {
    if (!this.isDojoUnlocked()) return false;
    const tokens = this.claimableChiTokens();
    this.danRank += 1;
    this.chiTokens = this.chiTokens.add(tokens);
    // Eternal Disciple achievement + daily "Complete 1 Dan Promotion" quest.
    const prestigeNotices = this.progression.onPrestige({ stage: this.runBestWave });

    // Reset run progress.
    this.wave = BALANCE.startWave;
    this.runBestWave = BALANCE.startWave;
    this.gold = new Decimal(0);
    this.levels = promotedLevels();
    this.weaponLevels = promotedWeaponLevels();
    this.mastery = defaultMastery();
    this.activeStyle = 'boxing';
    this.kills = 0;
    this.enemies = [];
    this.corpses = [];
    this.primaryCorpse = null;
    this.floats = [];
    this.particles = [];
    this.hero = createHeroState();
    this.heroHp = BALANCE.baseHeroHp;
    this.boxingCombo = 0;
    this.comboUid = 0;
    this.boxingHitCount = 0;
    this.tkdAttackCounter = 0;
    this.counterBurstLeft = 0;
    this.tornadoPending = false;
    const hadBoss = this.bossRuntime !== null || this.bossFallback !== null || this.isBossActive();
    this.bossRuntime = null;
    this.bossFallback = null;
    this.masterDuel = null;
    this.masterSummary = null;
    if (hadBoss) this.emitEvent({ type: 'bossEnd' });
    this.styleStreak = 0;
    this.styleStreakStyle = 'boxing';
    this.freshStanceTimer = 0;
    this.zoneTintFrom = zoneForWave(this.wave).id;
    this.zoneBlend = 1;
    this.phase = 'RUNNING';
    this.spawnTimer = 0.35;
    this.banner = {
      text: `${danTitle(this.danRank).toUpperCase()} · PROMOTED!`,
      time: 0,
      duration: BALANCE.waveBannerSeconds * 1.5,
    };
    this.refreshStats();
    this.applyProgression(prestigeNotices);
    this.writeSaveNow(Date.now());
    this.notify();
    return true;
  }

  // ------------------------------------------------------ chi token upgrades

  getChiLevel(id: ChiUpgradeId): number {
    return this.chiLevels[id] ?? 0;
  }

  previewChiUpgrade(id: ChiUpgradeId, mode: BuyMode): BuyQuote {
    const def = CHI_UPGRADE_BY_ID[id];
    if (!def) return { count: 0, cost: new Decimal(0), affordable: false };
    return quotePurchase(chiUpgradeCurve(def), this.chiLevels[id] ?? 0, this.chiTokens, mode);
  }

  buyChiUpgrade(id: ChiUpgradeId, mode: BuyMode): number {
    const def = CHI_UPGRADE_BY_ID[id];
    if (!def) return 0;
    const quote = this.previewChiUpgrade(id, mode);
    if (!quote.affordable || quote.count <= 0) return 0;
    this.chiTokens = this.chiTokens.sub(quote.cost);
    this.chiLevels = { ...this.chiLevels, [id]: (this.chiLevels[id] ?? 0) + quote.count };
    this.refreshStats();
    this.writeSaveNow(Date.now());
    this.notify();
    return quote.count;
  }

  describeChiUpgrade(id: ChiUpgradeId): string {
    return CHI_UPGRADE_BY_ID[id]?.effectText(this.chiLevels[id] ?? 0) ?? '';
  }

  hasDojoAction(): boolean {
    if (!this.isDojoUnlocked()) return false;
    if (this.claimableChiTokens().gte(1)) return true;
    return (Object.keys(CHI_UPGRADE_BY_ID) as ChiUpgradeId[]).some((id) => this.previewChiUpgrade(id, 1).affordable);
  }

  // ----------------------------------------------------------- hybrid styles

  /** Both prerequisite styles must have reached Black Belt at least once. */
  isHybridPrereqMet(id: StyleId): boolean {
    const style = STYLE_BY_ID[id];
    if (!style || !style.hybrid || !style.requires) return false;
    return style.requires.every((req) => (this.peakMastery[req] ?? 1) >= BLACK_BELT_LEVEL);
  }

  /** Unlock a hybrid style permanently with Chi Tokens (then equip it). */
  unlockHybrid(id: StyleId): boolean {
    const style = STYLE_BY_ID[id];
    if (!style || !style.hybrid) return false;
    if (this.unlockedStyles.has(id)) return this.selectStyle(id);
    if (!this.isHybridPrereqMet(id)) return false;
    const cost = style.chiUnlockCost ?? 0;
    if (this.chiTokens.lt(cost)) return false;
    this.chiTokens = this.chiTokens.sub(cost);
    this.unlockedStyles = new Set(this.unlockedStyles).add(id);
    this.writeSaveNow(Date.now());
    return this.selectStyle(id);
  }

  // ------------------------------------------- daily quests & achievements

  /** Emit tracker notices as GameEvents (toast + progression chime) and re-derive stats on tier unlocks. */
  private applyProgression(notices: ProgressionNotice[]): void {
    if (notices.length === 0) return;
    if (notices.some((notice) => notice.kind === 'achievement')) this.refreshStats();
    for (const notice of notices) {
      this.emitEvent({ type: 'progression', kind: notice.kind, title: notice.title, detail: notice.detail });
    }
  }

  /** Claim one completed daily quest: Dojo Gems + a stackable 15-minute 2x Gold & Style XP boost. */
  claimDailyQuest(questId: string): QuestClaimResult {
    const result = this.progression.claimDailyQuest(questId);
    if (!result.ok) return result;
    if (result.gems > 0) {
      this.dojoGems += result.gems;
      creditDojoGems(result.gems);
    }
    this.applyProgression(result.notices);
    this.writeSaveNow(Date.now());
    this.notify();
    return result;
  }

  /** Open the Daily Dojo Chest after all 3 daily quests are claimed. */
  claimDailyChest(): QuestClaimResult {
    const result = this.progression.claimDailyChest();
    if (!result.ok) return result;
    if (result.gems > 0) {
      this.dojoGems += result.gems;
      creditDojoGems(result.gems);
    }
    this.applyProgression(result.notices);
    this.writeSaveNow(Date.now());
    this.notify();
    return result;
  }

  /** Quests badge count: claimable daily quests + an unlocked, unopened chest. */
  getUnclaimedRewardCount(): number {
    return this.progression.getUnclaimedRewardCount();
  }

  // --------------------------------------------------------------- effects

  private spawnFloat(x: number, y: number, text: string, kind: FloatKind, tag?: string): void {
    const life =
      kind === 'gold' || kind === 'gem' || kind === 'counter'
        ? 1.15
        : kind === 'crit' || kind === 'parry' || kind === 'advantage'
          ? 0.95
          : kind === 'info'
            ? 0.85
            : 0.8;
    const float: FloatTextView = {
      id: this.nextEffectId++,
      text,
      kind,
      x,
      y,
      vx: (Math.random() - 0.5) * 6,
      vy: (kind === 'gold' ? -20 : -30) + (Math.random() - 0.5) * 6,
      life,
      maxLife: life,
    };
    if (tag) float.tag = tag;
    this.floats.push(float);
    if (this.floats.length > 48) this.floats.splice(0, this.floats.length - 48);
  }

  private spawnSparks(x: number, y: number, count: number, color: string, speed = 200): void {
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const velocity = speed * (0.35 + Math.random() * 0.9);
      const life = 0.22 + Math.random() * 0.3;
      this.particles.push({
        id: this.nextEffectId++,
        x,
        y,
        vx: Math.cos(angle) * velocity,
        vy: Math.sin(angle) * velocity - 50,
        life,
        maxLife: life,
        color,
        size: 1.2 + Math.random() * 1.6,
      });
    }
    if (this.particles.length > 160) this.particles.splice(0, this.particles.length - 160);
  }

  // ------------------------------------------------------------------ view

  private toEnemyView(enemy: EnemyState): EnemyView {
    const bossArch = enemy.boss ? BOSS_BY_ID[enemy.boss] : null;
    const masterDef = enemy.masterId !== null ? CHALLENGE_MASTER_BY_ID[enemy.masterId] ?? null : null;
    return {
      uid: enemy.uid,
      archetype: enemy.archetype.id,
      name: masterDef ? masterDef.name : bossArch ? bossArch.name : enemy.archetype.name,
      emblem: bossArch ? bossArch.emblem : enemy.archetype.emblem,
      badge: masterDef ? masterDef.visualPreset.tint : bossArch ? bossArch.badge : enemy.archetype.badge,
      hp: enemy.hp,
      hpMax: enemy.hpMax,
      distance: enemy.distance + enemy.recoil,
      y: enemy.y,
      rot: enemy.rot,
      hitFlash: enemy.hitFlash,
      flinchIntensity: enemy.flinchIntensity,
      flinchTimer: enemy.flinchTimer,
      flinchDuration: enemy.flinchDuration,
      hitHeight: enemy.hitHeight,
      knockbackVx: enemy.knockbackVx,
      knockbackOffset: enemy.knockbackOffset,
      stepBackTimer: enemy.stepBackTimer,
      stepBackDuration: enemy.stepBackDuration,
      dying: enemy.dying,
      attack: enemy.attack ? { strike: enemy.attack.strike, progress: enemy.attack.progress } : null,
      hitstop: enemy.hitstopTimer,
      hitstopDuration: enemy.hitstopDuration,
      hitJitter: enemy.hitJitterTimer,
      hitJitterDuration: enemy.hitJitterDuration,
      scale: enemy.boss ? BOSS_SCALE : enemy.archetype.scale,
      walkCycle: enemy.walkCycle,
      hasShield: !enemy.boss && !enemy.shieldBroken && (enemy.archetype.shieldReduction ?? 0) > 0,
      stunned: enemy.stunTimer,
      knocked: enemy.knockbackTimer,
      bleed: enemy.bleedTime,
      engaged: enemy.engaged,
      charging: enemy.charging,
      boss: enemy.boss,
    };
  }

  getView(): GameView {
    const zone = zoneForWave(this.wave);
    const primaryEnemy = this.enemies[0] ?? null;
    const enemies = this.enemies.map((e) => this.toEnemyView(e));
    const corpses = this.corpses.map((c) => this.toEnemyView(c));
    const bossEnemy = this.enemies.find((e) => e.boss !== null) ?? null;
    const bossArch = bossEnemy && bossEnemy.boss ? BOSS_BY_ID[bossEnemy.boss] : null;
    const enc = this.bossRuntime;
    const masterDef = enc && enc.masterId !== null ? CHALLENGE_MASTER_BY_ID[enc.masterId] ?? null : null;
    const boss: BossView | null =
      bossEnemy && bossArch
        ? {
            id: bossArch.id,
            name: masterDef ? masterDef.name : bossArch.name,
            title: masterDef ? masterDef.title : bossArch.title,
            heavyName: masterDef ? `${masterDef.title} Heavy` : bossArch.heavyName,
            hp: bossEnemy.hp,
            hpMax: bossEnemy.hpMax,
            timeLeft: enc ? enc.timeLeft : BOSS_TIMER_SECONDS,
            timeTotal: BOSS_TIMER_SECONDS,
            telegraph:
              enc && enc.telegraphElapsed !== null
                ? {
                    progress: telegraphProgress(enc) ?? 0,
                    inWindow: inCounterWindow(enc),
                    earlyTapped: enc.earlyTapped,
                  }
                : null,
            auraActive: Boolean(enc && enc.auraLeft > 0),
            heroStunned: Boolean(enc && enc.heroStun > 0),
          }
        : null;
    return {
      phase: this.phase,
      time: this.time,
      wave: this.wave,
      scroll: this.scroll,
      styleId: this.activeStyle,
      weaponId: this.activeWeapon,
      beltColor: this.cachedStats.belt.color,
      heroReach: this.cachedStats.reach,
      danRank: this.danRank,
      hero: {
        attack: this.hero.attack
          ? { strike: this.hero.attack.strike, progress: this.hero.attack.progress, index: this.hero.attack.index }
          : null,
        tapAnim: this.hero.tapAnim,
        tapDuration: HERO_TAP_DURATION,
        flinch: this.hero.flinch,
        flinchIntensity: this.hero.flinchIntensity,
        flinchTimer: this.hero.flinchTimer,
        flinchDuration: this.hero.flinchDuration,
        hitHeight: this.hero.hitHeight,
        knockbackVx: this.hero.knockbackVx,
        knockbackOffset: this.hero.knockbackOffset,
        stepBackTimer: this.hero.stepBackTimer,
        stepBackDuration: this.hero.stepBackDuration,
        hitstop: this.hero.hitstopTimer,
        hitstopDuration: this.hero.hitstopDuration,
        hitJitter: this.hero.hitJitterTimer,
        hitJitterDuration: this.hero.hitJitterDuration,
        counterAnim: this.hero.counterAnim,
        counterDuration: COUNTER_ANIM_DURATION,
        freshStance: this.freshStanceTimer,
        freshStanceDuration: FRESH_STANCE_SECONDS,
        hp: this.heroHp,
        hpMax: BALANCE.baseHeroHp,
      },
      enemies,
      corpses,
      enemy: enemies[0] ?? null,
      floats: this.floats,
      particles: this.particles,
      shake: this.shake,
      hitStop: Math.max(
        this.hero.hitstopTimer,
        ...this.enemies.map((enemy) => enemy.hitstopTimer),
        ...this.corpses.map((enemy) => enemy.hitstopTimer),
      ),
      banner: this.banner,
      executeFlash: this.executeFlash,
      executeDuration: EXECUTE_FLASH,
      boss,
      bossFarm: this.getBossFarm(),
      dojoGems: this.dojoGems,
      zone: {
        id: zone.id,
        name: zone.name,
        favoredLabel: zone.favoredLabel,
        tint: zone.tint,
        tintFrom: (ZONE_BY_ID[this.zoneTintFrom] ?? zone).tint,
        blend: this.zoneBlend,
      },
      adaptation: this.getAdaptationInfo(),
      advantage: primaryEnemy ? this.hasAdvantageAgainst(primaryEnemy) : false,
    };
  }
}
