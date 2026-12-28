import Decimal from 'break_infinity.js';
import { DOJO_GEMS } from '../data/monetization';
import {
  ACHIEVEMENTS,
  ACHIEVEMENT_RANK_COLORS,
  ACHIEVEMENT_RANKS,
  ACHIEVEMENT_TIER_COUNT,
  DAILY_BOOST_MULT,
  DAILY_BOOST_SECONDS,
  DAILY_CHEST_GEMS,
  DAILY_CHEST_NAME,
  getDailyQuestDefs,
  localDateKey,
  type AchievementDef,
  type AchievementId,
  type AchievementRank,
  type DailyQuestDef,
  type QuestMetric,
} from '../data/quests';
import type { WeaponId } from '../data/weapons';
import { formatDecimal } from '../utils/format';

/**
 * Event-driven Daily Quest + Tiered Achievement tracker.
 *
 * Pure TypeScript sim state: zero React, zero Canvas, zero audio imports. The
 * engine calls the six `on*` hooks from existing combat/economy points (no
 * extra work in the tick loop besides `tick(dt, now)` for the boost timer and
 * the midnight rollover). Each hook returns `ProgressionNotice[]`; the engine
 * turns them into `GameEvent`s for the toast banner and the progression chime.
 *
 * Persistence: `serialize()` / `load(raw, legacy)` are stored inside the main
 * save (`SaveData.progression`, v7+). Older saves have no progression object;
 * `legacy` seeds the lifetime counters from existing save fields (best wave,
 * peak Black Belts, Dan rank, kills) so migration is seamless.
 */

export const PROGRESSION_SAVE_VERSION = 1;

export type ProgressionNoticeKind = 'achievement' | 'questComplete' | 'questClaimed' | 'dailyChest';

export interface ProgressionNotice {
  kind: ProgressionNoticeKind;
  title: string;
  detail: string;
}

/** Lifetime counters used by achievements and seeded from old saves. */
export interface LifetimeCounters {
  kills: number;
  advantageKills: number;
  synergyHits: number;
  perfectCounters: number;
  beltLevels: number;
  blackBelts: number;
  taps: number;
  wavesCleared: number;
  bossKills: number;
  unarmedKills: number;
  prestiges: number;
  highestStage: number;
}

export type DailyProgress = Record<QuestMetric, number>;

export interface DailyState {
  /** Local calendar date (`YYYY-MM-DD`) this state belongs to. */
  date: string;
  progress: DailyProgress;
  /** Quest ids claimed today. */
  claimed: string[];
  chestClaimed: boolean;
  /** Quest ids that already produced a "quest complete" notice today. */
  completedNotified: string[];
}

/** Serialized progression block stored in SaveData (v7+). */
export interface ProgressionSaveData {
  version: number;
  counters: LifetimeCounters;
  notifiedTiers: Partial<Record<AchievementId, number>>;
  daily: DailyState;
  boostSeconds: number;
}

/** Fields read from an older save (v1-v6) to seed lifetime counters on migration. */
export interface LegacyProgressionSeed {
  blackBelts: number;
  highestStage: number;
  prestiges: number;
  kills: number;
}

export interface DailyQuestView {
  def: DailyQuestDef;
  progress: number;
  completed: boolean;
  claimed: boolean;
  claimable: boolean;
  /** 0..1 progress ratio. */
  ratio: number;
  gems: number;
  boostSeconds: number;
}

export interface DailyChestState {
  name: string;
  unlocked: boolean;
  claimed: boolean;
  claimable: boolean;
  gems: number;
  claimedCount: number;
  total: number;
}

export interface AchievementTierView {
  rank: AchievementRank;
  label: string;
  threshold: string;
  color: string;
  reached: boolean;
}

export interface AchievementView {
  def: AchievementDef;
  value: number;
  valueLabel: string;
  /** Achieved tiers: 0..5. */
  tier: number;
  tiers: AchievementTierView[];
  nextRank: AchievementRank | null;
  nextLabel: string | null;
  /** 0..1 progress toward the next tier (1 when all tiers are complete). */
  nextRatio: number;
  rewardSummary: string;
  currentBonus: string;
  allDone: boolean;
}

/** Permanent numeric bonuses granted by achieved achievement tiers. */
export interface AchievementBonuses {
  /** Grandmaster Collector: multiplicative Attack Power (1.15^tier). */
  attackPowerMult: number;
  /** Zone Conqueror: multiplicative Gold gain (1.20^tier). */
  goldMult: number;
  /** Untouchable Counter: additive Critical Damage (+0.15 per tier). */
  critDamageAdd: number;
  /** Weapon Virtuoso: multiplicative Weapon stat boost (1.10^tier). */
  weaponStatMult: number;
  /** Eternal Disciple: multiplicative Style XP gain (1.25^tier). */
  styleXpMult: number;
}

export const NEUTRAL_ACHIEVEMENT_BONUSES: AchievementBonuses = {
  attackPowerMult: 1,
  goldMult: 1,
  critDamageAdd: 0,
  weaponStatMult: 1,
  styleXpMult: 1,
};

export type QuestClaimFailure =
  | 'unknown-quest'
  | 'not-complete'
  | 'already-claimed'
  | 'not-unlocked'
  | 'chest-claimed';

export interface QuestClaimResult {
  ok: boolean;
  reason?: QuestClaimFailure;
  /** Dojo Gems to credit (0 on failure). */
  gems: number;
  /** Boost seconds added (0 on failure). */
  boostSeconds: number;
  /** True when this claim completed all 3 daily quests and unlocked the chest. */
  chestUnlocked: boolean;
  notices: ProgressionNotice[];
}

export interface EnemyDefeatedEvent {
  /** Current Stage when the enemy fell. */
  stage: number;
  /** Killed with Counter Advantage (Style vs. enemy archetype). */
  advantage: boolean;
  weaponId: WeaponId;
  boss: boolean;
}

const COUNTER_KEYS: (keyof LifetimeCounters)[] = [
  'kills',
  'advantageKills',
  'synergyHits',
  'perfectCounters',
  'beltLevels',
  'blackBelts',
  'taps',
  'wavesCleared',
  'bossKills',
  'unarmedKills',
  'prestiges',
  'highestStage',
];

const QUEST_METRICS: QuestMetric[] = [
  'kills',
  'advantageKills',
  'perfectCounters',
  'synergyHits',
  'beltLevels',
  'taps',
  'wavesCleared',
  'bossKills',
  'unarmedKills',
  'prestiges',
];

const METRIC_LABEL: Record<QuestMetric, string> = {
  kills: 'Enemies defeated',
  advantageKills: 'Style Advantage kills',
  perfectCounters: 'Boss Perfect Counters',
  synergyHits: 'Synergy hits',
  beltLevels: 'Belt levels gained',
  taps: 'Tap-to-Assist taps',
  wavesCleared: 'Waves cleared',
  bossKills: 'Stage Bosses defeated',
  unarmedKills: 'Unarmed defeats',
  prestiges: 'Dan Promotions',
};

function defaultCounters(): LifetimeCounters {
  return {
    kills: 0,
    advantageKills: 0,
    synergyHits: 0,
    perfectCounters: 0,
    beltLevels: 0,
    blackBelts: 0,
    taps: 0,
    wavesCleared: 0,
    bossKills: 0,
    unarmedKills: 0,
    prestiges: 0,
    highestStage: 0,
  };
}

function defaultDailyProgress(): DailyProgress {
  return {
    kills: 0,
    advantageKills: 0,
    perfectCounters: 0,
    synergyHits: 0,
    beltLevels: 0,
    taps: 0,
    wavesCleared: 0,
    bossKills: 0,
    unarmedKills: 0,
    prestiges: 0,
  };
}

function toCount(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.min(Number.MAX_SAFE_INTEGER, Math.floor(n)) : 0;
}

function clampTier(value: unknown): number {
  return Math.min(ACHIEVEMENT_TIER_COUNT, toCount(value));
}

/** Read a lifetime counter referenced by an achievement. */
function counterForAchievement(counters: LifetimeCounters, def: AchievementDef): number {
  return counters[def.metric];
}

export class ProgressionTracker {
  private counters: LifetimeCounters = defaultCounters();
  private notifiedTiers: Partial<Record<AchievementId, number>> = {};
  private daily: DailyState = { date: localDateKey(0), progress: defaultDailyProgress(), claimed: [], chestClaimed: false, completedNotified: [] };
  private boostSeconds = 0;
  private lastDayCheck = 0;
  private readonly now: () => number;

  constructor(now: () => number = () => Date.now()) {
    this.now = now;
    this.daily = this.freshDaily(localDateKey(this.now()));
    this.lastDayCheck = this.now();
  }

  // ------------------------------------------------------------ persistence

  /**
   * Load persisted progression. `raw` is the saved `SaveData.progression`
   * block (v7+). When it is missing (older saves), `legacy` seeds the lifetime
   * counters from existing save fields and already-earned tiers are marked as
   * seen so migration never fires a burst of old toasts.
   */
  load(raw: unknown, legacy?: LegacyProgressionSeed): void {
    const today = localDateKey(this.now());
    this.counters = defaultCounters();
    this.notifiedTiers = {};
    this.boostSeconds = 0;
    this.daily = this.freshDaily(today);
    this.lastDayCheck = this.now();

    const data = raw && typeof raw === 'object' ? (raw as Partial<ProgressionSaveData>) : null;
    if (data) {
      const savedCounters =
        data.counters && typeof data.counters === 'object'
          ? (data.counters as unknown as Record<string, unknown>)
          : {};
      for (const key of COUNTER_KEYS) this.counters[key] = toCount(savedCounters[key]);

      if (data.notifiedTiers && typeof data.notifiedTiers === 'object') {
        for (const def of ACHIEVEMENTS) {
          const value = (data.notifiedTiers as Record<string, unknown>)[def.id];
          if (value !== undefined) this.notifiedTiers[def.id] = clampTier(value);
        }
      }

      const savedDaily = data.daily && typeof data.daily === 'object' ? data.daily : null;
      if (savedDaily && typeof savedDaily.date === 'string' && savedDaily.date === today) {
        const progress = defaultDailyProgress();
        const savedProgress =
          savedDaily.progress && typeof savedDaily.progress === 'object'
            ? (savedDaily.progress as unknown as Record<string, unknown>)
            : {};
        for (const metric of QUEST_METRICS) progress[metric] = toCount(savedProgress[metric]);
        const activeIds = new Set(getDailyQuestDefs(today).map((def) => def.id));
        const claimed = Array.isArray(savedDaily.claimed)
          ? savedDaily.claimed.filter((id): id is string => typeof id === 'string' && activeIds.has(id))
          : [];
        const completedNotified = Array.isArray(savedDaily.completedNotified)
          ? savedDaily.completedNotified.filter((id): id is string => typeof id === 'string' && activeIds.has(id))
          : [];
        this.daily = {
          date: today,
          progress,
          claimed: [...new Set(claimed)],
          chestClaimed: savedDaily.chestClaimed === true,
          completedNotified: [...new Set(completedNotified)],
        };
      }

      const boost = Number(data.boostSeconds);
      this.boostSeconds = Number.isFinite(boost) && boost > 0 ? boost : 0;
      // Saved progress never re-fires old tier toasts (and never drops a tier).
      this.syncNotifiedTiers();
      return;
    }

    if (legacy) {
      this.counters.blackBelts = toCount(legacy.blackBelts);
      this.counters.highestStage = toCount(legacy.highestStage);
      this.counters.prestiges = toCount(legacy.prestiges);
      this.counters.kills = toCount(legacy.kills);
      this.syncNotifiedTiers();
    }
  }

  serialize(): ProgressionSaveData {
    return {
      version: PROGRESSION_SAVE_VERSION,
      counters: { ...this.counters },
      notifiedTiers: { ...this.notifiedTiers },
      daily: {
        date: this.daily.date,
        progress: { ...this.daily.progress },
        claimed: [...this.daily.claimed],
        chestClaimed: this.daily.chestClaimed,
        completedNotified: [...this.daily.completedNotified],
      },
      boostSeconds: this.boostSeconds,
    };
  }

  // ----------------------------------------------------------- daily rollover

  private freshDaily(date: string): DailyState {
    return { date, progress: defaultDailyProgress(), claimed: [], chestClaimed: false, completedNotified: [] };
  }

  private today(): string {
    return localDateKey(this.now());
  }

  /**
   * Roll the daily state when the local calendar date changed (midnight
   * rollover or after being offline for a day). Returns true when it rolled.
   */
  ensureCurrentDay(dateKey: string = this.today()): boolean {
    if (this.daily.date === dateKey) return false;
    this.daily = this.freshDaily(dateKey);
    return true;
  }

  /**
   * Called once per frame from the engine update: counts down the 2x boost and
   * checks for the midnight rollover (at most once per second). No combat work
   * happens here.
   */
  tick(dtSeconds: number, nowMs: number = this.now()): void {
    if (Number.isFinite(dtSeconds) && dtSeconds > 0 && this.boostSeconds > 0) {
      this.boostSeconds = Math.max(0, this.boostSeconds - dtSeconds);
    }
    if (nowMs - this.lastDayCheck >= 1000) {
      this.lastDayCheck = nowMs;
      this.ensureCurrentDay(localDateKey(nowMs));
    }
  }

  /** Decay the boost while the app was in the background / offline. */
  consumeOffline(elapsedSeconds: number): void {
    if (Number.isFinite(elapsedSeconds) && elapsedSeconds > 0 && this.boostSeconds > 0) {
      this.boostSeconds = Math.max(0, this.boostSeconds - elapsedSeconds);
    }
  }

  getDailyDate(): string {
    this.ensureCurrentDay();
    return this.daily.date;
  }

  // ---------------------------------------------------------- daily quests

  private viewQuest(def: DailyQuestDef): DailyQuestView {
    const raw = toCount(this.daily.progress[def.metric]);
    const progress = Math.min(def.target, raw);
    const completed = raw >= def.target;
    const claimed = this.daily.claimed.includes(def.id);
    return {
      def,
      progress,
      completed,
      claimed,
      claimable: completed && !claimed,
      ratio: def.target > 0 ? Math.min(1, raw / def.target) : 1,
      gems: def.gemReward,
      boostSeconds: DAILY_BOOST_SECONDS,
    };
  }

  /** The 3 active daily quests with progress, completion and claim state. */
  getDailyQuests(): DailyQuestView[] {
    this.ensureCurrentDay();
    return getDailyQuestDefs(this.daily.date).map((def) => this.viewQuest(def));
  }

  getDailyChestState(): DailyChestState {
    this.ensureCurrentDay();
    const quests = getDailyQuestDefs(this.daily.date).map((def) => this.viewQuest(def));
    const claimedCount = quests.filter((quest) => quest.claimed).length;
    const total = quests.length;
    const unlocked = total > 0 && claimedCount >= total;
    const claimed = this.daily.chestClaimed;
    return {
      name: DAILY_CHEST_NAME,
      unlocked,
      claimed,
      claimable: unlocked && !claimed,
      gems: DAILY_CHEST_GEMS,
      claimedCount,
      total,
    };
  }

  /** Red-badge count: claimable daily quests + an unlocked, unopened chest. */
  getUnclaimedRewardCount(): number {
    const quests = this.getDailyQuests().filter((quest) => quest.claimable).length;
    return quests + (this.getDailyChestState().claimable ? 1 : 0);
  }

  claimDailyQuest(questId: string): QuestClaimResult {
    this.ensureCurrentDay();
    const def = getDailyQuestDefs(this.daily.date).find((quest) => quest.id === questId);
    const base: QuestClaimResult = { ok: false, gems: 0, boostSeconds: 0, chestUnlocked: false, notices: [] };
    if (!def) return { ...base, reason: 'unknown-quest' };
    const view = this.viewQuest(def);
    if (view.claimed) return { ...base, reason: 'already-claimed' };
    if (!view.completed) return { ...base, reason: 'not-complete' };

    this.daily.claimed.push(def.id);
    this.boostSeconds += DAILY_BOOST_SECONDS;
    const chest = this.getDailyChestState();
    return {
      ok: true,
      gems: def.gemReward,
      boostSeconds: DAILY_BOOST_SECONDS,
      chestUnlocked: chest.claimable,
      notices: [
        {
          kind: 'questClaimed',
          title: `+${def.gemReward} ${DOJO_GEMS.symbol} Dojo Gems`,
          detail: `${def.description} · ${DAILY_BOOST_MULT}x Gold & Style XP boost +15 min`,
        },
      ],
    };
  }

  claimDailyChest(): QuestClaimResult {
    this.ensureCurrentDay();
    const base: QuestClaimResult = { ok: false, gems: 0, boostSeconds: 0, chestUnlocked: false, notices: [] };
    const chest = this.getDailyChestState();
    if (chest.claimed) return { ...base, reason: 'chest-claimed' };
    if (!chest.unlocked) return { ...base, reason: 'not-unlocked' };
    this.daily.chestClaimed = true;
    return {
      ok: true,
      gems: DAILY_CHEST_GEMS,
      boostSeconds: 0,
      chestUnlocked: false,
      notices: [
        {
          kind: 'dailyChest',
          title: `${DAILY_CHEST_NAME} · +${DAILY_CHEST_GEMS} ${DOJO_GEMS.symbol} Dojo Gems`,
          detail: 'All 3 daily quests claimed — bonus reward!',
        },
      ],
    };
  }

  // ------------------------------------------------------------ quest boost

  /** Seconds left on the stackable 2x Gold & Style XP boost. */
  getBoostSeconds(): number {
    return this.boostSeconds;
  }

  isBoostActive(): boolean {
    return this.boostSeconds > 0;
  }

  /** 2 while the daily boost is active, otherwise 1. */
  getBoostMult(): number {
    return this.isBoostActive() ? DAILY_BOOST_MULT : 1;
  }

  // ------------------------------------------------------------ event hooks

  private bumpDaily(metric: QuestMetric, amount: number, notices: ProgressionNotice[]): void {
    if (!(amount > 0)) return;
    this.daily.progress[metric] = toCount(this.daily.progress[metric]) + amount;
    const active = getDailyQuestDefs(this.daily.date);
    for (const def of active) {
      if (def.metric !== metric) continue;
      if (this.daily.progress[metric] < def.target) continue;
      if (this.daily.completedNotified.includes(def.id)) continue;
      this.daily.completedNotified.push(def.id);
      notices.push({
        kind: 'questComplete',
        title: 'Daily Quest Complete',
        detail: `${def.description} — claim +${def.gemReward} ${DOJO_GEMS.symbol} and a 15-min 2x boost`,
      });
    }
  }

  private recordStage(stage: number): void {
    const value = toCount(stage);
    if (value > this.counters.highestStage) this.counters.highestStage = value;
  }

  private achievedTier(def: AchievementDef, value: number = counterForAchievement(this.counters, def)): number {
    const current = new Decimal(value);
    let tier = 0;
    for (const threshold of def.thresholds) {
      if (current.gte(new Decimal(threshold))) tier += 1;
      else break;
    }
    return tier;
  }

  /** Mark every already-achieved tier as seen (used on load/migration). */
  private syncNotifiedTiers(): void {
    for (const def of ACHIEVEMENTS) {
      const achieved = this.achievedTier(def);
      this.notifiedTiers[def.id] = Math.max(clampTier(this.notifiedTiers[def.id]), achieved);
    }
  }

  private checkAchievements(notices: ProgressionNotice[]): void {
    for (const def of ACHIEVEMENTS) {
      const achieved = this.achievedTier(def);
      const notified = clampTier(this.notifiedTiers[def.id]);
      if (achieved <= notified) continue;
      for (let index = notified; index < achieved; index += 1) {
        notices.push({
          kind: 'achievement',
          title: `${def.name} · ${ACHIEVEMENT_RANKS[index]}`,
          detail: `${def.rewardPerTier} unlocked`,
        });
      }
      this.notifiedTiers[def.id] = achieved;
    }
  }

  /** Enemy defeated: kills, Style Advantage kills, unarmed kills, boss kills and stage milestones. */
  onEnemyDefeated(event: EnemyDefeatedEvent): ProgressionNotice[] {
    const notices: ProgressionNotice[] = [];
    this.ensureCurrentDay();
    this.counters.kills += 1;
    this.bumpDaily('kills', 1, notices);
    if (event.advantage) {
      this.counters.advantageKills += 1;
      this.bumpDaily('advantageKills', 1, notices);
    }
    if (event.weaponId === 'fists') {
      this.counters.unarmedKills += 1;
      this.bumpDaily('unarmedKills', 1, notices);
    }
    if (event.boss) {
      this.counters.bossKills += 1;
      this.bumpDaily('bossKills', 1, notices);
    }
    this.recordStage(event.stage);
    this.checkAchievements(notices);
    return notices;
  }

  /** Boss Perfect Counter landed. */
  onBossCounter(count = 1): ProgressionNotice[] {
    const notices: ProgressionNotice[] = [];
    this.ensureCurrentDay();
    const amount = toCount(count);
    this.counters.perfectCounters += amount;
    this.bumpDaily('perfectCounters', amount, notices);
    this.checkAchievements(notices);
    return notices;
  }

  /** Strike landed while a Weapon + Style Synergy is active. */
  onSynergyHit(count = 1): ProgressionNotice[] {
    const notices: ProgressionNotice[] = [];
    this.ensureCurrentDay();
    const amount = toCount(count);
    this.counters.synergyHits += amount;
    this.bumpDaily('synergyHits', amount, notices);
    this.checkAchievements(notices);
    return notices;
  }

  /** Style level-up (levels gained) and Black Belts earned. */
  onBeltLevelUp(event: { levels?: number; blackBelt?: boolean }): ProgressionNotice[] {
    const notices: ProgressionNotice[] = [];
    this.ensureCurrentDay();
    const levels = toCount(event.levels);
    if (levels > 0) {
      this.counters.beltLevels += levels;
      this.bumpDaily('beltLevels', levels, notices);
    }
    if (event.blackBelt) this.counters.blackBelts += 1;
    this.checkAchievements(notices);
    return notices;
  }

  /** Manual canvas tap (Tap-to-Assist / boss counter attempt). */
  onTapAssist(count = 1): ProgressionNotice[] {
    const notices: ProgressionNotice[] = [];
    this.ensureCurrentDay();
    const amount = toCount(count);
    this.counters.taps += amount;
    this.bumpDaily('taps', amount, notices);
    return notices;
  }

  /** Completed wave (not auto-farm loops) and the new Stage reached. */
  onWaveCleared(stage: number): ProgressionNotice[] {
    const notices: ProgressionNotice[] = [];
    this.ensureCurrentDay();
    this.counters.wavesCleared += 1;
    this.bumpDaily('wavesCleared', 1, notices);
    this.recordStage(stage);
    this.checkAchievements(notices);
    return notices;
  }

  /** Dan Promotion (Dojo Prestige reset). */
  onPrestige(event: { stage?: number } = {}): ProgressionNotice[] {
    const notices: ProgressionNotice[] = [];
    this.ensureCurrentDay();
    this.counters.prestiges += 1;
    this.bumpDaily('prestiges', 1, notices);
    if (typeof event.stage === 'number') this.recordStage(event.stage);
    this.checkAchievements(notices);
    return notices;
  }

  // ---------------------------------------------------------- achievements

  /** Achieved tier count (0..5) for every achievement track. */
  getAchievementTiers(): Record<AchievementId, number> {
    const tiers = {} as Record<AchievementId, number>;
    for (const def of ACHIEVEMENTS) tiers[def.id] = this.achievedTier(def);
    return tiers;
  }

  /** Permanent stat bonuses from achieved tiers (read by stats.ts). */
  getBonuses(): AchievementBonuses {
    const tiers = this.getAchievementTiers();
    return {
      attackPowerMult: Math.pow(1.15, tiers.collector),
      goldMult: Math.pow(1.2, tiers.conqueror),
      critDamageAdd: 0.15 * tiers.untouchable,
      weaponStatMult: Math.pow(1.1, tiers.virtuoso),
      styleXpMult: Math.pow(1.25, tiers.disciple),
    };
  }

  private describeBonus(id: AchievementId, tier: number): string {
    if (tier <= 0) return 'No bonus yet';
    switch (id) {
      case 'collector':
        return `Attack Power ×${Math.pow(1.15, tier).toFixed(2)}`;
      case 'conqueror':
        return `Gold gain ×${Math.pow(1.2, tier).toFixed(2)}`;
      case 'untouchable':
        return `Critical Damage +${Math.round(15 * tier)}%`;
      case 'virtuoso':
        return `Weapon stats ×${Math.pow(1.1, tier).toFixed(2)}`;
      case 'disciple':
        return `Style XP ×${Math.pow(1.25, tier).toFixed(2)}`;
    }
  }

  /** Full achievement state for the Quests modal. */
  getAchievementViews(): AchievementView[] {
    return ACHIEVEMENTS.map((def) => {
      const value = counterForAchievement(this.counters, def);
      const tier = this.achievedTier(def, value);
      const thresholds = def.thresholds.map((threshold) => new Decimal(threshold));
      const tiers: AchievementTierView[] = def.thresholds.map((threshold, index) => ({
        rank: ACHIEVEMENT_RANKS[index],
        label: def.labels[index],
        threshold,
        color: ACHIEVEMENT_RANK_COLORS[ACHIEVEMENT_RANKS[index]],
        reached: index < tier,
      }));
      const nextIndex = tier < thresholds.length ? tier : -1;
      let nextRatio = 1;
      if (nextIndex >= 0) {
        const nextValue = thresholds[nextIndex];
        const prevValue = nextIndex === 0 ? new Decimal(0) : thresholds[nextIndex - 1];
        const span = nextValue.sub(prevValue);
        const current = new Decimal(value);
        const progress = current.sub(prevValue).div(span);
        nextRatio = Math.max(0, Math.min(1, Number.isFinite(progress.toNumber()) ? progress.toNumber() : 1));
      }
      return {
        def,
        value,
        valueLabel: formatDecimal(value),
        tier,
        tiers,
        nextRank: nextIndex >= 0 ? ACHIEVEMENT_RANKS[nextIndex] : null,
        nextLabel: nextIndex >= 0 ? def.labels[nextIndex] : null,
        nextRatio,
        rewardSummary: def.rewardSummary,
        currentBonus: this.describeBonus(def.id, tier),
        allDone: tier >= ACHIEVEMENT_TIER_COUNT,
      };
    });
  }

  /** Lifetime counters (read-only copy, used by tests and the UI if needed). */
  getCounters(): LifetimeCounters {
    return { ...this.counters };
  }

  /** Human-readable metric label (used by achievement progress captions). */
  metricLabel(metric: QuestMetric): string {
    return METRIC_LABEL[metric];
  }
}
